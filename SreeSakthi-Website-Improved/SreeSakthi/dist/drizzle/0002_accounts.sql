CREATE TABLE accounts (name TEXT PRIMARY KEY, salt TEXT NOT NULL, digest TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('user','admin')));
--> statement-breakpoint
CREATE TABLE account_sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(name), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE auth_limits (bucket TEXT PRIMARY KEY, until_ms INTEGER NOT NULL, attempts INTEGER NOT NULL);
