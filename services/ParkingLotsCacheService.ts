import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/utils/supabase/client';

export interface ParkingLot {
  id: number;
  created_at: string;
  user_id: string;
  name: string;
  lat: number;
  lng: number;
  false_info: number;
}

interface CacheData {
  data: ParkingLot[];
  timestamp: number;
  expireTime: number;
}

export class ParkingLotsCacheService {
  private static readonly CACHE_KEY = 'parking_lots_cache';
  private static readonly CACHE_DURATION = 5 * 60 * 1000; 
  private static instance: ParkingLotsCacheService;
  private memoryCache: CacheData | null = null;

  private constructor() {}

  public static getInstance(): ParkingLotsCacheService {
    if (!ParkingLotsCacheService.instance) {
      ParkingLotsCacheService.instance = new ParkingLotsCacheService();
    }
    return ParkingLotsCacheService.instance;
  }


  public async getParkingLots(): Promise<ParkingLot[]> {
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

  private async fetchFromDatabase(): Promise<ParkingLot[]> {
    try {
      const { data, error } = await supabase
        .from('parking_lots')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ ParkingLotsCacheService: Database error:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error fetching from database:', error);
      throw error;
    }
  }

  public async addParkingLot(parkingLotData: Omit<ParkingLot, 'id' | 'created_at'>): Promise<ParkingLot> {
    try {      
      const { data, error } = await supabase
        .from('parking_lots')
        .insert(parkingLotData)
        .select()
        .single();

      if (error) {
        console.error('❌ ParkingLotsCacheService: Error adding parking lot:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getParkingLots();
      
      return data;
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error adding parking lot:', error);
      throw error;
    }
  }

  public async updateParkingLot(id: number, updates: Partial<Omit<ParkingLot, 'id' | 'created_at'>>): Promise<ParkingLot> {
    try {      
      const { data, error } = await supabase
        .from('parking_lots')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('❌ ParkingLotsCacheService: Error updating parking lot:', error);
        throw error;
      }
      
      // Refresh cache
      await this.invalidateCache();
      await this.getParkingLots();
      
      return data;
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error updating parking lot:', error);
      throw error;
    }
  }

  public async deleteParkingLot(id: number): Promise<void> {
    try {      
      const { error } = await supabase
        .from('parking_lots')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('❌ ParkingLotsCacheService: Error deleting parking lot:', error);
        throw error;
      }
      
      await this.invalidateCache();
      await this.getParkingLots();
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error deleting parking lot:', error);
      throw error;
    }
  }

  public async getParkingLotsByUser(userId: string): Promise<ParkingLot[]> {
    const allParkingLots = await this.getParkingLots();
    return allParkingLots.filter(lot => lot.user_id === userId);
  }

  public async getParkingLotsNearLocation(latitude: number, longitude: number, radiusKm: number = 10): Promise<ParkingLot[]> {
    const allParkingLots = await this.getParkingLots();
    
    return allParkingLots.filter(lot => {
      const distance = this.calculateDistance(latitude, longitude, lot.lat, lot.lng);
      return distance <= radiusKm;
    });
  }

  public async searchParkingLots(searchTerm: string): Promise<ParkingLot[]> {
    const allParkingLots = await this.getParkingLots();
    const lowerSearchTerm = searchTerm.toLowerCase();
    
    return allParkingLots.filter(lot => 
      lot.name.toLowerCase().includes(lowerSearchTerm)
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
      const cached = await AsyncStorage.getItem(ParkingLotsCacheService.CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
      return null;
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error reading cache:', error);
      return null;
    }
  }

  private async saveToCache(data: ParkingLot[]): Promise<void> {
    try {
      const now = Date.now();
      const cacheData: CacheData = {
        data,
        timestamp: now,
        expireTime: now + ParkingLotsCacheService.CACHE_DURATION
      };

      this.memoryCache = cacheData;

      await AsyncStorage.setItem(ParkingLotsCacheService.CACHE_KEY, JSON.stringify(cacheData));
    } catch (error) {
      console.error('ParkingLotsCacheService: Error saving cache:', error);
    }
  }

  public async invalidateCache(): Promise<void> {
    try {
      this.memoryCache = null;
      await AsyncStorage.removeItem(ParkingLotsCacheService.CACHE_KEY);
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error invalidating cache:', error);
    }
  }

  public async forceRefresh(): Promise<ParkingLot[]> {
    await this.invalidateCache();
    return await this.getParkingLots();
  }

  public async getCacheStatus(): Promise<{
    exists: boolean;
    expired: boolean;
    lotCount: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  }> {
    try {
      const cachedData = await this.getCacheFromStorage();
      
      if (!cachedData) {
        return {
          exists: false,
          expired: true,
          lotCount: 0,
          lastUpdate: null,
          expiresAt: null
        };
      }

      const isExpired = !this.isCacheValid(cachedData);
      
      return {
        exists: true,
        expired: isExpired,
        lotCount: cachedData.data.length,
        lastUpdate: new Date(cachedData.timestamp),
        expiresAt: new Date(cachedData.expireTime)
      };
    } catch (error) {
      console.error('❌ ParkingLotsCacheService: Error getting cache status:', error);
      return {
        exists: false,
        expired: true,
        lotCount: 0,
        lastUpdate: null,
        expiresAt: null
      };
    }
  }
}

export const parkingLotsCacheService = ParkingLotsCacheService.getInstance();