const AuditLog = require('../models/AuditLog');

const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Log error to audit log if user is authenticated
  if (req.user) {
    AuditLog.create({
      action_type: 'Error',
      action_description: err.message,
      user_id: req.user.userId,
      user_name: req.user.fullName,
      user_role: req.user.role,
      ip_address: req.ip,
      user_agent: req.get('user-agent')
    }).catch(logErr => console.error('Failed to log error:', logErr));
  }

  // Default error
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  // Specific error types
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation error';
  } else if (err.name === 'UnauthorizedError') {
    statusCode = 401;
    message = 'Unauthorized';
  } else if (err.code === '23505') { // PostgreSQL unique violation
    statusCode = 409;
    message = 'Duplicate entry';
  } else if (err.code === '23503') { // PostgreSQL foreign key violation
    statusCode = 400;
    message = 'Referenced record not found';
  }

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

const notFound = (req, res, next) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl
  });
};

module.exports = {
  errorHandler,
  notFound
};