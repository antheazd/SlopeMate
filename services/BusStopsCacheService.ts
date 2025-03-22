import { supabase } from '../utils/supabase/client';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface BusStop {
  id: number;
  created_at: string;
  user_id: string;
  name: string;
  lat: number;
  lng: number;
  false_info: number;
}

interface CacheData {
  data: BusStop[];
  timestamp: number;
  expireTime: number;
}

export class BusStopsCacheService {
  private static readonly CACHE_KEY = 'bus_stops_cache';
  private static readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minuta u millisekunde
  private static instance: BusStopsCacheService;
  private memoryCache: CacheData | null = null;

  private constructor() {}

  public static getInstance(): BusStopsCacheService {
    if (!BusStopsCacheService.instance) {
      BusStopsCacheService.instance = new BusStopsCacheService();
    }
    return BusStopsCacheService.instance;
  }


  public async getBusStops(): Promise<BusStop[]> {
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
      console.error('❌ BusStopsCacheService: Error getting bus stops:', error);
      throw error;
    }
  }

  private async fetchFromDatabase(): Promise<BusStop[]> {
    try {
      const { data, error } = await supabase
        .from('bus_stops')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ BusStopsCacheService: Database error:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error fetching from database:', error);
      throw error;
    }
  }

  public async addBusStop(busStopData: Omit<BusStop, 'id' | 'created_at'>): Promise<BusStop> {
    try {
      const { data, error } = await supabase
        .from('bus_stops')
        .insert(busStopData)
        .select()
        .single();

      if (error) {
        console.error('❌ BusStopsCacheService: Error adding bus stop:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getBusStops(); 
      
      return data;
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error adding bus stop:', error);
      throw error;
    }
  }

  public async updateBusStop(id: number, updates: Partial<Omit<BusStop, 'id' | 'created_at'>>): Promise<BusStop> {
    try {      
      const { data, error } = await supabase
        .from('bus_stops')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('❌ BusStopsCacheService: Error updating bus stop:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getBusStops();
      
      return data;
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error updating bus stop:', error);
      throw error;
    }
  }

  public async deleteBusStop(id: number): Promise<void> {
    try {
      const { error } = await supabase
        .from('bus_stops')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('❌ BusStopsCacheService: Error deleting bus stop:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getBusStops();
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error deleting bus stop:', error);
      throw error;
    }
  }

  public async getBusStopsByUser(userId: string): Promise<BusStop[]> {
    const allBusStops = await this.getBusStops();
    return allBusStops.filter(stop => stop.user_id === userId);
  }

  public async getBusStopsNearLocation(latitude: number, longitude: number, radiusKm: number = 10): Promise<BusStop[]> {
    const allBusStops = await this.getBusStops();
    
    return allBusStops.filter(stop => {
      const distance = this.calculateDistance(latitude, longitude, stop.lat, stop.lng);
      return distance <= radiusKm;
    });
  }

  public async searchBusStops(searchTerm: string): Promise<BusStop[]> {
    const allBusStops = await this.getBusStops();
    const lowerSearchTerm = searchTerm.toLowerCase();
    
    return allBusStops.filter(stop => 
      stop.name.toLowerCase().includes(lowerSearchTerm)
    );
  }


  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; 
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
      const cached = await AsyncStorage.getItem(BusStopsCacheService.CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
      return null;
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error reading cache:', error);
      return null;
    }
  }

  private async saveToCache(data: BusStop[]): Promise<void> {
    try {
      const now = Date.now();
      const cacheData: CacheData = {
        data,
        timestamp: now,
        expireTime: now + BusStopsCacheService.CACHE_DURATION
      };

      this.memoryCache = cacheData;

      await AsyncStorage.setItem(BusStopsCacheService.CACHE_KEY, JSON.stringify(cacheData));
      
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error saving cache:', error);
    }
  }


  public async invalidateCache(): Promise<void> {
    try {
      this.memoryCache = null;
      await AsyncStorage.removeItem(BusStopsCacheService.CACHE_KEY);
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error invalidating cache:', error);
    }
  }

  public async forceRefresh(): Promise<BusStop[]> {
    await this.invalidateCache();
    return await this.getBusStops();
  }

  public async getCacheStatus(): Promise<{
    exists: boolean;
    expired: boolean;
    stopCount: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  }> {
    try {
      const cachedData = await this.getCacheFromStorage();
      
      if (!cachedData) {
        return {
          exists: false,
          expired: true,
          stopCount: 0,
          lastUpdate: null,
          expiresAt: null
        };
      }

      const isExpired = !this.isCacheValid(cachedData);
      
      return {
        exists: true,
        expired: isExpired,
        stopCount: cachedData.data.length,
        lastUpdate: new Date(cachedData.timestamp),
        expiresAt: new Date(cachedData.expireTime)
      };
    } catch (error) {
      console.error('❌ BusStopsCacheService: Error getting cache status:', error);
      return {
        exists: false,
        expired: true,
        stopCount: 0,
        lastUpdate: null,
        expiresAt: null
      };
    }
  }
}

export const busStopsCacheService = BusStopsCacheService.getInstance();