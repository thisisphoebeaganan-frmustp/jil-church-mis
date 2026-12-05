-- MIGRATION 005: Sunday worship attendance for the church database.
-- Run AFTER 004. Safe to re-run. A row means the person was present that Sunday.
BEGIN;
CREATE TABLE IF NOT EXISTS church_attendance (
  person_id    UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  service_date DATE NOT NULL CHECK (EXTRACT(DOW FROM service_date) = 0 AND service_date >= DATE '2026-09-01'),
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (person_id, service_date)
);
ALTER TABLE church_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON church_attendance FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON church_attendance TO authenticated;
DROP POLICY IF EXISTS "church_attendance_all" ON church_attendance;
CREATE POLICY "church_attendance_all" ON church_attendance FOR ALL TO authenticated
  USING (get_user_level(auth.uid()) >= 2) WITH CHECK (get_user_level(auth.uid()) >= 2);
COMMIT;
