-- MIGRATION 004: the church people database (JIL Barra and JIL Alubijid)
-- Run AFTER 003. Safe to re-run. Contains no personal data.
-- Only approved leaders (level 2 and up) can see or change records. Nobody can delete them
-- from the app; people are delisted instead.
BEGIN;
CREATE TABLE IF NOT EXISTS people (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  church         TEXT NOT NULL CHECK (church IN ('Barra','Alubijid')),
  surname        TEXT NOT NULL,
  name           TEXT NOT NULL,
  gender         TEXT CHECK (gender IN ('M','F')),
  birthday       DATE,
  category       TEXT CHECK (category IN ('MEN','WOMEN','YAN','KKB','CHILDREN')),
  leader         TEXT,
  mobile         TEXT,
  lifegroup_name TEXT,
  status         TEXT NOT NULL CHECK (status IN ('WSAM/LGAM','WSAM','LGAM','FIRST TIMER','ATTENDEE')),
  birthday_unverified BOOLEAN NOT NULL DEFAULT FALSE,
  delisted_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON people FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON people TO authenticated;
DROP POLICY IF EXISTS "people_select" ON people;
CREATE POLICY "people_select" ON people FOR SELECT TO authenticated USING (get_user_level(auth.uid()) >= 2);
DROP POLICY IF EXISTS "people_insert" ON people;
CREATE POLICY "people_insert" ON people FOR INSERT TO authenticated WITH CHECK (get_user_level(auth.uid()) >= 2);
DROP POLICY IF EXISTS "people_update" ON people;
CREATE POLICY "people_update" ON people FOR UPDATE TO authenticated
  USING (get_user_level(auth.uid()) >= 2) WITH CHECK (get_user_level(auth.uid()) >= 2);
COMMIT;
