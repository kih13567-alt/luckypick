import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function local(file = ":memory:") {
  const db = new DatabaseSync(file);
  if (!db.prepare("select * from sqlite_master where name='events'").get())
    db.exec(readFileSync("drizzle/0000_events.sql", "utf8"));
  if (!db.prepare("select * from sqlite_master where name='profiles'").get())
    db.exec(readFileSync("drizzle/0001_tracking.sql", "utf8"));
  if (
    !db
      .prepare("select * from sqlite_master where name='writer_challenge'")
      .get()
  )
    db.exec(readFileSync("drizzle/0002_writer.sql", "utf8"));
  return {
    prepare(sql) {
      const s = db.prepare(sql);
      return {
        bind(...args) {
          this.args = args;
          return this;
        },
        first() {
          return s.get(...(this.args || []));
        },
        all() {
          return { results: s.all(...(this.args || [])) };
        },
        run() {
          return s.run(...(this.args || []));
        },
      };
    },
    batch(jobs) {
      for (let j of jobs) j.run();
    },
  };
}
