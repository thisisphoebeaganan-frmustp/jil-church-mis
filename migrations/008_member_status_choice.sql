-- Lets a leader set a life group member's status directly. Empty = automatic (attendance formula).
ALTER TABLE members ADD COLUMN IF NOT EXISTS status_override TEXT
  CHECK (status_override IN ('member','attendee','firsttimer'));
