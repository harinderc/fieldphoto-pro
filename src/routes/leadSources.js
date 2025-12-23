const express = require('express');
const router = express.Router();
const LeadSource = require('../models/LeadSource');
const AuditLog = require('../models/AuditLog');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

// Get all lead sources
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const activeOnly = req.query.active_only !== 'false';
    const sources = await LeadSource.getAll(activeOnly);

    res.json({
      sources,
      count: sources.length
    });
  } catch (error) {
    next(error);
  }
});

// Get lead source statistics (Admin only)
router.get('/stats', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const stats = await LeadSource.getStats();

    res.json({
      stats
    });
  } catch (error) {
    next(error);
  }
});

// Create lead source (Admin only)
router.post('/', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const { source_name, source_description, display_order } = req.body;

    if (!source_name) {
      return res.status(400).json({ error: 'Source name is required' });
    }

    const source = await LeadSource.create({
      source_name,
      source_description,
      display_order
    }, req.user.userId);

    // Log action
    await AuditLog.create({
      action_type: 'Settings Change',
      action_description: `Created lead source: ${source_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'LeadSource',
      target_id: source.source_id,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.status(201).json({
      message: 'Lead source created successfully',
      source
    });
  } catch (error) {
    next(error);
  }
});

// Update lead source (Admin only)
router.patch('/:id', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const sourceId = req.params.id;
    const updates = req.body;

    const updatedSource = await LeadSource.update(sourceId, updates);

    // Log action
    await AuditLog.create({
      action_type: 'Settings Change',
      action_description: `Updated lead source: ${updatedSource.source_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'LeadSource',
      target_id: sourceId,
      changes: updates,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({
      message: 'Lead source updated successfully',
      source: updatedSource
    });
  } catch (error) {
    next(error);
  }
});

// Deactivate lead source (Admin only)
router.post('/:id/deactivate', authenticateToken, authorizeRole('Admin'), async (req, res, next) => {
  try {
    const sourceId = req.params.id;
    const source = await LeadSource.deactivate(sourceId);

    // Log action
    await AuditLog.create({
      action_type: 'Settings Change',
      action_description: `Deactivated lead source: ${source.source_name}`,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      target_type: 'LeadSource',
      target_id: sourceId,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    });

    res.json({ message: 'Lead source deactivated successfully' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;