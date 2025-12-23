const axios = require('axios');
const { GOOGLE_MAPS_API_KEY, GEOCODING_API } = require('../config/googleMaps');

class MapsService {
  async generatePlusCode(latitude, longitude) {
    try {
      const response = await axios.get(GEOCODING_API, {
        params: {
          latlng: `${latitude},${longitude}`,
          result_type: 'plus_code',
          key: GOOGLE_MAPS_API_KEY
        }
      });

      if (response.data.results && response.data.results.length > 0) {
        const plusCode = response.data.plus_code?.global_code ||
          response.data.results[0].plus_code?.global_code;
        return plusCode;
      }

      return null;
    } catch (error) {
      console.error('Plus Code generation error:', error);
      return null;
    }
  }

  generateMapsLink(latitude, longitude) {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }

  async reverseGeocode(latitude, longitude) {
    try {
      const response = await axios.get(GEOCODING_API, {
        params: {
          latlng: `${latitude},${longitude}`,
          key: GOOGLE_MAPS_API_KEY
        }
      });

      if (response.data.results && response.data.results.length > 0) {
        return response.data.results[0].formatted_address;
      }

      return null;
    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return null;
    }
  }

  async enrichLocationData(latitude, longitude) {
    if (!latitude || !longitude) {
      return {
        google_plus_code: null,
        maps_link: null,
        reverse_geocoded_address: null
      };
    }

    const plusCode = await this.generatePlusCode(latitude, longitude);
    const mapsLink = this.generateMapsLink(latitude, longitude);
    const address = await this.reverseGeocode(latitude, longitude);

    return {
      google_plus_code: plusCode,
      maps_link: mapsLink,
      reverse_geocoded_address: address
    };
  }
}

module.exports = new MapsService();