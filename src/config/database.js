const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

pool.on('connection', () => {
  console.log('✅ MySQL database connected successfully');
});

// Test connection
const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    const [rows] = await connection.query('SELECT NOW() as now');
    console.log('Database time:', rows[0].now);
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Database connection test failed:', error);
    return false;
  }
};

// Query wrapper to match PostgreSQL interface
const query = async (text, params) => {
  try {
    // Convert PostgreSQL $1, $2 syntax to MySQL ? syntax
    const mysqlQuery = text.replace(/\$(\d+)/g, '?');
    const [rows] = await pool.execute(mysqlQuery, params);
    return { rows };
  } catch (error) {
    console.error('Query error:', error);
    throw error;
  }
};

module.exports = {
  query,
  pool,
  testConnection
};