const express = require('express');
const router = express.Router();
const Photo = require('../models/Photo');
const FollowUp = require('../models/FollowUp');
const LeadSource = require('../models/LeadSource');
const AuditLog = require('../models/AuditLog');
const driveService = require('../services/driveService');
const exifService = require('../services/exifService');
const mapsService = require('../services/mapsService');
const upload = require('../middleware/upload');
const { authenticateToken, authorizeRole, checkSameDayEdit } = require('../middleware/auth');
const { photoValidation, queryValidation } = require('../middleware/validation');

// Stage 1: Upload to pending review
router.post('/upload-stage1', authenticateToken, upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileBuffer = req.file.buffer;
    const fileName = `${Date.now()}_${req.file.originalname}`;

    // Extract EXIF data
    const exifData = exifService.extractExifData(fileBuffer);

    // Upload to Google Drive (Pending Review folder)
    const driveResult = await driveService.uploadToPendingReview(
      fileBuffer,
      fileName,
      req.user.fullName
    );

    // Enrich location data if GPS available
    let locationData = {
      google_plus_code: null,
      maps_link: null,
      reverse_geocoded_address: null
    };

    if (exifData.gps_latitude && exifData.gps_longitude) {
      locationData = await mapsService.enrichLocationData(
        exifData.gps_latitude,
        exifData.gps_longitude
      );
    }

    // Create photo record in database
    const photo = await Photo.create({
      file_name: fileName,
      original_file_name: req.file.originalname,
      file_size_mb: (req.file.size / (1024 * 1024)).toFixed(2),
      image_resolution: exifData.image_resolution,
      file_format: req.file.mimetype.split('/')[1].toUpperCase(),
      google_drive_file_id: driveResult.fileId,
      google_drive_url: driveResult.webViewLink,
      thumbnail_drive_id: null,
      thumbnail_url: driveResult.thumbnailLink,
      gps_latitude: exifData.gps_latitude,
      gps_longitude: exifData.gps_longitude,
      google_plus_code: locationData.google_plus_code,
      maps_link: locationData.maps_link,
      site_location_name: 'Pending Review',
      reverse_geocoded_address: locationData.reverse_geocoded_address,
      capture_datetime: exifData.capture_datetime,
      lead_source: 'Field Visit',
      priority_level: 'Medium',
      custom_notes: null,
      people_met: [],
      uploader_id: req.user.userId,
      uploader_name: req.user.fullName,
      device_model: exifData.device_model,
      device_os: req.get('user-agent'),
      photo_status: 'Pending Review',
      custom_fields: {}
    });

    // Log action
    await AuditLog.create({
      action_type: 'Upload',
      action_description: `Uploaded photo to pending review: ${fileName}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'Photo',
      target_id: photo.photo_id,
      ip_address: req.ip,
            user_agent: req.get('user-agent')
    });

    res.status(201).json({
      message: 'Photo uploaded successfully to pending review',
      photo: {
        photo_id: photo.photo_id,
        file_name: photo.file_name,
        thumbnail_url: photo.thumbnail_url,
        gps_available: !!(exifData.gps_latitude && exifData.gps_longitude),
        status: 'Pending Review'
      }
    });
  } catch (error) {
    next(error);
  }
});

// Stage 2: Complete review and move to active
router.post('/upload-stage2/:id', authenticateToken, photoValidation.create, async (req, res, next) => {
  try {
    const photoId = req.params.id;
    const photo = await Photo.findById(photoId);

    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    // Check ownership
    if (photo.uploader_id !== req.user.userId && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'You can only review your own photos' });
    }

    if (photo.photo_status !== 'Pending Review') {
      return res.status(400).json({ error: 'Photo already reviewed' });
    }

    const {
      site_location_name,
      lead_source,
      priority_level,
      people_met,
      custom_notes,
      custom_fields,
      follow_up
    } = req.body;

    // Update photo with review data
    const updatedPhoto = await Photo.completeReview(photoId, {
      site_location_name,
      lead_source,
      priority_level,
      people_met,
      custom_notes,
      custom_fields
    }, req.user.userId);

    // Move file in Google Drive
    await driveService.moveToActiveFolder(
      photo.google_drive_file_id,
      photo.capture_datetime,
      req.user.fullName
    );

    // Generate thumbnail (async, non-blocking)
    driveService.generateThumbnail(photo.google_drive_file_id, photo.file_name)
      .then(async (thumbnailData) => {
        if (thumbnailData) {
          await Photo.update(photoId, {
            thumbnail_drive_id: thumbnailData.thumbnailId,
            thumbnail_url: thumbnailData.thumbnailUrl
          }, req.user.userId);
        }
      })
      .catch(err => console.error('Thumbnail generation failed:', err));

    // Create follow-up if provided
    let followUpRecord = null;
    if (follow_up) {
      followUpRecord = await FollowUp.create({
        photo_id: photoId,
        assigned_to: follow_up.assigned_to || req.user.userId,
        assigned_by: req.user.userId,
        follow_up_type: follow_up.follow_up_type,
        follow_up_date: follow_up.follow_up_date,
        follow_up_time: follow_up.follow_up_time,
        follow_up_notes: follow_up.follow_up_notes
      });
    }

    // Increment lead source usage
    await LeadSource.incrementUsage(lead_source);

    // Update user stats
    await require('../models/User').updateStats(req.user.userId);

    // Log action
    await AuditLog.create({
      action_type: 'Edit',
      action_description: `Completed review for photo: ${photo.file_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'Photo',
      target_id: photoId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Photo review completed successfully',
      photo: updatedPhoto,
      follow_up: followUpRecord
    });
  } catch (error) {
    next(error);
  }
});

