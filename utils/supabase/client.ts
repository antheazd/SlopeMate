import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_KEY } from '@/config/Secret';

// Supabase configuration
const supabaseUrl = EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = EXPO_PUBLIC_SUPABASE_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Interface for cached user data
export interface CachedUserData {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone_number?: string;
  profile_photo_url?: string;
  map_type: number,
  show_lifts: boolean,
  show_slopes: boolean,
  show_bus_stops: boolean,
  show_parking_lots: boolean,
  show_alerts: boolean,
  bio?: string;
  
  cached_at: string;
}

// Interface for additional user data
export interface AdditionalUserData {
  user_id: string;
  first_name: string;
  last_name: string;
  phone_number?: string;
  profile_photo_url?: string;
  bio?: string;
  date_of_birth?: string;
}

// Helper function for local cache
export const saveUserDataToCache = async (userData: CachedUserData): Promise<void> => {
  try {
    await AsyncStorage.setItem('cached_user_data', JSON.stringify(userData));
    await AsyncStorage.setItem('user_cache_timestamp', new Date().toISOString());
  } catch (error) {
    console.error('Error saving user data to cache:', error);
  }
};

export const getUserDataFromCache = async (): Promise<CachedUserData | null> => {
  try {
    const cachedData = await AsyncStorage.getItem('cached_user_data');
    return cachedData ? JSON.parse(cachedData) : null;
  } catch (error) {
    console.error('Error getting user data from cache:', error);
    return null;
  }
};

export const clearUserCache = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem('cached_user_data');
    await AsyncStorage.removeItem('user_cache_timestamp');
  } catch (error) {
    console.error('Error clearing user cache:', error);
  }
};

// Helper function for getting user
export const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    console.error('Error getting current user:', error);
    return null;
  }
  return user;
};

export const getCurrentSession = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    console.error('Error getting current session:', error);
    return null;
  }
  return session;
};