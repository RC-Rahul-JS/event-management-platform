CREATE TABLE IF NOT EXISTS registrations (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  registration_id VARCHAR(32) NOT NULL UNIQUE,
  receipt_token VARCHAR(64) NOT NULL UNIQUE,
  event_id INT NOT NULL,
  ticket_category_id INT NOT NULL,
  participant_name VARCHAR(160) NULL,
  participant_email VARCHAR(254) NULL,
  participant_phone VARCHAR(32) NULL,
  form_answers JSON NOT NULL,
  email_status VARCHAR(24) NOT NULL DEFAULT 'pending',
  email_error VARCHAR(500) NULL,
  idempotency_key VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_registrations_event
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_registrations_ticket_category
    FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories(id) ON DELETE CASCADE,
  UNIQUE KEY uq_registrations_event_idem (event_id, idempotency_key),
  INDEX idx_registrations_event_created (event_id, created_at),
  INDEX idx_registrations_category (ticket_category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
