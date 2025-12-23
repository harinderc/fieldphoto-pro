-- Users Table
CREATE TABLE IF NOT EXISTS users (
  user_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  phone_number VARCHAR(20),
  role VARCHAR(50) NOT NULL DEFAULT 'Field Staff',
  is_active BOOLEAN DEFAULT TRUE,
  email_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TIMESTAMP NULL,
  user_preferences JSON,
  total_photos_uploaded INT DEFAULT 0,
  total_follow_ups_completed INT DEFAULT 0,
  follow_up_completion_rate DECIMAL(5,2) DEFAULT 0.00,
  reset_token VARCHAR(255),
  reset_token_expires TIMESTAMP NULL,
  CHECK (role IN ('Field Staff', 'Admin', 'Manager', 'Viewer'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Photos Table
CREATE TABLE IF NOT EXISTS photos (
  photo_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  file_name VARCHAR(255) NOT NULL,
  original_file_name VARCHAR(255) NOT NULL,
  file_size_mb DECIMAL(10,2),
  image_resolution VARCHAR(20),
  file_format VARCHAR(10),
  
  google_drive_file_id VARCHAR(255) NOT NULL,
  google_drive_url TEXT NOT NULL,
  thumbnail_drive_id VARCHAR(255),
  thumbnail_url TEXT,
  
  gps_latitude DECIMAL(10,8),
  gps_longitude DECIMAL(11,8),
  google_plus_code VARCHAR(20),
  maps_link TEXT,
  site_location_name VARCHAR(200) NOT NULL,
  reverse_geocoded_address TEXT,
  
  capture_datetime TIMESTAMP NOT NULL,
  upload_datetime TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  review_completed_datetime TIMESTAMP NULL,
  
  lead_source VARCHAR(100) NOT NULL DEFAULT 'Field Visit',
  priority_level VARCHAR(20) NOT NULL,
  custom_notes TEXT,
  
  people_met JSON,
  
  uploader_id CHAR(36) NOT NULL,
  uploader_name VARCHAR(100) NOT NULL,
  
  device_model VARCHAR(100),
  device_os VARCHAR(50),
  
  photo_status VARCHAR(50) NOT NULL DEFAULT 'Pending Review',
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMP NULL,
  deleted_by CHAR(36),
  
  custom_fields JSON,
  
  last_modified_at TIMESTAMP NULL,
  last_modified_by CHAR(36),
  modification_history JSON,
  
  FOREIGN KEY (uploader_id) REFERENCES users(user_id),
  FOREIGN KEY (deleted_by) REFERENCES users(user_id),
  FOREIGN KEY (last_modified_by) REFERENCES users(user_id),
  CHECK (priority_level IN ('High', 'Medium', 'Low')),
  CHECK (photo_status IN ('Pending Review', 'Active', 'Modified', 'Deleted')),
  INDEX idx_upload_datetime (upload_datetime DESC),
  INDEX idx_capture_datetime (capture_datetime DESC),
  INDEX idx_uploader_id (uploader_id),
  INDEX idx_status (photo_status),
  INDEX idx_priority (priority_level),
  INDEX idx_lead_source (lead_source),
  FULLTEXT INDEX idx_site_name (site_location_name, custom_notes)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Follow-ups Table
CREATE TABLE IF NOT EXISTS follow_ups (
  follow_up_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  photo_id CHAR(36) NOT NULL,
  
  assigned_to CHAR(36) NOT NULL,
  assigned_by CHAR(36) NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  follow_up_type VARCHAR(50) NOT NULL,
  follow_up_date DATE NOT NULL,
  follow_up_time TIME,
  follow_up_notes TEXT,
  
  status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  
  completed_at TIMESTAMP NULL,
  completion_outcome VARCHAR(100),
  completion_notes TEXT,
  
  next_follow_up_id CHAR(36),
  
  reminders_sent INT DEFAULT 0,
  last_reminder_sent_at TIMESTAMP NULL,
  
  escalated_to_admin BOOLEAN DEFAULT FALSE,
  escalated_at TIMESTAMP NULL,
  
  FOREIGN KEY (photo_id) REFERENCES photos(photo_id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_to) REFERENCES users(user_id),
  FOREIGN KEY (assigned_by) REFERENCES users(user_id),
  FOREIGN KEY (next_follow_up_id) REFERENCES follow_ups(follow_up_id),
  CHECK (follow_up_type IN ('Phone Call', 'Site Visit', 'WhatsApp Message', 'Email', 'Meeting', 'Send Quotation', 'Nurture (Long-term)', 'No Follow-up Required')),
  CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Overdue', 'Rescheduled', 'Cancelled')),
  INDEX idx_photo (photo_id),
  INDEX idx_assigned_to (assigned_to),
  INDEX idx_date (follow_up_date),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lead Sources Table
CREATE TABLE IF NOT EXISTS lead_sources (
  source_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  source_name VARCHAR(100) UNIQUE NOT NULL,
  source_description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  is_default BOOLEAN DEFAULT FALSE,
  display_order INT DEFAULT 0,
  usage_count INT DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by CHAR(36),
  updated_at TIMESTAMP NULL,
  FOREIGN KEY (created_by) REFERENCES users(user_id),
  INDEX idx_active (is_active),
  INDEX idx_order (display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Custom Fields Table
CREATE TABLE IF NOT EXISTS custom_fields (
  field_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  field_name VARCHAR(100) NOT NULL,
  field_label VARCHAR(100) NOT NULL,
  field_type VARCHAR(50) NOT NULL,
  field_options JSON,
  is_required BOOLEAN DEFAULT FALSE,
  default_value TEXT,
  placeholder_text VARCHAR(255),
  help_text TEXT,
  display_order INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by CHAR(36),
  FOREIGN KEY (created_by) REFERENCES users(user_id),
  CHECK (field_type IN ('Text', 'Number', 'Dropdown', 'Date', 'Checkbox', 'Radio', 'TextArea')),
  INDEX idx_active (is_active),
  INDEX idx_order (display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit Log Table
CREATE TABLE IF NOT EXISTS audit_log (
  log_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  action_type VARCHAR(50) NOT NULL,
  action_description TEXT,
  user_id CHAR(36),
  user_name VARCHAR(100),
  user_role VARCHAR(50),
  target_type VARCHAR(50),
  target_id CHAR(36),
  changes JSON,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id),
  CHECK (action_type IN ('Upload', 'Edit', 'Delete', 'View', 'Export', 'Login', 'Logout', 'Follow-up Create', 'Follow-up Complete', 'User Create', 'Settings Change')),
  INDEX idx_user (user_id),
  INDEX idx_action (action_type),
  INDEX idx_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Export History Table
CREATE TABLE IF NOT EXISTS export_history (
  export_id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  export_type VARCHAR(50) NOT NULL,
  photo_count INT NOT NULL,
  file_size_mb DECIMAL(10,2),
  date_range_from DATE,
  date_range_to DATE,
  filters_applied JSON,
  columns_included JSON,
  google_drive_file_id VARCHAR(255),
  file_url TEXT,
  generated_by CHAR(36) NOT NULL,
  generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivery_method VARCHAR(50),
  email_sent_to TEXT,
  status VARCHAR(50) DEFAULT 'Processing',
  expires_at TIMESTAMP NULL,
  FOREIGN KEY (generated_by) REFERENCES users(user_id),
  CHECK (export_type IN ('Excel', 'CSV', 'Both')),
  CHECK (status IN ('Processing', 'Completed', 'Failed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert Default Lead Sources
INSERT INTO lead_sources (source_name, is_default, display_order) VALUES
  ('Field Visit', TRUE, 1),
  ('Referral', FALSE, 2),
  ('Website Inquiry', FALSE, 3),
  ('Social Media', FALSE, 4),
  ('Google Ads', FALSE, 5),
  ('Print Advertisement', FALSE, 6),
  ('Exhibition/Trade Show', FALSE, 7),
  ('Cold Call', FALSE, 8),
  ('Walk-in', FALSE, 9),
  ('Other', FALSE, 10);

-- Create Default Admin User (password: Admin@123)
INSERT INTO users (email, password_hash, full_name, role, email_verified) VALUES
  ('admin@fieldphoto.com', '$2b$10$rKvVJvH8Ym5qN3xP7wX8XeYGZJYvN5qN3xP7wX8XeYGZJYvN5qN3x', 'System Admin', 'Admin', TRUE);