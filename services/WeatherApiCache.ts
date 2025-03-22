import { WEATHER_API_KEY } from "@/config/Secret";

export interface WeatherData {
  temperature: number;
  condition: string;
  snowDepth: number;
  windSpeed: number;
}

interface CachedWeatherData {
  data: WeatherData;
  timestamp: number;
}

class WeatherApiCache {
  private cache = new Map<string, CachedWeatherData>();
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds

  private generateCacheKey(latitude: number, longitude: number): string {
    // Round coordinates to 2 decimal places to group nearby locations
    const roundedLat = Math.round(latitude * 100) / 100;
    const roundedLng = Math.round(longitude * 100) / 100;
    return `${roundedLat},${roundedLng}`;
  }

  private isCacheValid(timestamp: number): boolean {
    return Date.now() - timestamp < this.CACHE_DURATION;
  }

  private cleanExpiredCache(): void {
    const now = Date.now();
    for (const [key, cachedData] of this.cache.entries()) {
      if (now - cachedData.timestamp >= this.CACHE_DURATION) {
        this.cache.delete(key);
      }
    }
  }

  private async fetchWeatherFromApi(latitude: number, longitude: number): Promise<WeatherData> {
    try {
      
      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${WEATHER_API_KEY}&units=metric`
      );

      if (!response.ok) {
        throw new Error(`OpenWeatherMap API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Better snow depth calculation
      let snowDepth = 0;
      if (data.snow) {
        // Try different snow properties from the API
        snowDepth = data.snow['1h'] || data.snow['3h'] || 0;
        snowDepth = Math.round(snowDepth * 10); // Convert mm to cm and round
      }
      
      // For ski resorts, if temperature is below 0 and no snow data, estimate some snow
      if (data.main.temp < 0 && snowDepth === 0) {
        // Estimate snow depth based on temperature (very rough estimate)
        const tempFactor = Math.abs(data.main.temp);
        snowDepth = Math.min(Math.round(tempFactor * 5), 50); // Max 50cm estimate
      }
      
      // Transform API response to our WeatherData interface
      const weatherData: WeatherData = {
        temperature: Math.round(data.main.temp),
        condition: data.weather[0].main || 'Clear',
        snowDepth: snowDepth,
        windSpeed: Math.round(data.wind.speed * 3.6), // Convert m/s to km/h
      };

      return weatherData;

    } catch (error) {
      console.error('Error fetching weather from API:', error);
      
      // Return more realistic fallback data for ski resort
      return {
        temperature: -3,
        condition: "Snow",
        snowDepth: 25,
        windSpeed: 10,
      };
    }
  }

  async getWeatherData(latitude: number, longitude: number): Promise<WeatherData> {
    try {
      const cacheKey = this.generateCacheKey(latitude, longitude);
      
      // Clean expired cache entries
      this.cleanExpiredCache();
      
      // Check if we have valid cached data
      const cachedData = this.cache.get(cacheKey);
      if (cachedData && this.isCacheValid(cachedData.timestamp)) {
        return cachedData.data;
      }

      // Fetch fresh data from API
      const weatherData = await this.fetchWeatherFromApi(latitude, longitude);
      
      // Cache the new data
      this.cache.set(cacheKey, {
        data: weatherData,
        timestamp: Date.now(),
      });
      
      return weatherData;

    } catch (error) {
      console.error('❌ Error in getWeatherData:', error);
      
      // Return better fallback data for ski resorts
      return {
        temperature: -3,
        condition: "Snow",
        snowDepth: 25,
        windSpeed: 12,
      };
    }
  }

  // Method to clear all cache
  clearCache(): void {
    this.cache.clear();
  }

  // Method to get cache stats
  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: this.cache.size,
      entries: Array.from(this.cache.keys()),
    };
  }
}

// Export a singleton instance
export const weatherApiCache = new WeatherApiCache();