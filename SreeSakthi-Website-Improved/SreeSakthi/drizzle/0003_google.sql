CREATE TABLE google_identity (subject TEXT PRIMARY KEY, account TEXT NOT NULL UNIQUE REFERENCES accounts(name));
--> statement-breakpoint
CREATE TABLE google_challenge (id TEXT PRIMARY KEY, expires INTEGER NOT NULL, intent TEXT NOT NULL, session_hash TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE site_setting (name TEXT PRIMARY KEY, value TEXT NOT NULL);
