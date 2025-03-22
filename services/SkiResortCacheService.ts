import { supabase } from '@/utils/supabase/client';

interface Resort {
  id: string;
  name: string;
  country: string;
  countryId: number;
  region?: string;
  continent: string;
  continentId: number;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  difficulty: {
    novice: number;
    beginner: number;
    intermediate: number;
    advanced: number;
    expert: number;
  };
  lifts?: {
    total: number;
    gondolas: number;
  };
  slopeNumbers?: {
    total: number;
  };
  baseElevation?: number;
  peakElevation?: number;
  liftTypes: string[];
  amenities?: {
    snowpark?: boolean;
    nightSkiing?: boolean;
    sledding?: boolean;
  };
  rating?: number;
  photoUrl?: string;
  status?: string;
  dataSource?: string;
  distance?: number;
}

interface Country {
  id: number;
  name: string;
  continent_id: number;
}

interface Continent {
  id: number;
  name: string;
}

interface CacheData {
  resorts: Resort[];
  countries: Country[];
  continents: Continent[];
  timestamp: number;
  version: string;
}

class SkiResortCacheService {
  private static instance: SkiResortCacheService;
  private cache: CacheData | null = null;
  private readonly CACHE_KEY = 'resorts_cache_v1';
  private readonly CACHE_DURATION = 30 * 60 * 1000; // 30 minuutes u milisec
  private readonly CACHE_VERSION = '1.0.0';
  private loading = false;
  private loadingPromise: Promise<CacheData> | null = null;

  private constructor() {
    this.loadFromLocalStorage();
  }

  public static getInstance(): SkiResortCacheService {
    if (!SkiResortCacheService.instance) {
      SkiResortCacheService.instance = new SkiResortCacheService();
    }
    return SkiResortCacheService.instance;
  }

  public async getResorts(): Promise<Resort[]> {
    const data = await this.getResortsData();
    return data.resorts;
  }

  public async getCountries(): Promise<Country[]> {
    const data = await this.getResortsData();
    return data.countries;
  }

  public async getContinents(): Promise<Continent[]> {
    const data = await this.getResortsData();
    return data.continents;
  }

  public async forceRefresh(): Promise<{ resorts: Resort[]; countries: Country[]; continents: Continent[] }> {
    this.cache = null;
    this.clearLocalStorage();
    const data = await this.getResortsData();
    return {
      resorts: data.resorts,
      countries: data.countries,
      continents: data.continents
    };
  }

  public async isOnline(): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('continents')
        .select('id')
        .limit(1);
      
