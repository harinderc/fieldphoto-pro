const db = require('../config/database');
const bcrypt = require('bcrypt');

class User {
  static async create(userData) {
    const { email, password, full_name, phone_number, role = 'Field Staff' } = userData;
    
    const passwordHash = await bcrypt.hash(password, 10);
    
    const query = `
      INSERT INTO users (email, password_hash, full_name, phone_number, role)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING user_id, email, full_name, phone_number, role, created_at
    `;
    
    const result = await db.query(query, [email, passwordHash, full_name, phone_number, role]);
    return result.rows[0];
  }

  static async findByEmail(email) {
    const query = 'SELECT * FROM users WHERE email = $1 AND is_active = TRUE';
    const result = await db.query(query, [email]);
    return result.rows[0];
  }

  static async findById(userId) {
    const query = 'SELECT * FROM users WHERE user_id = $1 AND is_active = TRUE';
    const result = await db.query(query, [userId]);
    return result.rows[0];
  }

  static async updateLastLogin(userId) {
    const query = 'UPDATE users SET last_login_at = NOW() WHERE user_id = $1';
    await db.query(query, [userId]);
  }

  static async verifyPassword(plainPassword, hashedPassword) {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  static async getAll() {
    const query = `
      SELECT user_id, email, full_name, phone_number, role, 
             is_active, created_at, last_login_at,
             total_photos_uploaded, total_follow_ups_completed,
             follow_up_completion_rate
      FROM users
      ORDER BY created_at DESC
    `;
    const result = await db.query(query);
    return result.rows;
  }

  static async update(userId, updates) {
    const allowedFields = ['full_name', 'phone_number', 'role', 'is_active', 'user_preferences'];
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

    values.push(userId);
    const query = `
      UPDATE users 
      SET ${fields.join(', ')}
      WHERE user_id = $${paramCount}
      RETURNING user_id, email, full_name, phone_number, role, is_active
    `;

    const result = await db.query(query, values);
    return result.rows[0];
  }

  static async updateStats(userId) {
    const query = `
      UPDATE users
      SET 
        total_photos_uploaded = (
          SELECT COUNT(*) FROM photos WHERE uploader_id = $1 AND photo_status = 'Active'
        ),
        total_follow_ups_completed = (
          SELECT COUNT(*) FROM follow_ups WHERE assigned_to = $1 AND status = 'Completed'
        ),
        follow_up_completion_rate = (
          SELECT 
            CASE 
              WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND((COUNT(*) FILTER (WHERE status = 'Completed')::DECIMAL / COUNT(*)) * 100, 2)
            END
          FROM follow_ups WHERE assigned_to = $1
        )
      WHERE user_id = $1
    `;
    await db.query(query, [userId]);
  }

  static async deactivate(userId) {
    const query = 'UPDATE users SET is_active = FALSE WHERE user_id = $1';
    await db.query(query, [userId]);
  }

  static async activate(userId) {
    const query = 'UPDATE users SET is_active = TRUE WHERE user_id = $1';
    await db.query(query, [userId]);
  }
}

module.exports = User;