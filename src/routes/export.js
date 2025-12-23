const express = require('express');
const router = express.Router();
const Photo = require('../models/Photo');
const FollowUp = require('../models/FollowUp');
const AuditLog = require('../models/AuditLog');
const excelService = require('../services/excelService');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

// Generate Excel report (Admin only)
router.post('/excel', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const {
      photo_ids,
      date_from,
      date_to,
      include_thumbnails,
      include_summary,
      filters
    } = req.body;

    let photos;

    if (photo_ids && photo_ids.length > 0) {
      // Export specific photos
      photos = await Promise.all(
        photo_ids.map(id => Photo.findById(id))
      );
      photos = photos.filter(p => p !== null);
    } else if (date_from && date_to) {
      // Export by date range
      photos = await Photo.getByDateRange(date_from, date_to);
    } else {
      // Export all with filters
      photos = await Photo.getAll(filters || {});
    }

    if (photos.length === 0) {
      return res.status(400).json({ error: 'No photos found for export' });
    }

    // Enrich photos with follow-up data
    for (let photo of photos) {
      const followUps = await FollowUp.getByUser(null, { photo_id: photo.photo_id });
      if (followUps.length > 0) {
        const latestFollowUp = followUps[0];
        photo.follow_up_type = latestFollowUp.follow_up_type;
        photo.follow_up_date = latestFollowUp.follow_up_date;
        photo.follow_up_status = latestFollowUp.status;
        photo.assigned_to_name = latestFollowUp.assigned_to_name;
      }
    }

    // Generate Excel
    const buffer = await excelService.generateAndSave(photos, 'export.xlsx', {
      includeThumbnails: include_thumbnails !== false,
      includeSummary: include_summary !== false
    });

    // Log action
    await AuditLog.create({
      action_type: 'Export',
      action_description: `Exported ${photos.length} photos to Excel`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    // Set headers for download
    const fileName = `Field_Photos_${new Date().toISOString().split('T')[0]}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

// Get export history (Admin only)
router.get('/history', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const db = require('../config/database');
    
    const query = `
      SELECT * FROM export_history
      WHERE generated_by = $1
      ORDER BY generated_at DESC
      LIMIT 20
    `;
    
    const result = await db.query(query, [req.user.userId]);

    res.json({
      exports: result.rows,
      count: result.rows.length
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;