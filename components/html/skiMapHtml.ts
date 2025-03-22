import { ResortCoordinates } from '../dataTypes/SkiMapDataTypes';
import { UserData } from '../dataTypes/SkiMapDataTypes'; 



export class SkiMapHtml {
  static generateMapHtml(
    showBackButton: boolean,
    resortCoordinates: ResortCoordinates | null,
    userPreferences: Pick<UserData, 'mapType' | 'showLifts' | 'showSlopes' | 'showBusStops' | 'showParkingLots' | 'showAlerts'>,
    mapboxToken: string
  ): string {
    const resortData = resortCoordinates
      ? `{
      lat: ${resortCoordinates.lat},
      lng: ${resortCoordinates.lng},
      name: "${resortCoordinates.name.replace(/"/g, '\\"')}"
    }`
      : 'null';

    // Convert user preferences to JSON string for initial setup
    const userPreferencesJson = JSON.stringify({
      mapType: userPreferences.mapType,
      showLifts: userPreferences.showLifts,
      showSlopes: userPreferences.showSlopes,
      showBusStops: userPreferences.showBusStops,
      showParkingLots: userPreferences.showParkingLots,
      showAlerts: userPreferences.showAlerts
    });

    const loadSkiResortsFromCache = `
      const loadSkiResortsFromCache = async () => {
        try {
          const response = await window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'REQUEST_SKI_RESORTS',
            bounds: map.getBounds()
          }));
        } catch (error) {
          console.error('❌ Error requesting ski resorts from cache:', error);
        }
      };
    `;

    const mapStyle = userPreferences.mapType === 1 ? 'mapbox://styles/mapbox/satellite-v9' :
                    userPreferences.mapType === 2 ? 'mapbox://styles/mapbox/satellite-streets-v12' :
                    'mapbox://styles/mapbox/outdoors-v11';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Ski Map in WebView</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link href="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.css" rel="stylesheet" />
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; }
    .mapboxgl-popup-content { 
      padding: 12px; 
      max-width: 320px; 
      max-height: 300px; 
      overflow-y: auto; 
      box-shadow: 0 2px 8px rgba(0,0,0,0.15); 
    }
    .popup-content { font-size: 13px; line-height: 1.4; }
    .popup-title { font-weight: bold; margin-bottom: 8px; font-size: 16px; color: #333; }
    .popup-details { margin-top: 8px; }
    .popup-detail-row { display: flex; justify-content: space-between; margin-bottom: 4px; align-items: center; }
    .popup-detail-label { font-weight: 600; color: #555; min-width: 80px; }
    .popup-detail-value { color: #333; flex: 1; text-align: right; }
    
    .difficulty-badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      color: white;
      font-weight: bold;
      font-size: 11px;
      text-transform: uppercase;
    }
    .difficulty-novice { background-color: #22c55e; }
    .difficulty-easy { background-color: #3b82f6; }
    .difficulty-intermediate { background-color: #ef4444; }
    .difficulty-advanced { background-color: #1f2937; }
    .difficulty-expert { background-color: #000000; }
    .difficulty-unknown { background-color: #6b7280; }
    
    .piste-status {
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 10px;
      font-weight: bold;
      text-transform: uppercase;
    }
    .piste-status.open { background-color: #22c55e; color: white; }
    .piste-status.closed { background-color: #ef4444; color: white; }
    .piste-status.unknown { background-color: #6b7280; color: white; }
    
    .lift-type-badge {
      background-color: #f3f4f6;
      color: #374151;
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 11px;
      font-weight: 500;
    }

    .parking-lot-marker {
      width: 20px;
      height: 20px;
      background-color: #2563eb;
      border-radius: 50%;
      border: 2px solid white;
      cursor: pointer;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: bold;
      color: white;
    }

    .parking-lot-marker::before {
      content: 'P';
    }

    .bus-stop-marker {
      width: 20px;
      height: 20px;
      background-color: #f59e0b;
      border-radius: 50%;
      border: 2px solid white;
      cursor: pointer;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: bold;
      color: white;
    }

    .bus-stop-marker::before {
      content: 'B';
    }

    .alert-marker {
      width: 20px;
      height: 20px;
      background-color: #ef4444;
      border-radius: 50%;
      border: 2px solid white;
      cursor: pointer;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: bold;
      color: white;
    }

    .alert-marker::before {
      content: '!';
    }
    
    .resort-marker {
      width: 15px;
      height: 15px;
      background-color: #ff6b35;
      border-radius: 50%;
      border: 2px solid white;
      cursor: pointer;
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    }

    .group-user-marker {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      background-size: cover;
      background-position: center;
      background-color: #f0f0f0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: bold;
      color: #333;
      font-size: 14px;
      position: relative;
    }

    .group-user-marker.active {
      border: 3px solid #4CAF50;
    }

    .group-user-marker.inactive {
      border: 3px solid #999999;
      opacity: 0.8;
    }

    .group-user-marker::after {
      content: '';
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 12px;
      height: 12px;
      border: 2px solid white;
      border-radius: 50%;
    }

    .group-user-marker.active::after {
      background-color: #4CAF50;
    }

    .group-user-marker.inactive::after {
      background-color: #999999;
    }

    .user-popup {
      text-align: center;
    }

    .user-popup .user-name {
      font-weight: bold;
      font-size: 16px;
      margin-bottom: 5px;
    }

    .user-popup .user-time {
      color: #666;
      font-size: 12px;
    }

    .user-popup .activity-status {
      font-size: 11px;
      font-weight: bold;
      text-transform: uppercase;
      margin-top: 5px;
    }

    .user-popup .activity-status.active {
      color: #4CAF50;
    }

    .user-popup .activity-status.inactive {
      color: #999999;
    }

    .back-button {
      position: absolute;
      top: 20px;
      left: 20px;
      width: 50px;
      height: 50px;
      background-color: white;
      border-radius: 25px;
      border: 2px solid #f0f0f0;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
      z-index: 1000;
    }
    .back-button:hover {
      background-color: #f8f8f8;
    }
    .back-button svg {
      width: 24px;
      height: 24px;
    }
    
    .mapboxgl-popup-close-button { display: none !important; }
    .mapboxgl-ctrl-group { display: none !important; }
    .mapboxgl-ctrl-top-right { display: none !important; }
    .mapboxgl-ctrl-top-left { display: none !important; }
    .mapboxgl-ctrl-bottom-right { display: none !important; }
    .mapboxgl-ctrl-bottom-left { display: none !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  
  ${showBackButton ? `
  <div class="back-button" onclick="goBack()" title="Go back">
    <svg viewBox="0 0 24 24">
      <path d="M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z" fill="#687076"/>
    </svg>
  </div>
  ` : ''}
  
  <script src="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.js"></script>
  <script>
    try {
      mapboxgl.accessToken = '${mapboxToken}';
      
      let map;
      let alertCache = {};
      let currentLocation = null;
      let skiInfrastructureCoordinates = [];
      let isInitialized = false;
      let highlightedResortMarker = null;
      let userLocationMarker = null;
      let groupUserMarkers = [];
      let pisteCache = {};
      let liftCache = {};
      let parkingCache = {};
      let busStopCache = {};
      let resortCache = {};
      let lastBounds = null;
      let lastZoom = null;
      let userPreferences = ${userPreferencesJson};

      let cachedSkiResorts = [];
      let overpassParkingMarkers = [];
      let overpassBusStopMarkers = [];

      const resortCoordinates = ${resortData};

      let userAlertMarkers = [];
      let userParkingMarkers = [];
      let userBusStopMarkers = [];

      let isLoadingData = false;
      let pendingBounds = null;
      let loadDataTimeout = null;


      window.updateSkiResortsFromCache = (resorts) => {
        cachedSkiResorts = resorts;
        
        if (getBoundsWidthInKm(map.getBounds()) > 200) {
          displaySkiResortsOnMap(resorts);
        }
      };

      const displaySkiResortsOnMap = (resorts) => {
      let mapboxToken = '${mapboxToken}';
        
        const features = resorts.map(resort => ({
          type: 'Feature',
          properties: {
            id: resort.id,
            name: resort.name,
            country: resort.country,
            continent: resort.continent,
            rating: resort.rating,
            dataSource: resort.dataSource
          },
          geometry: {
            type: 'Point',
            coordinates: [resort.coordinates.longitude, resort.coordinates.latitude]
          }
        }));

        if (map.getSource('ski-resorts-data')) {
          if (map.getLayer('clusters')) {
            map.setPaintProperty('clusters', 'circle-opacity', 0);
            map.setPaintProperty('unclustered-point', 'circle-opacity', 0);
            map.setPaintProperty('cluster-count', 'text-opacity', 0);
          }
          
          map.getSource('ski-resorts-data').setData({
            type: 'FeatureCollection',
            features: features
          });
          
          // Animiraj fade in
          setTimeout(() => {
            if (map.getLayer('clusters')) {
              map.setPaintProperty('clusters', 'circle-opacity', 1);
              map.setPaintProperty('unclustered-point', 'circle-opacity', 1);
              map.setPaintProperty('cluster-count', 'text-opacity', 1);
            }
          }, 100);
        }
      };

      const getCacheKey = (bbox, type) => {
        return \`\${type}_\${bbox.join('_')}\`;
      };
    
      const expandBounds = (bounds, factor = 0.5) => {
        const southWest = bounds.getSouthWest();
        const northEast = bounds.getNorthEast();
        const latDiff = (northEast.lat - southWest.lat) * factor;
        const lngDiff = (northEast.lng - southWest.lng) * factor;
        return [
          southWest.lat - latDiff,
          southWest.lng - lngDiff,
          northEast.lat + latDiff,
          northEast.lng + lngDiff
        ];
      };

      const getBoundsWidthInKm = (bounds) => {
        const southWest = bounds.getSouthWest();
        const northEast = bounds.getNorthEast();
        const lat = (southWest.lat + northEast.lat) / 2;
        const latDiff = Math.abs(northEast.lat - southWest.lat);
        const lngDiff = Math.abs(northEast.lng - southWest.lng);
        const kmPerLatDegree = 111;
        const kmPerLngDegree = 111 * Math.cos(lat * Math.PI / 180);
        const widthKm = Math.max(
          latDiff * kmPerLatDegree,
          lngDiff * kmPerLngDegree
        );
        return widthKm;
      };

      const clearUserMarkers = (markersArray) => {
        markersArray.forEach(marker => marker.remove());
        markersArray.length = 0;
      };

      const sendBoundsChange = () => {
        if (map && isInitialized) {
          const bounds = map.getBounds();
          const boundsData = {
            north: bounds.getNorth(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            west: bounds.getWest()
          };
          
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'MAP_BOUNDS_CHANGED',
            bounds: boundsData
          }));
        }
      };

      const shouldShowMarkers = () => {
        if (!map) return false;
        const bounds = map.getBounds();
        const boundsWidthKm = getBoundsWidthInKm(bounds);
        return boundsWidthKm <= 200; 
      };

      window.updateUserAlerts = (alerts) => {
        if (!userPreferences.showAlerts  || !shouldShowMarkers()) {
          return;
        }
        
        clearUserMarkers(userAlertMarkers);
        
        alerts.forEach((alert, index) => {
          const markerElement = document.createElement('div');
          markerElement.className = 'alert-marker';
          
          markerElement.style.cssText = \`
            cursor: pointer;
            pointer-events: auto;
          \`;
          
          const marker = new mapboxgl.Marker(markerElement)
            .setLngLat([alert.lng, alert.lat])
            .addTo(map);
          
          markerElement.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            const existingPopups = document.querySelectorAll('.mapboxgl-popup');
            existingPopups.forEach(popup => popup.remove());
            
            const popupContent = \`
              <div class="popup-content">
                <div class="popup-title">⚠️ \${(alert.description || alert.name || 'User Alert').replace(/"/g, '&quot;')}</div>
                <div class="popup-details">
                  <div class="popup-detail-row">
                    <span class="popup-detail-label">Created:</span>
                    <span class="popup-detail-value">\${new Date(alert.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                  Source: User Report
                </div>
              </div>
            \`;

            setTimeout(() => {
              const popup = new mapboxgl.Popup({
                offset: 25,
                closeButton: false,
                maxWidth: '320px',
                anchor: 'bottom',
                className: 'user-alert-popup'
              })
                .setLngLat([alert.lng, alert.lat])
                .setHTML(popupContent)
                .addTo(map);
            }, 10);
          });
          
          markerElement.addEventListener('mouseenter', () => {
            markerElement.style.filter = 'brightness(1.2)';
          });
          
          markerElement.addEventListener('mouseleave', () => {
            markerElement.style.filter = 'brightness(1)';
          });
          
          userAlertMarkers.push(marker);
        });
      };

      window.updateUserParking = (parkingLots) => {        
        if (!userPreferences.showParkingLots   || !shouldShowMarkers()) {
          return;
        }
        
        clearUserMarkers(userParkingMarkers);
        
        parkingLots.forEach(lot => {
          const markerElement = document.createElement('div');
          markerElement.className = 'parking-lot-marker';
          
          markerElement.style.cssText = \`
            cursor: pointer;
            pointer-events: auto;
          \`;
          
          const marker = new mapboxgl.Marker(markerElement)
            .setLngLat([lot.lng, lot.lat])
            .addTo(map);
          
          markerElement.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            const existingPopups = document.querySelectorAll('.mapboxgl-popup');
            existingPopups.forEach(popup => popup.remove());
            
            const popupContent = \`
              <div class="popup-content">
                <div class="popup-title">🅿️ \${(lot.name || 'User Parking').replace(/"/g, '&quot;')}</div>
                <div class="popup-details">
                  <div class="popup-detail-row">
                    <span class="popup-detail-label">Created:</span>
                    <span class="popup-detail-value">\${new Date(lot.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                  Source: User Added
                </div>
              </div>
            \`;

            setTimeout(() => {
              const popup = new mapboxgl.Popup({
                offset: 25,
                closeButton: false,
                maxWidth: '320px',
                anchor: 'bottom'
              })
                .setLngLat([lot.lng, lot.lat])
                .setHTML(popupContent)
                .addTo(map);
            }, 10);
          });
          
          markerElement.addEventListener('mouseenter', () => {
            markerElement.style.filter = 'brightness(1.2)';
          });
          
          markerElement.addEventListener('mouseleave', () => {
            markerElement.style.filter = 'brightness(1)';
          });
          
          userParkingMarkers.push(marker);
        });
      };

      window.updateUserBusStops = (busStops) => {
        if (!userPreferences.showBusStops  || !shouldShowMarkers()) {
          return;
        }
        
        clearUserMarkers(userBusStopMarkers);
        
        busStops.forEach((stop, index) => {
          const markerElement = document.createElement('div');
          markerElement.className = 'bus-stop-marker';
          
          markerElement.style.cssText = \`
            cursor: pointer;
            pointer-events: auto;
          \`;
          
          const marker = new mapboxgl.Marker(markerElement) // Default anchor je 'bottom'
            .setLngLat([stop.lng, stop.lat])
            .addTo(map);
          
          markerElement.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            const existingPopups = document.querySelectorAll('.mapboxgl-popup');
            existingPopups.forEach(popup => popup.remove());
            
            const popupContent = \`
              <div class="popup-content">
                <div class="popup-title">🚌 \${(stop.name || stop.description || 'Bus Stop').replace(/"/g, '&quot;')}</div>
                <div class="popup-details">
                  <div class="popup-detail-row">
                    <span class="popup-detail-label">Created:</span>
                    <span class="popup-detail-value">\${new Date(stop.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                  Source: User Added
                </div>
              </div>
            \`;
            
            setTimeout(() => {
              const popup = new mapboxgl.Popup({
                offset: 25,
                closeButton: false,
                maxWidth: '320px',
                anchor: 'bottom',
                className: 'user-alert-popup'
              })
                .setLngLat([stop.lng, stop.lat])
                .setHTML(popupContent)
                .addTo(map);
                
            }, 10);
          });
          
          markerElement.addEventListener('mouseenter', () => {
            markerElement.style.filter = 'brightness(1.2)';
          });
          
          markerElement.addEventListener('mouseleave', () => {
            markerElement.style.filter = 'brightness(1)';
          });
          
          userBusStopMarkers.push(marker);
        });
      };

      let debounceTimer;
      const debouncedLoadSkiData = (bounds) => {
      if (loadDataTimeout) {
        clearTimeout(loadDataTimeout);
      }
      
      pendingBounds = bounds;
      
      loadDataTimeout = setTimeout(() => {
        if (!isLoadingData && pendingBounds) {
          loadSkiDataOptimized(pendingBounds);
          pendingBounds = null;
        }
      }, 500); // 500ms debounce
    };

    const debounceLoadSkiData = () => {
      if (isInitialized) {
        const bounds = map.getBounds();
        debouncedLoadSkiData(bounds);
        sendBoundsChange();
      }
    };


      const initializeMap = () => {
        const initialCenter = [15.98, 45.81];
        const initialZoom = 10;

        map = new mapboxgl.Map({
          container: 'map',
          style: '${mapStyle}',
          center: initialCenter,
          zoom: initialZoom,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
          logoPosition: 'bottom-left'
        });

        map.on('load', () => {
          setupMapLayers();

          try {
            const cachedResorts = localStorage.getItem(getCacheKey(expandBounds(map.getBounds()), 'resorts'));
            const cachedParking = localStorage.getItem(getCacheKey(expandBounds(map.getBounds()), 'parking'));
            if (cachedResorts) {
              resortCache[getCacheKey(expandBounds(map.getBounds()), 'resorts')] = JSON.parse(cachedResorts);
              map.getSource('ski-resorts-data').setData({
                type: 'FeatureCollection',
                features: JSON.parse(cachedResorts)
              });
            }
            if (cachedParking) {
              parkingCache[getCacheKey(expandBounds(map.getBounds()), 'parking')] = JSON.parse(cachedParking);
              map.getSource('parking-data').setData({
                type: 'FeatureCollection',
                features: JSON.parse(cachedParking)
              });
            }
          } catch (e) {
            console.warn('⚠️ Failed to load cached data:', e);
          }

          if (resortCoordinates) {
            addHighlightedResortMarker();
            map.flyTo({
              center: [resortCoordinates.lng, resortCoordinates.lat],
              zoom: 13,
              duration: 1500
            });
          }

          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'map_ready',
            center: initialCenter,
            zoom: initialZoom,
            isFromResort: !!resortCoordinates
          }));

          isInitialized = true;
          loadSkiDataOptimized(map.getBounds());
          
          setTimeout(() => {
            sendBoundsChange();
          }, 1000);
        });
        map.on('moveend', debounceLoadSkiData);
        map.on('zoomend', debounceLoadSkiData);
      };

      const addGroupUserMarker = (userLocation) => {
        try {
          const markerElement = document.createElement('div');
          const activityClass = userLocation.lastSeen || 'active';
          markerElement.className = \`group-user-marker \${activityClass}\`;
          
          if (userLocation.profilePhotoUrl) {
            markerElement.style.backgroundImage = \`url(\${userLocation.profilePhotoUrl.replace(/"/g, '\\"')})\`;
          } else {
            const firstName = userLocation.firstName || userLocation.firstname || '';
            const lastName = userLocation.lastName || userLocation.lastname || '';
            const initials = (firstName.charAt(0) + lastName.charAt(0)).toUpperCase() || '?';
            markerElement.textContent = initials;
            
            if (activityClass === 'active') {
              markerElement.style.backgroundColor = '#4CAF50';
              markerElement.style.color = 'white';
            } else {
              markerElement.style.backgroundColor = '#999999';
              markerElement.style.color = 'white';
            }
          }
          
          const marker = new mapboxgl.Marker(markerElement)
            .setLngLat([userLocation.longitude, userLocation.latitude])
            .addTo(map);

          markerElement.addEventListener('click', () => {
            const fullName = [
              userLocation.firstName || userLocation.firstname,
              userLocation.lastName || userLocation.lastname
            ].filter(name => name).join(' ') || 'Unknown User';
            
            const timeAgo = getTimeAgo(new Date(userLocation.location_time));
            const activityStatus = userLocation.lastSeen === 'active' ? 'Active' : 'Inactive';
            const activityColor = userLocation.lastSeen === 'active' ? 'active' : 'inactive';
            
            const popupContent = \`
              <div class="user-popup">
                <div class="user-name">\${fullName.replace(/"/g, '&quot;')}</div>
                <div class="user-time">Last seen: \${timeAgo}</div>
                <div class="activity-status \${activityColor}">
                  \${userLocation.lastSeen === 'active' ? '🟢' : '🔴'} \${activityStatus}
                </div>
                <div class="user-time" style="margin-top: 5px; font-size: 10px; color: #888;">
                  DB Active: \${userLocation.is_active ? 'Yes' : 'No'}
                </div>
              </div>
            \`;

            new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
              .setLngLat([userLocation.longitude, userLocation.latitude])
              .setHTML(popupContent)
              .addTo(map);
          });

          groupUserMarkers.push(marker);
                    
        } catch (error) {
          console.error('❌ Error adding group user marker:', error, userLocation);
        }
      };

      const getTimeAgo = (date) => {
        const now = new Date();
        const diffInMinutes = Math.floor((now - date) / (1000 * 60));
        
        if (diffInMinutes < 1) return 'Just now';
        if (diffInMinutes < 60) return \`\${diffInMinutes}m ago\`;
        
        const diffInHours = Math.floor(diffInMinutes / 60);
        if (diffInHours < 24) return \`\${diffInHours}h ago\`;
        
        const diffInDays = Math.floor(diffInHours / 24);
        return \`\${diffInDays}d ago\`;
      };

      window.updateGroupUserLocations = (locations) => {
        groupUserMarkers.forEach(marker => marker.remove());
        groupUserMarkers = [];
        
        locations.forEach(userLocation => {
          if (userLocation.latitude && userLocation.longitude) {
            addGroupUserMarker(userLocation);
          } else {
            console.warn('⚠️ Invalid location data:', userLocation);
          }
        });
      };

      window.updateUserPreferences = (preferences) => {
        userPreferences = { ...userPreferences, ...preferences };
        
        if (map.getLayer('pistes')) {
          map.setLayoutProperty('pistes', 'visibility', userPreferences.showSlopes ? 'visible' : 'none');
        }
        if (map.getLayer('lifts')) {
          map.setLayoutProperty('lifts', 'visibility', userPreferences.showLifts ? 'visible' : 'none');
        }
        if (map.getLayer('parking-lots')) {
          map.setLayoutProperty('parking-lots', 'visibility', userPreferences.showParkingLots ? 'visible' : 'none');
        }
        if (map.getLayer('bus-stops')) {
          map.setLayoutProperty('bus-stops', 'visibility', userPreferences.showBusStops ? 'visible' : 'none');
        }
        if (map.getLayer('alerts')) {
          map.setLayoutProperty('alerts', 'visibility', userPreferences.showAlerts ? 'visible' : 'none');
        }
      };

      window.updateMapType = function(mapType) {
        
        if (map) {
          // Mapbox map types: 0 = outdoors, 1 = satellite, 2 = satellite-streets
          const mapStyles = [
            'mapbox://styles/mapbox/outdoors-v11',     // 0 - Standard/Outdoors
            'mapbox://styles/mapbox/satellite-v9',     // 1 - Satellite
            'mapbox://styles/mapbox/satellite-streets-v12'  // 2 - Hybrid/Satellite-Streets
          ];
          
          const newStyle = mapStyles[mapType] || mapStyles[0];
          
          const currentCenter = map.getCenter();
          const currentZoom = map.getZoom();
          const currentUserLocation = currentLocation;
          const currentGroupLocations = [...groupUserMarkers.map(marker => ({
            element: marker.getElement(),
            lngLat: marker.getLngLat()
          }))];
          
          map.setStyle(newStyle);
          
          map.once('style.load', function() {
            
            map.setCenter(currentCenter);
            map.setZoom(currentZoom);
            
            setupMapLayers();
            
            setTimeout(() => {
              if (currentUserLocation) {
                currentLocation = currentUserLocation; 
                addOrUpdateUserLocationMarker(currentUserLocation.lng, currentUserLocation.lat);
              }
              
              if (currentGroupLocations.length > 0) {
                window.ReactNativeWebView?.postMessage(JSON.stringify({
                  type: 'request_group_locations_refresh'
                }));
              }
              
              if (isInitialized) {
                loadSkiDataOptimized(map.getBounds());
              }
            }, 300); // 300ms delay da se layeri stabiliziraju
          });
        }
      };
      const addHighlightedResortMarker = () => {
        if (!resortCoordinates) return;
        
        const markerElement = document.createElement('div');
        markerElement.className = 'resort-marker';
        markerElement.title = resortCoordinates.name;
        
        highlightedResortMarker = new mapboxgl.Marker(markerElement)
          .setLngLat([resortCoordinates.lng, resortCoordinates.lat])
          .addTo(map);
      };

      const setupMapLayers = () => {
        // Add data sources 
        map.addSource('ski-resorts-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          cluster: true,
          clusterMaxZoom: 14,
          clusterRadius: 50
        });

        map.addSource('pistes-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });

        map.addSource('lifts-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });

        map.addSource('parking-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });

        map.addSource('bus-stops-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });

        // Add alerts data source
        map.addSource('alerts-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });

        // Add layers
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'ski-resorts-data',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': ['step', ['get', 'point_count'], '#51bbd6', 100, '#f1f075', 750, '#f28cb1'],
            'circle-radius': ['step', ['get', 'point_count'], 20, 100, 30, 750, 40]
          }
        });

        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'ski-resorts-data',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': '{point_count_abbreviated}',
            'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
            'text-size': 12
          }
        });

        map.addLayer({
          id: 'unclustered-point',
          type: 'circle',
          source: 'ski-resorts-data',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': '#ff6b35',
            'circle-radius': 6,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff'
          }
        });

        map.addLayer({
          id: 'pistes',
          type: 'line',
          source: 'pistes-data',
          layout: { 
            'line-join': 'round', 
            'line-cap': 'round',
            'visibility': userPreferences.showSlopes ? 'visible' : 'none'
          },
          paint: {
            'line-color': [
              'match',
              ['get', 'difficulty'],
              'novice', '#22c55e',
              'easy', '#3b82f6',
              'intermediate', '#ef4444',
              'advanced', '#1f2937',
              'expert', '#000000',
              '#6b7280'
            ],
            'line-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              8, 2,
              12, 3,
              16, 4
            ],
            'line-opacity': 0.9
          }
        });

        map.addLayer({
          id: 'lifts',
          type: 'line',
          source: 'lifts-data',
          layout: { 
            'line-join': 'round', 
            'line-cap': 'round',
            'visibility': userPreferences.showLifts ? 'visible' : 'none'
          },
          paint: {
            'line-color': '#374151',
            'line-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              8, 1.5,
              12, 2,
              16, 3
            ],
            'line-dasharray': [2, 2],
            'line-opacity': 0.8
          }
        });

        map.addLayer({
          id: 'parking-lots',
          type: 'circle',
          source: 'parking-data',
          layout: {
            'visibility': userPreferences.showParkingLots ? 'visible' : 'none'
          },
          paint: {
            'circle-color': '#2563eb',
            'circle-radius': 6,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff'
          }
        });

        map.addLayer({
          id: 'bus-stops',
          type: 'circle',
          source: 'bus-stops-data',
          layout: {
            'visibility': userPreferences.showBusStops ? 'visible' : 'none'
          },
          paint: {
            'circle-color': '#f59e0b',
            'circle-radius': 6,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff'
          }
        });

        // Add alerts layer
        map.addLayer({
          id: 'alerts',
          type: 'circle',
          source: 'alerts-data',
          layout: {
            'visibility': userPreferences.showAlerts ? 'visible' : 'none'
          },
          paint: {
            'circle-color': '#ef4444',
            'circle-radius': 6,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff'
          }
        });

        // Add click handlers
        map.on('click', 'clusters', (e) => {
          const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
          const clusterId = features[0].properties.cluster_id;
          map.getSource('ski-resorts-data').getClusterExpansionZoom(clusterId, (err, zoom) => {
            if (err) return;
            map.easeTo({
              center: features[0].geometry.coordinates,
              zoom: zoom
            });
          });
        });

        map.on('click', 'unclustered-point', (e) => {
          const coordinates = e.features[0].geometry.coordinates.slice();
          const properties = e.features[0].properties;
          
          while (Math.abs(e.lngLat.lng - coordinates[0]) > 180) {
            coordinates[0] += e.lngLat.lng > coordinates[0] ? 360 : -360;
          }

          const popupContent = \`
            <div class="popup-content">
              <div class="popup-title">\${(properties.name || 'Unknown Resort').replace(/"/g, '&quot;')}</div>
              <div class="popup-details">
                \${properties.country ? \`<div class="popup-detail-row"><span class="popup-detail-label">Country:</span> <span class="popup-detail-value">\${properties.country}</span></div>\` : ''}
                \${properties.continent ? \`<div class="popup-detail-row"><span class="popup-detail-label">Continent:</span> <span class="popup-detail-value">\${properties.continent}</span></div>\` : ''}
                \${properties.rating ? \`<div class="popup-detail-row"><span class="popup-detail-label">Rating:</span> <span class="popup-detail-value">\${properties.rating}/5 ⭐</span></div>\` : ''}
              </div>
              <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                \${properties.dataSource || 'Source: Ski Resort Database'}
              </div>
            </div>
         \`;

          new mapboxgl.Popup({
            offset: 25,
            closeButton: false,
            maxWidth: '320px',
            anchor: 'bottom'
          })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });

        map.on('click', 'alerts', (e) => {
          const coordinates = e.features[0].geometry.coordinates.slice();
          const properties = e.features[0].properties;

          const popupContent = \`
            <div class="popup-content">
              <div class="popup-title">⚠️ \${(properties.description || 'Alert').replace(/"/g, '&quot;')}</div>
              <div class="popup-details">
                \${properties.created_at ? \`<div class="popup-detail-row"><span class="popup-detail-label">Created:</span> <span class="popup-detail-value">\${new Date(properties.created_at).toLocaleDateString()}</span></div>\` : ''}
              </div>
              <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                Source: User Report
              </div>
            </div>
          \`;

          new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });

        map.on('click', 'pistes', (e) => {
          const coordinates = e.lngLat;
          const properties = e.features[0].properties;

          const difficulty = properties.difficulty || properties['piste:difficulty'] || 'unknown';
          const difficultyDisplay = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
          const length = properties.length || properties['piste:length'] || null;
          const lengthDisplay = length ? (parseFloat(length) >= 1000 ? \`\${(parseFloat(length)/1000).toFixed(2)} km\` : \`\${Math.round(parseFloat(length))}m\`) : null;
          const minElevation = properties.min_elevation || properties['piste:min_elevation'] || null;
          const maxElevation = properties.max_elevation || properties['piste:max_elevation'] || null;
          const pisteType = properties['piste:type'] || properties.pisteType || 'downhill';
          const pisteTypeDisplay = pisteType.charAt(0).toUpperCase() + pisteType.slice(1);
          const grooming = properties['piste:grooming'] || properties.grooming || null;
          const groomingStatus = grooming === 'classic' || grooming === 'classic+skating' ? 'Groomed' : 
                                grooming === 'backcountry' ? 'Natural' : 
                                grooming ? grooming.charAt(0).toUpperCase() + grooming.slice(1) : null;
          const pisteStatus = properties.status || properties['piste:status'] || null;
          const statusClass = pisteStatus === 'open' ? 'open' : pisteStatus === 'closed' ? 'closed' : 'unknown';

          let descent = null;
          let averageSlope = null;
          let maxSlope = null;
          if (minElevation && maxElevation && length) {
            const elevationDiff = parseFloat(maxElevation) - parseFloat(minElevation);
            descent = Math.round(elevationDiff);
            const lengthInMeters = parseFloat(length);
            averageSlope = Math.round((elevationDiff / lengthInMeters) * 100);
            maxSlope = Math.round(averageSlope * 1.8);
          }

          const popupContent = \`
            <div class="popup-content" style="min-width: 280px;">
              <div style="color: #666; font-size: 11px; margin-bottom: 4px;">
                
              </div>
              <div class="popup-title" style="color: #333; font-size: 18px; font-weight: 600; margin-bottom: 8px;">
                \${difficultyDisplay} \${pisteTypeDisplay.toLowerCase()} ski run
              </div>
              
              \${groomingStatus ? \`<div style="display: inline-block; background-color: #e5e7eb; color: #374151; padding: 4px 12px; border-radius: 16px; font-size: 12px; font-weight: 500; margin-bottom: 12px;">\${groomingStatus}</div>\` : ''}
              
              <div style="display: flex; gap: 20px; margin-bottom: 12px; font-size: 14px;">
                \${lengthDisplay ? \`<div><strong>Distance:</strong> \${lengthDisplay}</div>\` : ''}
                \${descent ? \`<div><strong>Descent:</strong> \${descent}m</div>\` : ''}
              </div>
              
              \${averageSlope ? \`
              <div style="display: flex; gap: 20px; margin-bottom: 12px; font-size: 14px;">
                <div><strong>Average Slope:</strong> \${averageSlope}° (\${Math.round(Math.tan(averageSlope * Math.PI / 180) * 100)}%)</div>
                \${maxSlope ? \`<div><strong>Max Slope:</strong> \${maxSlope}° (\${Math.round(Math.tan(maxSlope * Math.PI / 180) * 100)}%)</div>\` : ''}
              </div>
              \` : ''}
              
              \${minElevation && maxElevation ? \`
              <div style="margin-top: 12px; padding-top: 8px; border-top: 1px solid #e5e7eb; font-size: 13px; color: #666;">
                Elevation: \${minElevation}m - \${maxElevation}m
              </div>
              \` : ''}
              
              \${pisteStatus ? \`
              <div style="margin-top: 8px;">
                <span class="piste-status \${statusClass}" style="font-size: 11px;">\${pisteStatus.toUpperCase()}</span>
              </div>
              \` : ''}
              
              <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                Source: <a href="https://openstreetmap.org" target="_blank" style="color: #3b82f6;">OpenStreetMap</a>
              </div>
            </div>
          \`;

          new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });

        map.on('click', 'lifts', (e) => {
          const coordinates = e.lngLat;
          const properties = e.features[0].properties;
          
          const liftType = properties.aerialway || properties.liftType || 'unknown';
          const liftTypeDisplay = liftType.replace('_', ' ').split(' ').map(word => 
            word.charAt(0).toUpperCase() + word.slice(1)
          ).join(' ');
          const capacity = properties.capacity || null;
          const capacityDisplay = capacity ? \`\${capacity} persons\` : null;
          const duration = properties.duration || null;
          const durationDisplay = duration ? \`\${duration} min\` : null;
          const minElevation = properties.min_elevation || null;
          const maxElevation = properties.max_elevation || null;
          const status = properties.status || null;
          const statusClass = status === 'open' ? 'open' : status === 'closed' ? 'closed' : 'unknown';
          const length = properties.length || null;
          const lengthDisplay = length ? (parseFloat(length) >= 1000 ? \`\${(parseFloat(length)/1000).toFixed(1)} km\` : \`\${length} m\`) : null;

          const popupContent = \`
            <div class="popup-content">
              <div class="popup-title">🚡 \${(properties.name || 'Unnamed Lift').replace(/"/g, '&quot;')}</div>
              <div class="popup-details">
                <div class="popup-detail-row">
                  <span class="popup-detail-label">Type:</span>
                  <span class="popup-detail-value"><span class="lift-type-badge">\${liftTypeDisplay}</span></span>
                </div>
                \${capacityDisplay ? \`<div class="popup-detail-row"><span class="popup-detail-label">Capacity:</span> <span class="popup-detail-value">\${capacityDisplay}</span></div>\` : ''}
                \${durationDisplay ? \`<div class="popup-detail-row"><span class="popup-detail-label">Duration:</span> <span class="popup-detail-value">\${durationDisplay}</span></div>\` : ''}
                \${lengthDisplay ? \`<div class="popup-detail-row"><span class="popup-detail-label">Length:</span> <span class="popup-detail-value">\${lengthDisplay}</span></div>\` : ''}
                \${minElevation && maxElevation ? \`<div class="popup-detail-row"><span class="popup-detail-label">Elevation:</span> <span class="popup-detail-value">\${minElevation}m - \${maxElevation}m</span></div>\` : ''}
                \${status ? \`<div class="popup-detail-row"><span class="popup-detail-label">Status:</span> <span class="popup-detail-value"><span class="piste-status \${statusClass}">\${status}</span></span></div>\` : ''}
              </div>
            </div>
          \`;

          new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });

        map.on('click', 'parking-lots', (e) => {
          const coordinates = e.features[0].geometry.coordinates.slice();
          const properties = e.features[0].properties;

          const popupContent = \`
            <div class="popup-content">
              <div class="popup-title">🅿️ \${(properties.name || 'Parking Lot').replace(/"/g, '&quot;')}</div>
              <div class="popup-details">
                \${properties.access ? \`<div class="popup-detail-row"><span class="popup-detail-label">Access:</span> <span class="popup-detail-value">\${properties.access}</span></div>\` : ''}
                \${properties.capacity ? \`<div class="popup-detail-row"><span class="popup-detail-label">Capacity:</span> <span class="popup-detail-value">\${properties.capacity} spaces</span></div>\` : ''}
                \${properties.fee ? \`<div class="popup-detail-row"><span class="popup-detail-label">Fee:</span> <span class="popup-detail-value">\${properties.fee}</span></div>\` : ''}
                \${properties.parking ? \`<div class="popup-detail-row"><span class="popup-detail-label">Type:</span> <span class="popup-detail-value">\${properties.parking}</span></div>\` : ''}
              </div>
              <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                Source: <a href="https://openstreetmap.org" target="_blank" style="color: #3b82f6;">OpenStreetMap</a>
              </div>
            </div>
          \`;

          new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });

        map.on('click', 'bus-stops', (e) => {
          const coordinates = e.features[0].geometry.coordinates.slice();
          const properties = e.features[0].properties;

          const popupContent = \`
            <div class="popup-content">
              <div class="popup-title">🚌 \${(properties.name || 'Bus Stop').replace(/"/g, '&quot;')}</div>
              <div class="popup-details">
                \${properties.operator ? \`<div class="popup-detail-row"><span class="popup-detail-label">Operator:</span> <span class="popup-detail-value">\${properties.operator}</span></div>\` : ''}
                \${properties.destination ? \`<div class="popup-detail-row"><span class="popup-detail-label">Destination:</span> <span class="popup-detail-value">\${properties.destination}</span></div>\` : ''}
                \${properties.access ? \`<div class="popup-detail-row"><span class="popup-detail-label">Access:</span> <span class="popup-detail-value">\${properties.access}</span></div>\` : ''}
              </div>
              <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
                Source: <a href="https://openstreetmap.org" target="_blank" style="color: #3b82f6;">OpenStreetMap</a>
              </div>
            </div>
          \`;

          new mapboxgl.Popup({
              offset: 25,
              closeButton: false,
              maxWidth: '320px',
              anchor: 'bottom'
            })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map);
        });
      };

      window.setUserLocation = (lat, lng) => {
        currentLocation = { lat, lng };
        
        if (map && isInitialized) {
          if (resortCoordinates) {
          } else {
            map.flyTo({
              center: [lng, lat],
              zoom: 12,
              duration: 2000
            });
          }

          addOrUpdateUserLocationMarker(lng, lat);
          loadSkiDataOptimized(map.getBounds());
        }
      };

      const addOrUpdateUserLocationMarker = (lng, lat) => {
        if (userLocationMarker) {
          userLocationMarker.remove();
        }

        const markerElement = document.createElement('div');
        markerElement.style.width = '16px';
        markerElement.style.height = '16px';
        markerElement.style.backgroundColor = '#007cbf';
        markerElement.style.border = '3px solid white';
        markerElement.style.borderRadius = '50%';
        markerElement.style.boxShadow = '0 2px 4px rgba(0,0,0,0.3)';
        markerElement.title = 'Your Location';

        userLocationMarker = new mapboxgl.Marker(markerElement)
          .setLngLat([lng, lat])
          .addTo(map);
      };

      window.goToUserLocation = () => {
        if (currentLocation && map) {
          map.flyTo({
            center: [currentLocation.lng, currentLocation.lat],
            zoom: 14,
            duration: 1500
          });
          
          if (!userLocationMarker) {
            addOrUpdateUserLocationMarker(currentLocation.lng, currentLocation.lat);
          }
        } else {
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type: 'request_location'
          }));
        }
      };

      window.goBack = () => {
        window.ReactNativeWebView?.postMessage(JSON.stringify({
          type: 'go_back'
        }));
      };

  async function loadSkiDataOptimized(bounds) {
    if (isLoadingData) {
      return;
    }

    isLoadingData = true;

    try {
      const zoom = map.getZoom();
      const bbox = expandBounds(bounds);
      const bboxString = \`\${bbox[0]},\${bbox[1]},\${bbox[2]},\${bbox[3]}\`;
      const boundsWidthKm = getBoundsWidthInKm(bounds);
      
      if (lastBounds && lastZoom) {
        const centerChange = bounds.getCenter().distanceTo(lastBounds.getCenter());
        const zoomChange = Math.abs(zoom - lastZoom);
        
        if (centerChange < 1000 && zoomChange < 0.3) { // < 1km i < 0.3 zoom
          isLoadingData = false;
          return;
        }
      }

      lastBounds = bounds;
      lastZoom = zoom;

      if (boundsWidthKm > 200) {        
        await hideDetailedLayers();

        cachedSkiResorts = [];
        
        window.ReactNativeWebView?.postMessage(JSON.stringify({
          type: 'REQUEST_SKI_RESORTS',
          bounds: {
            north: bounds.getNorth(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            west: bounds.getWest()
          }
        }));
        
        isLoadingData = false;
        return;
      }

      if (map.getSource('ski-resorts-data')) {
        if (map.getLayer('clusters')) {
          map.setPaintProperty('clusters', 'circle-opacity', 0);
          map.setPaintProperty('unclustered-point', 'circle-opacity', 0);
          map.setPaintProperty('cluster-count', 'text-opacity', 0);
        }
        
        setTimeout(() => {
          if (map.getSource('ski-resorts-data')) {
            map.getSource('ski-resorts-data').setData({ type: 'FeatureCollection', features: [] });
          }
        }, 200);
      }

      restoreDetailedLayersOpacity();

      const loadPromises = [
        loadPistesOptimized(bbox, bboxString, zoom),
        loadLiftsOptimized(bbox, bboxString, zoom),
        loadParkingOptimized(bbox, bboxString),
        loadBusStopsOptimized(bbox, bboxString),
        loadAlertsOptimized(bbox)
      ];

      const results = await Promise.allSettled(loadPromises);
      
      const successCount = results.filter(r => r.status === 'fulfilled').length;
      const failCount = results.filter(r => r.status === 'rejected').length;
            
      if (failCount > 0) {
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            console.error(\`❌ Load promise \${index} failed:\`, result.reason);
          }
        });
      }

    } catch (error) {
      console.error('❌ Error in optimized data loading:', error);
    } finally {
      isLoadingData = false;
    }
  }
    
  async function loadPistesOptimized(bbox, bboxString, zoom) {
    const pisteCacheKey = getCacheKey(bbox, 'pistes');
    let pistes = pisteCache[pisteCacheKey];
    
    if (!pistes) {
      try {
        const response = await fetch(
          \`https://maps.mail.ru/osm/tools/overpass/api/interpreter?data=[out:json][timeout:8];(way["piste:type"](\${bboxString}););out geom;\`
        );
        const data = await response.json();
        
        pistes = data.elements?.map(element => {
          if (element.type !== 'way') return null;
          const coordinates = element.geometry.map(node => [node.lon, node.lat]);
          if (zoom < 13) {
            coordinates.length = Math.min(coordinates.length, 50);
          }
          const difficulty = element.tags?.['piste:difficulty'] || 'unknown';
          
          return {
            type: 'Feature',
            properties: {
              ...element.tags,
              id: element.id,
              name: element.tags?.name || 'Unnamed Piste',
              difficulty: difficulty,
              pisteType: element.tags?.['piste:type'] || 'downhill',
              grooming: element.tags?.['piste:grooming'] || null,
              length: element.tags?.length || element.tags?.distance || null,
              min_elevation: element.tags?.['piste:min_elevation'] || element.tags?.min_elevation || null,
              max_elevation: element.tags?.['piste:max_elevation'] || element.tags?.max_elevation || null,
              status: element.tags?.['piste:status'] || element.tags?.status || null
            },
            geometry: {
              type: 'LineString',
              coordinates: coordinates
            }
          };
        }).filter(Boolean) || [];
        
        pisteCache[pisteCacheKey] = pistes;
        try {
          localStorage.setItem(pisteCacheKey, JSON.stringify(pistes));
        } catch (e) {
          console.warn('⚠️ Failed to store pistes in localStorage:', e);
        }
      } catch (error) {
        console.error('❌ Pistes loading failed:', error);
        pistes = [];
      }
    }
    
    if (map.getSource('pistes-data')) {
      map.getSource('pistes-data').setData({
        type: 'FeatureCollection',
        features: pistes
      });
    }
  }

  async function loadLiftsOptimized(bbox, bboxString, zoom) {
    const liftCacheKey = getCacheKey(bbox, 'lifts');
    let lifts = liftCache[liftCacheKey];
    
    if (!lifts) {
      try {
        const response = await fetch(
          \`https://maps.mail.ru/osm/tools/overpass/api/interpreter?data=[out:json][timeout:6];(way["aerialway"](\${bboxString}););out geom;\`
        );
        const data = await response.json();
        
        lifts = data.elements?.map(element => {
          if (element.type !== 'way') return null;
          const coordinates = element.geometry.map(node => [node.lon, node.lat]);
          if (zoom < 13) {
            coordinates.length = Math.min(coordinates.length, 50);
          }
          
          return {
            type: 'Feature',
            properties: {
              ...element.tags,
              id: element.id,
              name: element.tags?.name || 'Unnamed Lift',
              liftType: element.tags?.aerialway || 'unknown',
              capacity: element.tags?.capacity || null,
              duration: element.tags?.duration || null,
              length: element.tags?.length || null,
              min_elevation: element.tags?.min_elevation || null,
              max_elevation: element.tags?.max_elevation || null,
              status: element.tags?.status || null
            },
            geometry: {
              type: 'LineString',
              coordinates: coordinates
            }
          };
        }).filter(Boolean) || [];
        
        liftCache[liftCacheKey] = lifts;
        try {
          localStorage.setItem(liftCacheKey, JSON.stringify(lifts));
        } catch (e) {
          console.warn('⚠️ Failed to store lifts in localStorage:', e);
        }
      } catch (error) {
        console.error('❌ Lifts loading failed:', error);
        lifts = [];
      }
    }
    
    if (map.getSource('lifts-data')) {
      map.getSource('lifts-data').setData({
        type: 'FeatureCollection',
        features: lifts
      });
    }
  }

  async function loadParkingOptimized(bbox, bboxString) {
  const parkingCacheKey = getCacheKey(bbox, 'parking_lots_cache');
  let parkingLots = parkingCache[parkingCacheKey];
  
  if (!parkingLots) {
    try {
      const response = await fetch(
        \`https://maps.mail.ru/osm/tools/overpass/api/interpreter?data=[out:json][timeout:6];(node["amenity"="parking"](\${bboxString}););out center;\`
      );
      const data = await response.json();
      
      parkingLots = data.elements?.map(element => {
        if (element.type !== 'node') return null;
        return {
          type: 'Feature',
          properties: {
            ...element.tags,
            id: element.id,
            name: element.tags?.name || 'Parking Lot',
            access: element.tags?.access || null,
            capacity: element.tags?.capacity || null,
            fee: element.tags?.fee || null,
            parking: element.tags?.parking || null
          },
          geometry: {
            type: 'Point',
            coordinates: [element.lon, element.lat]
          }
        };
      }).filter(Boolean) || [];
      
      parkingCache[parkingCacheKey] = parkingLots;
      try {
        localStorage.setItem(parkingCacheKey, JSON.stringify(parkingLots));
      } catch (e) {
        console.warn('⚠️ Failed to store parking lots in localStorage:', e);
      }
    } catch (error) {
      console.error('❌ Parking loading failed:', error);
      parkingLots = [];
    }
  }
  
  if (map.getSource('parking-data')) {
    map.getSource('parking-data').setData({
      type: 'FeatureCollection',
      features: parkingLots
    });
  }
  
  clearUserMarkers(overpassParkingMarkers);
  
  if (userPreferences.showParkingLots) {
    parkingLots.forEach(lot => {
      const markerElement = document.createElement('div');
      markerElement.className = 'parking-lot-marker';
      
      const marker = new mapboxgl.Marker(markerElement)
        .setLngLat(lot.geometry.coordinates)
        .addTo(map);
      
      markerElement.addEventListener('click', () => {
        const properties = lot.properties;
        const popupContent = \`
          <div class="popup-content">
            <div class="popup-title">🅿️ \${(properties.name || 'Parking Lot').replace(/"/g, '&quot;')}</div>
            <div class="popup-details">
              \${properties.access ? \`<div class="popup-detail-row"><span class="popup-detail-label">Access:</span> <span class="popup-detail-value">\${properties.access}</span></div>\` : ''}
              \${properties.capacity ? \`<div class="popup-detail-row"><span class="popup-detail-label">Capacity:</span> <span class="popup-detail-value">\${properties.capacity} spaces</span></div>\` : ''}
              \${properties.fee ? \`<div class="popup-detail-row"><span class="popup-detail-label">Fee:</span> <span class="popup-detail-value">\${properties.fee}</span></div>\` : ''}
              \${properties.parking ? \`<div class="popup-detail-row"><span class="popup-detail-label">Type:</span> <span class="popup-detail-value">\${properties.parking}</span></div>\` : ''}
            </div>
            <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
              Source: <a href="https://openstreetmap.org" target="_blank" style="color: #3b82f6;">OpenStreetMap</a>
            </div>
          </div>
        \`;

        new mapboxgl.Popup({
            offset: 25,
            closeButton: false,
            maxWidth: '320px',
            anchor: 'bottom'
          })
          .setLngLat(lot.geometry.coordinates)
          .setHTML(popupContent)
          .addTo(map);
      });
      
      overpassParkingMarkers.push(marker);
    });
  }
}

async function loadBusStopsOptimized(bbox, bboxString) {
  const busStopCacheKey = getCacheKey(bbox, 'bus_stops_cache');
  let busStops = busStopCache[busStopCacheKey];
  
  if (!busStops) {
    try {
      const response = await fetch(
        \`https://maps.mail.ru/osm/tools/overpass/api/interpreter?data=[out:json][timeout:6];(node["highway"="bus_stop"](\${bboxString}););out center;\`
      );
      const data = await response.json();
      
      busStops = data.elements?.map(element => {
        if (element.type !== 'node') return null;
        return {
          type: 'Feature',
          properties: {
            ...element.tags,
            id: element.id,
            name: element.tags?.name || 'Bus Stop',
            operator: element.tags?.operator || null,
            destination: element.tags?.destination || null,
            access: element.tags?.access || null
          },
          geometry: {
            type: 'Point',
            coordinates: [element.lon, element.lat]
          }
        };
      }).filter(Boolean) || [];
      
      busStopCache[busStopCacheKey] = busStops;
      try {
        localStorage.setItem(busStopCacheKey, JSON.stringify(busStops));
      } catch (e) {
        console.warn('⚠️ Failed to store bus stops in localStorage:', e);
      }
    } catch (error) {
      console.error('❌ Bus stops loading failed:', error);
      busStops = [];
    }
  }
  
  if (map.getSource('bus-stops-data')) {
    map.getSource('bus-stops-data').setData({
      type: 'FeatureCollection',
      features: busStops
    });
  }
  
  clearUserMarkers(overpassBusStopMarkers);
  
  if (userPreferences.showBusStops) {
    busStops.forEach(stop => {
      const markerElement = document.createElement('div');
      markerElement.className = 'bus-stop-marker'; 
      
      const marker = new mapboxgl.Marker(markerElement)
        .setLngLat(stop.geometry.coordinates)
        .addTo(map);
      
      markerElement.addEventListener('click', () => {
        const properties = stop.properties;
        const popupContent = \`
          <div class="popup-content">
            <div class="popup-title">🚌 \${(properties.name || 'Bus Stop').replace(/"/g, '&quot;')}</div>
            <div class="popup-details">
              \${properties.operator ? \`<div class="popup-detail-row"><span class="popup-detail-label">Operator:</span> <span class="popup-detail-value">\${properties.operator}</span></div>\` : ''}
              \${properties.destination ? \`<div class="popup-detail-row"><span class="popup-detail-label">Destination:</span> <span class="popup-detail-value">\${properties.destination}</span></div>\` : ''}
              \${properties.access ? \`<div class="popup-detail-row"><span class="popup-detail-label">Access:</span> <span class="popup-detail-value">\${properties.access}</span></div>\` : ''}
            </div>
            <div style="margin-top: 12px; font-size: 11px; color: #9ca3af;">
              Source: <a href="https://openstreetmap.org" target="_blank" style="color: #3b82f6;">OpenStreetMap</a>
            </div>
          </div>
        \`;

        new mapboxgl.Popup({
            offset: 25,
            closeButton: false,
            maxWidth: '320px',
            anchor: 'bottom'
          })
          .setLngLat(stop.geometry.coordinates)
          .setHTML(popupContent)
          .addTo(map);
      });
      
      overpassBusStopMarkers.push(marker);
    });
  }
}

  async function loadAlertsOptimized(bbox) {
    const alertCacheKey = getCacheKey(bbox, 'alerts_cache');
    let alerts = alertCache[alertCacheKey];
    
    if (!alerts) {
      alerts = [];
      alertCache[alertCacheKey] = alerts;
    }
    
    if (map.getSource('alerts-data')) {
      map.getSource('alerts-data').setData({
        type: 'FeatureCollection',
        features: alerts
      });
    }
  }

    async function hideDetailedLayers() {
      const layersToHide = [
        { layerId: 'pistes', sourceId: 'pistes-data', paintProperty: 'line-opacity' },
        { layerId: 'lifts', sourceId: 'lifts-data', paintProperty: 'line-opacity' },
        { layerId: 'parking-lots', sourceId: 'parking-data', paintProperty: 'circle-opacity' },
        { layerId: 'bus-stops', sourceId: 'bus-stops-data', paintProperty: 'circle-opacity' },
        { layerId: 'alerts', sourceId: 'alerts-data', paintProperty: 'circle-opacity' }
      ];
      
      layersToHide.forEach(({ layerId, paintProperty }) => {
        if (map.getLayer(layerId)) {
          map.setPaintProperty(layerId, paintProperty, 0);
        }
      });
      
      await new Promise(resolve => setTimeout(resolve, 200));
      
      layersToHide.forEach(({ sourceId }) => {
        if (map.getSource(sourceId)) {
          map.getSource(sourceId).setData({ type: 'FeatureCollection', features: [] });
        }
      });

      clearUserMarkers(userAlertMarkers);
      clearUserMarkers(userParkingMarkers);
      clearUserMarkers(userBusStopMarkers);
      clearUserMarkers(overpassParkingMarkers);
      clearUserMarkers(overpassBusStopMarkers);
    }

    const restoreDetailedLayersOpacity = () => {
      const layersToRestore = [
        { layerId: 'pistes', paintProperty: 'line-opacity', opacity: 0.9 },
        { layerId: 'lifts', paintProperty: 'line-opacity', opacity: 0.8 },
        { layerId: 'parking-lots', paintProperty: 'circle-opacity', opacity: 1 },
        { layerId: 'bus-stops', paintProperty: 'circle-opacity', opacity: 1 },
        { layerId: 'alerts', paintProperty: 'circle-opacity', opacity: 1 }
      ];
      
      layersToRestore.forEach(({ layerId, paintProperty, opacity }) => {
        if (map.getLayer(layerId)) {
          map.setPaintProperty(layerId, paintProperty, opacity);
        }
      });
    };
    

    const optimizedCacheCleanup = () => {
      const caches = [pisteCache, liftCache, parkingCache, busStopCache, resortCache];
      const maxSize = 30; 
      
      caches.forEach(cache => {
        const keys = Object.keys(cache);
        if (keys.length > maxSize) {
          keys.slice(0, keys.length - maxSize).forEach(key => {
            delete cache[key];
            try {
              localStorage.removeItem(key);
            } catch (e) {}
          });
        }
      });
    };

    window.addEventListener('message', function(event) {
      try {
        const message = JSON.parse(event.data);
        
        if (message.type === 'USER_ALERTS_UPDATE') {
          window.updateUserAlerts(message.data);
        } else if (message.type === 'USER_PARKING_UPDATE') {
          window.updateUserParking(message.data);
        } else if (message.type === 'USER_BUS_STOPS_UPDATE') {
          window.updateUserBusStops(message.data);
        }
      } catch (error) {
        console.warn('Error parsing message:', error);
      }
    });

      initializeMap();
    } catch (error) {
      console.error('❌ Fatal error in map script:', error);
      window.ReactNativeWebView?.postMessage(JSON.stringify({
        type: 'map_error',
        error: error.message
      }));
    }
  </script>
</body>
</html>
`;
  }
}