import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, TouchableOpacity, Alert, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useLocationService } from '@/services/LocationService';

import { Alert as AlertType } from '@/services/AlertsCacheService';
import { ParkingLot } from '@/services/ParkingLotsCacheService';
import { BusStop } from '@/services/BusStopsCacheService';

import { SettingsEventManager } from './Settings';

import { UserData, UserLocation, ResortCoordinates } from './dataTypes/SkiMapDataTypes';
import { SkiMapUtils } from '../utils/supabase/skiMapUtils';
import { SkiMapHtml } from './html/skiMapHtml';
import { userAddedlocationsCacheManager } from '@/services/UserAddedLocationsCacheManager';
import { MAPBOX_TOKEN } from '@/config/Secret';

const SkiMapWebView = () => {
  const webViewRef = useRef<WebView>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const params = useLocalSearchParams();
  const [showBackButton, setShowBackButton] = useState(false);
  
  // Cache for location data with bounds tracking
  const [locationDataCache, setLocationDataCache] = useState<Map<string, {
    data: {
      alerts: AlertType[];
      parkingLots: ParkingLot[];
      busStops: BusStop[];
    };
    timestamp: number;
    bounds: {
      north: number;
      south: number;
      east: number;
      west: number;
    };
  }>>(new Map());
  
  const [currentLocationData, setCurrentLocationData] = useState<{
    alerts: AlertType[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }>({
    alerts: [],
    parkingLots: [],
    busStops: []
  });
  
  const [isLoadingLocationData, setIsLoadingLocationData] = useState(false);
  const [lastMapBounds, setLastMapBounds] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);

  const CACHE_EXPIRY_MS = 5 * 60 * 1000;
  
  // Minimum distance change to trigger new load (0.01 degree ~= 1km)
  const MIN_BOUNDS_CHANGE = 0.01;

  const { 
    groupLocations,
    isTracking,
    isGroupPolling,
    getLastKnownLocation
  } = useLocationService({ 
    user: userData, 
    isEnabled: true,
    updateInterval: 5000,
    distanceThreshold: 10,
    maxUpdateDelay: 300000,
    groupPollingInterval: 5000
  });

  // Parse resort parameters
  const isFromResort = params.centerLat && params.centerLng;
  const resortCoordinates: ResortCoordinates | null = isFromResort ? {
    lat: parseFloat(params.centerLat as string),
    lng: parseFloat(params.centerLng as string),
    name: params.resortName as string
  } : null;

  const generateBoundsKey = (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => {
    return `${bounds.north.toFixed(3)},${bounds.south.toFixed(3)},${bounds.east.toFixed(3)},${bounds.west.toFixed(3)}`;
  };

  const isSignificantBoundsChange = (
    newBounds: { north: number; south: number; east: number; west: number },
    oldBounds: { north: number; south: number; east: number; west: number } | null
  ): boolean => {
    if (!oldBounds) return true;
    
    return (
      Math.abs(newBounds.north - oldBounds.north) > MIN_BOUNDS_CHANGE ||
      Math.abs(newBounds.south - oldBounds.south) > MIN_BOUNDS_CHANGE ||
      Math.abs(newBounds.east - oldBounds.east) > MIN_BOUNDS_CHANGE ||
      Math.abs(newBounds.west - oldBounds.west) > MIN_BOUNDS_CHANGE
    );
  };

  // Check if bounds overlap significantly
  const boundsOverlap = (
    bounds1: { north: number; south: number; east: number; west: number },
    bounds2: { north: number; south: number; east: number; west: number }
  ): boolean => {
    // Check if bounds overlap by at least 50%
    const latOverlap = Math.max(0, Math.min(bounds1.north, bounds2.north) - Math.max(bounds1.south, bounds2.south));
    const lngOverlap = Math.max(0, Math.min(bounds1.east, bounds2.east) - Math.max(bounds1.west, bounds2.west));
    
    const bounds1Area = (bounds1.north - bounds1.south) * (bounds1.east - bounds1.west);
    const overlapArea = latOverlap * lngOverlap;
    
    return overlapArea > (bounds1Area * 0.5); // 50% overlap threshold
  };

  const findCachedData = (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => {
    const now = Date.now();
    
    // Check direct cache hit first
    const exactKey = generateBoundsKey(bounds);
    const exactMatch = locationDataCache.get(exactKey);
    if (exactMatch && (now - exactMatch.timestamp) < CACHE_EXPIRY_MS) {
      return exactMatch.data;
    }

    // Check for overlapping cached areas that are still valid
    for (const [key, cachedEntry] of locationDataCache.entries()) {
      if ((now - cachedEntry.timestamp) < CACHE_EXPIRY_MS) {
        // Check if cached bounds contain the requested bounds
        if (
          cachedEntry.bounds.north >= bounds.north &&
          cachedEntry.bounds.south <= bounds.south &&
          cachedEntry.bounds.east >= bounds.east &&
          cachedEntry.bounds.west <= bounds.west
        ) {
          return cachedEntry.data;
        }
        
        // Check for significant overlap
        if (boundsOverlap(bounds, cachedEntry.bounds)) {
          return cachedEntry.data;
        }
      }
    }

    return null;
  };

  // Clean expired cache entries
  const cleanExpiredCache = () => {
    const now = Date.now();
    const newCache = new Map();
    
    for (const [key, entry] of locationDataCache.entries()) {
      if ((now - entry.timestamp) < CACHE_EXPIRY_MS) {
        newCache.set(key, entry);
      }
    }
    
    if (newCache.size !== locationDataCache.size) {
      setLocationDataCache(newCache);
    }
  };

  // Initial load location data of map
  useEffect(() => {
    if (isMapReady && userData) {      
      let initialBounds;
      
      if (resortCoordinates) {
        initialBounds = {
          north: resortCoordinates.lat + 0.05,
          south: resortCoordinates.lat - 0.05,
          east: resortCoordinates.lng + 0.05,
          west: resortCoordinates.lng - 0.05
        };
      } else if (userLocation) {
        initialBounds = {
          north: userLocation.lat + 0.09,
          south: userLocation.lat - 0.09,
          east: userLocation.lng + 0.09,
          west: userLocation.lng - 0.09
        };
      } else {
        // Default for Croatia
        initialBounds = {
          north: 46.5,
          south: 42.5,
          east: 19.5,
          west: 13.0
        };
      }
      
      loadLocationDataForBounds(initialBounds);
    }
  }, [isMapReady, userData, resortCoordinates, userLocation]);

  useEffect(() => {
    const handleSettingsChange = (newSettings: any) => {
      setSettingsChanged(true);
      
      setUserData(prevUserData => {
        if (!prevUserData) return null;
        
        return {
          ...prevUserData,
          mapType: newSettings.mapType,
          showLifts: newSettings.showLifts,
          showSlopes: newSettings.showSlopes,
          showBusStops: newSettings.showBusStops,
          showParkingLots: newSettings.showParkingLots,
          showAlerts: newSettings.showAlerts,
        };
      });

      if (isMapReady && webViewRef.current) {        
        SkiMapUtils.sendAllSettingsToWebView(webViewRef, {
          mapType: newSettings.mapType,
          showLifts: newSettings.showLifts,
          showSlopes: newSettings.showSlopes,
          showBusStops: newSettings.showBusStops,
          showParkingLots: newSettings.showParkingLots,
          showAlerts: newSettings.showAlerts
        });

        if ((newSettings.showBusStops !== undefined || newSettings.showParkingLots !== undefined) && lastMapBounds) {
          loadLocationDataForBounds(lastMapBounds, true); 
        }
      }
    };

    SettingsEventManager.addListener(handleSettingsChange);

    return () => {
      SettingsEventManager.removeListener(handleSettingsChange);
    };
  }, [isMapReady, lastMapBounds]);

  // Smart location data loading with cache
  const loadLocationDataForBounds = async (
    bounds: {
      north: number;
      south: number;
      east: number;
      west: number;
    },
    forceRefresh = false
  ) => {
    try {
      // Check if change is significant enough
      if (!forceRefresh && !isSignificantBoundsChange(bounds, lastMapBounds)) {
        return;
      }

      // Clean expired cache entries periodically
      cleanExpiredCache();

      // Try to find cached data first
      if (!forceRefresh) {
        const cachedData = findCachedData(bounds);
        if (cachedData) {
          setCurrentLocationData(cachedData);
          setLastMapBounds(bounds);
          
          if (webViewRef.current && isMapReady) {
            sendLocationDataToWebView(cachedData);
          }
          return;
        }
      }

      setIsLoadingLocationData(true);

      const data = await userAddedlocationsCacheManager.getLocationDataInBounds(
        bounds.north,  // maxLat
        bounds.south,  // minLat
        bounds.east,   // maxLng
        bounds.west    // minLng
      );

      // Cache the new data
      const cacheKey = generateBoundsKey(bounds);
      const newCache = new Map(locationDataCache);
      newCache.set(cacheKey, {
        data,
        timestamp: Date.now(),
        bounds
      });
      setLocationDataCache(newCache);

      setCurrentLocationData(data);
      setLastMapBounds(bounds);

      // Send data to WebView
      if (webViewRef.current && isMapReady) {
        sendLocationDataToWebView(data);
      }

    } catch (error) {
      console.error('❌ Error loading location data:', error);
    } finally {
      setIsLoadingLocationData(false);
    }
  };

  // Handler for MAP_BOUNDS_CHANGED with debouncing
  const [boundsChangeTimeout, setBoundsChangeTimeout] = useState<ReturnType<typeof setTimeout> | null>(null);
  
  const handleMapBoundsChange = (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => {    
    // Clear previous timeout
    if (boundsChangeTimeout) {
      clearTimeout(boundsChangeTimeout);
    }
    
    // Debounce the bounds change handling
    const timeout = setTimeout(() => {
      loadLocationDataForBounds(bounds);
    }, 500); // 500ms debounce
    
    setBoundsChangeTimeout(timeout);
  };

  // Clear timeout on unmount
  useEffect(() => {
    return () => {
      if (boundsChangeTimeout) {
        clearTimeout(boundsChangeTimeout);
      }
    };
  }, [boundsChangeTimeout]);

  const sendLocationDataToWebView = (data: {
    alerts: AlertType[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }) => {
    if (!webViewRef.current) return;

    // Send every list with different types
    const alertsMessage = {
      type: 'USER_ALERTS_UPDATE',
      data: data.alerts.map(alert => ({
        id: alert.id,
        lat: alert.lat,
        lng: alert.lng,
        description: alert.description,
        user_id: alert.user_id,
        created_at: alert.created_at
      }))
    };

    const parkingMessage = {
      type: 'USER_PARKING_UPDATE', 
      data: data.parkingLots.map(lot => ({
        id: lot.id,
        lat: lot.lat,
        lng: lot.lng,
        name: lot.name,
        user_id: lot.user_id,
        created_at: lot.created_at
      }))
    };

    const busStopsMessage = {
      type: 'USER_BUS_STOPS_UPDATE',
      data: data.busStops.map(stop => ({
        id: stop.id,
        lat: stop.lat,
        lng: stop.lng,
        name: stop.name,
        user_id: stop.user_id,
        created_at: stop.created_at
      }))
    };

    webViewRef.current.postMessage(JSON.stringify(alertsMessage));
    webViewRef.current.postMessage(JSON.stringify(parkingMessage));
    webViewRef.current.postMessage(JSON.stringify(busStopsMessage));
  };

  // Get cache statistics
  const getCacheStats = () => {
    const now = Date.now();
    let validEntries = 0;
    let expiredEntries = 0;
    
    for (const [key, entry] of locationDataCache.entries()) {
      if ((now - entry.timestamp) < CACHE_EXPIRY_MS) {
        validEntries++;
      } else {
        expiredEntries++;
      }
    }
    
    return { validEntries, expiredEntries, total: locationDataCache.size };
  };

  const [savedMapPosition, setSavedMapPosition] = useState<{
    center: [number, number];
    zoom: number;
  } | null>(null);
  
  const [settingsChanged, setSettingsChanged] = useState(false);

  const handleBackPress = () => {
    setShowBackButton(false);
    
    try {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.push('/');
      }
    } catch (error) {
      console.error('❌ Navigation error:', error);
      router.push('/');
    }
  };

  const handleWebViewError = (syntheticEvent: any) => {
    const { nativeEvent } = syntheticEvent;
    console.error('❌ WebView error:', nativeEvent);
    Alert.alert('WebView Error', 'Failed to load map: ' + nativeEvent.description);
  };

  const handleLocationButtonPress = () => {    
    if (!userLocation) {
      Alert.alert(
        'Location not available',
        'Please wait while we get your location...',
        [{ text: 'OK' }]
      );
      return;
    }

    SkiMapUtils.goToUserLocation(webViewRef);
  };

  const handleAddLocationButtonPress = () => {
    router.push('/(tabs)/add-location');
  };

  const handleSettingsButtonPress = () => {    
    if (webViewRef.current && isMapReady) {
      webViewRef.current.injectJavaScript(`
        if (window.map) {
          const center = window.map.getCenter();
          const zoom = window.map.getZoom();
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'save_map_position',
            center: [center.lng, center.lat],
            zoom: zoom
          }));
        }
        true;
      `);
    }
    
    setTimeout(() => {
      router.push('/settings');
    }, 100);
  };

  const handleGroupsButtonPress = () => {
    router.push('/groups');
  };

  useEffect(() => {
    if (userData?.id && isTracking && getLastKnownLocation) {
      const tryGetLocation = () => {
        const lastKnown = getLastKnownLocation();
        if (lastKnown) {
          const location = {
            lat: lastKnown.latitude,
            lng: lastKnown.longitude
          };
          setUserLocation(location);
          return true;
        }
        return false;
      };

      if (!tryGetLocation()) {
        const timeout = setTimeout(tryGetLocation, 2000);
        return () => clearTimeout(timeout);
      }
    }
  }, [userData?.id, isTracking, getLastKnownLocation]);

  useEffect(() => {
    if (userData?.id && groupLocations.length > 0 && !userLocation) {
      const currentUserLocation = groupLocations.find(loc => loc.out_user_id === userData.id);
      if (currentUserLocation) {
        const location = {
          lat: currentUserLocation.latitude,
          lng: currentUserLocation.longitude
        };
        setUserLocation(location);
      }
    }
  }, [userData?.id, groupLocations, userLocation]);

  useEffect(() => {
    const getFallbackLocation = async () => {
      if (!userLocation && userData?.id) {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') {
            console.log('Permission denied for fallback location');
            return;
          }

          const lastKnown = await Location.getLastKnownPositionAsync();
          if (lastKnown?.coords) {
            const location = {
              lat: lastKnown.coords.latitude,
              lng: lastKnown.coords.longitude
            };
            setUserLocation(location);
            return;
          }

          const currentPos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          
          if (currentPos?.coords) {
            const location = {
              lat: currentPos.coords.latitude,
              lng: currentPos.coords.longitude
            };
            setUserLocation(location);
          }
        } catch (error) {
          console.error('❌ Fallback location failed:', error);
        }
      }
    };

    const timeout = setTimeout(getFallbackLocation, 3000);
    return () => clearTimeout(timeout);
  }, [userData?.id, userLocation]);

  // Send user location to WebView when ready
  useEffect(() => {
    if (isMapReady && userLocation && webViewRef.current) {
      SkiMapUtils.sendLocationToWebView(webViewRef, userLocation);
    }
  }, [isMapReady, userLocation]);

  // Send group locations to WebView
  useEffect(() => {
    if (isMapReady && webViewRef.current) {
      SkiMapUtils.sendGroupLocationsToWebView(webViewRef, groupLocations);
    }
  }, [isMapReady, groupLocations]);

  // Send user preferences to WebView
  useEffect(() => {
    if (isMapReady && userData && webViewRef.current) {
      SkiMapUtils.sendUserPreferencesToWebView(webViewRef, {
        showLifts: userData.showLifts,
        showSlopes: userData.showSlopes,
        showBusStops: userData.showBusStops,
        showParkingLots: userData.showParkingLots,
        showAlerts: userData.showAlerts
      });
    }
  }, [isMapReady, userData]);

  useEffect(() => {
    if (isMapReady && (currentLocationData.alerts.length > 0 || currentLocationData.parkingLots.length > 0 || currentLocationData.busStops.length > 0)) {
      sendLocationDataToWebView(currentLocationData);
    }
  }, [isMapReady, currentLocationData]);

  // useFocusEffect for returning to previous position
  useFocusEffect(
    React.useCallback(() => {      
      if (isMapReady && webViewRef.current) {
        const timeoutId = setTimeout(() => {
          if (settingsChanged) {            
            if (userLocation) {
              SkiMapUtils.goToUserLocation(webViewRef);
            } else if (savedMapPosition) {
              webViewRef.current?.injectJavaScript(`
                if (window.map) {
                    window.map.flyTo({
                      center: [${savedMapPosition.center[0]}, ${savedMapPosition.center[1]}],
                      zoom: ${savedMapPosition.zoom},
                      duration: 1000
                    });
                  }
                  true;
                `);
            }
            
            setSettingsChanged(false);
          } else if (savedMapPosition) {
            webViewRef.current?.injectJavaScript(`
              if (window.map) {
                window.map.flyTo({
                  center: [${savedMapPosition.center[0]}, ${savedMapPosition.center[1]}],
                  zoom: ${savedMapPosition.zoom},
                  duration: 1000
                });
              }
              true;
            `);
          }
          
          setSavedMapPosition(null);
        }, 500);
        
        return () => clearTimeout(timeoutId);
      }
    }, [savedMapPosition, settingsChanged, isMapReady, userLocation])
  );

  // Initialize user data on component mount
  useEffect(() => {
    const initializeData = async () => {
      setIsLoadingUser(true);
      const user = await SkiMapUtils.fetchUserData();
      setUserData(user);
      setIsLoadingUser(false);
    };

    initializeData();
    setShowBackButton(!!isFromResort);
  }, [isFromResort]);

  // Event handler with optimized bounds handling
  const handleWebViewMessage = (event: any) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);

      if (message.type === 'REQUEST_SKI_RESORTS') {
        handleSkiResortsRequest(message.bounds);
        return;
      }

      
      // Handle map bounds change za dynamic loading
      if (message.type === 'MAP_BOUNDS_CHANGED') {
        handleMapBoundsChange(message.bounds);
        return;
      }

      if (message.type === 'save_map_position') {
        setSavedMapPosition({
          center: message.center,
          zoom: message.zoom
        });
        return;
      }

      if (message.type === 'request_location') {
        if (userLocation && webViewRef.current) {
          SkiMapUtils.sendLocationToWebView(webViewRef, userLocation);
        } else {
          console.log('User location not available in React Native either');
        }
        return;
      }

      if (message.type === 'request_group_locations_refresh') {
        if (webViewRef.current && groupLocations.length > 0) {
          setTimeout(() => {
            SkiMapUtils.sendGroupLocationsToWebView(webViewRef, groupLocations);
          }, 500);
        }
        if (webViewRef.current && userLocation) {
          setTimeout(() => {
            SkiMapUtils.sendLocationToWebView(webViewRef, userLocation);
          }, 500);
        }
        return;
      }

      // Handle existing messages
      SkiMapUtils.handleWebViewMessage(
        event,
        setIsMapReady,
        webViewRef,
        userLocation,
        handleBackPress
      );
    } catch (error) {
      console.error('❌ Error handling WebView message:', error);
      SkiMapUtils.handleWebViewMessage(
        event,
        setIsMapReady,
        webViewRef,
        userLocation,
        handleBackPress
      );
    }
  };

  const handleSkiResortsRequest = async (bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }) => {
    try {      
      const { resortCacheService } = await import('@/services/SkiResortCacheService');
      const allResorts = await resortCacheService.getResorts();
      
      const resortsInBounds = allResorts.filter(resort => {
        const lat = resort.coordinates.latitude;
        const lng = resort.coordinates.longitude;
        return lat >= bounds.south && lat <= bounds.north && 
              lng >= bounds.west && lng <= bounds.east;
      });
            
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          if (window.updateSkiResortsFromCache) {
            window.updateSkiResortsFromCache(${JSON.stringify(resortsInBounds)});
          }
          true;
        `);
      }
      
    } catch (error) {
      console.error('❌ Error fetching ski resorts from cache:', error);
    }
  };

  // Generate HTML for WebView
  const modifiedHtml = SkiMapHtml.generateMapHtml(showBackButton, resortCoordinates, {
      mapType: userData?.mapType ?? 0,
      showLifts: userData?.showLifts ?? true,
      showSlopes: userData?.showSlopes ?? true,
      showBusStops: userData?.showBusStops ?? true,
      showParkingLots: userData?.showParkingLots ?? true,
      showAlerts: userData?.showAlerts ?? true,
    },
    MAPBOX_TOKEN
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: modifiedHtml }}
          onMessage={handleWebViewMessage}
          onError={handleWebViewError}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          scalesPageToFit={true}
          bounces={false}
          scrollEnabled={false}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
        />

        <TouchableOpacity 
          style={styles.settingsButton} 
          onPress={handleSettingsButtonPress}
          activeOpacity={0.7}
        >
          <Ionicons name="options" size={24} color="#687076" />
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.addLocationButton} 
          onPress={handleAddLocationButtonPress}
          activeOpacity={0.7}
        >
          <Ionicons name="add-outline" size={24} color="#687076" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.groupsButton} 
          onPress={handleGroupsButtonPress}
          activeOpacity={0.7}
        >
          <Ionicons name="people" size={24} color="#687076" />
          {groupLocations.length > 0 && (
            <View style={styles.groupsBadge}>
              <Text style={styles.groupsBadgeText}>{groupLocations.length}</Text>
            </View>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.locationButton} 
          onPress={handleLocationButtonPress}
          activeOpacity={0.7}
        >
          <Ionicons name="locate" size={24} color="#687076" />
        </TouchableOpacity>

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  addLocationButton: {
    position: 'absolute',
    bottom: 270,
    right: 20,
    width: 50,
    height: 50,
    backgroundColor: 'white',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    borderWidth: 2,
    borderColor: '#f0f0f0',
    zIndex: 1000,
  },
  settingsButton: {
    position: 'absolute',
    bottom: 210,
    right: 20,
    width: 50,
    height: 50,
    backgroundColor: 'white',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    borderWidth: 2,
    borderColor: '#f0f0f0',
    zIndex: 1000,
  },
  groupsButton: {
    position: 'absolute',
    bottom: 150,
    right: 20,
    width: 50,
    height: 50,
    backgroundColor: 'white',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    borderWidth: 2,
    borderColor: '#f0f0f0',
    zIndex: 1000,
  },
  groupsBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#ff6b35',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupsBadgeText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  locationButton: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    width: 50,
    height: 50,
    backgroundColor: 'white',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    borderWidth: 2,
    borderColor: '#f0f0f0',
    zIndex: 1000,
  },
  loadingIndicator: {
    position: 'absolute',
    top: 50,
    left: 20,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  loadingText: {
    color: 'white',
    fontSize: 12,
  },
  debugInfo: {
    position: 'absolute',
    top: 80,
    left: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  debugText: {
    color: 'white',
    fontSize: 10,
    fontFamily: 'monospace',
  },
});

export default SkiMapWebView;