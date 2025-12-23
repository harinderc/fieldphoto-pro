const db = require('../config/database');

class Photo {
  static async create(photoData) {
    const {
      file_name,
      original_file_name,
      file_size_mb,
      image_resolution,
      file_format,
      google_drive_file_id,
      google_drive_url,
      thumbnail_drive_id,
      thumbnail_url,
      gps_latitude,
      gps_longitude,
      google_plus_code,
      maps_link,
      site_location_name,
      reverse_geocoded_address,
      capture_datetime,
      lead_source,
      priority_level,
      custom_notes,
      people_met,
      uploader_id,
      uploader_name,
      device_model,
      device_os,
      photo_status,
      custom_fields
    } = photoData;

    const query = `
      INSERT INTO photos (
        file_name, original_file_name, file_size_mb, image_resolution, file_format,
        google_drive_file_id, google_drive_url, thumbnail_drive_id, thumbnail_url,
        gps_latitude, gps_longitude, google_plus_code, maps_link,
        site_location_name, reverse_geocoded_address, capture_datetime,
        lead_source, priority_level, custom_notes, people_met,
        uploader_id, uploader_name, device_model, device_os,
        photo_status, custom_fields
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21, $22, $23, $24, $25, $26
      )
      RETURNING *
    `;

    const values = [
      file_name, original_file_name, file_size_mb, image_resolution, file_format,
      google_drive_file_id, google_drive_url, thumbnail_drive_id, thumbnail_url,
      gps_latitude, gps_longitude, google_plus_code, maps_link,
      site_location_name, reverse_geocoded_address, capture_datetime,
      lead_source, priority_level, custom_notes, JSON.stringify(people_met || []),
      uploader_id, uploader_name, device_model, device_os,
      photo_status || 'Pending Review', JSON.stringify(custom_fields || {})
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async findById(photoId) {
    const query = 'SELECT * FROM photos WHERE photo_id = $1 AND is_deleted = FALSE';
    const result = await db.query(query, [photoId]);
    return result.rows[0];
  }

  static async getAll(filters = {}) {
    let query = `
      SELECT p.*, u.full_name as uploader_full_name,
             (SELECT COUNT(*) FROM follow_ups WHERE photo_id = p.photo_id) as follow_up_count
      FROM photos p
      LEFT JOIN users u ON p.uploader_id = u.user_id
      WHERE p.is_deleted = FALSE
    `;
    
    const values = [];
    let paramCount = 1;

    // Apply filters
    if (filters.status) {
      query += ` AND p.photo_status = $${paramCount}`;
      values.push(filters.status);
      paramCount++;
    }

    if (filters.priority) {
      query += ` AND p.priority_level = $${paramCount}`;
      values.push(filters.priority);
      paramCount++;
    }

    if (filters.uploader_id) {
      query += ` AND p.uploader_id = $${paramCount}`;
      values.push(filters.uploader_id);
      paramCount++;
    }

    if (filters.lead_source) {
      query += ` AND p.lead_source = $${paramCount}`;
      values.push(filters.lead_source);
      paramCount++;
    }

    if (filters.date_from) {
      query += ` AND p.capture_datetime >= $${paramCount}`;
      values.push(filters.date_from);
      paramCount++;
    }

    if (filters.date_to) {
      query += ` AND p.capture_datetime <= $${paramCount}`;
      values.push(filters.date_to);
      paramCount++;
    }

    if (filters.search) {
      query += ` AND (
        p.site_location_name ILIKE $${paramCount} OR
        p.custom_notes ILIKE $${paramCount}
      )`;
      values.push(`%${filters.search}%`);
      paramCount++;
    }

    // Sorting
    const sortBy = filters.sort_by || 'upload_datetime';
    const sortOrder = filters.sort_order || 'DESC';
    query += ` ORDER BY p.${sortBy} ${sortOrder}`;

    // Pagination
    const limit = filters.limit || 20;
    const offset = filters.offset || 0;
    query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(limit, offset);

    const result = await db.query(query, values);
    return result.rows;
  }

  static async getPendingReview(uploaderId) {
    const query = `
      SELECT * FROM photos
      WHERE uploader_id = $1 
      AND photo_status = 'Pending Review'
      AND is_deleted = FALSE
      ORDER BY upload_datetime ASC
    `;
    const result = await db.query(query, [uploaderId]);
    return result.rows;
  }

  static async update(photoId, updates, userId) {
    const allowedFields = [
      'site_location_name', 'lead_source', 'priority_level', 
      'custom_notes', 'people_met', 'custom_fields', 'photo_status'
    ];
    
    const fields = [];
    const values = [];
    let paramCount = 1;

    // Track changes for audit
    const oldPhoto = await this.findById(photoId);
    const changes = {};

    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = $${paramCount}`);
        
        let newValue = updates[key];
        if (typeof newValue === 'object') {
          newValue = JSON.stringify(newValue);
        }
        
        values.push(newValue);
        
        // Track change
        if (oldPhoto[key] !== newValue) {
          changes[key] = {
            from: oldPhoto[key],
            to: newValue
          };
        }
        
        paramCount++;
      }
    });

    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    // Add modification tracking
    fields.push(`last_modified_at = NOW()`);
    fields.push(`last_modified_by = $${paramCount}`);
    values.push(userId);
    paramCount++;

    // Update modification history
    if (Object.keys(changes).length > 0) {
      fields.push(`modification_history = modification_history || $${paramCount}::jsonb`);
      values.push(JSON.stringify([{
        modified_by: userId,
        modified_at: new Date().toISOString(),
        changes: changes
      }]));
      paramCount++;
    }

    values.push(photoId);
    const query = `
      UPDATE photos 
      SET ${fields.join(', ')}
      WHERE photo_id = $${paramCount}
      RETURNING *
    `;

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async completeReview(photoId, reviewData, userId) {
    const updates = {
      ...reviewData,
      photo_status: 'Active',
      review_completed_datetime: new Date()
    };
    return await this.update(photoId, updates, userId);
  }

  static async softDelete(photoId, userId) {
    const query = `
      UPDATE photos
      SET is_deleted = TRUE, deleted_at = NOW(), deleted_by = $1, photo_status = 'Deleted'
      WHERE photo_id = $2
      RETURNING *
    `;
    const result = await db.query(query, [userId, photoId]);
    return result.rows[0];
  }

  static async restore(photoId) {
    const query = `
      UPDATE photos
      SET is_deleted = FALSE, deleted_at = NULL, deleted_by = NULL, photo_status = 'Active'
      WHERE photo_id = $1
      RETURNING *
    `;
    const result = await db.query(query, [photoId]);
    return result.rows[0];
  }

  static async getStats(uploaderId = null) {
    let query = `
      SELECT 
        COUNT(*) as total_photos,
        COUNT(*) FILTER (WHERE photo_status = 'Pending Review') as pending_review,
        COUNT(*) FILTER (WHERE photo_status = 'Active') as active,
        COUNT(*) FILTER (WHERE priority_level = 'High') as high_priority,
        COUNT(*) FILTER (WHERE priority_level = 'Medium') as medium_priority,
        COUNT(*) FILTER (WHERE priority_level = 'Low') as low_priority,
        COUNT(*) FILTER (WHERE gps_latitude IS NOT NULL) as with_gps,
        COUNT(*) FILTER (WHERE DATE(upload_datetime) = CURRENT_DATE) as today,
        COUNT(*) FILTER (WHERE upload_datetime >= CURRENT_DATE - INTERVAL '7 days') as this_week,
        COUNT(*) FILTER (WHERE upload_datetime >= CURRENT_DATE - INTERVAL '30 days') as this_month
      FROM photos
      WHERE is_deleted = FALSE
    `;

    const values = [];
    if (uploaderId) {
      query += ' AND uploader_id = $1';
      values.push(uploaderId);
    }

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async getByDateRange(startDate, endDate, uploaderId = null) {
    let query = `
      SELECT * FROM photos
      WHERE is_deleted = FALSE
      AND capture_datetime BETWEEN $1 AND $2
    `;
    
    const values = [startDate, endDate];
    
    if (uploaderId) {
      query += ' AND uploader_id = $3';
      values.push(uploaderId);
    }
    
    query += ' ORDER BY capture_datetime DESC';
    
    const result = await db.query(query, values);
    return result.rows;
  }
}

module.exports = Photo;