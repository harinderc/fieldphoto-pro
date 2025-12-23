const db = require('../config/database');

class AuditLog {
  static async create(logData) {
    const {
      action_type,
      action_description,
      user_id,
      user_name,
      user_role,
      target_type,
      target_id,
      changes,
      ip_address,
      user_agent
    } = logData;

    const query = '
      INSERT INTO audit_log (
        action_type, action_description, user_id, user_name, user_role,
        target_type, target_id, changes, ip_address, user_agent
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    ';

    const values = [
      action_type, action_description, user_id, user_name, user_role,
      target_type, target_id, JSON.stringify(changes || {}), ip_address, user_agent
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async getAll(filters = {}) {
    let query = '
      SELECT * FROM audit_log
      WHERE 1=1
    ';

    const values = [];
    let paramCount = 1;

    if (filters.user_id) {
      query += ` AND user_id = $${paramCount}`;
      values.push(filters.user_id);
      paramCount++;
    }

    if (filters.action_type) {
      query += ` AND action_type = $${paramCount}`;
      values.push(filters.action_type);
      paramCount++;
    }

    if (filters.date_from) {
      query += ` AND created_at >= $${paramCount}`;
      values.push(filters.date_from);
      paramCount++;
    }

    if (filters.date_to) {
      query += ` AND created_at <= $${paramCount}`;
      values.push(filters.date_to);
      paramCount++;
    }

    if (filters.target_type) {
      query += ` AND target_type = $${paramCount}`;
      values.push(filters.target_type);
      paramCount++;
    }

    query += ' ORDER BY created_at DESC';

    const limit = filters.limit || 100;
    const offset = filters.offset || 0;
    query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(limit, offset);

    const result = await db.query(query, values);
    return result.rows;
  }

  static async getByTargetId(targetType, targetId) {
    const query = '
      SELECT * FROM audit_log
      WHERE target_type = $1 AND target_id = $2
      ORDER BY created_at DESC
    ';
    const result = await db.query(query, [targetType, targetId]);
    return result.rows;
  }

  static async getRecentActivity(limit = 20) {
    const query = '
      SELECT * FROM audit_log
      ORDER BY created_at DESC
      LIMIT $1
    ';
    const result = await db.query(query, [limit]);
    return result.rows;
  }
}

module.exports = AuditLog;