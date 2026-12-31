-- Which page a signup came from: 'pilot', 'waitlist', or both joined by a comma
-- once the same email has signed up on each. Earlier rows all came from the pilot dialog.
ALTER TABLE signups ADD COLUMN source TEXT NOT NULL DEFAULT 'pilot';
