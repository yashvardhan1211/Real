// src/App.js
import React, { useState, useEffect } from 'react';
import { Loader } from '@googlemaps/js-api-loader';
import './App.css';

// Import your components (we'll create these files)
import LocationSetup from './components/LocationSetup';
import SalonList from './components/SalonList';
import SalonDetails from './components/SalonDetails';
import MapView from './components/MapView';

// Google Maps API configuration
const GOOGLE_MAPS_CONFIG = {
  apiKey: process.env.REACT_APP_GOOGLE_MAPS_API_KEY,
  version: "weekly",
  libraries: ["places", "geometry"]
};

class RealSalonFinder {
  constructor() {
    this.loader = new Loader(GOOGLE_MAPS_CONFIG);
    this.placesService = null;
    this.geocoder = null;
    this.map = null;
  }

  // Initialize Google Maps services
  async initialize() {
    try {
      const google = await this.loader.load();
      
      // Create a hidden map for PlacesService
      const mapDiv = document.createElement('div');
      this.map = new google.maps.Map(mapDiv);
      
      this.placesService = new google.maps.places.PlacesService(this.map);
      this.geocoder = new google.maps.Geocoder();
      
      return true;
    } catch (error) {
      console.error('Failed to load Google Maps:', error);
      throw error;
    }
  }