      return !error;
    } catch (error) {
      console.error('❌ Network check failed:', error);
      return false;
    }
  }

  public getCacheInfo(): { 
    isValid: boolean; 
    age: number; 
    version: string; 
    hasData: boolean;
    resortsCount: number;
  } | null {
    if (!this.cache) {
      return null;
    }

    const now = Date.now();
    const age = now - this.cache.timestamp;
    const isValid = age < this.CACHE_DURATION && this.cache.version === this.CACHE_VERSION;

    return {
      isValid,
      age: Math.round(age / 1000 / 60), // in minutes
      version: this.cache.version,
      hasData: this.cache.resorts.length > 0,
      resortsCount: this.cache.resorts.length
    };
  }


  private async getResortsData(): Promise<CacheData> {
    if (this.loading && this.loadingPromise) {
      return this.loadingPromise;
    }

    if (this.isCacheValid()) {
      return this.cache!;
    }

    this.loading = true;
    this.loadingPromise = this.fetchFreshData();

    try {
      const freshData = await this.loadingPromise;
      this.cache = freshData;
      this.saveToLocalStorage(freshData);
      return freshData;
    } finally {
      this.loading = false;
      this.loadingPromise = null;
    }
  }

  private isCacheValid(): boolean {
    if (!this.cache) {
      return false;
    }

    const now = Date.now();
    const cacheAge = now - this.cache.timestamp;
    const isValid = cacheAge < this.CACHE_DURATION && this.cache.version === this.CACHE_VERSION;

    if (!isValid) {
      console.log(`Cache invalid - Age: ${Math.round(cacheAge / 1000 / 60)}min, Version: ${this.cache.version}`);
    }

    return isValid;
  }

  private async fetchFreshData(): Promise<CacheData> {
    try {
      const [resortsData, countriesData, continentsData] = await Promise.all([
        this.fetchResorts(),
        this.fetchCountries(),
        this.fetchContinents()
      ]);

      const cacheData: CacheData = {
        resorts: resortsData,
        countries: countriesData,
        continents: continentsData,
        timestamp: Date.now(),
        version: this.CACHE_VERSION
      };

      return cacheData;

    } catch (error) {
      console.error('Error fetching fresh data:', error);
      throw error;
    }
  }

  private async fetchResorts(): Promise<Resort[]> {
    const { data: allResortsData, error } = await supabase
      .from('ski_resorts')
      .select(`
        *,
        countries!ski_resorts_country_id_fkey (
          id,
          name,
          continent_id,
          continents!countries_continent_id_fkey (
            id,
            name
          )
        )
      `);

    if (error) {
      console.error('❌ Error fetching resorts:', error.message);
      throw new Error(`Failed to load resort data: ${error.message}`);
    }

    if (!allResortsData || allResortsData.length === 0) {
      return [];
    }

    const activeResorts = allResortsData.filter(resort => 
      resort.abandoned === false || 
      resort.abandoned === null || 
      resort.abandoned === undefined
    );

    const transformedResorts: Resort[] = activeResorts.map(resort => {
      const lat = Number(resort.lat) || 0;
      const lng = Number(resort.lng) || 0;
      
      return {
        id: resort.id?.toString() || Math.random().toString(),
        name: resort.name || resort.original_resort_name || 'Unknown Resort',
        country: resort.countries?.name || 'Unknown Country',
        countryId: resort.country_id || 0,
        region: resort.regionId ? `Region ${resort.regionId}` : '',
        continent: resort.countries?.continents?.name || 'Unknown Continent',
        continentId: resort.countries?.continent_id || 0,
        coordinates: {
          latitude: lat,
          longitude: lng
        },
        difficulty: {
          novice: Number(resort.novice_slopes) || 0,
          beginner: Number(resort.beginner_slopes) || 0,
          intermediate: Number(resort.intermediate_slopes) || 0,
          advanced: Number(resort.advanced_slopes) || 0,
          expert: Number(resort.expert_slopes) || 0
        },
        lifts: {
          total: (Number(resort.gondola_lift) || 0) + 
                 (Number(resort.chair_lift) || 0) + 
                 (Number(resort.t_bar_lift) || 0) + 
                 (Number(resort.drag_lift) || 0) + 
                 (Number(resort.funicular_lift) || 0) + 
                 (Number(resort.magic_carpet_lift) || 0),
          gondolas: Number(resort.gondola_lift) || 0
        },
        slopeNumbers: {
          total: (Number(resort.novice_slopes) || 0) + 
                 (Number(resort.beginner_slopes) || 0) + 
                 (Number(resort.intermediate_slopes) || 0) + 
                 (Number(resort.advanced_slopes) || 0) + 
                 (Number(resort.expert_slopes) || 0)
        },
        baseElevation: undefined,
        peakElevation: undefined,
        liftTypes: [
          ...(resort.gondola_lift > 0 ? ['gondola'] : []),
          ...(resort.chair_lift > 0 ? ['chairlift'] : []),
          ...(resort.t_bar_lift > 0 ? ['tbar'] : []),
          ...(resort.drag_lift > 0 ? ['drag_lift'] : []),
          ...(resort.funicular_lift > 0 ? ['funicular'] : []),
          ...(resort.magic_carpet_lift > 0 ? ['magic_carpet'] : [])
        ],
        amenities: {
          snowpark: false,
          nightSkiing: false,
          sledding: false
        },
        rating: Number(resort.rating) || 3.5,
        photoUrl: undefined,
        status: resort.abandoned ? 'abandoned' : 'active',
        dataSource: 'Supabase (Cached)',
        distance: undefined
      };
    });

    return transformedResorts;
  }

  private async fetchCountries(): Promise<Country[]> {
    const { data: countriesData, error: countriesError } = await supabase
      .from('countries')
      .select('*')
      .order('name');
    
    if (countriesError) {
      console.error('❌ Error loading countries:', countriesError);
      throw new Error(`Failed to load countries: ${countriesError.message}`);
    }
    
    return countriesData || [];
  }

  private async fetchContinents(): Promise<Continent[]> {
    const { data: continentsData, error: continentsError } = await supabase
      .from('continents')
      .select('*')
      .order('name');
    
    if (continentsError) {
      console.error('❌ Error loading continents:', continentsError);
      throw new Error(`Failed to load continents: ${continentsError.message}`);
    }
    
    return continentsData || [];
  }

  private saveToLocalStorage(data: CacheData): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const jsonData = JSON.stringify(data);
        localStorage.setItem(this.CACHE_KEY, jsonData);
      }
    } catch (error) {
      console.error('Error saving cache to localStorage:', error);
    }
  }

  private loadFromLocalStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const jsonData = localStorage.getItem(this.CACHE_KEY);
        if (jsonData) {
          this.cache = JSON.parse(jsonData) as CacheData;
        }
      }
    } catch (error) {
      console.error('❌ Error loading cache from localStorage:', error);
      this.cache = null;
    }
  }

  private clearLocalStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.removeItem(this.CACHE_KEY);
      }
    } catch (error) {
      console.error('❌ Error clearing cache from localStorage:', error);
    }
  }
}

export const resortCacheService = SkiResortCacheService.getInstance();

export type { Resort, Country, Continent, CacheData };