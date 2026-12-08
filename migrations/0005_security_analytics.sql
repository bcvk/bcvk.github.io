-- December 2026: admin analytics and security log.
-- visits_daily: one number per day and country, kept 13 months. No visitor detail.
CREATE TABLE IF NOT EXISTS visits_daily (day TEXT NOT NULL, country TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, country));
-- security_log: blocked spam, failed checks and sign-ins. Country only, no address; kept 90 days.
CREATE TABLE IF NOT EXISTS security_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, route TEXT, country TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS security_log_at ON security_log (at);
-- Messages that look like spam are kept for review with the reason, and never mailed.
ALTER TABLE messages ADD COLUMN spam TEXT;