  // Get user's current location
  getCurrentLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'));
        return;
      }

      const options = {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 300000 // 5 minutes
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
        },
        (error) => {
          let message = 'Location access failed';
          switch(error.code) {
            case error.PERMISSION_DENIED:
              message = 'Location access denied by user';
              break;
            case error.POSITION_UNAVAILABLE:
              message = 'Location information unavailable';
              break;
            case error.TIMEOUT:
              message = 'Location request timed out';
              break;
            default:
              message = 'Unknown location error';
          }
          reject(new Error(message));
        },
        options
      );
    });
  }

  // Convert address to coordinates
  async geocodeAddress(address) {
    return new Promise((resolve, reject) => {
      this.geocoder.geocode({ address }, (results, status) => {
        if (status === 'OK' && results[0]) {
          const location = results[0].geometry.location;
          resolve({
            lat: location.lat(),
            lng: location.lng(),
            formatted_address: results[0].formatted_address
          });
        } else {
          reject(new Error('Address not found'));
        }
      });
    });
  }

  // Get location name from coordinates
  async reverseGeocode(lat, lng) {
    return new Promise((resolve) => {
      this.geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === 'OK' && results[0]) {
          resolve(results[0].formatted_address);
        } else {
          resolve(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        }
      });
    });
  }

  // Search for nearby salons
  async searchNearbyPlaces(location, radius = 3000) {
    const searchTypes = ['beauty_salon', 'hair_care', 'spa'];
    const keywords = ['salon', 'barber', 'beauty parlor', 'hair cut'];
    
    let allPlaces = [];

    // Search by type
    for (const type of searchTypes) {
      const results = await this.performSearch({
        location: new google.maps.LatLng(location.lat, location.lng),
        radius: radius,
        type: [type]
      });
      allPlaces.push(...results);
    }

    // Search by keyword
    for (const keyword of keywords) {
      const results = await this.performSearch({
        location: new google.maps.LatLng(location.lat, location.lng),
        radius: radius,
        keyword: keyword,
        type: ['establishment']
      });
      
      // Filter keyword results to only include relevant places
      const filtered = results.filter(place => {
        const name = place.name.toLowerCase();
        return name.includes('salon') || 
               name.includes('barber') || 
               name.includes('beauty') || 
               name.includes('hair') ||
               name.includes('parlor') ||
               name.includes('parlour');
      });
      
      allPlaces.push(...filtered);
    }

    // Remove duplicates based on place_id
    const uniquePlaces = allPlaces.filter((place, index, self) =>
      index === self.findIndex(p => p.place_id === place.place_id)
    );

    // Process and enhance results
    return this.processPlaceResults(uniquePlaces, location);
  }

  // Perform individual place search
  performSearch(request) {
    return new Promise((resolve) => {
      this.placesService.nearbySearch(request, (results, status) => {
        if (status === google.maps.places.PlacesServiceStatus.OK) {
          resolve(results || []);
        } else {
          console.warn('Search failed with status:', status);
          resolve([]);
        }
      });
    });
  }

  // Process and enhance place results
  processPlaceResults(places, userLocation) {
    return places.map(place => {
      const distance = this.calculateDistance(
        userLocation.lat,
        userLocation.lng,
        place.geometry.location.lat(),
        place.geometry.location.lng()
      );

      // Determine salon type
      let salonType = this.determineSalonType(place);

      // Generate services based on type
      const services = this.generateServices(salonType);

      return {
        place_id: place.place_id,
        name: place.name,
        type: salonType,
        vicinity: place.vicinity,
        formatted_address: place.formatted_address || place.vicinity,
        geometry: {
          location: {
            lat: place.geometry.location.lat(),
            lng: place.geometry.location.lng()
          }
        },
        rating: place.rating,
        user_ratings_total: place.user_ratings_total,
        price_level: place.price_level,
        opening_hours: place.opening_hours,
        photos: place.photos,
        types: place.types,
        distance: distance,
        // Generate realistic queue data
        queueLength: Math.floor(Math.random() * 8) + 1,
        waitTime: Math.floor(Math.random() * 35) + 10,
        services: services
      };
    }).sort((a, b) => a.distance - b.distance);
  }

  // Calculate distance between two points
  calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  // Determine salon type from place data
  determineSalonType(place) {
    const name = place.name.toLowerCase();
    const types = place.types || [];

    if (types.includes('hair_care') || name.includes('barber')) {
      return 'Barber Shop';
    } else if (types.includes('spa') || name.includes('spa')) {
      return 'Spa & Salon';
    } else if (name.includes('unisex')) {
      return 'Unisex Salon';
    } else if (name.includes('ladies') || name.includes('women')) {
      return 'Ladies Salon';
    } else if (name.includes('gents') || name.includes('men')) {
      return 'Gents Salon';
    } else if (name.includes('parlor') || name.includes('parlour')) {
      return 'Beauty Parlour';
    }
    return 'Beauty Salon';
  }

  // Generate services based on salon type
  generateServices(salonType) {
    const servicesByType = {
      'Barber Shop': ['Haircut', 'Beard Trim', 'Shaving', 'Head Massage', 'Hair Wash'],
      'Beauty Salon': ['Haircut', 'Hair Styling', 'Facial', 'Waxing', 'Threading', 'Manicure'],
      'Beauty Parlour': ['Facial', 'Waxing', 'Threading', 'Manicure', 'Pedicure', 'Bridal Makeup'],
      'Spa & Salon': ['Haircut', 'Facial', 'Massage', 'Spa Treatment', 'Hair Treatment'],
      'Unisex Salon': ['Haircut', 'Hair Styling', 'Facial', 'Threading', 'Hair Wash'],
      'Ladies Salon': ['Haircut', 'Hair Styling', 'Facial', 'Waxing', 'Bridal Services'],
      'Gents Salon': ['Haircut', 'Beard Styling', 'Hair Wash', 'Facial', 'Head Massage']
    };
    return servicesByType[salonType] || ['Haircut', 'Hair Styling', 'Hair Wash'];
  }

  // Get detailed place information
  async getPlaceDetails(placeId) {
    return new Promise((resolve) => {
      const request = {
        placeId: placeId,
        fields: [
          'formatted_phone_number', 
          'website', 
          'opening_hours', 
          'reviews',
          'photos'
        ]
      };

      this.placesService.getDetails(request, (place, status) => {
        if (status === google.maps.places.PlacesServiceStatus.OK) {
          resolve(place);
        } else {
          resolve(null);
        }
      });
    });
  }
}

