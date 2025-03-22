export interface UserData {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  profilePhotoUrl?: string;
  mapType: number;
  showLifts: boolean;
  showSlopes: boolean;
  showBusStops: boolean;
  showParkingLots: boolean;
  showAlerts: boolean;
}

export interface UserLocation {
  lat: number;
  lng: number;
}

export interface GroupLocation {
  out_user_id: string;
  firstName?: string;
  lastname?: string;
  lastName?: string;
  firstname?: string;
  profilePhotoUrl?: string;
  latitude: number;
  longitude: number;
  location_time: string;
  lastSeen: 'active' | 'inactive';
  is_active: boolean;
}

export interface WebViewMessage {
  type: 'map_ready' | 'go_to_user_location' | 'request_location' | 'go_back' | 'map_error';
  center?: [number, number];
  zoom?: number;
  isFromResort?: boolean;
  error?: string;
}

export interface ResortCoordinates {
  lat: number;
  lng: number;
  name: string;
}