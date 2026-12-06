-- MIGRATION 011: Church Development Network (ministry + membership level) and the status report inputs.
-- Run AFTER 010. Safe to re-run. Only approved leaders (level 2 and up) can read or change anything here.
BEGIN;

ALTER TABLE people ADD COLUMN IF NOT EXISTS ministry TEXT CHECK (ministry IS NULL OR length(ministry) <= 80);
ALTER TABLE people ADD COLUMN IF NOT EXISTS membership_level TEXT CHECK (membership_level IS NULL OR membership_level IN ('Head','Member','Aspirant'));

-- Numbers that are typed into the report: one row per church, month (or 'TARGET') and cell.
CREATE TABLE IF NOT EXISTS report_inputs (
  church     TEXT NOT NULL CHECK (church IN ('Barra','Alubijid')),
  period     TEXT NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$' OR period = 'TARGET'),
  key        TEXT NOT NULL CHECK (length(key) <= 12),
  value      NUMERIC NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (church, period, key)
);
ALTER TABLE report_inputs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON report_inputs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON report_inputs TO authenticated;
DROP POLICY IF EXISTS "report_inputs_all" ON report_inputs;
CREATE POLICY "report_inputs_all" ON report_inputs FOR ALL TO authenticated
  USING (get_user_level(auth.uid()) >= 2) WITH CHECK (get_user_level(auth.uid()) >= 2);

-- JIL Barra: FY 2025-2026 accomplishments from the CHURCH TARGET sheet (editable in Reports)
INSERT INTO report_inputs (church, period, key, value) VALUES
('Barra','TARGET','B12',64),('Barra','TARGET','B13',42),('Barra','TARGET','B15',1),('Barra','TARGET','B16',0),
('Barra','TARGET','B17',0),('Barra','TARGET','B18',1),('Barra','TARGET','B19',48),('Barra','TARGET','B22',8),
('Barra','TARGET','B23',7),('Barra','TARGET','B24',61),('Barra','TARGET','B25',46),('Barra','TARGET','B28',7),
('Barra','TARGET','B29',7),('Barra','TARGET','B30',0),('Barra','TARGET','B31',0),('Barra','TARGET','B32',0),
('Barra','TARGET','B33',0),('Barra','TARGET','B34',0),('Barra','TARGET','B36',1),('Barra','TARGET','B39',1),
('Barra','TARGET','B41',0),('Barra','TARGET','B42',1),('Barra','TARGET','B44',0),('Barra','TARGET','B45',1),
('Barra','TARGET','B46',22),('Barra','TARGET','B47',23),('Barra','TARGET','B49',520327.99),('Barra','TARGET','B50',476582.69),
('Barra','TARGET','B51',23),('Barra','TARGET','B52',5),('Barra','TARGET','B53',7),('Barra','TARGET','B54',7)
ON CONFLICT (church, period, key) DO NOTHING;

COMMIT;
