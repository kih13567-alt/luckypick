CREATE TABLE events (id TEXT PRIMARY KEY, data TEXT NOT NULL, ends TEXT NOT NULL, checked INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE entries (owner TEXT NOT NULL, id TEXT NOT NULL, saved INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE scans (id INTEGER PRIMARY KEY, report TEXT NOT NULL);
