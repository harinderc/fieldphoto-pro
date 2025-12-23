const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { userValidation } = require('../middleware/validation');
const { authenticateToken } = require('../middleware/auth');

// Register new user (Admin only)
router.post('/register', authenticateToken, userValidation.register, async (req, res, next) => {
  try {
    // Check if admin
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Only admins can create users' });
    }

    const { email, password, full_name, phone_number, role } = req.body;

    // Check if user exists
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // Create user
    const user = await User.create({
      email,
      password,
      full_name,
      phone_number,
      role: role || 'Field Staff'
    });

    // Log action
    await AuditLog.create({
      action_type: 'User Create',
      action_description: `Created user: ${email}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'User',
      target_id: user.user_id,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.status(201).json({
      message: 'User created successfully',
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', userValidation.login, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isValid = await User.verifyPassword(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate tokens
    const token = jwt.sign(
      { 
        userId: user.user_id, 
        role: user.role,
        email: user.email 
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    const refreshToken = jwt.sign(
      { userId: user.user_id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Update last login
    await User.updateLastLogin(user.user_id);

    // Log action
    await AuditLog.create({
      action_type: 'Login',
      action_description: 'User logged in',
      user_id: user.user_id,
      user_name: user.full_name,
      user_role: user.role,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Login successful',
      token,
      refreshToken,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone_number: user.phone_number
      }
    });
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh-token', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.userId);

    if (!user || !user.is_active) {
      return res.status(403).json({ error: 'User not found or inactive' });
    }

    const newToken = jwt.sign(
      { 
        userId: user.user_id, 
        role: user.role,
        email: user.email 
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ token: newToken });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ error: 'Refresh token expired' });
    }
    next(error);
  }
});

// Logout
router.post('/logout', authenticateToken, async (req, res, next) => {
  try {
    // Log action
    await AuditLog.create({
      action_type: 'Logout',
      action_description: 'User logged out',
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({ message: 'Logout successful' });
  } catch (error) {
    next(error);
  }
});

// Get current user
router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user_id: user.user_id,
      email: user.email,
      full_name: user.full_name,
      phone_number: user.phone_number,
      role: user.role,
      created_at: user.created_at,
      last_login_at: user.last_login_at,
      total_photos_uploaded: user.total_photos_uploaded,
      total_follow_ups_completed: user.total_follow_ups_completed,
      follow_up_completion_rate: user.follow_up_completion_rate,
      user_preferences: user.user_preferences
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;