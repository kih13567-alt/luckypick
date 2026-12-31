CREATE TABLE profiles (owner TEXT PRIMARY KEY, aliases TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE checks (owner TEXT NOT NULL, id TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', checked INTEGER NOT NULL DEFAULT 0, outcome TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT '', PRIMARY KEY(owner,id));
