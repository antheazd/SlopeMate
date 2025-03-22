import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/utils/supabase/client';

export interface Alert {
  id: number;
  created_at: string;
  user_id: string;
  description: string;
  lat: number;
  lng: number;
  false_info: number;
}

interface CacheData {
  data: Alert[];
  timestamp: number;
  expireTime: number;
}

export class AlertsCacheService {
  private static readonly CACHE_KEY = 'alerts_cache';
  private static readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minuta u millisekunde
  private static instance: AlertsCacheService;
  private memoryCache: CacheData | null = null;

  private constructor() {}

  public static getInstance(): AlertsCacheService {
    if (!AlertsCacheService.instance) {
      AlertsCacheService.instance = new AlertsCacheService();
    }
    return AlertsCacheService.instance;
  }

  public async getAlerts(): Promise<Alert[]> {
    try {
      if (this.memoryCache && this.isCacheValid(this.memoryCache)) {
        return this.memoryCache.data;
      }

      const cachedData = await this.getCacheFromStorage();
      if (cachedData && this.isCacheValid(cachedData)) {
        this.memoryCache = cachedData;
        return cachedData.data;
      }

      const freshData = await this.fetchFromDatabase();
      await this.saveToCache(freshData);
      
      return freshData;
    } catch (error) {
      throw error;
    }
  }

  private async fetchFromDatabase(): Promise<Alert[]> {
    try {
      const { data, error } = await supabase
        .from('alerts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ AlertsCacheService: Database error:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ AlertsCacheService: Error fetching from database:', error);
      throw error;
    }
  }

  public async addAlert(alertData: Omit<Alert, 'id' | 'created_at'>): Promise<Alert> {
    try {
      const { data, error } = await supabase
        .from('alerts')
        .insert(alertData)
        .select()
        .single();

      if (error) {
        console.error('❌ AlertsCacheService: Error adding alert:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getAlerts(); 
      
      return data;
    } catch (error) {
      console.error('❌ AlertsCacheService: Error adding alert:', error);
      throw error;
    }
  }

  public async updateAlert(id: number, updates: Partial<Omit<Alert, 'id' | 'created_at'>>): Promise<Alert> {
    try {
      const { data, error } = await supabase
        .from('alerts')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('❌ AlertsCacheService: Error updating alert:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getAlerts();
      
      return data;
    } catch (error) {
      console.error('❌ AlertsCacheService: Error updating alert:', error);
      throw error;
    }
  }

  public async deleteAlert(id: number): Promise<void> {
    try {
      const { error } = await supabase
        .from('alerts')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('❌ AlertsCacheService: Error deleting alert:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getAlerts();
    } catch (error) {
      console.error('❌ AlertsCacheService: Error deleting alert:', error);
      throw error;
    }
  }

 
  public async getAlertsByUser(userId: string): Promise<Alert[]> {
    const allAlerts = await this.getAlerts();
    return allAlerts.filter(alert => alert.user_id === userId);
  }

  public async getAlertsNearLocation(latitude: number, longitude: number, radiusKm: number = 10): Promise<Alert[]> {
    const allAlerts = await this.getAlerts();
    
    return allAlerts.filter(alert => {
      const distance = this.calculateDistance(latitude, longitude, alert.lat, alert.lng);
      return distance <= radiusKm;
    });
  }


  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth radius
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) * Math.cos(this.deg2rad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  private isCacheValid(cacheData: CacheData): boolean {
    const now = Date.now();
    return now < cacheData.expireTime;
  }

  private async getCacheFromStorage(): Promise<CacheData | null> {
    try {
      const cached = await AsyncStorage.getItem(AlertsCacheService.CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
      return null;
    } catch (error) {
      console.error('❌ AlertsCacheService: Error reading cache:', error);
      return null;
    }
  }

  private async saveToCache(data: Alert[]): Promise<void> {
    try {
      const now = Date.now();
      const cacheData: CacheData = {
        data,
        timestamp: now,
        expireTime: now + AlertsCacheService.CACHE_DURATION
      };

      this.memoryCache = cacheData;

      // Save to AsyncStorage
      await AsyncStorage.setItem(AlertsCacheService.CACHE_KEY, JSON.stringify(cacheData));
      
    } catch (error) {
      console.error('❌ AlertsCacheService: Error saving cache:', error);
    }
  }

  public async invalidateCache(): Promise<void> {
    try {
      this.memoryCache = null;
      await AsyncStorage.removeItem(AlertsCacheService.CACHE_KEY);
      console.log('AlertsCacheService: Cache invalidated');
    } catch (error) {
      console.error('❌ AlertsCacheService: Error invalidating cache:', error);
    }
  }

  public async forceRefresh(): Promise<Alert[]> {
    await this.invalidateCache();
    return await this.getAlerts();
  }

  public async getCacheStatus(): Promise<{
    exists: boolean;
    expired: boolean;
    alertCount: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  }> {
    try {
      const cachedData = await this.getCacheFromStorage();
      
      if (!cachedData) {
        return {
          exists: false,
          expired: true,
          alertCount: 0,
          lastUpdate: null,
          expiresAt: null
        };
      }

      const isExpired = !this.isCacheValid(cachedData);
      
      return {
        exists: true,
        expired: isExpired,
        alertCount: cachedData.data.length,
        lastUpdate: new Date(cachedData.timestamp),
        expiresAt: new Date(cachedData.expireTime)
      };
    } catch (error) {
      console.error('❌ AlertsCacheService: Error getting cache status:', error);
      return {
        exists: false,
        expired: true,
        alertCount: 0,
        lastUpdate: null,
        expiresAt: null
      };
    }
  }
}

// Export singleton instance
export const alertsCacheService = AlertsCacheService.getInstance();