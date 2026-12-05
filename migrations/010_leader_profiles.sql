-- MIGRATION 010: leader profile picture, contact number and home location. Safe to re-run.
-- Visible to the leader and to admins only (existing profile rules).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS photo TEXT CHECK (photo IS NULL OR (photo LIKE 'data:image/%' AND length(photo) < 200000));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact TEXT CHECK (length(contact) <= 60);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS home_location TEXT CHECK (length(home_location) <= 200);
