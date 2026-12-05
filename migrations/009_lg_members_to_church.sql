-- MIGRATION 009: church of each life group member, automatic church list entry for new Members,
-- and admins creating life groups for leaders. Run AFTER 008. Safe to re-run. No personal data.
BEGIN;
ALTER TABLE members ADD COLUMN IF NOT EXISTS church TEXT CHECK (church IN ('Barra','Alubijid'));
ALTER TABLE members ADD COLUMN IF NOT EXISTS reached_member BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE people  ADD COLUMN IF NOT EXISTS source    TEXT;
ALTER TABLE people  ADD COLUMN IF NOT EXISTS source_at TIMESTAMPTZ;
UPDATE members m SET church = p.church FROM people p WHERE p.id = m.person_id AND m.church IS NULL;

DROP POLICY IF EXISTS "lifegroups_insert" ON lifegroups;
CREATE POLICY "lifegroups_insert" ON lifegroups
  FOR INSERT WITH CHECK (leader_id = auth.uid() OR get_user_level(auth.uid()) >= 2);

-- Runs with the owner's rights because leaders may not read or write the church lists.
-- It only adds a person or marks them a member; it never deletes or moves anyone down.
CREATE OR REPLACE FUNCTION lg_member_to_church() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pid UUID := NEW.person_id;
  words TEXT[];
  n INT;
  grp TEXT;
  lead TEXT;
  label TEXT;
  new_status TEXT := CASE WHEN NEW.lg_and_ws THEN 'WSAM/LGAM' ELSE 'LGAM' END;
BEGIN
  IF COALESCE(NEW.status_override, CASE WHEN NEW.reached_member THEN 'member' END) IS DISTINCT FROM 'member' THEN
    RETURN NEW;
  END IF;
  SELECT g.name, pr.name INTO grp, lead FROM lifegroups g LEFT JOIN profiles pr ON pr.id = g.leader_id
    WHERE g.id = NEW.lifegroup_id;
  label := 'from LG ' || COALESCE(grp, '') || COALESCE(' (' || lead || ')', '');

  IF pid IS NULL THEN
    IF NEW.church IS NULL THEN RETURN NEW; END IF;
    words := array_remove(regexp_split_to_array(trim(NEW.name), '\s+'), '');
    n := COALESCE(array_length(words, 1), 0);
    IF n = 0 THEN RETURN NEW; END IF;
    -- Same church and the same words in the name, in any order: it is the same person
    SELECT p.id INTO pid FROM people p
      WHERE p.church = NEW.church
        AND (SELECT string_agg(w, ' ' ORDER BY w) FROM regexp_split_to_table(lower(trim(p.name || ' ' || p.surname)), '[\s,.]+') w WHERE w <> '')
          = (SELECT string_agg(w, ' ' ORDER BY w) FROM regexp_split_to_table(lower(trim(NEW.name)), '[\s,.]+') w WHERE w <> '')
      ORDER BY (p.delisted_at IS NOT NULL), p.created_at LIMIT 1;
    IF pid IS NULL THEN
      INSERT INTO people (church, surname, name, gender, birthday, category, mobile, lifegroup_name, leader, status, source, source_at)
      VALUES (NEW.church, words[n], CASE WHEN n > 1 THEN array_to_string(words[1:n-1], ' ') ELSE words[1] END,
        CASE NEW.category WHEN 'Men' THEN 'M' WHEN 'Women' THEN 'F' END, NEW.birthdate,
        CASE WHEN NEW.category IN ('Men','Women','YAN','KKB','Children') THEN upper(NEW.category) END,
        NULLIF(NEW.phone, ''), grp, lead, new_status, 'Added ' || label, NOW())
      RETURNING id INTO pid;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM members m WHERE m.lifegroup_id = NEW.lifegroup_id AND m.person_id = pid AND m.id IS DISTINCT FROM NEW.id) THEN
      NEW.person_id := pid;
    END IF;
  END IF;

  UPDATE people SET status = new_status, source = 'Became a member ' || label, source_at = NOW(),
      lifegroup_name = grp, leader = COALESCE(lead, leader), updated_at = NOW()
    WHERE id = pid AND status IN ('FIRST TIMER','ATTENDEE') AND delisted_at IS NULL;
  SELECT church INTO NEW.church FROM people WHERE id = pid;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS members_to_church ON members;
CREATE TRIGGER members_to_church BEFORE INSERT OR UPDATE OF status_override, reached_member, church ON members
  FOR EACH ROW EXECUTE FUNCTION lg_member_to_church();
COMMIT;
