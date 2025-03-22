import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import * as ImagePicker from 'expo-image-picker';
import { supabase, saveUserDataToCache, CachedUserData } from '../utils/supabase/client';

type RootStackParamList = {
  login: undefined;
  index: undefined;
  registration: undefined;
  "(tabs)": undefined;
};

type RegistrationScreenNavigationProp = StackNavigationProp<RootStackParamList, 'registration'>;

const Registration: React.FC = () => {
  const navigation = useNavigation<RegistrationScreenNavigationProp>();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateForm = (): boolean => {
    setError(null);

    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address');
      return false;
    }

    if (!password || password.length < 6) {
      setError('Password must have at least 6 characters');
      return false;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return false;
    }

    if (!firstName || !lastName) {
      setError('First name and last name are mandatory');
      return false;
    }

    return true;
  };

  const pickImage = async () => {
    try {
      Alert.alert(
        "Select Profile Picture",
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
      console.error('Error handling image selection:', error);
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
        setProfilePhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image from library:', error);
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
        setProfilePhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const uploadProfilePhoto = async (userId: string, photoUri: string): Promise<string | null> => {
    try {
      const bucketName = 'user.profilephotos';
      
      // Convert image to Uint8Array (like in Profile.tsx)
      const response = await fetch(photoUri);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      
      const fileName = `${userId}.jpg`;
            
      try {
        const { data: existingFiles } = await supabase.storage
          .from(bucketName)
          .list('', {
            search: userId
          });
        
        if (existingFiles && existingFiles.length > 0) {
          const { error: deleteError } = await supabase.storage
            .from(bucketName)
            .remove([fileName]);
          
          if (deleteError) {
            console.warn('Warning: Failed to delete existing image:', deleteError);
          }
        }
      } catch (deleteError) {
        console.warn('Warning: Error checking/deleting existing image:', deleteError);
      }
      
      // Upload with retry logic
      let uploadResult;
      let attempts = 0;
      const maxAttempts = 3;
      
      while (attempts < maxAttempts) {
        try {
          uploadResult = await supabase.storage
            .from(bucketName)
            .upload(fileName, uint8Array, {
              contentType: 'image/jpeg',
              upsert: true,
              duplex: 'half'
            });
          
          if (uploadResult.error) {
            throw uploadResult.error;
          }
          
          break;
        } catch (retryError) {
          attempts++;
          console.warn(`Upload attempt ${attempts} failed:`, retryError);
          
          if (attempts >= maxAttempts) {
            throw retryError;
          }
          
          // Wait before retry
          await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
        }
      }

      if (!uploadResult || uploadResult.error) {
        throw new Error('Upload failed after all attempts');
      }

      const { data: { publicUrl } } = supabase.storage
        .from(bucketName)
        .getPublicUrl(fileName);
      
      return publicUrl;
      
    } catch (error) {
      console.error('Error uploading photo:', error);
      return null;
    }
  };

  const handleRegistration = async () => {
    if (!validateForm()) return;

    setIsLoading(true);
    try {
      // 1. Create user in Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.toLowerCase().trim(),
        password: password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
          }
        }
      });

      if (authError) {
        throw authError;
      }

      if (!authData.user) {
        throw new Error('User creation failed');
      }

      // 2. Upload profile photo if selected
      let profilePhotoUrl: string | null = null;
      if (profilePhoto) {
        setIsUploadingImage(true);
        
        profilePhotoUrl = await uploadProfilePhoto(authData.user.id, profilePhoto);
        
        setIsUploadingImage(false);
        
        if (profilePhotoUrl) {
        } else {
          console.warn('Profile photo upload failed, continuing without photo');
        }
      }
      
      // 3. Insert additional user data
      const { error: insertError } = await supabase
        .from('additional_user_data')
        .insert({
          user_id: authData.user.id,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          profile_photo_url: profilePhotoUrl,
        });

      if (insertError) {
        console.error('Error inserting additional user data:', insertError);
        Alert.alert(
          'Partial Success',
          'Account created successfully, but some profile data could not be saved. You can update it later.',
          [{ text: 'OK', onPress: () => navigation.navigate('login') }]
        );
        return;
      }

      // 4. Cache user data locally
      const cachedUserData: CachedUserData = {
        id: authData.user.id,
        email: authData.user.email || '',
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        profile_photo_url: profilePhotoUrl || undefined,
        map_type: 1,
        show_lifts: true,
        show_slopes: true,
        show_bus_stops: true,
        show_parking_lots: true,
        show_alerts: true,
        cached_at: new Date().toISOString(),
      };

      await saveUserDataToCache(cachedUserData);

      // 5. Successful registration
      Alert.alert(
        'Registration Successful',
        authData.user.email_confirmed_at 
          ? 'Your account has been created successfully!' 
          : 'Please check your email and click the confirmation link to activate your account.',
        [{ 
          text: 'OK', 
          onPress: () => {
            // If email confirmed, navigate to main page, otherwise to login
            if (authData.session) {
              try {
                navigation.navigate('index');
              } catch {
                navigation.navigate('login');
              }
            } else {
              navigation.navigate('login');
            }
          }
        }]
      );

    } catch (error: any) {
      let errorMessage = 'An error occurred during registration.';
      
      if (error.message?.includes('already registered') || error.message?.includes('already been registered')) {
        errorMessage = 'This email address is already in use.';
      } else if (error.message?.includes('Invalid email')) {
        errorMessage = 'Invalid email address.';
      } else if (error.message?.includes('Password')) {
        errorMessage = 'Password is too weak. Please use at least 6 characters.';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      setError(errorMessage);
      console.error('Registration error:', error);
    } finally {
      setIsLoading(false);
      setIsUploadingImage(false);
    }
  };

  const navigateToLogin = () => {
    navigation.navigate('login');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.formContainer}>
          <Text style={styles.title}>Create Account</Text>
          
          {error && <Text style={styles.errorText}>{error}</Text>}
          
          {/* Profile Photo Section */}
          <View style={styles.photoSection}>
            <Text style={styles.inputLabel}>Profile Photo (Optional)</Text>
            <TouchableOpacity 
              style={styles.photoButton} 
              onPress={pickImage}
              disabled={isUploadingImage}
            >
              {profilePhoto ? (
                <View style={styles.imageContainer}>
                  <Image source={{ uri: profilePhoto }} style={styles.profileImage} />
                  {isUploadingImage && (
                    <View style={styles.uploadingOverlay}>
                      <ActivityIndicator size="small" color="#4285F4" />
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Text style={styles.photoPlaceholderText}>Tap to select photo</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>First Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your first name"
              value={firstName}
              onChangeText={setFirstName}
              autoCapitalize="words"
              editable={!isLoading}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Last Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your last name"
              value={lastName}
              onChangeText={setLastName}
              autoCapitalize="words"
              editable={!isLoading}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Email *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Password *</Text>
            <TextInput
              style={styles.input}
              placeholder="Create a password (min 6 characters)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!isLoading}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Confirm Password *</Text>
            <TextInput
              style={styles.input}
              placeholder="Confirm your password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!isLoading}
            />
          </View>
          
          <TouchableOpacity
            style={[styles.button, (isLoading || isUploadingImage) && styles.buttonDisabled]}
            onPress={handleRegistration}
            disabled={isLoading || isUploadingImage}
          >
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.loadingText}>
                  {isUploadingImage ? 'Uploading photo...' : 'Creating account...'}
                </Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>Create Account</Text>
            )}
          </TouchableOpacity>
          
          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <TouchableOpacity onPress={navigateToLogin} disabled={isLoading}>
              <Text style={styles.loginLink}>Log In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: '#333',
  },
  photoSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  photoButton: {
    marginTop: 10,
  },
  imageContainer: {
    position: 'relative',
  },
  profileImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: '#4285F4',
  },
  uploadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ddd',
    borderStyle: 'dashed',
  },
  photoPlaceholderText: {
    color: '#666',
    textAlign: 'center',
    fontSize: 12,
  },
  inputGroup: {
    marginBottom: 15,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 5,
    color: '#333',
  },
  input: {
    backgroundColor: '#f9f9f9',
    borderRadius: 5,
    padding: 15,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  button: {
    backgroundColor: '#4285F4',
    borderRadius: 5,
    padding: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    marginLeft: 10,
    fontSize: 16,
  },
  errorText: {
    color: '#d9534f',
    marginBottom: 15,
    textAlign: 'center',
    backgroundColor: '#f8d7da',
    padding: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#f5c6cb',
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  loginText: {
    color: '#666',
  },
  loginLink: {
    color: '#4285F4',
    fontWeight: 'bold',
  },
});

export default Registration;