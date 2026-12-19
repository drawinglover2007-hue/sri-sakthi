CREATE TABLE rooms (token TEXT PRIMARY KEY, owner TEXT NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE surveys (id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, doc TEXT NOT NULL, live INTEGER, revision INTEGER NOT NULL DEFAULT 0, draft INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE versions (id INTEGER PRIMARY KEY AUTOINCREMENT, survey INTEGER NOT NULL, doc TEXT NOT NULL, number INTEGER NOT NULL, UNIQUE(survey,number));
--> statement-breakpoint
CREATE TABLE responses (retry TEXT PRIMARY KEY, version INTEGER NOT NULL, day TEXT NOT NULL, state TEXT NOT NULL, answers TEXT NOT NULL, profile TEXT NOT NULL, fingerprint TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX grouped_responses ON responses(version,day,state);
