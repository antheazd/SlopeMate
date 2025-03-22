import React, { useState, useRef, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, TextInput, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';
import * as Location from 'expo-location';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { supabase } from '@/utils/supabase/client';

const saveToSupabase = async (table: 'alerts' | 'bus_stops' | 'parking_lots', data: any) => {
  try {
    
    const { error: insertError } = await supabase
      .from(table)
      .insert({
        user_id: data.user_id,
        ...(table === 'alerts' ? { description: data.description } : { name: data.name }),
        lat: data.lat,
        lng: data.lng,
        false_info: data.false_info,
        created_at: data.created_at
      });
    
    if (insertError) {
      console.error(`Error saving to ${table}:`, insertError);
      return { success: false, error: insertError };
    }
    
    return { success: true };
  } catch (error) {
    console.error(`Error saving to ${table}:`, error);
    return { success: false, error };
  }
};

const AddLocation: React.FC = () => {
  const colorScheme = useColorScheme() ?? 'light';
  const webViewRef = useRef<WebView>(null);
  const [selectedOption, setSelectedOption] = useState<'alerts' | 'bus_stops' | 'parking_lots' | null>(null);
  const [step, setStep] = useState<number>(1);
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [markerCoordinate, setMarkerCoordinate] = useState<{ latitude: number; longitude: number } | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    getCurrentLocation();
  }, []);

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location permission is required to show your current position.');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      setCurrentLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  const generateMapHtml = () => {
  const center = currentLocation || { latitude: 45.8150, longitude: 15.9819 }; // Default to Zagreb
  
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8" />
    <title>Add Location Map</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <style>
      html, body, #map { height: 100%; margin: 0; padding: 0; }
      .leaflet-div-icon {
        background: transparent !important;
        border: none !important;
      }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
      // Initialize map
      const map = L.map('map').setView([${center.latitude}, ${center.longitude}], 14);

      // Add OpenStreetMap tiles
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(map);

      let marker = null;

      // Function to create custom marker element
      function createMarkerElement(color, size) {
        const el = document.createElement('div');
        el.style.width = size + 'px';
        el.style.height = size + 'px';
        el.style.backgroundColor = color;
        el.style.borderRadius = '50%';
        el.style.border = '3px solid white';
        el.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)';
        el.style.cursor = 'pointer';
        return el;
      }

      // Add user location marker if available
      ${currentLocation ? `
      const userMarkerEl = createMarkerElement('#2563eb', 16);
      const userIcon = L.divIcon({
        html: userMarkerEl.outerHTML,
        className: '',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      
      L.marker([${currentLocation.latitude}, ${currentLocation.longitude}], { icon: userIcon })
        .addTo(map)
        .bindPopup('Your Location');
      ` : ''}

      // Handle map clicks
      map.on('click', function(e) {
        const lat = e.latlng.lat;
        const lng = e.latlng.lng;
        
        // Remove existing marker
        if (marker) {
          map.removeLayer(marker);
        }
        
        // Create custom red marker
        const markerEl = createMarkerElement('#ff4444', 20);
        const customIcon = L.divIcon({
          html: markerEl.outerHTML,
          className: '',
          iconSize: [20, 20],
          iconAnchor: [10, 10]
        });
        
        // Add new marker
        marker = L.marker([lat, lng], { icon: customIcon })
          .addTo(map)
          .bindPopup('Selected Location');
        
        // Send coordinates to React Native
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'marker_set',
          latitude: lat,
          longitude: lng
        }));
      });

      // Clear marker function
      window.clearMarker = function() {
        if (marker) {
          map.removeLayer(marker);
          marker = null;
        }
      };

      // Ensure map renders properly
      setTimeout(() => {
        map.invalidateSize();
      }, 100);
    </script>
  </body>
  </html>`;
  };

  const handleSave = async () => {
    if (!markerCoordinate || !selectedOption) return;

    const data = selectedOption === 'alerts'
      ? { 
          description, 
          lat: markerCoordinate.latitude, 
          lng: markerCoordinate.longitude,
          false_info: 0,
          created_at: new Date().toISOString()
        }
      : { 
          name, 
          lat: markerCoordinate.latitude, 
          lng: markerCoordinate.longitude,
          false_info: 0,
          created_at: new Date().toISOString()
        };

    const result = await saveToSupabase(selectedOption, data);
    
    if (result.success) {
      Alert.alert('Success', 'Location saved successfully!');
      resetForm();
    } else {
      Alert.alert('Error', 'Failed to save location. Please try again.');
    }
  };

  const resetForm = () => {
    setSelectedOption(null);
    setStep(1);
    setName('');
    setDescription('');
    setMarkerCoordinate(null);
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript('window.clearMarker(); true;');
    }
  };

  const getOptionConfig = (option: string) => {
    switch (option) {
      case 'parking_lots':
        return { title: 'Add Parking', icon: 'car.fill', color: Colors[colorScheme].tint };
      case 'bus_stops':
        return { title: 'Add Bus Stop', icon: 'bus.fill', color: '#34D399' };
      case 'alerts':
        return { title: 'Add Alert', icon: 'exclamationmark.triangle.fill', color: '#F59E0B' };
      default:
        return { title: '', icon: 'questionmark', color: '#666' };
    }
  };

  const renderModalContent = () => {
    if (step === 1) {
      const isAlert = selectedOption === 'alerts';
      const fieldValue = isAlert ? description : name;
      const placeholder = isAlert ? 'Enter alert description...' : 'Enter name...';
      const title = isAlert ? 'Alert Description' : 'Location Name';

      return (
        <ThemedView style={styles.modalContent}>
          <ThemedText type="subtitle" style={styles.modalTitle}>
            {title}
          </ThemedText>
          <TextInput
            style={[
              styles.input,
              { 
                borderColor: Colors[colorScheme].text + '30',
                backgroundColor: Colors[colorScheme].background,
                color: Colors[colorScheme].text
              }
            ]}
            value={fieldValue}
            onChangeText={text => isAlert ? setDescription(text) : setName(text)}
            placeholder={placeholder}
            placeholderTextColor={Colors[colorScheme].text + '60'}
            multiline={isAlert}
            numberOfLines={isAlert ? 3 : 1}
          />
          <TouchableOpacity
            style={[
              styles.actionButton,
              { backgroundColor: Colors[colorScheme].tint },
              !fieldValue && styles.disabledButton
            ]}
            onPress={() => setStep(2)}
            disabled={!fieldValue.trim()}
          >
            <ThemedText style={styles.buttonText}>Next</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      );
    } else if (step === 2) {
      return (
        <View style={styles.mapModalContent}>
          <ThemedView style={styles.mapHeader}>
            <ThemedText type="defaultSemiBold">
              Tap on the map to place a marker
            </ThemedText>
          </ThemedView>
          
          <View style={styles.mapContainer}>
            <WebView
              ref={webViewRef}
              source={{ html: generateMapHtml() }}
              style={styles.map}
              onMessage={(event) => {
                const data = JSON.parse(event.nativeEvent.data);
                if (data.type === 'marker_set') {
                  setMarkerCoordinate({ latitude: data.latitude, longitude: data.longitude });
                }
              }}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              startInLoadingState={true}
            />
          </View>

          <ThemedView style={styles.mapActions}>
            <TouchableOpacity
              style={[
                styles.actionButton,
                { backgroundColor: '#10B981' },
                !markerCoordinate && styles.disabledButton
              ]}
              onPress={handleSave}
              disabled={!markerCoordinate}
            >
              <ThemedText style={styles.buttonText}>Save Location</ThemedText>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: '#EF4444' }]}
              onPress={() => {
                setStep(1);
                setMarkerCoordinate(null);
                if (webViewRef.current) {
                  webViewRef.current.injectJavaScript('window.clearMarker(); true;');
                }
              }}
            >
              <ThemedText style={styles.buttonText}>Back</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </View>
      );
    }
    return null;
  };

  return (
    <SafeAreaView style={styles.container}>
      <ThemedView style={styles.content}>
        <ThemedText type="title" style={styles.title}>
          Add Location Data
        </ThemedText>
        
        <View style={styles.buttonGrid}>
          {(['parking_lots', 'bus_stops', 'alerts'] as const).map((option) => {
            const config = getOptionConfig(option);
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionButton,
                  { 
                    backgroundColor: Colors[colorScheme].background,
                    borderColor: Colors[colorScheme].text + '20',
                    shadowColor: Colors[colorScheme].text
                  }
                ]}
                onPress={() => setSelectedOption(option)}
                activeOpacity={0.7}
              >
                <IconSymbol
                  name={config.icon as any}
                  size={32}
                  color={config.color}
                />
                <ThemedText type="defaultSemiBold" style={styles.optionText}>
                  {config.title}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>
      </ThemedView>

      <Modal
        visible={!!selectedOption}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={resetForm}
      >
        <SafeAreaView style={styles.modalContainer}>
          {renderModalContent()}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  title: {
    textAlign: 'center',
    marginBottom: 32,
  },
  buttonGrid: {
    gap: 16,
  },
  optionButton: {
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    gap: 12,
  },
  optionText: {
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
  },
  modalContent: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 24,
  },
  modalTitle: {
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  mapModalContent: {
    flex: 1,
  },
  mapHeader: {
    padding: 16,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  mapContainer: {
    flex: 1,
    margin: 16,
    borderRadius: 12,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  map: {
    flex: 1,
  },
  mapActions: {
    padding: 16,
    gap: 12,
  },
  actionButton: {
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 16,
  },
});

export default AddLocation;