const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Fetch fresh user data
    const user = await User.findById(decoded.userId);
    
    if (!user || !user.is_active) {
      return res.status(403).json({ error: 'User not found or inactive' });
    }

    req.user = {
      userId: user.user_id,
      email: user.email,
      role: user.role,
      fullName: user.full_name
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ error: 'Token expired' });
    }
    return res.status(403).json({ error: 'Invalid token' });
  }
};

const authorizeRole = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Insufficient permissions',
        required: roles,
        current: req.user.role
      });
    }
    next();
  };
};

const checkSameDayEdit = async (req, res, next) => {
  try {
    const Photo = require('../models/Photo');
    const photoId = req.params.id;
    
    const photo = await Photo.findById(photoId);
    
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    // Admin can edit anytime
    if (req.user.role === 'Admin') {
      return next();
    }

    // Check if user is the uploader
    if (photo.uploader_id !== req.user.userId) {
      return res.status(403).json({ error: 'You can only edit your own photos' });
    }

    // Check same day
    const uploadDate = new Date(photo.upload_datetime);
    const today = new Date();
    
    const isSameDay = uploadDate.toDateString() === today.toDateString();
    
    if (!isSameDay) {
      return res.status(403).json({ 
        error: 'Photos can only be edited on the same day they were uploaded',
        uploadDate: uploadDate.toDateString(),
        today: today.toDateString()
      });
    }

    next();
  } catch (error) {
    return res.status(500).json({ error: 'Error checking edit permissions' });
  }
};

module.exports = {
  authenticateToken,
  authorizeRole,
  checkSameDayEdit
};