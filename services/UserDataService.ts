import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../utils/supabase/client';

export interface AdditionalUserData {
  userId: string;
  firstName?: string;
  lastName?: string;
  profilePhotoUrl?: string;
  mapType: number;
  showSlopes: boolean;
  showLifts: boolean;
  showBusStops: boolean;
  showParkingLots: boolean;
  showAlerts: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CachedUserData extends AdditionalUserData {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  profile_photo_url?: string;
  cached_at: string;
}

class UserDataService {
  private static instance: UserDataService;
  private cache: Map<string, CachedUserData> = new Map();
  private readonly CACHE_KEY = 'cached_user_data';
  private readonly CACHE_EXPIRY_HOURS = 24;

  public static getInstance(): UserDataService {
    if (!UserDataService.instance) {
      UserDataService.instance = new UserDataService();
    }
    return UserDataService.instance;
  }

 
  async getUserData(userId: string, forceRefresh = false): Promise<CachedUserData | null> {
    try {
      if (!forceRefresh) {
        const cached = await this.getCachedUserData(userId);
        if (cached && this.isCacheValid(cached.cached_at)) {
          return cached;
        }
      }

      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user || user.id !== userId) {
        console.error('❌ Auth error or user mismatch:', authError);
        return null;
      }

      const { data: additionalData, error: dataError } = await supabase
        .from('additional_user_data')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (dataError && dataError.code !== 'PGRST116') {
        console.warn('⚠️ Error fetching additional user data:', dataError);
      }

      const cachedUserData: CachedUserData = {
        id: user.id,
        email: user.email || '',
        userId: user.id,
        first_name: additionalData?.firstName || user.user_metadata?.first_name || '',
        last_name: additionalData?.lastName || user.user_metadata?.last_name || '',
        firstName: additionalData?.firstName || user.user_metadata?.first_name || '',
        lastName: additionalData?.lastName || user.user_metadata?.last_name || '',
        profile_photo_url: additionalData?.profilePhotoUrl || user.user_metadata?.avatar_url,
        profilePhotoUrl: additionalData?.profilePhotoUrl || user.user_metadata?.avatar_url,
        mapType: additionalData?.mapType ?? 1,
        showSlopes: additionalData?.showSlopes ?? true,
        showLifts: additionalData?.showLifts ?? true,
        showBusStops: additionalData?.showBusStops ?? true,
        showParkingLots: additionalData?.showParkingLots ?? true,
        showAlerts: additionalData?.showAlerts ?? true,
        cached_at: new Date().toISOString(),
      };

      await this.setCachedUserData(userId, cachedUserData);
      this.cache.set(userId, cachedUserData);

      return cachedUserData;

    } catch (error) {
      console.error('❌ Error fetching user data:', error);
      
      const cached = await this.getCachedUserData(userId);
      if (cached) {
        return cached;
      }
      
      return null;
    }
  }

  async updateAdditionalUserData(
    userId: string, 
    updates: Partial<AdditionalUserData>
  ): Promise<AdditionalUserData | null> {
    try {
      const { data, error } = await supabase
        .from('additional_user_data')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        console.error('❌ Error updating additional user data:', error);
        throw error;
      }

      await this.invalidateUserCache(userId);

      return data;

    } catch (error) {
      console.error('❌ Error updating additional user data:', error);
      throw error;
    }
  }

  async updateProfilePhoto(userId: string, photoUrl: string): Promise<boolean> {
    try {
      const result = await this.updateAdditionalUserData(userId, { 
        profilePhotoUrl: photoUrl 
      });
      
      return !!result;
    } catch (error) {
      console.error('❌ Error updating profile photo:', error);
      return false;
    }
  }

  async updateUserSettings(
    userId: string, 
    settings: {
      mapType?: number;
      showSlopes?: boolean;
      showLifts?: boolean;
      showBusStops?: boolean;
      showParkingLots?: boolean;
      showAlerts?: boolean;
    }
  ): Promise<AdditionalUserData | null> {
    return await this.updateAdditionalUserData(userId, settings);
  }

  private async getCachedUserData(userId: string): Promise<CachedUserData | null> {
    try {
      if (this.cache.has(userId)) {
        const cached = this.cache.get(userId)!;
        if (this.isCacheValid(cached.cached_at)) {
          return cached;
        }
      }
      const cachedData = await AsyncStorage.getItem(`${this.CACHE_KEY}_${userId}`);
      if (cachedData) {
        const parsed: CachedUserData = JSON.parse(cachedData);
        if (this.isCacheValid(parsed.cached_at)) {
          this.cache.set(userId, parsed);
          return parsed;
        }
      }

      return null;
    } catch (error) {
      console.error('❌ Error reading cached user data:', error);
      return null;
    }
  }

  private async setCachedUserData(userId: string, data: CachedUserData): Promise<void> {
    try {
      await AsyncStorage.setItem(`${this.CACHE_KEY}_${userId}`, JSON.stringify(data));
      this.cache.set(userId, data);
    } catch (error) {
      console.error('❌ Error caching user data:', error);
    }
  }

  private isCacheValid(cachedAt: string): boolean {
    const cacheTime = new Date(cachedAt);
    const now = new Date();
    const diffHours = (now.getTime() - cacheTime.getTime()) / (1000 * 60 * 60);
    return diffHours < this.CACHE_EXPIRY_HOURS;
  }

  async invalidateUserCache(userId: string): Promise<void> {
    try {
      this.cache.delete(userId);
      await AsyncStorage.removeItem(`${this.CACHE_KEY}_${userId}`);
    } catch (error) {
      console.error('Error invalidating cache:', error);
    }
  }

  async clearAllCache(): Promise<void> {
    try {
      this.cache.clear();
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(key => key.startsWith(this.CACHE_KEY));
      await AsyncStorage.multiRemove(cacheKeys);
    } catch (error) {
      console.error('Error clearing cache:', error);
    }
  }

  async saveUserDataToCache(data: CachedUserData): Promise<void> {
    await this.setCachedUserData(data.id, data);
  }
}

export const userDataService = UserDataService.getInstance();
export default userDataService;