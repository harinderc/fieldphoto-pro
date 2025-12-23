const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const db = require('./config/database');
const { testDriveConnection } = require('./config/googleDrive');
const { testMapsConnection } = require('./config/googleMaps');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/auth');
const photoRoutes = require('./routes/photos');
const followUpRoutes = require('./routes/followups');
const userRoutes = require('./routes/users');
const exportRoutes = require('./routes/export');
const leadSourceRoutes = require('./routes/leadSources');
const auditRoutes = require('./routes/audit');

const app = express();

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/photos', photoRoutes);
app.use('/api/follow-ups', followUpRoutes);
app.use('/api/users', userRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/lead-sources', leadSourceRoutes);
app.use('/api/audit', auditRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Test database connection
    console.log('Testing database connection...');
    const dbConnected = await db.testConnection();
    if (!dbConnected) {
      throw new Error('Database connection failed');
    }

    // Test Google Drive connection
    console.log('Testing Google Drive connection...');
    const driveConnected = await testDriveConnection();
    if (!driveConnected) {
      console.warn('⚠️  Google Drive connection failed - photo uploads will not work');
    }

    // Test Google Maps connection
    console.log('Testing Google Maps connection...');
    const mapsConnected = await testMapsConnection();
    if (!mapsConnected) {
      console.warn('⚠️  Google Maps connection failed - location features will be limited');
    }

    // Start listening
    app.listen(PORT, () => {
      console.log(`\n🚀 Server running on port ${PORT}`);
      console.log(`📝 Environment: ${process.env.NODE_ENV}`);
      console.log(`🔗 API: http://localhost:${PORT}`);
      console.log(`💚 Health check: http://localhost:${PORT}/health\n`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  process.exit(0);
});