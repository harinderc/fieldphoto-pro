const express = require('express');
const router = express.Router();
const FollowUp = require('../models/FollowUp');
const AuditLog = require('../models/AuditLog');
const { authenticateToken, authorizeRole } = require('../middleware/auth');
const { followUpValidation } = require('../middleware/validation');

// Create follow-up
router.post('/', authenticateToken, followUpValidation.create, async (req, res, next) => {
  try {
    const followUpData = {
      ...req.body,
      assigned_by: req.user.userId
    };

    // If no assigned_to provided, assign to self
    if (!followUpData.assigned_to) {
      followUpData.assigned_to = req.user.userId;
    }

    const followUp = await FollowUp.create(followUpData);

    // Log action
    await AuditLog.create({
      action_type: 'Follow-up Create',
      action_description: `Created follow-up: ${followUp.follow_up_type}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'FollowUp',
      target_id: followUp.follow_up_id,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.status(201).json({
      message: 'Follow-up created successfully',
      follow_up: followUp
    });
  } catch (error) {
    next(error);
  }
});

// Get user's follow-ups
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.role === 'Admin' && req.query.user_id 
      ? req.query.user_id 
      : req.user.userId;

    const filters = {
      status: req.query.status,
      date: req.query.date
    };

    const followUps = await FollowUp.getByUser(userId, filters);

    res.json({
      follow_ups: followUps,
      count: followUps.length
    });
  } catch (error) {
    next(error);
  }
});

// Get today's follow-ups
router.get('/today', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.role === 'Admin' ? null : req.user.userId;
    const followUps = await FollowUp.getToday(userId);

    res.json({
      follow_ups: followUps,
      count: followUps.length
    });
  } catch (error) {
    next(error);
  }
});

// Get overdue follow-ups
router.get('/overdue', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.role === 'Admin' ? null : req.user.userId;
    const followUps = await FollowUp.getOverdue(userId);

    res.json({
      follow_ups: followUps,
      count: followUps.length
    });
  } catch (error) {
    next(error);
  }
});

// Get single follow-up
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const followUp = await FollowUp.findById(req.params.id);

    if (!followUp) {
      return res.status(404).json({ error: 'Follow-up not found' });
    }

    // Check access
    if (req.user.role !== 'Admin' && followUp.assigned_to !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(followUp);
  } catch (error) {
    next(error);
  }
});

// Complete follow-up
router.post('/:id/complete', authenticateToken, followUpValidation.complete, async (req, res, next) => {
  try {
    const followUpId = req.params.id;
    const followUp = await FollowUp.findById(followUpId);

    if (!followUp) {
      return res.status(404).json({ error: 'Follow-up not found' });
    }

    // Check access
    if (req.user.role !== 'Admin' && followUp.assigned_to !== req.user.userId) {
      return res.status(403).json({ error: 'You can only complete your own follow-ups' });
    }

    const completedFollowUp = await FollowUp.complete(followUpId, req.body);

    // Update user stats
    await require('../models/User').updateStats(req.user.userId);

    // Log action
    await AuditLog.create({
      action_type: 'Follow-up Complete',
      action_description: `Completed follow-up: ${followUp.follow_up_type}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'FollowUp',
      target_id: followUpId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Follow-up completed successfully',
      follow_up: completedFollowUp
    });
  } catch (error) {
    next(error);
  }
});

// Reschedule follow-up
router.patch('/:id/reschedule', authenticateToken, async (req, res, next) => {
  try {
    const followUpId = req.params.id;
    const { new_date, new_time, notes } = req.body;

    const followUp = await FollowUp.findById(followUpId);

    if (!followUp) {
      return res.status(404).json({ error: 'Follow-up not found' });
    }

    // Check access
    if (req.user.role !== 'Admin' && followUp.assigned_to !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const rescheduledFollowUp = await FollowUp.reschedule(followUpId, new_date, new_time, notes);

    // Log action
    await AuditLog.create({
      action_type: 'Follow-up Reschedule',
            action_description: `Rescheduled follow-up from ${followUp.follow_up_date} to ${new_date}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'FollowUp',
      target_id: followUpId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Follow-up rescheduled successfully',
      follow_up: rescheduledFollowUp
    });
  } catch (error) {
    next(error);
  }
});

// Get follow-up statistics
router.get('/stats/summary', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.role === 'Admin' ? null : req.user.userId;
    const stats = await FollowUp.getStats(userId);

    res.json(stats);
  } catch (error) {
    next(error);
  }
});

// Get team follow-up stats (Admin only)
router.get('/stats/team', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const teamStats = await FollowUp.getTeamStats();

    res.json({
      team_stats: teamStats
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;