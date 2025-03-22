import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Switch,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar
} from "react-native";
import { supabase } from "../utils/supabase/client";
import { MaterialIcons } from "@expo/vector-icons";
import SegmentedControl from "@react-native-segmented-control/segmented-control";

interface Settings {
  id?: string;
  userId: string;
  mapType: number;
  showBusStops: boolean;
  showLifts: boolean;
  showParkingLots: boolean;
  showSlopes: boolean;
  showAlerts: boolean;
}

class SettingsEventManager {
  private static listeners: Array<(settings: Settings) => void> = [];

  static addListener(callback: (settings: Settings) => void) {
    this.listeners.push(callback);
  }

  static removeListener(callback: (settings: Settings) => void) {
    this.listeners = this.listeners.filter(listener => listener !== callback);
  }

  static notifySettingsChanged(settings: Settings) {
    this.listeners.forEach(listener => listener(settings));
  }
}

export { SettingsEventManager };

const Settings: React.FC = () => {
  const [settings, setSettings] = useState<Settings>({
    userId: '',
    mapType: 0,
    showBusStops: true,
    showLifts: true,
    showParkingLots: true,
    showSlopes: true,
    showAlerts: true
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        console.error('User not authenticated:', authError);
        return;
      }

      const { data: userSettings, error: settingsError } = await supabase
        .from('additional_user_data')
        .select('*')
        .eq('user_id', user.id)
        .single();

        var settingsMapped = {
          id: userSettings.id,
          userId: userSettings.user_id,
          mapType: userSettings.map_type,
          showBusStops: userSettings.show_bus_stops,
          showLifts: userSettings.show_lifts,
          showParkingLots: userSettings.show_parking_lots,
          showSlopes: userSettings.show_slopes,
          showAlerts: userSettings.show_alerts
        };



      if (settingsError) {
        if (settingsError.code === 'PGRST116') {
          console.warn('No user settings found. User settings should exist.');
          Alert.alert(
            "Settings Not Found", 
            "Your settings couldn't be found. Please contact support."
          );
        } else {
          console.error('Error fetching settings:', settingsError);
          throw settingsError;
        }
      } else {
        setSettings(settingsMapped);
        SettingsEventManager.notifySettingsChanged(settingsMapped);
      }
    } catch (error: any) {
      console.error("Error fetching settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const updateSettings = async (newSettings: Partial<Settings>) => {
    if (!settings.userId) {
      console.error('Cannot update settings: userId is missing');
      return;
    }

    setIsSaving(true);

    try {
      const updatedSettings = { 
        ...settings, 
        ...newSettings
      };

      var settingsMapped = {
        user_id: updatedSettings.userId,
        map_type: updatedSettings.mapType,
        show_bus_stops: updatedSettings.showBusStops,
        show_parking_lots: updatedSettings.showParkingLots,
        show_lifts: updatedSettings.showLifts,
        show_slopes: updatedSettings.showSlopes,
        show_alerts: updatedSettings.showAlerts
      }

      const { data, error } = await supabase
        .from('additional_user_data')
        .update(settingsMapped)
        .eq('user_id', settings.userId)
        .select()
        .single();

      if (error) {
        console.error('Error updating settings:', error);
        throw error;
      }

      setSettings(updatedSettings);
      
      SettingsEventManager.notifySettingsChanged(updatedSettings);
      
    } catch (error: any) {
      console.error("Error updating settings:", error);
      Alert.alert("Error", "Failed to update settings. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const resetToDefaults = async () => {
    const defaultSettings = {
      mapType: 0,
      showBusStops: true,
      showLifts: true,
      showParkingLots: true,
      showSlopes: true,
      showAlerts: true
    };

    await updateSettings(defaultSettings);
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4285F4" />
        <Text style={styles.loadingText}>Loading settings...</Text>
      </View>
    );
  }

  if (!settings.userId) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={48} color="#F44336" />
        <Text style={styles.errorTitle}>Settings Not Available</Text>
        <Text style={styles.errorText}>
          Unable to load your settings. Please try logging out and back in.
        </Text>
        <TouchableOpacity 
          style={styles.retryButton}
          onPress={fetchSettings}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      {/* Modern Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
        {isSaving && (
          <View style={styles.savingIndicator}>
            <ActivityIndicator size="small" color="#4285F4" />
            <Text style={styles.savingText}>Saving...</Text>
          </View>
        )}
      </View>

      <ScrollView 
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.contentContainer}>
          {/* Map Settings Card */}
          <View style={styles.settingsCard}>
            <View style={styles.cardHeader}>
              <MaterialIcons name="map" size={24} color="#4285F4" />
              <Text style={styles.cardTitle}>Map Settings</Text>
            </View>
            
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Map Type</Text>
              <Text style={styles.settingDescription}>Choose your preferred map style</Text>
              <View style={styles.segmentedContainer}>
                <SegmentedControl
                  values={["Standard", "Satellite", "Hybrid"]}
                  selectedIndex={settings.mapType}
                  onChange={(event: { nativeEvent: { selectedSegmentIndex: number; }; }) => {
                    updateSettings({
                      mapType: event.nativeEvent.selectedSegmentIndex
                    });
                  }}
                  style={styles.segmentedControl}
                />
              </View>
            </View>
          </View>

          {/* Display Options Card */}
          <View style={styles.settingsCard}>
            <View style={styles.cardHeader}>
              <MaterialIcons name="visibility" size={24} color="#4285F4" />
              <Text style={styles.cardTitle}>Display Options</Text>
            </View>
            <Text style={styles.cardSubtitle}>Control what appears on your map</Text>

            <View style={styles.switchItem}>
              <View style={styles.switchLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#4CAF50' }]}>
                  <MaterialIcons name="terrain" size={20} color="#fff" />
                </View>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Ski Slopes</Text>
                  <Text style={styles.switchDescription}>Display ski slope paths</Text>
                </View>
              </View>
              <Switch
                value={settings.showSlopes}
                onValueChange={(value) => updateSettings({ showSlopes: value })}
                trackColor={{ false: "#E0E0E0", true: "#4285F4" }}
                thumbColor={settings.showSlopes ? "#fff" : "#f4f3f4"}
                ios_backgroundColor="#E0E0E0"
              />
            </View>

            <View style={styles.switchItem}>
              <View style={styles.switchLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#9C27B0' }]}>
                  <MaterialIcons name="elevator" size={20} color="#fff" />
                </View>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Ski Lifts</Text>
                  <Text style={styles.switchDescription}>Display ski lift locations</Text>
                </View>
              </View>
              <Switch
                value={settings.showLifts}
                onValueChange={(value) => updateSettings({ showLifts: value })}
                trackColor={{ false: "#E0E0E0", true: "#4285F4" }}
                thumbColor={settings.showLifts ? "#fff" : "#f4f3f4"}
                ios_backgroundColor="#E0E0E0"
              />
            </View>

            <View style={styles.switchItem}>
              <View style={styles.switchLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#607D8B' }]}>
                  <MaterialIcons name="local-parking" size={20} color="#fff" />
                </View>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Parking Areas</Text>
                  <Text style={styles.switchDescription}>Show parking lot locations</Text>
                </View>
              </View>
              <Switch
                value={settings.showParkingLots}
                onValueChange={(value) =>
                  updateSettings({ showParkingLots: value })
                }
                trackColor={{ false: "#E0E0E0", true: "#4285F4" }}
                thumbColor={settings.showParkingLots ? "#fff" : "#f4f3f4"}
                ios_backgroundColor="#E0E0E0"
              />
            </View>

            <View style={styles.switchItem}>
              <View style={styles.switchLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#FF9800' }]}>
                  <MaterialIcons name="directions-bus" size={20} color="#fff" />
                </View>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Bus Stops</Text>
                  <Text style={styles.switchDescription}>Show nearby bus stops</Text>
                </View>
              </View>
              <Switch
                value={settings.showBusStops}
                onValueChange={(value) =>
                  updateSettings({ showBusStops: value })
                }
                trackColor={{ false: "#E0E0E0", true: "#4285F4" }}
                thumbColor={settings.showBusStops ? "#fff" : "#f4f3f4"}
                ios_backgroundColor="#E0E0E0"
              />
            </View>

            <View style={styles.switchItem}>
              <View style={styles.switchLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#F44336' }]}>
                  <MaterialIcons name="warning" size={20} color="#fff" />
                </View>
                <View style={styles.switchTextContainer}>
                  <Text style={styles.switchLabel}>Alerts</Text>
                  <Text style={styles.switchDescription}>Show alerts</Text>
                </View>
              </View>
              <Switch
                value={settings.showAlerts}
                onValueChange={(value) =>
                  updateSettings({ showAlerts: value })
                }
                trackColor={{ false: "#E0E0E0", true: "#4285F4" }}
                thumbColor={settings.showAlerts ? "#fff" : "#f4f3f4"}
                ios_backgroundColor="#E0E0E0"
              />
            </View>
          </View>

          {/* Reset Settings Card */}
          <View style={styles.resetCard}>
            <TouchableOpacity
              style={styles.resetButton}
              onPress={() => {
                Alert.alert(
                  "Reset Settings",
                  "Are you sure you want to reset all settings to default values?",
                  [
                    {
                      text: "Cancel",
                      style: "cancel"
                    },
                    {
                      text: "Reset",
                      style: "destructive",
                      onPress: resetToDefaults
                    }
                  ]
                );
              }}
            >
              <View style={styles.resetButtonContent}>
                <View style={[styles.iconContainer, { backgroundColor: '#F44336' }]}>
                  <MaterialIcons name="restore" size={20} color="#fff" />
                </View>
                <View style={styles.resetTextContainer}>
                  <Text style={styles.resetButtonText}>Reset to Defaults</Text>
                  <Text style={styles.resetButtonSubtext}>Restore original settings</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#F44336" />
            </TouchableOpacity>
          </View>

          {/* Bottom spacing for tab navigation */}
          <View style={{ height: 100 }} />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa"
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8f9fa"
  },
  loadingText: {
    marginTop: 10,
    color: "#666",
    fontSize: 16
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8f9fa",
    padding: 20
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginTop: 16,
    marginBottom: 8
  },
  errorText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 24
  },
  retryButton: {
    backgroundColor: "#4285F4",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8
  },
  retryButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500"
  },
  header: {
    backgroundColor: "#fff",
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0"
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333"
  },
  savingIndicator: {
    flexDirection: "row",
    alignItems: "center"
  },
  savingText: {
    color: "#4285F4",
    marginLeft: 8,
    fontSize: 14
  },
  scrollContainer: {
    flex: 1
  },
  contentContainer: {
    padding: 20
  },
  settingsCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3
  },
  resetCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: 'rgba(244, 67, 54, 0.1)'
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginLeft: 12
  },
  cardSubtitle: {
    fontSize: 14,
    color: "#666",
    marginBottom: 20,
    marginLeft: 36
  },
  settingItem: {
    marginTop: 16
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 4
  },
  settingDescription: {
    fontSize: 14,
    color: "#666",
    marginBottom: 16
  },
  segmentedContainer: {
    alignItems: "flex-start"
  },
  segmentedControl: {
    width: 280,
    height: 40
  },
  switchItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0"
  },
  switchLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16
  },
  switchTextContainer: {
    flex: 1
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: "500",
    color: "#333",
    marginBottom: 2
  },
  switchDescription: {
    fontSize: 13,
    color: "#666"
  },
  resetButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  resetButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1
  },
  resetTextContainer: {
    flex: 1
  },
  resetButtonText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#F44336",
    marginBottom: 2
  },
  resetButtonSubtext: {
    fontSize: 13,
    color: "#999"
  }
});

export default Settings;