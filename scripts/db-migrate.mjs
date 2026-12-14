#!/usr/bin/env node
/**
 * Create or update the FleetIQ tables in DATABASE_URL. Runs each file in db/migrations
 * once, in name order, and records it in schema_migrations. Never drops anything.
 */
import { readdir, readFile } from "node:fs/promises";
import { connect } from "../src/server/db/client.js";

const dir = new URL("../db/migrations/", import.meta.url);
const sql = connect(process.env.DATABASE_URL, { max: 1 });
try {
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
  const done = new Set((await sql`SELECT name FROM schema_migrations`).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const name of files) {
    if (done.has(name)) continue;
    const text = await readFile(new URL(name, dir), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(text);
      await tx`INSERT INTO schema_migrations (name) VALUES (${name})`;
    });
    console.log(`Applied ${name}`);
  }
  console.log("Database is up to date.");
} catch (err) {
  console.error(`Could not update the database: ${err.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
