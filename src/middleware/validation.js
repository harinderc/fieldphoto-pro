const { body, param, query, validationResult } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      error: 'Validation failed', 
      details: errors.array() 
    });
  }
  next();
};

// User validation rules
const userValidation = {
  register: [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password')
      .isLength({ min: 8 })
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .withMessage('Password must be at least 8 characters with uppercase, lowercase, number and special character'),
    body('full_name').trim().isLength({ min: 2 }).withMessage('Full name required'),
    body('phone_number').optional().isMobilePhone('en-IN').withMessage('Valid Indian mobile number required'),
    body('role').optional().isIn(['Field Staff', 'Admin', 'Manager']).withMessage('Invalid role'),
    validate
  ],
  
  login: [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password').notEmpty().withMessage('Password required'),
    validate
  ]
};

// Photo validation rules
const photoValidation = {
  create: [
    body('site_location_name').trim().isLength({ min: 5, max: 200 }).withMessage('Site location name required (5-200 characters)'),
    body('lead_source').notEmpty().withMessage('Lead source required'),
    body('priority_level').isIn(['High', 'Medium', 'Low']).withMessage('Valid priority level required'),
    body('people_met').optional().isArray().withMessage('People met must be an array'),
    body('custom_notes').optional().isLength({ max: 1000 }).withMessage('Notes too long (max 1000 characters)'),
    validate
  ],
  
  update: [
    param('id').isUUID().withMessage('Valid photo ID required'),
        body('site_location_name').optional().trim().isLength({ min: 5, max: 200 }),
    body('lead_source').optional().notEmpty(),
    body('priority_level').optional().isIn(['High', 'Medium', 'Low']),
    body('people_met').optional().isArray(),
    body('custom_notes').optional().isLength({ max: 1000 }),
    validate
  ]
};

// Follow-up validation rules
const followUpValidation = {
  create: [
    body('photo_id').isUUID().withMessage('Valid photo ID required'),
    body('assigned_to').isUUID().withMessage('Valid user ID required for assignment'),
    body('follow_up_type').isIn([
      'Phone Call', 'Site Visit', 'WhatsApp Message', 
      'Email', 'Meeting', 'Send Quotation', 
      'Nurture (Long-term)', 'No Follow-up Required'
    ]).withMessage('Valid follow-up type required'),
    body('follow_up_date').isISO8601().withMessage('Valid date required'),
    body('follow_up_time').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Valid time format required (HH:MM)'),
    body('follow_up_notes').optional().isLength({ max: 500 }),
    validate
  ],
  
  complete: [
    param('id').isUUID().withMessage('Valid follow-up ID required'),
    body('completion_outcome').notEmpty().withMessage('Completion outcome required'),
    body('completion_notes').optional().isLength({ max: 500 }),
    validate
  ]
};

// Query validation
const queryValidation = {
  pagination: [
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative'),
    validate
  ],
  
  dateRange: [
    query('date_from').optional().isISO8601().withMessage('Valid start date required'),
    query('date_to').optional().isISO8601().withMessage('Valid end date required'),
    validate
  ]
};

module.exports = {
  validate,
  userValidation,
  photoValidation,
  followUpValidation,
  queryValidation
};