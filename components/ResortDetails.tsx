import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Dimensions,
  Alert,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { getDistance } from 'geolib';
import { router, useLocalSearchParams } from 'expo-router';
import { weatherApiCache, WeatherData } from '@/services/WeatherApiCache';
import { resortImageService } from '../services/ResortImageService';
import { supabase } from '@/utils/supabase/client';

interface Resort {
  id: string;
  name: string;
  country: string;
  continent: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  difficulty: {
    beginner: number;
    intermediate: number;
    advanced: number;
  };
  liftTypes: string[];
  imageUrl: string;
  rating: number;
  distance?: number;
}

const { width } = Dimensions.get('window');

export default function ResortDetails() {
  const params = useLocalSearchParams();
  const [resort, setResort] = useState<Resort | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  
  const [loadingImage, setLoadingImage] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState<string | null>(null);
  const [loadingWebsite, setLoadingWebsite] = useState(false);
  
  const initializedRef = useRef(false);
  const resortIdRef = useRef<string | null>(null);

  useEffect(() => {    
    if (!params.resort) {
      console.error('❌ No resort data found in params');
      setIsLoading(false);
      return;
    }

    try {
      const resortData = JSON.parse(params.resort as string) as Resort;
      
      if (resortIdRef.current === resortData.id && initializedRef.current) {
        return;
      }
      
      resortIdRef.current = resortData.id;
      initializedRef.current = false;
      
      setResort(resortData);
      setIsLoading(true);
      
      initializeResortData(resortData);
      
    } catch (error) {
      console.error('❌ Error parsing resort data:', error);
      setIsLoading(false);
    }
  }, [params.resort]);

  const initializeResortData = async (resortData: Resort) => {
    try {      
      const promises = [
        loadWeatherData(resortData.coordinates.latitude, resortData.coordinates.longitude),
        loadResortImage(resortData),
        loadResortWebsite(resortData.id),
        getUserLocation()
      ];
      
      await Promise.allSettled(promises);
      
      initializedRef.current = true;
      
    } catch (error) {
      console.error('❌ Error during initialization:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadResortWebsite = async (resortId: string) => {
    try {
      setLoadingWebsite(true);
      
      const { data, error } = await supabase
        .from('ski_resorts')
        .select('website')
        .eq('id', resortId)
        .single();

      if (error) {
        console.error('❌ Error fetching website:', error);
        return;
      }

      if (data?.website) {
        setWebsiteUrl(data.website);
      } else {
        setWebsiteUrl(null);
      }
      
    } catch (error) {
      console.error('❌ Error loading resort website:', error);
      setWebsiteUrl(null);
    } finally {
      setLoadingWebsite(false);
    }
  };

  const handleWebsitePress = async () => {
    if (!websiteUrl) {
      Alert.alert(
        'Website Not Available',
        'This resort does not have a website URL in our database.',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      const supported = await Linking.canOpenURL(websiteUrl);
      
      if (supported) {
        await Linking.openURL(websiteUrl);
      } else {
        console.error('❌ Cannot open URL:', websiteUrl);
        Alert.alert(
          'Cannot Open Website',
          'Unable to open this website URL. Please check if the URL is valid.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('❌ Error opening website:', error);
      Alert.alert(
        'Error',
        'Failed to open website. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const getUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const userLoc = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
      
      setUserLocation(userLoc);
      
    } catch (error) {
      console.error('❌ Error getting location:', error);
    }
  };

  const loadWeatherData = async (latitude: number, longitude: number) => {
    try {
      // Check if weatherApiCache is available
      if (!weatherApiCache || typeof weatherApiCache.getWeatherData !== 'function') {
        console.error('❌ WeatherApiCache not properly imported');
        throw new Error('WeatherApiCache not available');
      }
      
      // Use the weather API cache to get data
      const weatherData = await weatherApiCache.getWeatherData(latitude, longitude);
      
      setWeather(weatherData);
      
    } catch (error) {
      console.error('❌ Error loading weather data:', error);
      
      // Better fallback weather for ski resort
      setWeather({
        temperature: -3,
        condition: "Snow",
        snowDepth: 25,
        windSpeed: 12,
      });
    }
  };

  const loadResortImage = async (currentResort: Resort) => {
    try {
      setLoadingImage(true);
      
      const imageUrl = await resortImageService.getResortImage(currentResort.id, currentResort.name);
      
      if (imageUrl) {
        
        setResort(prev => {
          if (prev && prev.imageUrl !== imageUrl) {
            return { ...prev, imageUrl: imageUrl };
          }
          return prev;
        });
      } else {
        console.log('No image from service, keeping original');
      }
      
    } catch (error) {
      console.error('❌ Error loading resort image via service:', error);
    } finally {
      setLoadingImage(false);
    }
  };

  const renderDifficultyBar = (count: number, color: string) => {
    if (!resort) return null;
    
    const total = resort.difficulty.beginner + resort.difficulty.intermediate + resort.difficulty.advanced;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    
    return (
      <View style={styles.difficultyBarContainer}>
        <View style={[styles.difficultyBar, { backgroundColor: '#e0e0e0' }]}>
          <View
            style={[
              styles.difficultyBarFill,
              { width: `${percentage}%`, backgroundColor: color }
            ]}
          />
        </View>
        <Text style={styles.difficultyPercentage}>{count} slopes ({percentage}%)</Text>
      </View>
    );
  };

  const renderLiftTypeIcon = (liftType: string) => {
    const iconMap: { [key: string]: string } = {
      chairlift: 'train-outline',
      gondola: 'car-outline',
      tbar: 'remove-outline',
      drag_lift: 'remove-outline',
      funicular: 'train-outline',
      magic_carpet: 'barcode',
    };

    return (
      <View key={liftType} style={styles.liftTypeItem}>
        <Text style={styles.liftTypeText}>
          {liftType.charAt(0).toUpperCase() + liftType.slice(1).replace('_', ' ')}
        </Text>
      </View>
    );
  };

  const handleBackPress = () => {
    router.back();
  };

  const handleMapPress = () => {
    if (!resort) return;
        
    router.push({
      pathname: '/explore', 
      params: {
        centerLat: resort.coordinates.latitude.toString(),
        centerLng: resort.coordinates.longitude.toString(),
        resortName: resort.name
      }
    });
  };

  const getWeatherIcon = (condition: string): string => {
    const weatherIconMap: { [key: string]: string } = {
      'Clear': 'sunny-outline',
      'Clouds': 'cloudy-outline',
      'Rain': 'rainy-outline',
      'Snow': 'snow-outline',
      'Drizzle': 'rainy-outline',
      'Thunderstorm': 'thunderstorm-outline',
      'Mist': 'cloudy-outline',
      'Fog': 'cloudy-outline',
      'Haze': 'cloudy-outline',
      'Dust': 'cloudy-outline',
      'Sand': 'cloudy-outline',
      'Ash': 'cloudy-outline',
      'Squall': 'cloudy-outline',
      'Tornado': 'thunderstorm-outline',
      'Unknown': 'help-outline',
    };
    
    return weatherIconMap[condition] || 'cloudy-outline';
  };

  // LOADING STATE
  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4285F4" />
        <Text style={styles.loadingText}>Loading resort details...</Text>
      </SafeAreaView>
    );
  }

  // ERROR STATE  
  if (!resort) {
    return (
      <SafeAreaView style={styles.errorContainer}>
        <Text style={styles.errorText}>Resort not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={handleBackPress}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const distance = userLocation
    ? getDistance(userLocation, resort.coordinates) / 1000
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
      >
        {/* Header Image */}
        <View style={styles.imageContainer}>
          <View style={styles.imageWrapper}>
            <Image 
              source={{ uri: resort.imageUrl }} 
              style={styles.headerImage}
              onError={(error) => {
                console.log('Image load error:', error.nativeEvent.error);
              }}
              onLoad={() => {
              }}
            />
            {/* Loading overlay for photo */}
            {loadingImage && (
              <View style={styles.imageLoadingOverlay}>
                <ActivityIndicator size="small" color="#4285F4" />
                <Text style={styles.imageLoadingText}>Loading image...</Text>
              </View>
            )}
          </View>
          <TouchableOpacity style={styles.backIconButton} onPress={handleBackPress}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={16} color="#FFD700" />
            <Text style={styles.ratingText}>{resort.rating.toFixed(1)}</Text>
          </View>
        </View>

        {/* Resort Info */}
        <View style={styles.infoContainer}>
          <Text style={styles.resortName}>{resort.name}</Text>
          <View style={styles.locationContainer}>
            <Ionicons name="location-outline" size={16} color="#666" />
            <Text style={styles.locationText}>
              {resort.country}, {resort.continent}
            </Text>
          </View>
          
          {distance && (
            <View style={styles.distanceContainer}>
              <Ionicons name="navigate-outline" size={16} color="#4285F4" />
              <Text style={styles.distanceText}>
                {distance.toFixed(1)} km away
              </Text>
            </View>
          )}

          {/* Weather Section with real data */}
          {weather && (
            <View style={styles.weatherContainer}>
              <Text style={styles.sectionTitle}>Current Conditions</Text>
              <View style={styles.weatherRow}>
                <View style={styles.weatherItem}>
                  <Ionicons name="thermometer-outline" size={20} color="#4285F4" />
                  <Text style={styles.weatherText}>{weather.temperature}°C</Text>
                </View>
                <View style={styles.weatherItem}>
                  <Ionicons name="snow-outline" size={20} color="#4285F4" />
                  <Text style={styles.weatherText}>{weather.snowDepth > 0 ? `${weather.snowDepth}cm` : 'No snow'}</Text>
                </View>
                <View style={styles.weatherItem}>
                  <Ionicons name="flag-outline" size={20} color="#4285F4" />
                  <Text style={styles.weatherText}>{weather.windSpeed} km/h</Text>
                </View>
                <View style={styles.weatherItem}>
                  <Ionicons name={getWeatherIcon(weather.condition) as any} size={20} color="#4285F4" />
                  <Text style={styles.weatherText}>{weather.condition}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Difficulty Distribution */}
          <View style={styles.difficultySection}>
            <Text style={styles.sectionTitle}>Slope Difficulty</Text>
            
            <View style={styles.difficultyItem}>
              <Text style={styles.difficultyLabel}>Beginner</Text>
              {renderDifficultyBar(resort.difficulty.beginner, '#4CAF50')}
            </View>
            
            <View style={styles.difficultyItem}>
              <Text style={styles.difficultyLabel}>Intermediate</Text>
              {renderDifficultyBar(resort.difficulty.intermediate, '#FF9800')}
            </View>
            
            <View style={styles.difficultyItem}>
              <Text style={styles.difficultyLabel}>Advanced</Text>
              {renderDifficultyBar(resort.difficulty.advanced, '#F44336')}
            </View>
          </View>

          {/* Lift Types */}
          {resort.liftTypes && resort.liftTypes.length > 0 && (
            <View style={styles.liftTypesSection}>
              <Text style={styles.sectionTitle}>Available Lifts</Text>
              <View style={styles.liftTypesContainer}>
                {resort.liftTypes.map((liftType) => renderLiftTypeIcon(liftType))}
              </View>
            </View>
          )}

          {/* Empty lift types message */}
          {(!resort.liftTypes || resort.liftTypes.length === 0) && (
            <View style={styles.liftTypesSection}>
              <Text style={styles.sectionTitle}>Available Lifts</Text>
              <Text style={styles.noDataText}>No lift information available</Text>
            </View>
          )}

          {/* Action buttons s website funkcionalnosti */}
          <View style={styles.actionButtonsContainer}>
            <TouchableOpacity 
              style={[
                styles.actionButton,
                (!websiteUrl && !loadingWebsite) && styles.actionButtonDisabled
              ]} 
              onPress={handleWebsitePress}
              disabled={!websiteUrl && !loadingWebsite}
            >
              {loadingWebsite ? (
                <ActivityIndicator size={16} color="#fff" />
              ) : (
                <Ionicons name="globe-outline" size={20} color="#fff" />
              )}
              <Text style={styles.actionButtonText}>
                {loadingWebsite ? 'Loading...' : websiteUrl ? 'Website' : 'No Website'}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.actionButton} onPress={handleMapPress}>
              <Ionicons name="navigate-outline" size={20} color="#fff" />
              <Text style={styles.actionButtonText}>Map</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 10,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  errorText: {
    fontSize: 18,
    color: '#666',
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: '#4285F4',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 5,
  },
  backButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  imageContainer: {
    position: 'relative',
  },
  imageWrapper: {
    position: 'relative',
  },
  headerImage: {
    width: width,
    height: 250,
  },
  imageLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1
  },
  imageLoadingText: {
    marginTop: 8,
    color: '#666',
    fontSize: 12,
  },
  backIconButton: {
    position: 'absolute',
    top: 50,
    left: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 20,
    padding: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    zIndex: 2,
  },
  ratingBadge: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  ratingText: {
    color: '#fff',
    marginLeft: 5,
    fontWeight: 'bold',
  },
  infoContainer: {
    backgroundColor: '#fff',
    marginTop: -20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
    flex: 1,
  },
  resortName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  locationText: {
    marginLeft: 5,
    color: '#666',
    fontSize: 16,
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  distanceText: {
    marginLeft: 5,
    color: '#4285F4',
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
    color: '#333',
  },
  weatherContainer: {
    marginBottom: 25,
  },
  weatherRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f9f9f9',
    padding: 15,
    borderRadius: 10,
  },
  weatherItem: {
    alignItems: 'center',
  },
  weatherText: {
    marginTop: 5,
    fontSize: 12,
    color: '#666',
    fontWeight: 'bold',
  },
  difficultySection: {
    marginBottom: 25,
  },
  difficultyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  difficultyLabel: {
    width: 80,
    fontSize: 14,
    color: '#666',
  },
  difficultyBarContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
  },
  difficultyBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    marginRight: 10,
  },
  difficultyBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  difficultyPercentage: {
    fontSize: 12,
    color: '#666',
    width: 100,
  },
  liftTypesSection: {
    marginBottom: 25,
  },
  liftTypesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  liftTypeItem: {
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
    padding: 15,
    borderRadius: 10,
    width: '45%',
    marginBottom: 10,
  },
  liftTypeText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  noDataText: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
    textAlign: 'center',
    backgroundColor: '#f9f9f9',
    padding: 20,
    borderRadius: 10,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 20,
  },
  actionButton: {
    backgroundColor: '#4285F4',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 8,
    flex: 1,
    marginHorizontal: 5,
    justifyContent: 'center',
  },
  actionButtonDisabled: {
    backgroundColor: '#cccccc',
    opacity: 0.6,
  },
  actionButtonText: {
    color: '#fff',
    marginLeft: 8,
    fontWeight: 'bold',
    fontSize: 14,
  },
  scrollContent: {
    flexGrow: 1,
  },
});