import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Image,
  SafeAreaView,
  RefreshControl,
  Alert,
  Modal,
  ScrollView
} from "react-native";
import DropDownPicker from "react-native-dropdown-picker";
import * as Location from "expo-location";
import { router } from 'expo-router';
import { supabase } from "../utils/supabase/client";
import { resortImageService } from "@/services/ResortImageService";
import { resortCacheService } from "@/services/SkiResortCacheService";

const RESORTS_PER_PAGE = 10;

interface Resort {
  id: string;
  name: string;
  country: string;
  countryId: number;
  region?: string;
  continent: string;
  continentId: number;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  difficulty: {
    novice: number;
    beginner: number;
    intermediate: number;
    advanced: number;
    expert: number;
  };
  lifts?: {
    total: number;
    gondolas: number;
  };
  slopeNumbers?: {
    total: number;
  };
  baseElevation?: number;
  peakElevation?: number;
  liftTypes: string[];
  amenities?: {
    snowpark?: boolean;
    nightSkiing?: boolean;
    sledding?: boolean;
  };
  rating?: number;
  photoUrl?: string;
  status?: string;
  dataSource?: string;
  distance?: number;
}

interface Country {
  id: number;
  name: string;
  continent_id: number;
}

interface Continent {
  id: number;
  name: string;
}

