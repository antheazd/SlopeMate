import { alertsCacheService, Alert } from './AlertsCacheService';
import { parkingLotsCacheService, ParkingLot } from './ParkingLotsCacheService';
import { busStopsCacheService, BusStop } from './BusStopsCacheService';

export type LocationData = Alert | ParkingLot | BusStop;
export type LocationType = 'alerts' | 'parking_lots' | 'bus_stops';

interface CacheStatus {
  alerts: {
    exists: boolean;
    expired: boolean;
    count: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  };
  parkingLots: {
    exists: boolean;
    expired: boolean;
    count: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  };
  busStops: {
    exists: boolean;
    expired: boolean;
    count: number;
    lastUpdate: Date | null;
    expiresAt: Date | null;
  };
}

export class UserAddedLocationsCacheManager {
  private static instance: UserAddedLocationsCacheManager;

  private constructor() {}

  public static getInstance(): UserAddedLocationsCacheManager {
    if (!UserAddedLocationsCacheManager.instance) {
      UserAddedLocationsCacheManager.instance = new UserAddedLocationsCacheManager();
    }
    return UserAddedLocationsCacheManager.instance;
  }

  public async getAllLocationData(): Promise<{
    alerts: Alert[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {
      const [alerts, parkingLots, busStops] = await Promise.all([
        alertsCacheService.getAlerts(),
        parkingLotsCacheService.getParkingLots(),
        busStopsCacheService.getBusStops()
      ]);
      
      return { alerts, parkingLots, busStops };
    } catch (error) {
      console.error('userAddedlocationsCacheManager: Error fetching all location data:', error);
      throw error;
    }
  }

  public async getLocationDataInBounds(
    maxLat: number,
    minLat: number, 
    maxLng: number,
    minLng: number
  ): Promise<{
    alerts: Alert[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {
      const [allAlerts, allParkingLots, allBusStops] = await Promise.all([
        alertsCacheService.getAlerts(),
        parkingLotsCacheService.getParkingLots(),
        busStopsCacheService.getBusStops()
      ]);

      const alerts = allAlerts.filter(alert => 
        alert.lat >= minLat && alert.lat <= maxLat &&
        alert.lng >= minLng && alert.lng <= maxLng
      );

      const parkingLots = allParkingLots.filter(lot => 
        lot.lat >= minLat && lot.lat <= maxLat &&
        lot.lng >= minLng && lot.lng <= maxLng
      );

      const busStops = allBusStops.filter(stop => 
        stop.lat >= minLat && stop.lat <= maxLat &&
        stop.lng >= minLng && stop.lng <= maxLng
      );
      
      return { alerts, parkingLots, busStops };
    } catch (error) {
      console.error('❌ LocationCacheManager: Error fetching bounded locations:', error);
      throw error;
    }
  }

  public async getLocationDataNearPosition(
    latitude: number, 
    longitude: number, 
    radiusKm: number = 10
  ): Promise<{
    alerts: Alert[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {
      const [alerts, parkingLots, busStops] = await Promise.all([
        alertsCacheService.getAlertsNearLocation(latitude, longitude, radiusKm),
        parkingLotsCacheService.getParkingLotsNearLocation(latitude, longitude, radiusKm),
        busStopsCacheService.getBusStopsNearLocation(latitude, longitude, radiusKm)
      ]);
      
      return { alerts, parkingLots, busStops };
    } catch (error) {
      console.error('❌ userAddedlocationsCacheManager: Error fetching nearby locations:', error);
      throw error;
    }
  }

  public async getLocationDataByUser(userId: string): Promise<{
    alerts: Alert[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {
      const [alerts, parkingLots, busStops] = await Promise.all([
        alertsCacheService.getAlertsByUser(userId),
        parkingLotsCacheService.getParkingLotsByUser(userId),
        busStopsCacheService.getBusStopsByUser(userId)
      ]);
      
      return { alerts, parkingLots, busStops };
    } catch (error) {
      console.error('❌ userAddedlocationsCacheManager: Error fetching user locations:', error);
      throw error;
    }
  }

  public async searchLocations(searchTerm: string): Promise<{
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {      
      const [parkingLots, busStops] = await Promise.all([
        parkingLotsCacheService.searchParkingLots(searchTerm),
        busStopsCacheService.searchBusStops(searchTerm)
      ]);
      
      return { parkingLots, busStops };
    } catch (error) {
      console.error('userAddedlocationsCacheManager: Error searching locations:', error);
      throw error;
    }
  }

  public async getAllCacheStatus(): Promise<CacheStatus> {
    try {
      const [alertsStatus, parkingLotsStatus, busStopsStatus] = await Promise.all([
        alertsCacheService.getCacheStatus(),
        parkingLotsCacheService.getCacheStatus(),
        busStopsCacheService.getCacheStatus()
      ]);

      return {
        alerts: {
          exists: alertsStatus.exists,
          expired: alertsStatus.expired,
          count: alertsStatus.alertCount,
          lastUpdate: alertsStatus.lastUpdate,
          expiresAt: alertsStatus.expiresAt
        },
        parkingLots: {
          exists: parkingLotsStatus.exists,
          expired: parkingLotsStatus.expired,
          count: parkingLotsStatus.lotCount,
          lastUpdate: parkingLotsStatus.lastUpdate,
          expiresAt: parkingLotsStatus.expiresAt
        },
        busStops: {
          exists: busStopsStatus.exists,
          expired: busStopsStatus.expired,
          count: busStopsStatus.stopCount,
          lastUpdate: busStopsStatus.lastUpdate,
          expiresAt: busStopsStatus.expiresAt
        }
      };
    } catch (error) {
      console.error('❌ userAddedlocationsCacheManager: Error getting cache status:', error);
      throw error;
    }
  }

  public async invalidateAllCaches(): Promise<void> {
    try {      
      await Promise.all([
        alertsCacheService.invalidateCache(),
        parkingLotsCacheService.invalidateCache(),
        busStopsCacheService.invalidateCache()
      ]);

    } catch (error) {
      console.error('❌ userAddedlocationsCacheManager: Error invalidating caches:', error);
      throw error;
    }
  }

  public async forceRefreshAllCaches(): Promise<{
    alerts: Alert[];
    parkingLots: ParkingLot[];
    busStops: BusStop[];
  }> {
    try {      
      const [alerts, parkingLots, busStops] = await Promise.all([
        alertsCacheService.forceRefresh(),
        parkingLotsCacheService.forceRefresh(),
        busStopsCacheService.forceRefresh()
      ]);
      
      return { alerts, parkingLots, busStops };
    } catch (error) {
      console.error('userAddedlocationsCacheManager: Error refreshing caches:', error);
      throw error;
    }
  }

  public async addLocation(
    type: LocationType,
    locationData: Omit<LocationData, 'id' | 'created_at'>
  ): Promise<LocationData> {
    try {
      switch (type) {
        case 'alerts':
          return await alertsCacheService.addAlert(locationData as Omit<Alert, 'id' | 'created_at'>);
        case 'parking_lots':
          return await parkingLotsCacheService.addParkingLot(locationData as Omit<ParkingLot, 'id' | 'created_at'>);
        case 'bus_stops':
          return await busStopsCacheService.addBusStop(locationData as Omit<BusStop, 'id' | 'created_at'>);
        default:
          throw new Error(`Unknown location type: ${type}`);
      }
    } catch (error) {
      console.error(`❌ userAddedlocationsCacheManager: Error adding ${type}:`, error);
      throw error;
    }
  }

  public async updateLocation(
    type: LocationType,
    id: number,
    updates: Partial<Omit<LocationData, 'id' | 'created_at'>>
  ): Promise<LocationData> {
    try {      
      switch (type) {
        case 'alerts':
          return await alertsCacheService.updateAlert(id, updates as Partial<Omit<Alert, 'id' | 'created_at'>>);
        case 'parking_lots':
          return await parkingLotsCacheService.updateParkingLot(id, updates as Partial<Omit<ParkingLot, 'id' | 'created_at'>>);
        case 'bus_stops':
          return await busStopsCacheService.updateBusStop(id, updates as Partial<Omit<BusStop, 'id' | 'created_at'>>);
        default:
          throw new Error(`Unknown location type: ${type}`);
      }
    } catch (error) {
      console.error(`❌ userAddedlocationsCacheManager: Error updating ${type}:`, error);
      throw error;
    }
  }

  public async deleteLocation(type: LocationType, id: number): Promise<void> {
    try {
      
      switch (type) {
        case 'alerts':
          await alertsCacheService.deleteAlert(id);
          break;
        case 'parking_lots':
          await parkingLotsCacheService.deleteParkingLot(id);
          break;
        case 'bus_stops':
          await busStopsCacheService.deleteBusStop(id);
          break;
        default:
          throw new Error(`Unknown location type: ${type}`);
      }
      
    } catch (error) {
      console.error(`❌ userAddedlocationsCacheManager: Error deleting ${type}:`, error);
      throw error;
    }
  }

  public async getLocationStatistics(): Promise<{
    totalLocations: number;
    alertsCount: number;
    parkingLotsCount: number;
    busStopsCount: number;
    cacheHealth: {
      alertsCacheHealthy: boolean;
      parkingLotsCacheHealthy: boolean;
      busStopsCacheHealthy: boolean;
      overallHealthy: boolean;
    };
  }> {
    try {
      const cacheStatus = await this.getAllCacheStatus();
      
      const alertsCount = cacheStatus.alerts.count;
      const parkingLotsCount = cacheStatus.parkingLots.count;
      const busStopsCount = cacheStatus.busStops.count;
      const totalLocations = alertsCount + parkingLotsCount + busStopsCount;

      const alertsCacheHealthy = cacheStatus.alerts.exists && !cacheStatus.alerts.expired;
      const parkingLotsCacheHealthy = cacheStatus.parkingLots.exists && !cacheStatus.parkingLots.expired;
      const busStopsCacheHealthy = cacheStatus.busStops.exists && !cacheStatus.busStops.expired;
      const overallHealthy = alertsCacheHealthy && parkingLotsCacheHealthy && busStopsCacheHealthy;

      return {
        totalLocations,
        alertsCount,
        parkingLotsCount,
        busStopsCount,
        cacheHealth: {
          alertsCacheHealthy,
          parkingLotsCacheHealthy,
          busStopsCacheHealthy,
          overallHealthy
        }
      };
    } catch (error) {
      console.error('❌ UserAddedLocationsCacheManager: Error getting statistics:', error);
      throw error;
    }
  }
}

export const userAddedlocationsCacheManager = UserAddedLocationsCacheManager.getInstance();