const express = require('express');
const router = express.Router();
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

// Get all users (Admin only)
router.get('/', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const users = await User.getAll();

    res.json({
      users,
      count: users.length
    });
  } catch (error) {
    next(error);
  }
});

// Get single user
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.params.id;

    // Users can only view their own profile unless admin
    if (req.user.role !== 'Admin' && userId !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Remove sensitive data
    delete user.password_hash;
    delete user.reset_token;
    delete user.reset_token_expires;

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Update user
router.patch('/:id', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.params.id;

    // Users can only update their own profile unless admin
    if (req.user.role !== 'Admin' && userId !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Non-admins cannot change role
    if (req.user.role !== 'Admin' && req.body.role) {
      delete req.body.role;
    }

    const updatedUser = await User.update(userId, req.body);

    // Log action
    await AuditLog.create({
      action_type: 'User Update',
      action_description: `Updated user: ${updatedUser.email}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'User',
      target_id: userId,
      changes: req.body,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'User updated successfully',
      user: updatedUser
    });
  } catch (error) {
    next(error);
  }
});

// Deactivate user (Admin only)
router.post('/:id/deactivate', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const userId = req.params.id;

    if (userId === req.user.userId) {
      return res.status(400).json({ error: 'Cannot deactivate your own account' });
    }

    await User.deactivate(userId);

    // Log action
    await AuditLog.create({
      action_type: 'User Deactivate',
      action_description: `Deactivated user: ${userId}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'User',
      target_id: userId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({ message: 'User deactivated successfully' });
  } catch (error) {
    next(error);
  }
});

// Activate user (Admin only)
router.post('/:id/activate', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const userId = req.params.id;

    await User.activate(userId);

    // Log action
    await AuditLog.create({
      action_type: 'User Activate',
      action_description: `Activated user: ${userId}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'User',
      target_id: userId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({ message: 'User activated successfully' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;