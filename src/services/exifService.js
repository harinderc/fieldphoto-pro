const ExifParser = require('exif-parser');

class ExifService {
  extractExifData(fileBuffer) {
    try {
      const parser = ExifParser.create(fileBuffer);
      const result = parser.parse();

      const exifData = {
        gps_latitude: null,
        gps_longitude: null,
        capture_datetime: null,
        device_model: null,
        image_resolution: null,
        orientation: null
      };

      // Extract GPS
      if (result.tags.GPSLatitude && result.tags.GPSLongitude) {
        exifData.gps_latitude = result.tags.GPSLatitude;
        exifData.gps_longitude = result.tags.GPSLongitude;
      }

      // Extract Date
      if (result.tags.DateTimeOriginal) {
        exifData.capture_datetime = new Date(result.tags.DateTimeOriginal * 1000);
      } else if (result.tags.DateTime) {
        exifData.capture_datetime = new Date(result.tags.DateTime * 1000);
      } else {
        exifData.capture_datetime = new Date();
      }

      // Extract Camera Model
      if (result.tags.Make && result.tags.Model) {
        exifData.device_model = `${result.tags.Make} ${result.tags.Model}`;
      }

      // Extract Resolution
      if (result.imageSize) {
        exifData.image_resolution = `${result.imageSize.width}x${result.imageSize.height}`;
      }

      exifData.orientation = result.tags.Orientation || null;

      return exifData;
    } catch (error) {
      console.error('EXIF extraction error:', error);
      return {
        gps_latitude: null,
        gps_longitude: null,
        capture_datetime: new Date(),
        device_model: null,
        image_resolution: null,
        orientation: null
      };
    }
  }
}

module.exports = new ExifService();