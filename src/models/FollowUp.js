const db = require('../config/database');

class FollowUp {
  static async create(followUpData) {
    const {
      photo_id,
      assigned_to,
      assigned_by,
      follow_up_type,
      follow_up_date,
      follow_up_time,
      follow_up_notes
    } = followUpData;

    const query = '
      INSERT INTO follow_ups (
        photo_id, assigned_to, assigned_by, follow_up_type,
        follow_up_date, follow_up_time, follow_up_notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    ';

    const values = [
      photo_id, assigned_to, assigned_by, follow_up_type,
      follow_up_date, follow_up_time, follow_up_notes
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async findById(followUpId) {
    const query = '
      SELECT f.*, 
             p.site_location_name, p.priority_level, p.google_drive_url,
             u1.full_name as assigned_to_name,
             u2.full_name as assigned_by_name
      FROM follow_ups f
      JOIN photos p ON f.photo_id = p.photo_id
      JOIN users u1 ON f.assigned_to = u1.user_id
      JOIN users u2 ON f.assigned_by = u2.user_id
      WHERE f.follow_up_id = $1
    ';
    const result = await db.query(query, [followUpId]);
    return result.rows[0];
  }

  static async getByUser(userId, filters = {}) {
    let query = '
      SELECT f.*, 
             p.site_location_name, p.priority_level, p.google_drive_url, p.thumbnail_url,
             u.full_name as assigned_by_name
      FROM follow_ups f
      JOIN photos p ON f.photo_id = p.photo_id
      JOIN users u ON f.assigned_by = u.user_id
      WHERE f.assigned_to = $1
    ';

    const values = [userId];
    let paramCount = 2;

    if (filters.status) {
      query += ' AND f.status = $${paramCount}';
      values.push(filters.status);
      paramCount++;
    }

    if (filters.date) {
      query += ' AND f.follow_up_date = $${paramCount}';
      values.push(filters.date);
      paramCount++;
    }

    query += ' ORDER BY f.follow_up_date ASC, f.follow_up_time ASC';

    const result = await db.query(query, values);
    return result.rows;
  }

  static async getOverdue(userId = null) {
    let query = '
      SELECT f.*, 
             p.site_location_name, p.priority_level, p.google_drive_url,
             u1.full_name as assigned_to_name,
             u2.full_name as assigned_by_name
      FROM follow_ups f
      JOIN photos p ON f.photo_id = p.photo_id
      JOIN users u1 ON f.assigned_to = u1.user_id
      JOIN users u2 ON f.assigned_by = u2.user_id
      WHERE f.status = 'Pending'
      AND f.follow_up_date < CURRENT_DATE
    ';

    const values = [];
    if (userId) {
      query += ' AND f.assigned_to = $1';
      values.push(userId);
    }

    query += ' ORDER BY f.follow_up_date ASC';

    const result = await db.query(query, values);
    return result.rows;
  }

  static async getToday(userId = null) {
    let query = '
      SELECT f.*, 
             p.site_location_name, p.priority_level, p.google_drive_url, p.thumbnail_url,
             u.full_name as assigned_by_name
      FROM follow_ups f
      JOIN photos p ON f.photo_id = p.photo_id
      JOIN users u ON f.assigned_by = u.user_id
      WHERE f.status = 'Pending'
      AND f.follow_up_date = CURRENT_DATE
    ';

    const values = [];
    if (userId) {
      query += ' AND f.assigned_to = $1';
      values.push(userId);
    }

    query += ' ORDER BY f.follow_up_time ASC';

    const result = await db.query(query, values);
    return result.rows;
  }

  static async complete(followUpId, completionData) {
    const { completion_outcome, completion_notes } = completionData;

    const query = '
      UPDATE follow_ups
      SET status = 'Completed',
          completed_at = NOW(),
          completion_outcome = $1,
          completion_notes = $2
      WHERE follow_up_id = $3
      RETURNING *
    ';

    const result = await db.query(query, [completion_outcome, completion_notes, followUpId]);
    return result.rows[0];
  }

  static async reschedule(followUpId, newDate, newTime, notes) {
    const query = '
      UPDATE follow_ups
      SET status = 'Rescheduled',
          follow_up_date = $1,
          follow_up_time = $2,
          follow_up_notes = COALESCE(follow_up_notes, '') || E'\n\nRescheduled: ' || $3
      WHERE follow_up_id = $4
      RETURNING *
    ';

    const result = await db.query(query, [newDate, newTime, notes, followUpId]);
    return result.rows[0];
  }

  static async updateStatus(followUpId, status) {
    const query = '
      UPDATE follow_ups
      SET status = $1
      WHERE follow_up_id = $2
      RETURNING *
    ';

    const result = await db.query(query, [status, followUpId]);
    return result.rows[0];
  }

  static async markOverdue() {
    const query = '
      UPDATE follow_ups
      SET status = 'Overdue'
      WHERE status = 'Pending'
      AND follow_up_date < CURRENT_DATE
      RETURNING follow_up_id
    ';

    const result = await db.query(query);
    return result.rows;
  }

  static async getStats(userId = null) {
    let query = '
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'Pending') as pending,
        COUNT(*) FILTER (WHERE status = 'Completed') as completed,
        COUNT(*) FILTER (WHERE status = 'Overdue') as overdue,
        COUNT(*) FILTER (WHERE follow_up_date = CURRENT_DATE AND status = 'Pending') as today,
        COUNT(*) FILTER (WHERE follow_up_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days' AND status = 'Pending') as this_week
      FROM follow_ups
    ';

    const values = [];
    if (userId) {
      query += ' WHERE assigned_to = $1';
      values.push(userId);
    }

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async getTeamStats() {
    const query = '
      SELECT 
        u.user_id,
        u.full_name,
        COUNT(*) as total_follow_ups,
        COUNT(*) FILTER (WHERE f.status = 'Pending') as pending,
        COUNT(*) FILTER (WHERE f.status = 'Completed') as completed,
        COUNT(*) FILTER (WHERE f.status = 'Overdue') as overdue,
        ROUND(
          (COUNT(*) FILTER (WHERE f.status = 'Completed')::DECIMAL / 
          NULLIF(COUNT(*), 0)) * 100, 2
        ) as completion_rate
      FROM users u
      LEFT JOIN follow_ups f ON u.user_id = f.assigned_to
      WHERE u.role = 'Field Staff' AND u.is_active = TRUE
      GROUP BY u.user_id, u.full_name
      ORDER BY completion_rate DESC
    ';

    const result = await db.query(query);
    return result.rows;
  }
}

module.exports = FollowUp;