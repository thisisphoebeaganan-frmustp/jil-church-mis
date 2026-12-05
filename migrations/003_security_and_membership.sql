-- MIGRATION 003: security fixes and membership qualification fields
-- Run AFTER supabase-schema.sql and 002. Safe to re-run.
-- If you ever re-run supabase-schema.sql, run this file again afterwards.
BEGIN;

-- Membership qualification (M.I.S. Matters). Attendance is calculated by the app.
ALTER TABLE members ADD COLUMN IF NOT EXISTS accepted_christ BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE members ADD COLUMN IF NOT EXISTS water_baptized  BOOLEAN NOT NULL DEFAULT FALSE;

-- Role tables: signed-in users may read, nobody may change them from the app.
ALTER TABLE roles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON roles, permissions, role_permissions FROM anon, authenticated;
GRANT SELECT ON roles, permissions, role_permissions TO authenticated;
DROP POLICY IF EXISTS "roles_read" ON roles;
CREATE POLICY "roles_read" ON roles FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "permissions_read" ON permissions;
CREATE POLICY "permissions_read" ON permissions FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "role_permissions_read" ON role_permissions;
CREATE POLICY "role_permissions_read" ON role_permissions FOR SELECT TO authenticated USING (TRUE);

-- The permissions view now obeys the viewer's own access rules.
ALTER VIEW user_permissions SET (security_invoker = true);
REVOKE ALL ON user_permissions FROM anon, authenticated;
GRANT SELECT ON user_permissions TO authenticated;

-- Audit entries can only be written in your own name.
DROP POLICY IF EXISTS "audit_insert" ON audit_log;
CREATE POLICY "audit_insert" ON audit_log FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Pin the search path of privileged functions.
ALTER FUNCTION get_user_level(uuid)            SET search_path = public;
ALTER FUNCTION has_permission(uuid,text,text)  SET search_path = public;
ALTER FUNCTION owns_lifegroup(uuid,uuid)       SET search_path = public;
ALTER FUNCTION owns_member(uuid,uuid)          SET search_path = public;
ALTER FUNCTION handle_new_user()               SET search_path = public;
ALTER FUNCTION log_member_change()             SET search_path = public;

-- Leaders could not add members: the old read rule looked the new row up
-- before it was visible. Check the row's life group directly instead.
DROP POLICY IF EXISTS "members_select" ON members;
CREATE POLICY "members_select" ON members FOR SELECT USING (
  owns_lifegroup(auth.uid(), lifegroup_id) OR get_user_level(auth.uid()) >= 2);
DROP POLICY IF EXISTS "members_update" ON members;
CREATE POLICY "members_update" ON members FOR UPDATE USING (
  owns_lifegroup(auth.uid(), lifegroup_id) OR get_user_level(auth.uid()) >= 2);

COMMIT;