// Get all photos with filters
router.get('/', authenticateToken, queryValidation.pagination, queryValidation.dateRange, async (req, res, next) => {
  try {
    const filters = {
      status: req.query.status,
      priority: req.query.priority,
      lead_source: req.query.lead_source,
      date_from: req.query.date_from,
      date_to: req.query.date_to,
      search: req.query.search,
      sort_by: req.query.sort_by || 'upload_datetime',
      sort_order: req.query.sort_order || 'DESC',
      limit: parseInt(req.query.limit) || 20,
      offset: parseInt(req.query.offset) || 0
    };

    // Field staff can only see their own photos unless admin
    if (req.user.role !== 'Admin') {
      filters.uploader_id = req.user.userId;
    } else if (req.query.uploader_id) {
      filters.uploader_id = req.query.uploader_id;
    }

    const photos = await Photo.getAll(filters);

    res.json({
      photos,
      count: photos.length,
      limit: filters.limit,
      offset: filters.offset
    });
  } catch (error) {
    next(error);
  }
});

// Get pending review photos
router.get('/pending', authenticateToken, async (req, res, next) => {
  try {
    const photos = await Photo.getPendingReview(req.user.userId);

    res.json({
      photos,
      count: photos.length
    });
  } catch (error) {
    next(error);
  }
});

// Get single photo
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const photo = await Photo.findById(req.params.id);

    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    // Check access
    if (req.user.role !== 'Admin' && photo.uploader_id !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get follow-ups for this photo
    const followUps = await FollowUp.getByUser(req.user.userId, { photo_id: photo.photo_id });

    res.json({
      photo,
      follow_ups: followUps
    });
  } catch (error) {
    next(error);
  }
});

// Update photo
router.patch('/:id', authenticateToken, checkSameDayEdit, photoValidation.update, async (req, res, next) => {
  try {
    const photoId = req.params.id;
    const updates = req.body;

    const updatedPhoto = await Photo.update(photoId, updates, req.user.userId);

    // Log action
    await AuditLog.create({
      action_type: 'Edit',
      action_description: `Updated photo: ${updatedPhoto.file_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'Photo',
      target_id: photoId,
      changes: updates,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Photo updated successfully',
      photo: updatedPhoto
    });
  } catch (error) {
    next(error);
  }
});

// Delete photo (soft delete)
router.delete('/:id', authenticateToken, checkSameDayEdit, async (req, res, next) => {
  try {
    const photoId = req.params.id;
    const photo = await Photo.findById(photoId);

    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    // Soft delete in database
    await Photo.softDelete(photoId, req.user.userId);

    // Move to deleted folder in Drive
    await driveService.softDelete(photo.google_drive_file_id);

    // Log action
    await AuditLog.create({
      action_type: 'Delete',
      action_description: `Deleted photo: ${photo.file_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'Photo',
      target_id: photoId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({ message: 'Photo deleted successfully' });
  } catch (error) {
    next(error);
  }
});

// Get photo statistics
router.get('/stats/summary', authenticateToken, async (req, res, next) => {
  try {
    const uploaderId = req.user.role === 'Admin' ? null : req.user.userId;
    const stats = await Photo.getStats(uploaderId);

    res.json(stats);
  } catch (error) {
    next(error);
  }
});

module.exports = router;