import React, { useState } from "react";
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
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase, saveUserDataToCache, CachedUserData } from "../utils/supabase/client";
import { router } from "expo-router";

type RootStackParamList = {
  login: undefined;
  index: undefined;
  registration: undefined;
  "(tabs)": undefined;
};

type LoginScreenNavigationProp = StackNavigationProp<RootStackParamList, "login">;

const Login: React.FC = () => {
  const navigation = useNavigation<LoginScreenNavigationProp>();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEmailLogin = async () => {
    if (!email || !password) {
      setError("Please enter both email and password");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // 1. Sign in with Supabase
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase().trim(),
        password: password,
      });

      if (authError) {
        throw authError;
      }

      if (!authData.user) {
        throw new Error('Login failed - no user data received');
      }

      // 2. Fetch data from db view
      const { data: additionalData, error: dataError } = await supabase
        .from('additional_user_data')
        .select('*')
        .eq('user_id', authData.user.id)
        .single();

      if (dataError && dataError.code !== 'PGRST116') {
        console.warn('No additional user data found:', dataError);
        // continue without additional data
      }

      // 3. Combine auth and additional data
      const cachedUserData: CachedUserData = {
        id: authData.user.id,
        email: authData.user.email || '',
        first_name: additionalData?.firstName || authData.user.user_metadata?.first_name || '',
        last_name: additionalData?.lastName || authData.user.user_metadata?.last_name || '',
        profile_photo_url: additionalData?.profile_photo_url || authData.user.user_metadata?.avatar_url,
        map_type: additionalData.mapType ||  1,
        show_slopes: additionalData.showSlopes || true,
        show_lifts: additionalData.showLifts ||  true,
        show_bus_stops: additionalData.showBusStops || true,
        show_parking_lots: additionalData.showParkingLots || true,
        show_alerts: additionalData.showAlerts || true,
        cached_at: new Date().toISOString(),
      };

      // 4. Save to cache
      await saveUserDataToCache(cachedUserData);

      // Save basic session data
      await AsyncStorage.setItem("userId", authData.user.id);
      await AsyncStorage.setItem("userEmail", authData.user.email || '');
      
      // 5. Navigate to home screen
      try {
        router.push('/explore')
      } catch (navError) {
        console.log('Navigation to index failed, trying alternative routes');
        try {
          navigation.navigate("(tabs)" as any);
        } catch {
          // Fallback - reset navigation stack
          navigation.reset({
            index: 0,
            routes: [{ name: 'index' }],
          });
        }
      }

    } catch (error: any) {
      let errorMessage = "Failed to sign in";
      
      if (error.message?.includes('Invalid login credentials')) {
        errorMessage = "Invalid email or password";
      } else if (error.message?.includes('Email not confirmed')) {
        errorMessage = "Please verify your email address first";
      } else if (error.message?.includes('Invalid email')) {
        errorMessage = "Invalid email address";
      } else if (error.message) {
        errorMessage = error.message;
      }

      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      Alert.alert("Enter Email", "Please enter your email address first");
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      
      if (error) {
        throw error;
      }

      Alert.alert(
        "Reset Email Sent",
        "Check your email for password reset instructions"
      );
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to send reset email");
    }
  };

  const navigateToRegistration = () => {
    navigation.navigate("registration");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <View style={styles.formContainer}>
        <Text style={styles.title}>Log in</Text>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
          />
        </View>

        <TouchableOpacity
          style={styles.button}
          onPress={handleEmailLogin}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Log In</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkButton}
          onPress={handleForgotPassword}
        >
          <Text style={styles.linkText}>Forgot Password?</Text>
        </TouchableOpacity>

        <View style={styles.signupContainer}>
          <Text style={styles.signupText}>Don't have an account? </Text>
          <TouchableOpacity onPress={navigateToRegistration}>
            <Text style={styles.signupLink}>Sign Up</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5"
  },
  formContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 24
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 32
  },
  errorText: {
    color: "#FF3B30",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 16,
    backgroundColor: "#FFE5E5",
    padding: 12,
    borderRadius: 8
  },
  inputGroup: {
    marginBottom: 20
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8
  },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: "#333"
  },
  button: {
    backgroundColor: "#007AFF",
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600"
  },
  linkButton: {
    alignItems: "center",
    marginTop: 16
  },
  linkText: {
    color: "#007AFF",
    fontSize: 16
  },
  signupContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 32
  },
  signupText: {
    fontSize: 16,
    color: "#666"
  },
  signupLink: {
    fontSize: 16,
    color: "#007AFF",
    fontWeight: "600"
  }
});

export default Login;