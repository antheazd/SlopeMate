import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  StatusBar,
  Platform
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { Colors } from "react-native/Libraries/NewAppScreen";
import * as ImagePicker from 'expo-image-picker';
import { supabase } from "../utils/supabase/client";

type RootStackParamList = {
  login: undefined;
  profile: undefined;
  settings: undefined;
  index: undefined;
  "(tabs)": undefined;
};

type ProfileScreenNavigationProp = StackNavigationProp<
  RootStackParamList,
  "profile"
>;

interface UserData {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  profilePhotoUrl?: string;
  mapType: number,
  showSlopes: boolean,
  showLifts: boolean,
  showParkingLots: boolean,
  showBusStops: boolean,
  showAlerts: boolean
}

const Profile: React.FC = () => {
  const navigation = useNavigation<ProfileScreenNavigationProp>();
  const [userData, setUserData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageKey, setImageKey] = useState(0);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      // Get current user
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        navigation.navigate("login");
        return;
      }

      // Get data from additional_user_data using JOIN-a
      const { data: additionalData, error: additionalError } = await supabase
        .from('additional_user_data')
        .select(`
          user_id,
          first_name,
          last_name,
          profile_photo_url,
          map_type,
          show_lifts,
          show_slopes,
          show_bus_stops,
          show_parking_lots,
          show_alerts
        `)
        .eq('user_id', user.id)
        .single();

      // Combine auth and additional data
      const combinedUserData: UserData = {
        id: user.id,
        email: user.email || '',
        firstName: additionalData?.first_name || user.user_metadata?.first_name || '',
        lastName: additionalData?.last_name || user.user_metadata?.last_name || '',
        phoneNumber: user.phone || '',
        profilePhotoUrl: additionalData?.profile_photo_url || user.user_metadata?.avatar_url || '',
        mapType: additionalData?.map_type,
        showLifts: additionalData?.show_lifts,
        showSlopes: additionalData?.show_slopes,
        showBusStops: additionalData?.show_bus_stops,
        showParkingLots: additionalData?.show_parking_lots,
        showAlerts: additionalData?.show_alerts,
      };

      setUserData(combinedUserData);

      // Cache data
      await AsyncStorage.setItem('cached_user_data', JSON.stringify(combinedUserData));

    } catch (error) {
      console.error("Error fetching user data:", error);
      
      // Try to load from cache-a
      try {
        const cachedData = await AsyncStorage.getItem('cached_user_data');
        if (cachedData) {
          setUserData(JSON.parse(cachedData));
        }
      } catch (cacheError) {
        console.error("Error loading cached data:", cacheError);
        Alert.alert("Error", "Failed to load user data");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to logout?",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        {
          text: "Logout",
          onPress: async () => {
            try {
              // Log out Supabase user
              var userId = userData?.id;
              const { error } = await supabase.auth.signOut();
              
              if (error) {
                console.error("Error signing out:", error);
                Alert.alert("Error", "Failed to logout");
                return;
              }

              try {
                await supabase
                  .from('user_locations')
                  .update({ is_active: false })
                  .eq('user_id', userId);
              } catch (error){
                console.error("Error signing out:", error);
              }
              
              // Delete cache
              await AsyncStorage.clear();
              
              // Navigate to login
              navigation.navigate("login");
            } catch (error) {
              console.error("Error during logout:", error);
              Alert.alert("Error", "Failed to logout");
            }
          }
        }
      ],
      { cancelable: true }
    );
  };

  const handleResetPassword = async () => {
    if (!userData?.email) {
      Alert.alert("Error", "Email address not found");
      return;
    }

    Alert.alert(
      "Reset Password",
      "Are you sure you want to reset your password? A reset link will be sent to your email.",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        {
          text: "Reset",
          onPress: async () => {
            try {
              const { error } = await supabase.auth.resetPasswordForEmail(userData.email, {
                redirectTo: 'your-app://reset-password',
              });

              if (error) {
                console.error("Error sending reset email:", error);
                Alert.alert("Error", "Failed to send password reset email");
                return;
              }

              Alert.alert(
                "Success",
                "Password reset email has been sent to your email address."
              );
            } catch (error) {
              console.error("Error sending password reset email:", error);
              Alert.alert("Error", "Failed to send password reset email");
            }
          }
        }
      ],
      { cancelable: true }
    );
  };

  const handleImageUpload = async () => {
    try {
      Alert.alert(
        "Change Profile Picture",
        "Choose an option",
        [
          {
            text: "Cancel",
            style: "cancel"
          },
          {
            text: "Choose from Library",
            onPress: () => pickImageFromLibrary()
          },
          {
            text: "Take Photo",
            onPress: () => takePhoto()
          }
        ],
        { cancelable: true }
      );
    } catch (error) {
      console.error('Error handling image upload:', error);
    }
  };

  const pickImageFromLibrary = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert("Permission Required", "Permission to access camera roll is required!");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        await uploadImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image from library');
    }
  };

  const takePhoto = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert("Permission Required", "Permission to access camera is required!");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        await uploadImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const uploadImage = async (imageUri: string) => {
    if (!userData) return;

    setIsUploadingImage(true);
    
    try {      
      const bucketName = 'user.profilephotos';
      
      // Konvertiraj sliku u Uint8Array za React Native kompatibilnost
      const response = await fetch(imageUri);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      
      // Koristimo fiksni naziv fajla: uid.jpg
      const fileName = `${userData.id}.jpg`;
            
      // Provjeri postoji li već slika i obriši je
      try {
        const { data: existingFiles } = await supabase.storage
          .from(bucketName)
          .list('', {
            search: userData.id
          });
        
        if (existingFiles && existingFiles.length > 0) {
          const { error: deleteError } = await supabase.storage
            .from(bucketName)
            .remove([fileName]);
          
          if (deleteError) {
            console.warn('Warning: Failed to delete existing image:', deleteError);
            // Ne prekidamo proces, možda fajl ne postoji
          } else {
            console.log('Existing image deleted successfully');
          }
        }
      } catch (deleteError) {
        console.warn('Warning: Error checking/deleting existing image:', deleteError);
        // Nastavimo s uploadom bez obzira na grešku
      }
      
      // Upload u Supabase storage s retry logikom
      let uploadResult;
      let attempts = 0;
      const maxAttempts = 3;
      
      while (attempts < maxAttempts) {
        try {
          uploadResult = await supabase.storage
            .from(bucketName)
            .upload(fileName, uint8Array, {
              contentType: 'image/jpeg',
              upsert: true, // Ovo će prepisati postojeći fajl
              duplex: 'half'
            });
          
          if (uploadResult.error) {
            throw uploadResult.error;
          }
          
          break; // Uspješno uploadano
        } catch (retryError) {
          attempts++;
          console.warn(`Upload attempt ${attempts} failed:`, retryError);
          
          if (attempts >= maxAttempts) {
            throw retryError;
          }
          
          // Čekaj prije ponovnog pokušaja
          await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
        }
      }

      if (!uploadResult || uploadResult.error) {
        throw new Error('Upload failed after all attempts');
      }

      // Dohvati javni URL
      const { data: { publicUrl } } = supabase.storage
        .from(bucketName)
        .getPublicUrl(fileName);

      // Ažuriraj additional_user_data tablicu
      if (userData.id) {
        // Ažuriraj postojeći record
        const { error: updateError } = await supabase
          .from('additional_user_data')
          .update({ profile_photo_url: publicUrl })
          .eq('user_id', userData.id);

        if (updateError) {
          console.error('Database update error:', updateError);
          throw updateError;
        }
        
      } else {
        console.error('UserId not found')
      }
      

      // Ažuriraj lokalno stanje
      const updatedUserData = {
        ...userData,
        profilePhotoUrl: publicUrl,
      };
      
      setUserData(updatedUserData);
      await AsyncStorage.setItem('cached_user_data', JSON.stringify(updatedUserData));
      
      // Force refresh Image komponente
      setImageKey(prev => prev + 1);

      Alert.alert('Success', 'Profile picture updated successfully!');

    } catch (error) {
      console.error('Error uploading image:', error);
      Alert.alert('Error', 'Failed to upload image. Please try again.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.tabIconDefault} />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#9BA1A6" />
      
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.header}>
          <View style={styles.headerGradient} />
          <View style={styles.avatarContainer}>
            <Image
              key={`profile-image-${imageKey}`}
              source={
                userData?.profilePhotoUrl
                  ? { uri: userData.profilePhotoUrl }
                  : { uri: `https://ui-avatars.com/api/?name=${userData?.firstName}+${userData?.lastName}&background=fff&color=9BA1A6&size=200&font-size=0.6` }
              }
              style={styles.avatar}
              onError={(error) => {
                console.log('Profile image failed to load:', error.nativeEvent.error);
              }}
            />
            <TouchableOpacity 
              style={styles.editAvatarButton}
              onPress={handleImageUpload}
              disabled={isUploadingImage}
            >
              {isUploadingImage ? (
                <ActivityIndicator size={16} color="#fff" />
              ) : (
                <MaterialIcons name="camera-alt" size={20} color={"#fff"} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.contentContainer}>
          <View style={styles.infoContainer}>
            <Text style={styles.sectionTitle}>Profile Information</Text>
            
            <View style={styles.infoItem}>
              <MaterialIcons name="person" size={24} color={Colors.tabIconDefault} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Full Name</Text>
                <Text style={styles.infoText}>
                  {userData?.firstName} {userData?.lastName}
                </Text>
              </View>
            </View>

            <View style={styles.infoItem}>
              <MaterialIcons name="email" size={24} color={Colors.tabIconDefault} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={styles.infoText}>{userData?.email}</Text>
              </View>
            </View>

            {userData?.phoneNumber && (
              <View style={styles.infoItem}>
                <MaterialIcons name="phone" size={24} color={Colors.tabIconDefault} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>Phone</Text>
                  <Text style={styles.infoText}>{userData.phoneNumber}</Text>
                </View>
              </View>
            )}
          </View>

          <View style={styles.settingsContainer}>
            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => navigation.navigate('settings')}
            >
              <View style={styles.settingsLeft}>
                <MaterialIcons name="settings" size={24} color={Colors.tabIconDefault} />
                <View style={styles.settingsTextContainer}>
                  <Text style={styles.settingsText}>Settings</Text>
                  <Text style={styles.settingsSubtext}>App preferences and configuration</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#ccc" />
            </TouchableOpacity>
          </View>

          <View style={styles.actionsContainer}>
            <Text style={styles.sectionTitle}>Account</Text>
            
            <TouchableOpacity
              style={styles.actionButton}
              onPress={handleResetPassword}
            >
              <View style={styles.actionLeft}>
                <MaterialIcons name="lock" size={24} color={Colors.tabBarIcon} />
                <View style={styles.actionTextContainer}>
                  <Text style={styles.actionButtonText}>Reset Password</Text>
                  <Text style={styles.actionSubtext}>Change your account password</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#ccc" />
            </TouchableOpacity>
          </View>

          <View style={styles.logoutContainer}>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
            >
              <View style={styles.actionLeft}>
                <MaterialIcons name="logout" size={24} color="#F44336" />
                <View style={styles.actionTextContainer}>
                  <Text style={styles.logoutText}>Sign Out</Text>
                  <Text style={styles.logoutSubtext}>Sign out of your account</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#F44336" />
            </TouchableOpacity>
          </View>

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
  header: {
    backgroundColor: Colors.tabIconDefault,
    paddingTop: 60,
    paddingBottom: 40,
    alignItems: "center",
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    position: 'relative',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8
  },
  headerGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(66, 133, 244, 0.1)',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30
  },
  avatarContainer: {
    position: "relative",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8
  },
  avatar: {
    width: 140,
    height: 140,
    borderRadius: 65,
    borderWidth: 4,
    borderColor: "#fff"
  },
  editAvatarButton: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#9BA1A6",
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#fff",
    elevation: 4
  },
  name: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 5
  },
  email: {
    fontSize: 16,
    color: "rgba(255,255,255,0.8)"
  },
  contentContainer: {
    padding: 20,
    marginTop: -20
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16
  },
  infoContainer: {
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
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0"
  },
  infoTextContainer: {
    marginLeft: 15,
    flex: 1
  },
  infoLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 2,
    fontWeight: "500"
  },
  infoText: {
    fontSize: 16,
    color: "#333"
  },
  settingsContainer: {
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
  settingsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  settingsLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1
  },
  settingsTextContainer: {
    marginLeft: 15
  },
  settingsText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "500",
    marginBottom: 2
  },
  settingsSubtext: {
    fontSize: 13,
    color: "#666"
  },
  actionsContainer: {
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
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8
  },
  actionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1
  },
  actionTextContainer: {
    marginLeft: 15
  },
  actionButtonText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "500",
    marginBottom: 2
  },
  actionSubtext: {
    fontSize: 13,
    color: "#666"
  },
  logoutContainer: {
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
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  logoutText: {
    fontSize: 16,
    color: "#F44336",
    fontWeight: "500",
    marginBottom: 2
  },
  logoutSubtext: {
    fontSize: 13,
    color: "#999"
  }
});

export default Profile;