-- MIGRATION 007: remember who was moved up by Sunday attendance.
-- Run AFTER 004. Safe to re-run.
ALTER TABLE people ADD COLUMN IF NOT EXISTS status_from_attendance BOOLEAN NOT NULL DEFAULT FALSE;
