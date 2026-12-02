-- /admin: each ref's admin object, recording which of its fields I have ticked as done.
-- {"title": true, "notes": true, "screenshots": true}; a field that is absent is unticked. Every ref starts with none.
ALTER TABLE ref ADD COLUMN admin TEXT NOT NULL DEFAULT '{}';
