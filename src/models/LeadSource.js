const db = require('../config/database');

class LeadSource {
  static async getAll(activeOnly = true) {
    let query = 'SELECT * FROM lead_sources';
    
    if (activeOnly) {
      query += ' WHERE is_active = TRUE';
    }
    
    query += ' ORDER BY display_order ASC';
    
    const result = await db.query(query);
    return result.rows;
  }

  static async findById(sourceId) {
    const query = 'SELECT * FROM lead_sources WHERE source_id = $1';
    const result = await db.query(query, [sourceId]);
    return result.rows[0];
  }

  static async create(sourceData, createdBy) {
    const { source_name, source_description, display_order } = sourceData;
    
    const query = '
      INSERT INTO lead_sources (source_name, source_description, display_order, created_by)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    ';
    
    const result = await db.query(query, [source_name, source_description, display_order || 999, createdBy]);
    return result.rows[0];
  }

  static async update(sourceId, updates) {
    const allowedFields = ['source_name', 'source_description', 'display_order', 'is_active'];
    const fields = [];
    const values = [];
    let paramCount = 1;

    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = $${paramCount}`);
        values.push(updates[key]);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    fields.push('updated_at = NOW()');
    values.push(sourceId);

    const query = '
      UPDATE lead_sources
      SET ${fields.join(', ')}
      WHERE source_id = $${paramCount}
      RETURNING *
    ';

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async deactivate(sourceId) {
    const query = 'UPDATE lead_sources SET is_active = FALSE WHERE source_id = $1 RETURNING *';
    const result = await db.query(query, [sourceId]);
    return result.rows[0];
  }

  static async incrementUsage(sourceName) {
    const query = '
      UPDATE lead_sources
      SET usage_count = usage_count + 1
      WHERE source_name = $1
    ';
    await db.query(query, [sourceName]);
  }

  static async getStats() {
    const query = '
      SELECT 
        ls.source_name,
        ls.usage_count,
        COUNT(p.photo_id) as lead_count,
        COUNT(p.photo_id) FILTER (WHERE p.priority_level = 'High') as high_priority_count
      FROM lead_sources ls
      LEFT JOIN photos p ON ls.source_name = p.lead_source AND p.is_deleted = FALSE
      WHERE ls.is_active = TRUE
      GROUP BY ls.source_id, ls.source_name, ls.usage_count
      ORDER BY lead_count DESC
    ';
    
    const result = await db.query(query);
    return result.rows;
  }
}

module.exports = LeadSource;