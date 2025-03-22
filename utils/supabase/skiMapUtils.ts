import { Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { supabase } from '@/utils/supabase/client';
import { UserData, UserLocation, WebViewMessage } from '@/components/dataTypes/SkiMapDataTypes';

export class SkiMapUtils {
  // User Data Service
  static async fetchUserData(): Promise<UserData | null> {
    try {
      
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        return null;
      }

      const { data: additionalData, error: additionalError } = await supabase
        .from('additional_user_data')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (additionalError) {
        console.error('Error fetching additional user data:', additionalError);
        return {
          id: user.id,
          email: user.email || '',
          firstName: '',
          lastName: '',
          profilePhotoUrl: '',
          mapType: 1,
          showLifts: true,
          showSlopes: true,
          showBusStops: true,
          showParkingLots: true,
          showAlerts: true
        };
      } else {
        return {
          id: user.id,
          email: user.email || '',
          firstName: additionalData.firstName,
          lastName: additionalData.lastName,
          profilePhotoUrl: additionalData.profilePhotoUrl,
          mapType: additionalData.mapType,
          showLifts: additionalData.showLifts,
          showSlopes: additionalData.showSlopes,
          showBusStops: additionalData.showBusStops,
          showParkingLots: additionalData.showParkingLots,
          showAlerts: additionalData.showAlerts
        };
      }
    } catch (error) {
      console.error('❌ Error fetching user data:', error);
      return null;
    }
  }

  // WebView Message Handler
  static handleWebViewMessage(
    event: any,
    setIsMapReady: (ready: boolean) => void,
    webViewRef: React.RefObject<WebView | null>,
    userLocation: UserLocation | null,
    onBackPress: () => void
  ) {
    try {
      const data: WebViewMessage = JSON.parse(event.nativeEvent.data);
      
      switch (data.type) {
        case 'map_ready':
          setIsMapReady(true);
          break;
          
        case 'go_to_user_location':
          if (webViewRef.current) {
            webViewRef.current.injectJavaScript('goToUserLocation(); true;');
          }
          break;
          
        case 'request_location':
          // LocationService automatically sends location
          break;
          
        case 'go_back':
          onBackPress();
          break;
          
        case 'map_error':
          console.error('❌ Map error from WebView:', data.error);
          Alert.alert('Map Error', 'Failed to load map: ' + data.error);
          break;
          
        default:
          console.log('Unknown message type:', data.type);
      }
    } catch (error) {
      console.error('❌ Error parsing WebView message:', error);
    }
  }

  static sendLocationToWebView(webViewRef: React.RefObject<WebView | null>, userLocation: UserLocation) {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.setUserLocation) {
          window.setUserLocation(${userLocation.lat}, ${userLocation.lng});
        }
        true;
      `);
    }
  }

  static sendGroupLocationsToWebView(webViewRef: React.RefObject<WebView | null>, groupLocations: any[]) {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.updateGroupUserLocations) {
          window.updateGroupUserLocations(${JSON.stringify(groupLocations)});
        }
        true;
      `);
    }
  }

  static sendUserPreferencesToWebView(
    webViewRef: React.RefObject<WebView | null>,
    preferences: {
      showLifts: boolean;
      showSlopes: boolean;
      showBusStops: boolean;
      showParkingLots: boolean;
      showAlerts: boolean;
    }
  ) {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.updateUserPreferences) {
          window.updateUserPreferences(${JSON.stringify(preferences)});
        }
        true;
      `);
    }
  }

  // Sending changes of MapType in Settings to Map
  static sendMapTypeChangeToWebView(
    webViewRef: React.RefObject<WebView | null>,
    mapType: number
  ) {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.updateMapType) {
          window.updateMapType(${mapType});
        }
        true;
      `);
    }
  }

  // Combined function for sending all settings
  static sendAllSettingsToWebView(
    webViewRef: React.RefObject<WebView | null>,
    settings: {
      mapType: number;
      showLifts: boolean;
      showSlopes: boolean;
      showBusStops: boolean;
      showParkingLots: boolean;
      showAlerts: boolean;
    }
  ) {
    if (webViewRef.current) {
      
      // Send preferences
      this.sendUserPreferencesToWebView(webViewRef, {
        showLifts: settings.showLifts,
        showSlopes: settings.showSlopes,
        showBusStops: settings.showBusStops,
        showParkingLots: settings.showParkingLots,
        showAlerts: settings.showAlerts
      });
      
      // Send map type
      this.sendMapTypeChangeToWebView(webViewRef, settings.mapType);
    }
  }

  static goToUserLocation(webViewRef: React.RefObject<WebView | null>) {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.goToUserLocation) {
          window.goToUserLocation();
        }
        true;
      `);
    }
  }
}