const express = require('express');
const router = express.Router();
const AuditLog = require('../models/AuditLog');
const { authenticateToken, authorizeRole } = require('../middleware/auth');
const { queryValidation } = require('../middleware/validation');

// Get audit logs (Admin only)
router.get('/', authenticateToken, authorizeRole('Admin'), queryValidation.pagination, async (req, res, next) => {
  try {
    const filters = {
      user_id: req.query.user_id,
      action_type: req.query.action_type,
      date_from: req.query.date_from,
      date_to: req.query.date_to,
      target_type: req.query.target_type,
      limit: parseInt(req.query.limit) || 100,
      offset: parseInt(req.query.offset) || 0
    };

    const logs = await AuditLog.getAll(filters);

    res.json({
      logs,
      count: logs.length
    });
  } catch (error) {
    next(error);
  }
});

// Get recent activity (Admin only)
router.get('/recent', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
        const logs = await AuditLog.getRecentActivity(limit);

    res.json({
      logs,
      count: logs.length
    });
  } catch (error) {
    next(error);
  }
});

// Get audit logs for specific target
router.get('/target/:type/:id', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const { type, id } = req.params;
    const logs = await AuditLog.getByTargetId(type, id);

    res.json({
      logs,
      count: logs.length
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;