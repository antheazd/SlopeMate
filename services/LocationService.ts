import { useEffect, useRef, useCallback, useState } from 'react';
import * as Location from 'expo-location';
import { AppState, AppStateStatus } from 'react-native';
import { supabase } from '@/utils/supabase/client';

interface LocationServiceProps {
  user: any;
  isEnabled?: boolean;
  updateInterval?: number; // 5000ms (5 sec)
  distanceThreshold?: number; // 10 meters
  maxUpdateDelay?: number; // 300000ms (5 min)
  groupPollingInterval?: number; // 5000ms (5 sec) for group locations
}

interface StoredLocation {
  latitude: number;
  longitude: number;
  location_time: number;
}

interface GroupUserLocation {
  out_user_id: string;
  firstName?: string;
  lastName?: string;
  profilePhotoUrl?: string;
  latitude: number;
  longitude: number;
  location_time: string;
  is_active: boolean;
  lastSeen?: 'active' | 'inactive' | 'stale'; // active(<6min), inactive(6-10min), stale(>10min)
}

export const useLocationService = ({ 
  user, 
  isEnabled = true, 
  updateInterval = 5000,        // 5 sec
  distanceThreshold = 10,       // 10 m
  maxUpdateDelay = 300000,      // 5 m
  groupPollingInterval = 5000   // 5 sec for group
}: LocationServiceProps) => {
  
  const locationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const groupPollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const lastLocationRef = useRef<StoredLocation | null>(null);
  const lastUpdateTimeRef = useRef<number>(0);
  const lastForceUpdateTimeRef = useRef<number>(0);

  const [groupLocations, setGroupLocations] = useState<GroupUserLocation[]>([]);

  // Calculate distance between two points using Haversine formula
  const calculateDistance = useCallback((lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI/180;
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon2-lon1) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // Distance in meters
  }, []);

  const updateLocationInDatabase = useCallback(async (coords: Location.LocationObjectCoords, forceUpdate: boolean = false) => {
    if (!user?.id) {
      return false;
    }

    const now = Date.now();
    const currentLocation: StoredLocation = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      location_time: now
    };

    // Check if enough time has passed since last update
    if (!forceUpdate && now - lastUpdateTimeRef.current < updateInterval) {
      return false;
    }

    let shouldUpdate = forceUpdate;
    let updateReason = '';

    if (!shouldUpdate) {
      // Check if user has moved enough distance
      if (lastLocationRef.current) {
        const distance = calculateDistance(
          lastLocationRef.current.latitude,
          lastLocationRef.current.longitude,
          coords.latitude,
          coords.longitude
        );

        if (distance >= distanceThreshold) {
          shouldUpdate = true;
          updateReason = `moved ${distance.toFixed(1)}m`;
        } else {
          // Check if 5 minutes passed since last update (force update)
          const timeSinceLastUpdate = now - lastForceUpdateTimeRef.current;
          if (timeSinceLastUpdate >= maxUpdateDelay) {
            shouldUpdate = true;
            updateReason = `5min force update (${(timeSinceLastUpdate/1000/60).toFixed(1)}min since last)`;
          } else {
            return false;
          }
        }
      } else {
        shouldUpdate = true;
        updateReason = 'first location';
      }
    } else {
      updateReason = 'forced update';
    }

    if (!shouldUpdate) {
      return false;
    }

    try {
      const locationData = {
        user_id: user.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        location_time: new Date().toISOString(),
        is_active: true,
      };

      // Use upsert to either insert new record or update existing one
      const { error } = await supabase
        .from('user_locations')
        .upsert(locationData, {
          onConflict: 'user_id',
        });

      if (error) {
        console.error('❌ Error updating location:', error);
        return false;
      } else {
        // Update our stored location and timestamps
        lastLocationRef.current = currentLocation;
        lastUpdateTimeRef.current = now;
        lastForceUpdateTimeRef.current = now;
        return true;
      }
    } catch (error) {
      console.error('❌ Failed to update location:', error);
      return false;
    }
  }, [user?.id, updateInterval, distanceThreshold, maxUpdateDelay, calculateDistance]);

  const setUserInactive = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { error } = await supabase
        .from('user_locations')
        .update({ is_active: false })
        .eq('user_id', user.id);

      if (error) {
        console.error('❌ Error setting user inactive:', error);
      }
    } catch (error) {
      console.error('❌ Failed to set user inactive:', error);
    }
  }, [user?.id]);

  const getCurrentLocation = useCallback(async (): Promise<Location.LocationObject | null> => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return location;
    } catch (error) {
      console.error('❌ Error getting current location:', error);
      return null;
    }
  }, []);

  const classifyUserActivity = useCallback((locationTime: string): 'active' | 'inactive' => {
    const now = new Date().getTime();
    const lastSeen = new Date(locationTime).getTime();
    const minutesSinceLastSeen = (now - lastSeen) / (1000 * 60);

    if (minutesSinceLastSeen <= 6) {
      return 'active'; // Active if last seen within 6 minutes
    }
    return 'inactive'; // Inactive if last seen 6–10 minutes or more
  }, []);

  const userNotDormant = useCallback((locationTime: string): boolean => {
    const now = new Date().getTime();
    const lastSeen = new Date(locationTime).getTime();
    const minutesSinceLastSeen = (now - lastSeen) / (1000 * 60);

    if (minutesSinceLastSeen < 10) {
      return true;
    }
    return false; // Inactive if last seen 6–10 minutes or more
  }, []);

  const getGroupUserLocations = useCallback(async (): Promise<GroupUserLocation[]> => {
    if (!user?.id) {
      return [];
    }

    try {
      const { data, error } = await supabase.rpc('get_group_user_locations', {
        input_user_id: user.id
      });

      if (error) {
        console.error('❌ Error fetching group user locations:', error);
        return [];
      }

      // Filter out current user and classify activity
      const processedLocations: GroupUserLocation[] = (data || [])
        .filter((location: any) => location.out_user_id !== user.id && location.is_active == true && userNotDormant(location.location_time))
        .map((location: any) => ({
          ...location,
          lastSeen: classifyUserActivity(location.location_time)
        }));
      
      return processedLocations;
    } catch (err) {
      console.error('❌ Failed to fetch group user locations:', err);
      return [];
    }
  }, [user?.id, classifyUserActivity]);

  // Start group location polling
  const startGroupLocationPolling = useCallback(async () => {
    if (!user?.id) {
      return;
    }

    // Clear any existing polling
    if (groupPollingRef.current) {
      clearInterval(groupPollingRef.current);
    }

    // Fetch immediately
    const locations = await getGroupUserLocations();
    setGroupLocations(locations);

    // Set up polling interval
    groupPollingRef.current = setInterval(async () => {
      try {
        const locations = await getGroupUserLocations();
        setGroupLocations(locations);
      } catch (error) {
        console.error('❌ Error in group polling interval:', error);
      }
    }, groupPollingInterval);

  }, [user?.id, groupPollingInterval, getGroupUserLocations]);

  const stopGroupLocationPolling = useCallback(() => {
    if (groupPollingRef.current) {
      clearInterval(groupPollingRef.current);
      groupPollingRef.current = null;
    }
    
    setGroupLocations([]);
  }, []);

  const startLocationTracking = useCallback(async () => {
    if (!isEnabled || !user?.id) {
      return;
    }

    try {
      // Request permissions
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        return;
      }

      // Clear any existing interval
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
      }

      // Update location immediately
      const initialLocation = await getCurrentLocation();
      if (initialLocation) {
        await updateLocationInDatabase(initialLocation.coords, true); // Force first update
      }

      // Set up interval to check and update location every 5 seconds
      locationIntervalRef.current = setInterval(async () => {
        try {
          const location = await getCurrentLocation();
          if (location) {
            await updateLocationInDatabase(location.coords);
          }
        } catch (error) {
          console.error('❌ Error in location update interval:', error);
        }
      }, updateInterval);

      // Start group polling
      await startGroupLocationPolling();

    } catch (error) {
      console.error('❌ Error starting location tracking:', error);
    }
  }, [isEnabled, user?.id, updateInterval, updateLocationInDatabase, getCurrentLocation, startGroupLocationPolling]);

  const stopLocationTracking = useCallback(() => {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }
    
    // Stop group polling
    stopGroupLocationPolling();
    
    // Set user as inactive
    setUserInactive();
    
    // Clear stored location
    lastLocationRef.current = null;
    lastUpdateTimeRef.current = 0;
    lastForceUpdateTimeRef.current = 0;
  }, [setUserInactive, stopGroupLocationPolling]);

  const forceLocationUpdate = useCallback(async (): Promise<boolean> => {
    if (!user?.id) return false;
    
    const location = await getCurrentLocation();
    if (location) {
      return await updateLocationInDatabase(location.coords, true);
    }
    return false;
  }, [user?.id, getCurrentLocation, updateLocationInDatabase]);

  const getLastKnownLocation = useCallback((): StoredLocation | null => {
    return lastLocationRef.current;
  }, []);

  const handleAppStateChange = useCallback((nextAppState: AppStateStatus) => {    
    if (appStateRef.current.match(/inactive|background/) && nextAppState === 'active') {
      // App came to foreground
      startLocationTracking();
    } else if (appStateRef.current === 'active' && nextAppState.match(/inactive|background/)) {
      // App went to background
      stopLocationTracking();
    }
    
    appStateRef.current = nextAppState;
  }, [startLocationTracking, stopLocationTracking]);

  useEffect(() => {
    if (!isEnabled || !user?.id) {
      return;
    }

    // Start tracking when component mounts and user is available
    startLocationTracking();

    // Listen to app state changes
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    // Cleanup on unmount
    return () => {
      stopLocationTracking();
      appStateSubscription?.remove();
    };
  }, [user?.id, isEnabled, startLocationTracking, stopLocationTracking, handleAppStateChange]);

  // Cleanup intervals on unmount
  useEffect(() => {
    return () => {
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
      }
      if (groupPollingRef.current) {
        clearInterval(groupPollingRef.current);
      }
    };
  }, []);

  return {
    startLocationTracking,
    stopLocationTracking,
    forceLocationUpdate,
    getLastKnownLocation,
    getGroupUserLocations,
    groupLocations, 
    isTracking: !!locationIntervalRef.current,
    isGroupPolling: !!groupPollingRef.current,
    startGroupLocationPolling,
    stopGroupLocationPolling,
  };
};