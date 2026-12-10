CREATE TABLE IF NOT EXISTS ticket_categories (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  capacity INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ticket_categories_event
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  INDEX idx_ticket_categories_event (event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE events
  ADD COLUMN slug VARCHAR(180) NULL AFTER name,
  ADD COLUMN max_registrations INT NULL AFTER status,
  ADD COLUMN registration_start_at DATETIME NULL AFTER max_registrations,
  ADD COLUMN registration_end_at DATETIME NULL AFTER registration_start_at,
  ADD COLUMN registration_closed TINYINT(1) NOT NULL DEFAULT 0 AFTER registration_end_at;

UPDATE events
SET slug = CONCAT(
  COALESCE(NULLIF(TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(name, '[^a-zA-Z0-9]+', '-'))), ''), 'event'),
  '-',
  id
)
WHERE slug IS NULL OR slug = '';

ALTER TABLE events
  MODIFY COLUMN slug VARCHAR(180) NOT NULL,
  ADD UNIQUE KEY uq_events_slug (slug);
