-- MIGRATION 006: link Life Group members to the church database.
-- Run AFTER 004. Safe to re-run.
BEGIN;
ALTER TABLE members ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES people(id) ON DELETE SET NULL;
-- The same person cannot be added to one life group twice.
CREATE UNIQUE INDEX IF NOT EXISTS members_group_person ON members(lifegroup_id, person_id);
COMMIT;