function Resorts() {
  const [allResorts, setAllResorts] = useState<Resort[]>([]);
  const [displayedResorts, setDisplayedResorts] = useState<Resort[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [continents, setContinents] = useState<Continent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [loadStatus, setLoadStatus] = useState<string>('Initializing...');
  const [initialized, setInitialized] = useState(false);

  const [resortImages, setResortImages] = useState<Map<string, string>>(new Map());
  const [loadingImages, setLoadingImages] = useState(false);

  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [searchText, setSearchText] = useState("");
  const [selectedCountryId, setSelectedCountryId] = useState<number | string>("");
  const [selectedContinentId, setSelectedContinentId] = useState<number | string>("");
  const [selectedSlopeLevels, setSelectedSlopeLevels] = useState<string[]>([]);
  const [selectedLiftTypes, setSelectedLiftTypes] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"distance" | "rating" | "name">("distance");

  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [tempFilters, setTempFilters] = useState({
    countryId: "" as number | string,
    continentId: "" as number | string,
    slopeLevels: [] as string[],
    liftTypes: [] as string[]
  });

  const [countryOpen, setCountryOpen] = useState(false);
  const [continentOpen, setContinentOpen] = useState(false);
  const [slopeLevelsOpen, setSlopeLevelsOpen] = useState(false);
  const [liftTypesOpen, setLiftTypesOpen] = useState(false);

  const [debouncedSearchText, setDebouncedSearchText] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchText(searchText);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const initializeComponent = async () => {
      try {
        await initializeApp();
      } catch (error) {
        console.error('Component initialization failed:', error);
      }
    };
    
    initializeComponent();
  }, []);

  useEffect(() => {
    if (initialized && allResorts.length > 0) {
      applyFiltersAndPagination();
    }
  }, [selectedCountryId, selectedContinentId, debouncedSearchText, selectedSlopeLevels, selectedLiftTypes, sortBy, userLocation, allResorts, initialized]);

  const loadResortImages = async (resortsToLoad: Resort[]) => {
    if (resortsToLoad.length === 0) return;
    
    setLoadingImages(true);
    
    try {
      const imageMap = await resortImageService.getResortImages(resortsToLoad);
      
      setResortImages(prevImages => {
        const newImages = new Map(prevImages);
        imageMap.forEach((url: string, id: string) => {
          newImages.set(id, url);
        });
        return newImages;
      });
      
    } catch (error) {
      console.error('Error loading resort images:', error);
    } finally {
      setLoadingImages(false);
    }
  };

  const initializeApp = async () => {
    try {
      setLoading(true);
      setLoadStatus('Initializing...');
      
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        setLoadStatus('Please log in to view resorts');
        Alert.alert("Login Required", "You need to log in to view ski resorts.", [
          { text: "OK", onPress: () => router.push('/login') }
        ]);
        setLoading(false);
        return;
      }
      
      setLoadStatus('Loading data...');
      
      const [resortsData, countriesData, continentsData] = await Promise.all([
        resortCacheService.getResorts(),
        resortCacheService.getCountries(),
        resortCacheService.getContinents()
      ]);
      
      setAllResorts(resortsData);
      setCountries(countriesData);
      setContinents(continentsData);
            
      getUserLocation();
      
      setInitialized(true);
      setLoadStatus(`Ready - ${resortsData.length} resorts loaded`);
      
    } catch (error) {
      console.error('❌ App initialization error:', error);
      setLoadStatus('Initialization failed');
      Alert.alert("Error", "Failed to initialize app. Please try again.");
    } finally {
      setLoading(false);
    }
  };



  // Custom distance calculation function
  const calculateDistance = (userLoc: {latitude: number, longitude: number}, resortLoc: {latitude: number, longitude: number}) => {
    // Convert degrees to radians
    const toRad = (degree: number) => degree * (Math.PI / 180);
    
    const lat1 = toRad(userLoc.latitude);
    const lat2 = toRad(resortLoc.latitude);
    const deltaLat = toRad(resortLoc.latitude - userLoc.latitude);
    const deltaLng = toRad(resortLoc.longitude - userLoc.longitude);

    // Haversine formula for more accurate distance calculation
    const a = Math.sin(deltaLat/2) * Math.sin(deltaLat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(deltaLng/2) * Math.sin(deltaLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    
    // Earth's radius in kilometers
    const earthRadius = 6371;
    return earthRadius * c;
  };

  const filteredAndSortedResorts = useMemo(() => {
    // Return empty array if not initialized or no resorts
    if (!initialized || allResorts.length === 0) {
      return [];
    }

    let filtered = [...allResorts];

    // Search filter
    if (debouncedSearchText && debouncedSearchText.trim()) {
      const search = debouncedSearchText.toLowerCase();
      filtered = filtered.filter(resort =>
        resort.name.toLowerCase().includes(search) ||
        resort.country.toLowerCase().includes(search) ||
        resort.continent.toLowerCase().includes(search) ||
        (resort.region && resort.region.toLowerCase().includes(search))
      );
    }

    // Country filter
    if (selectedCountryId && selectedCountryId !== "") {
      filtered = filtered.filter(resort => resort.countryId === Number(selectedCountryId));
    }

    // Continent filter
    if (selectedContinentId && selectedContinentId !== "") {
      filtered = filtered.filter(resort => resort.continentId === Number(selectedContinentId));
    }

    // Slope level filter
    if (selectedSlopeLevels.length > 0) {
      filtered = filtered.filter(resort => {
        return selectedSlopeLevels.some(level => {
          switch (level) {
            case 'novice':
              return resort.difficulty.novice > 0;
            case 'beginner':
              return resort.difficulty.beginner > 0;
            case 'intermediate':
              return resort.difficulty.intermediate > 0;
            case 'advanced':
              return resort.difficulty.advanced > 0;
            case 'expert':
              return resort.difficulty.expert > 0;
            default:
              return false;
          }
        });
      });
    }

    // Lift types filter
    if (selectedLiftTypes.length > 0) {
      filtered = filtered.filter(resort =>
        selectedLiftTypes.some(type => resort.liftTypes.includes(type))
      );
    }

    // Add distance if we have location
    if (userLocation) {
      filtered = filtered.map(resort => {
        // Skip resorts with invalid coordinates
        if (!resort.coordinates.latitude || !resort.coordinates.longitude) {
          return { ...resort, distance: undefined };
        }
        
        const distance = calculateDistance(userLocation, resort.coordinates);
        
        return {
          ...resort,
          distance: distance
        };
      });
    }

    // Sort
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "distance":
          // Handle cases where distance might be undefined
          const distanceA = a.distance || Number.MAX_SAFE_INTEGER;
          const distanceB = b.distance || Number.MAX_SAFE_INTEGER;
          return distanceA - distanceB;
        case "rating":
          return (b.rating || 0) - (a.rating || 0);
        case "name":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return filtered;
  }, [allResorts, selectedCountryId, selectedContinentId, debouncedSearchText, selectedSlopeLevels, selectedLiftTypes, sortBy, userLocation, initialized]);

  const applyFiltersAndPagination = async () => {
    setCurrentPage(0);
    const paginatedResults = filteredAndSortedResorts.slice(0, RESORTS_PER_PAGE);
    setDisplayedResorts(paginatedResults);
    
    await loadResortImages(paginatedResults);
  };

  const applyFilters = () => {
    setSelectedCountryId(tempFilters.countryId);
    setSelectedContinentId(tempFilters.continentId);
    setSelectedSlopeLevels(tempFilters.slopeLevels);
    setSelectedLiftTypes(tempFilters.liftTypes);
    setFilterModalVisible(false);
  };

  const clearFilters = () => {
    setTempFilters({
      countryId: "",
      continentId: "",
      slopeLevels: [],
      liftTypes: []
    });
    setSelectedCountryId("");
    setSelectedContinentId("");
    setSelectedSlopeLevels([]);
    setSelectedLiftTypes([]);
    setFilterModalVisible(false);
  };

  const getUserLocation = async () => {
    try {
      setLoadStatus('Getting your location...');
      
      const { status } = await Location.requestForegroundPermissionsAsync();
      
      if (status !== "granted") {
        Alert.alert(
          "Location Permission", 
          "Location access is needed to show distances to ski resorts.",
          [{ text: "OK" }]
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      
      const userLoc = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude
      };
      
      setUserLocation(userLoc);
      
    } catch (error) {
      console.error("❌ Error getting location:", error);
      Alert.alert(
        "Location Error", 
        "Could not get your location. Distance sorting will not be available.",
        [{ text: "OK" }]
      );
    }
  };

  const loadMoreResorts = useCallback(async () => {
    const nextPage = currentPage + 1;
    const startIndex = nextPage * RESORTS_PER_PAGE;
    const endIndex = startIndex + RESORTS_PER_PAGE;
    
    const newResorts = filteredAndSortedResorts.slice(startIndex, endIndex);
    
    if (newResorts.length > 0) {
      setDisplayedResorts(prev => [...prev, ...newResorts]);
      setCurrentPage(nextPage);
      
      await loadResortImages(newResorts);
    }
  }, [filteredAndSortedResorts, currentPage]);

  const onRefresh = async () => {
    setRefreshing(true);
    setLoadStatus('Refreshing data...');
    
    try {      
      const refreshedData = await resortCacheService.forceRefresh();
      
      setAllResorts(refreshedData.resorts);
      setCountries(refreshedData.countries);
      setContinents(refreshedData.continents);
      
      setLoadStatus('Data refreshed successfully');
      
    } catch (error) {
      console.error('❌ Force refresh error:', error);
      setLoadStatus('Refresh failed');
      
      const isOnline = await resortCacheService.isOnline();
      const errorMessage = isOnline ? 
        "Failed to refresh data. Please try again." :
        "No internet connection. Showing cached data.";
      
      Alert.alert("Refresh Error", errorMessage);
    } finally {
      setRefreshing(false);
    }
  };

  const handleResortPress = (resort: Resort) => {
    try {
      
      const transformedResort = {
        id: resort.id,
        name: resort.name,
        country: resort.country,
        continent: resort.continent,
        coordinates: resort.coordinates,
        difficulty: {
          novice: resort.difficulty.novice,
          beginner: resort.difficulty.beginner,
          intermediate: resort.difficulty.intermediate,
          advanced: resort.difficulty.advanced,
          expert: resort.difficulty.expert
        },
        liftTypes: resort.liftTypes,
        imageUrl: resortImages.get(resort.id) ||  require('../assets/images/ski-resort.jpg'),
        rating: resort.rating || 3.5,
        distance: resort.distance
      };
      
      // Navigate to ResortDetails screen
      router.push({
        pathname: '/resort-details',
        params: {
          resort: JSON.stringify(transformedResort)
        }
      });
      
    } catch (error) {
      console.error('Error navigating to resort details:', error);
      Alert.alert('Error', 'Failed to open resort details. Please try again.');
    }
  };

  const activeFiltersCount = [
    selectedCountryId && selectedCountryId !== "",
    selectedContinentId && selectedContinentId !== "",
    selectedSlopeLevels.length > 0,
    selectedLiftTypes.length > 0
  ].filter(Boolean).length;

  const renderResortCard = ({ item }: { item: Resort }) => {
    const imageUrl = resortImages.get(item.id) || require('../assets/images/ski-resort.jpg');
    
    return (
      <TouchableOpacity 
        style={styles.resortCard}
        onPress={() => handleResortPress(item)}
      >
        <View style={styles.imageContainer}>
          <Image 
            source={{ uri: imageUrl }} 
            style={styles.resortImage}
            onError={(error) => {
              setResortImages(prev => {
                const newImages = new Map(prev);
                newImages.set(item.id, require('../assets/images/ski-resort.jpg'));
                return newImages;
              });
            }}
          />
          {loadingImages && (
            <View style={styles.imageLoadingOverlay}>
              <ActivityIndicator size="small" color="#4285F4" />
            </View>
          )}
        </View>
        <View style={styles.resortInfo}>
          <Text style={styles.resortName}>{item.name}</Text>
          <Text style={styles.resortLocation}>
            {item.country}, {item.continent}
          </Text>
          {item.distance !== undefined && (
            <Text style={styles.resortDistance}>
              {item.distance.toFixed(1)} km away
            </Text>
          )}
          
          {item.lifts && item.lifts.total > 0 && (
            <View style={styles.dataContainer}>
              <Text style={styles.dataText}>
                🚡 {item.lifts.total} lifts
                {item.lifts.gondolas > 0 && ` (${item.lifts.gondolas} gondolas)`}
              </Text>
            </View>
          )}
          
          {item.slopeNumbers && item.slopeNumbers.total > 0 && (
            <View style={styles.dataContainer}>
              <Text style={styles.dataText}>
                ⛷️ {item.slopeNumbers.total} slopes
              </Text>
            </View>
          )}
          
          {/* Visual difficulty bar with actual slope counts */}
          {(item.difficulty.novice > 0 || item.difficulty.beginner > 0 || item.difficulty.intermediate > 0 || item.difficulty.advanced > 0 || item.difficulty.expert > 0) && (
            <View style={styles.difficultyBarSection}>
              <Text style={styles.difficultyBarLabel}>Slope distribution:</Text>
              <View style={styles.difficultyBarContainer}>
                {/* Novice slopes */}
                {item.difficulty.novice > 0 && (
                  <View 
                    style={[
                      styles.difficultyBarSegment, 
                      styles.noviceSlopeBar,
                      { flex: item.difficulty.novice }
                    ]} 
                  />
                )}
                {/* Beginner slopes */}
                {item.difficulty.beginner > 0 && (
                  <View 
                    style={[
                      styles.difficultyBarSegment, 
                      styles.beginnerSlopeBar,
                      { flex: item.difficulty.beginner }
                    ]} 
                  />
                )}
                {/* Intermediate slopes */}
                {item.difficulty.intermediate > 0 && (
                  <View 
                    style={[
                      styles.difficultyBarSegment, 
                      styles.intermediateSlopeBar,
                      { flex: item.difficulty.intermediate }
                    ]} 
                  />
                )}
                {/* Advanced slopes */}
                {item.difficulty.advanced > 0 && (
                  <View 
                    style={[
                      styles.difficultyBarSegment, 
                      styles.advancedSlopeBar,
                      { flex: item.difficulty.advanced }
                    ]} 
                  />
                )}
                {/* Expert slopes */}
                {item.difficulty.expert > 0 && (
                  <View 
                    style={[
                      styles.difficultyBarSegment, 
                      styles.expertSlopeBar,
                      { flex: item.difficulty.expert }
                    ]} 
                  />
                )}
              </View>
              {/* Legend below the bar */}
              <View style={styles.difficultyLegend}>
                {item.difficulty.novice > 0 && (
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, styles.noviceSlopeBar]} />
                    <Text style={styles.legendText}>Novice ({item.difficulty.novice})</Text>
                  </View>
                )}
                {item.difficulty.beginner > 0 && (
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, styles.beginnerSlopeBar]} />
                    <Text style={styles.legendText}>Beginner ({item.difficulty.beginner})</Text>
                  </View>
                )}
                {item.difficulty.intermediate > 0 && (
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, styles.intermediateSlopeBar]} />
                    <Text style={styles.legendText}>Intermediate ({item.difficulty.intermediate})</Text>
                  </View>
                )}
                {item.difficulty.advanced > 0 && (
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, styles.advancedSlopeBar]} />
                    <Text style={styles.legendText}>Advanced ({item.difficulty.advanced})</Text>
                  </View>
                )}
                {item.difficulty.expert > 0 && (
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColor, styles.expertSlopeBar]} />
                    <Text style={styles.legendText}>Expert ({item.difficulty.expert})</Text>
                  </View>
                )}
              </View>
            </View>
          )}
          
          {item.liftTypes.length > 0 && (
            <View style={styles.liftTypesContainer}>
              <Text style={styles.liftTypesLabel}>Lifts: </Text>
              <Text style={styles.liftTypesText}>
                {item.liftTypes.join(', ')}
              </Text>
            </View>
          )}
          
          <View style={styles.ratingContainer}>
            <Text style={styles.ratingText}>★ {(item.rating || 0).toFixed(1)}</Text>
            <Text style={styles.dataSourceText}>Source: {item.dataSource}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const hasMoreData = displayedResorts.length < filteredAndSortedResorts.length;

  const renderFooter = () => {
    if (!hasMoreData) {
      return (
        <View style={styles.footerContainer}>
          <Text style={styles.resultsInfo}>
            Showing all {displayedResorts.length} resorts
          </Text>
          <Text style={styles.loadStatus}>{loadStatus}</Text>
        </View>
      );
    }

    return (
      <View style={styles.footerContainer}>
        <TouchableOpacity
          style={styles.loadMoreButton}
          onPress={loadMoreResorts}
        >
          <Text style={styles.loadMoreText}>Load More</Text>
        </TouchableOpacity>
        <Text style={styles.resultsInfo}>
          Showing {displayedResorts.length} of {filteredAndSortedResorts.length} resorts
        </Text>
        <Text style={styles.loadStatus}>{loadStatus}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Fixed Header with Search and Filter */}
      <View style={styles.fixedHeader}>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search resorts, countries, continents..."
            value={searchText}
            onChangeText={setSearchText}
          />
          <TouchableOpacity 
            style={[styles.filterButton, activeFiltersCount > 0 && styles.filterButtonActive]}
            onPress={() => setFilterModalVisible(true)}
          >
            <Text style={[styles.filterButtonText, activeFiltersCount > 0 && styles.filterButtonTextActive]}>
              Filter {activeFiltersCount > 0 && `(${activeFiltersCount})`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Sort buttons */}
        <View style={styles.sortContainer}>
          <Text style={styles.sortLabel}>Sort by:</Text>
          <TouchableOpacity
            style={[styles.sortButton, sortBy === "distance" && styles.sortButtonActive]}
            onPress={() => {
              if (userLocation) {
                setSortBy("distance");
              } else {
                Alert.alert(
                  "Location Required", 
                  "Enable location access to sort by distance to ski resorts.",
                  [
                    { text: "Cancel" },
                    { text: "Enable", onPress: getUserLocation }
                  ]
                );
              }
            }}
          >
            <Text style={[styles.sortButtonText, sortBy === "distance" && styles.sortButtonTextActive]}>
              Distance {!userLocation && '(Enable location)'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sortButton, sortBy === "rating" && styles.sortButtonActive]}
            onPress={() => setSortBy("rating")}
          >
            <Text style={[styles.sortButtonText, sortBy === "rating" && styles.sortButtonTextActive]}>
              Rating
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sortButton, sortBy === "name" && styles.sortButtonActive]}
            onPress={() => setSortBy("name")}
          >
            <Text style={[styles.sortButtonText, sortBy === "name" && styles.sortButtonTextActive]}>
              Name
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Resort List */}
      <FlatList
        data={displayedResorts}
        renderItem={renderResortCard}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.resortsList}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={renderFooter}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#4285F4" />
              <Text style={styles.loadingText}>Loading ski resorts...</Text>
              <Text style={styles.loadStatus}>{loadStatus}</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {initialized ? 'No ski resorts found' : 'Initializing...'}
              </Text>
              <Text style={styles.emptySubtext}>
                {initialized ? 'Try adjusting your filters or search terms' : 'Please wait while we load the data'}
              </Text>
            </View>
          )
        }
      />

      {/* Filter Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={filterModalVisible}
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter Resorts</Text>
              <TouchableOpacity 
                style={styles.modalCloseButton}
                onPress={() => setFilterModalVisible(false)}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.modalContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {/* Continent Filter */}
              <Text style={styles.filterLabel}>Continent</Text>
              <DropDownPicker
                open={continentOpen}
                setOpen={setContinentOpen}
                value={tempFilters.continentId}
                setValue={(callback) => {
                  const value = callback(tempFilters.continentId);
                  setTempFilters(prev => ({ ...prev, continentId: value }));
                }}
                items={[
                  { label: "All Continents", value: "" },
                  ...continents.map(continent => ({
                    label: continent.name,
                    value: continent.id
                  }))
                ]}
                style={styles.dropdown}
                placeholder="Select Continent"
                zIndex={3000}
                listMode="SCROLLVIEW"
                scrollViewProps={{
                  nestedScrollEnabled: true,
                }}
              />

              {/* Country Filter */}
              <Text style={styles.filterLabel}>Country</Text>
              <DropDownPicker
                open={countryOpen}
                setOpen={setCountryOpen}
                value={tempFilters.countryId}
                setValue={(callback) => {
                  const value = callback(tempFilters.countryId);
                  setTempFilters(prev => ({ ...prev, countryId: value }));
                }}
                items={[
                  { label: "All Countries", value: "" },
                  ...countries
                    .filter(country => !tempFilters.continentId || tempFilters.continentId === "" || country.continent_id === Number(tempFilters.continentId))
                    .map(country => ({
                      label: country.name,
                      value: country.id
                    }))
                ]}
                style={styles.dropdown}
                placeholder="Select Country"
                zIndex={2000}
                listMode="SCROLLVIEW"
                scrollViewProps={{
                  nestedScrollEnabled: true,
                }}
              />

              {/* Slope Levels Filter */}
              <Text style={styles.filterLabel}>Slope Difficulty Levels</Text>
              <DropDownPicker
                open={slopeLevelsOpen}
                setOpen={setSlopeLevelsOpen}
                value={tempFilters.slopeLevels}
                setValue={(callback) => {
                  const value = callback(tempFilters.slopeLevels);
                  setTempFilters(prev => ({ ...prev, slopeLevels: value }));
                }}
                items={[
                  { 
                    label: "⚪ Novice Slopes", 
                    value: "novice",
                    labelStyle: { color: "#E0E0E0", fontWeight: "bold" }
                  },
                  { 
                    label: "🟢 Beginner Slopes", 
                    value: "beginner",
                    labelStyle: { color: "#4CAF50", fontWeight: "bold" }
                  },
                  { 
                    label: "🔵 Intermediate Slopes", 
                    value: "intermediate",
                    labelStyle: { color: "#2196F3", fontWeight: "bold" }
                  },
                  { 
                    label: "🔴 Advanced Slopes", 
                    value: "advanced",
                    labelStyle: { color: "#F44336", fontWeight: "bold" }
                  }/*,
                  { 
                    label: "⚫ Expert Slopes", 
                    value: "expert",
                    labelStyle: { color: "#424242", fontWeight: "bold" }
                  }*/
                ]}
                multiple={true}
                style={styles.dropdown}
                placeholder="Select Slope Levels"
                zIndex={1000}
                listMode="SCROLLVIEW"
                scrollViewProps={{
                  nestedScrollEnabled: true,
                }}
              />

              {/* Lift Types Filter */}
              <Text style={styles.filterLabel}>Lift Types</Text>
              <DropDownPicker
                open={liftTypesOpen}
                setOpen={setLiftTypesOpen}
                value={tempFilters.liftTypes}
                setValue={(callback) => {
                  const value = callback(tempFilters.liftTypes);
                  setTempFilters(prev => ({ ...prev, liftTypes: value }));
                }}
                items={[
                  { label: "Chairlift", value: "chairlift" },
                  { label: "Gondola", value: "gondola" },
                  { label: "Cable Car", value: "cable_car" },
                  { label: "Drag Lift", value: "drag_lift" },
                  { label: "T-Bar", value: "tbar" },
                  { label: "Magic Carpet", value: "magic_carpet" }
                ]}
                multiple={true}
                style={styles.dropdown}
                placeholder="Select Lift Types"
                zIndex={500}
                listMode="SCROLLVIEW"
                scrollViewProps={{
                  nestedScrollEnabled: true,
                }}
              />
              
              {/* Extra space at bottom */}
              <View style={{ height: 50 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
                <Text style={styles.clearButtonText}>Clear All</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyButton} onPress={applyFilters}>
                <Text style={styles.applyButtonText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5"
  },
  fixedHeader: {
    backgroundColor: "#fff",
    paddingHorizontal: 15,
    paddingTop: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10
  },
  searchInput: {
    flex: 1,
    backgroundColor: "#f9f9f9",
    padding: 10,
    borderRadius: 8,
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#ddd"
  },
  filterButton: {
    backgroundColor: "#f0f0f0",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd"
  },
  filterButtonActive: {
    backgroundColor: "#4285F4",
    borderColor: "#4285F4"
  },
  filterButtonText: {
    color: "#666",
    fontSize: 14,
    fontWeight: "600"
  },
  filterButtonTextActive: {
    color: "#fff"
  },
  sortContainer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap"
  },
  sortLabel: {
    marginRight: 10,
    color: "#666",
    fontSize: 14
  },
  sortButton: {
    padding: 6,
    borderRadius: 5,
    marginHorizontal: 3,
    marginVertical: 2,
    backgroundColor: "#f0f0f0"
  },
  sortButtonActive: {
    backgroundColor: "#4285F4"
  },
  sortButtonText: {
    color: "#666",
    fontSize: 12
  },
  sortButtonTextActive: {
    color: "#fff"
  },
  sortButtonDisabled: {
    backgroundColor: "#e0e0e0",
    opacity: 0.6
  },
  sortButtonTextDisabled: {
    color: "#999"
  },
  resortsList: {
    padding: 15
  },
  resortCard: {
    backgroundColor: "#fff",
    borderRadius: 10,
    marginBottom: 15,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3
  },
  imageContainer: {
    position: "relative"
  },
  resortImage: {
    width: "100%",
    height: 200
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
  resortInfo: {
    padding: 15
  },
  resortName: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 5
  },
  resortLocation: {
    color: "#666",
    marginBottom: 5
  },
  resortDistance: {
    color: "#4285F4",
    marginBottom: 5
  },
  dataContainer: {
    marginVertical: 2
  },
  dataText: {
    fontSize: 12,
    color: "#333",
    marginBottom: 2
  },
  difficultyBarSection: {
    marginTop: 8,
    marginBottom: 8
  },
  difficultyBarLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 6,
    fontWeight: "600"
  },
  difficultyBarContainer: {
    flexDirection: "row",
    height: 12,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#f0f0f0",
    marginBottom: 8
  },
  difficultyBarSegment: {
    height: "100%"
  },
  noviceSlopeBar: {
    backgroundColor: "#4CAF50"
  },
  beginnerSlopeBar: {
    backgroundColor: "#2196F3"
  },
  intermediateSlopeBar: {
    backgroundColor: "#F44336"
  },
  advancedSlopeBar: {
    backgroundColor: "#F44336"
  },
  expertSlopeBar: {
    backgroundColor: "#424242"
  },
  difficultyLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between"
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
    marginBottom: 2
  },
  legendColor: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4
  },
  legendText: {
    fontSize: 10,
    color: "#666"
  },
  liftTypesContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
    marginBottom: 5
  },
  liftTypesLabel: {
    fontSize: 12,
    color: "#666",
    fontWeight: "bold"
  },
  liftTypesText: {
    fontSize: 12,
    color: "#4285F4",
    flex: 1
  },
  ratingContainer: {
    alignItems: "flex-end"
  },
  ratingText: {
    fontSize: 14,
    color: "#FF9500",
    fontWeight: "bold"
  },
  dataSourceText: {
    fontSize: 10,
    color: "#999",
    fontStyle: "italic"
  },
  footerContainer: {
    paddingVertical: 20,
    alignItems: 'center'
  },
  loadMoreButton: {
    backgroundColor: "#4285F4",
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 25,
    marginBottom: 10,
    minWidth: 150,
    alignItems: 'center'
  },
  loadMoreText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600"
  },
  resultsInfo: {
    color: "#666",
    fontSize: 14,
    textAlign: 'center'
  },
  loadStatus: {
    color: "#999",
    fontSize: 12,
    textAlign: 'center',
    marginTop: 5,
    fontStyle: 'italic'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 50
  },
  loadingText: {
    marginTop: 10,
    color: "#666"
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 50
  },
  emptyText: {
    fontSize: 18,
    color: "#666",
    marginBottom: 5
  },
  emptySubtext: {
    fontSize: 14,
    color: "#999"
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end'
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    minHeight: '80%',
    position: 'relative',
    zIndex: 1
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee'
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333'
  },
  modalCloseButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalCloseText: {
    fontSize: 16,
    color: '#666'
  },
  modalContent: {
    flex: 1,
    padding: 20
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    marginTop: 15
  },
  dropdown: {
    marginBottom: 15,
    borderColor: '#ddd'
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#eee'
  },
  clearButton: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    padding: 15,
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center'
  },
  clearButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600'
  },
  applyButton: {
    flex: 1,
    backgroundColor: '#4285F4',
    padding: 15,
    borderRadius: 8,
    marginLeft: 10,
    alignItems: 'center'
  },
  applyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600'
  }
});

export default Resorts;