// Main App Component
function App() {
  const [salonFinder] = useState(() => new RealSalonFinder());
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [locationName, setLocationName] = useState('');
  const [salons, setSalons] = useState([]);
  const [selectedSalon, setSelectedSalon] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState('');

  // Initialize Google Maps on app start
  useEffect(() => {
    const initializeApp = async () => {
      try {
        setLoadingStatus('Loading Google Maps...');
        await salonFinder.initialize();
        setInitialized(true);
      } catch (error) {
        setError('Failed to initialize Google Maps: ' + error.message);
      }
    };

    if (GOOGLE_MAPS_CONFIG.apiKey) {
      initializeApp();
    } else {
      setError('Google Maps API key not found. Please add REACT_APP_GOOGLE_MAPS_API_KEY to your .env file');
    }
  }, [salonFinder]);

  // Handle location detection
  const handleLocationDetection = async () => {
    setLoading(true);
    setError(null);
    
    try {
      setLoadingStatus('Getting your location...');
      const location = await salonFinder.getCurrentLocation();
      
      setLoadingStatus('Finding address...');
      const address = await salonFinder.reverseGeocode(location.lat, location.lng);
      
      setUserLocation(location);
      setLocationName(address);
      
      await searchForSalons(location);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Handle manual location search
  const handleLocationSearch = async (address) => {
    setLoading(true);
    setError(null);
    
    try {
      setLoadingStatus('Finding location...');
      const result = await salonFinder.geocodeAddress(address);
      
      setUserLocation({ lat: result.lat, lng: result.lng });
      setLocationName(result.formatted_address);
      
      await searchForSalons({ lat: result.lat, lng: result.lng });
    } catch (error) {
      setError('Location not found: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Search for salons near location
  const searchForSalons = async (location) => {
    try {
      setLoadingStatus('Searching for nearby salons...');
      const results = await salonFinder.searchNearbyPlaces(location);
      setSalons(results);
      
      if (results.length === 0) {
        setError('No salons found within 3km of this location');
      }
    } catch (error) {
      setError('Search failed: ' + error.message);
    }
  };

  // Handle salon selection
  const handleSalonSelect = async (salon) => {
    setSelectedSalon(salon);
    
    // Fetch additional details
    try {
      const details = await salonFinder.getPlaceDetails(salon.place_id);
      if (details) {
        setSelectedSalon(prev => ({
          ...prev,
          formatted_phone_number: details.formatted_phone_number,
          website: details.website,
          reviews: details.reviews,
          detailed_opening_hours: details.opening_hours
        }));
      }
    } catch (error) {
      console.error('Failed to fetch place details:', error);
    }
  };

  // Render loading state
  if (!initialized && !error) {
    return (
      <div className="app-loading">
        <div className="loading-content">
          <div className="spinner"></div>
          <h2>Initializing Salon Finder</h2>
          <p>{loadingStatus}</p>
        </div>
      </div>
    );
  }

  // Render error state
  if (error && !userLocation) {
    return (
      <div className="app-error">
        <div className="error-content">
          <h2>Error</h2>
          <p>{error}</p>
          {!GOOGLE_MAPS_CONFIG.apiKey && (
            <div className="api-key-help">
              <h3>To fix this:</h3>
              <ol>
                <li>Get a Google Maps API key from Google Cloud Console</li>
                <li>Create a <code>.env</code> file in your project root</li>
                <li>Add: <code>REACT_APP_GOOGLE_MAPS_API_KEY=your_key_here</code></li>
                <li>Restart your development server</li>
              </ol>
            </div>
          )}
          <button onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Render location setup
  if (!userLocation) {
    return (
      <LocationSetup 
        onLocationDetection={handleLocationDetection}
        onLocationSearch={handleLocationSearch}
        loading={loading}
        loadingStatus={loadingStatus}
        error={error}
      />
    );
  }

  // Main app view
  return (
    <div className="app">
      <header className="app-header">
        <h1>🗺️ Real Salon Finder</h1>
        <p>📍 {locationName}</p>
        <button 
          onClick={() => setUserLocation(null)}
          className="change-location-btn"
        >
          Change Location
        </button>
      </header>

      <main className="app-main">
        {loading && (
          <div className="search-loading">
            <div className="spinner"></div>
            <p>{loadingStatus}</p>
          </div>
        )}

        {selectedSalon ? (
          <SalonDetails 
            salon={selectedSalon}
            onBack={() => setSelectedSalon(null)}
            salonFinder={salonFinder}
          />
        ) : (
          <div className="main-content">
            <div className="salon-list-container">
              <SalonList 
                salons={salons}
                onSalonSelect={handleSalonSelect}
                loading={loading}
                error={error}
              />
            </div>
            
            <div className="map-container">
              <MapView 
                salons={salons}
                userLocation={userLocation}
                locationName={locationName}
                onSalonSelect={handleSalonSelect}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;




