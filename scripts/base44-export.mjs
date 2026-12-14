#!/usr/bin/env node
/**
 * Read every FleetIQ entity from Base44 and save it as a snapshot folder.
 * Read-only: this script only lists records, it never writes to Base44.
 *
 *   BASE44_APP_ID=...  BASE44_TOKEN=<admin access token>  node scripts/base44-export.mjs [outDir]
 *   (or BASE44_EMAIL + BASE44_PASSWORD instead of BASE44_TOKEN)
 *
 * The snapshot holds real site data. It goes to data/ (ignored by git) by default.
 */
import { createClient } from "@base44/sdk";
import { SCHEMA } from "../src/server/db/schema.gen.js";
import { writeSnapshot } from "../src/server/db/snapshot.js";

const { BASE44_APP_ID: appId, BASE44_TOKEN, BASE44_EMAIL, BASE44_PASSWORD, BASE44_SERVER_URL } = process.env;
if (!appId || !(BASE44_TOKEN || (BASE44_EMAIL && BASE44_PASSWORD))) {
  console.error("Set BASE44_APP_ID and either BASE44_TOKEN or BASE44_EMAIL + BASE44_PASSWORD.");
  process.exit(1);
}
const outDir = process.argv[2] || `data/export/${new Date().toISOString().replace(/[:.]/g, "-")}`;

const base44 = createClient({ appId, token: BASE44_TOKEN, ...(BASE44_SERVER_URL ? { serverUrl: BASE44_SERVER_URL } : {}) });
if (!BASE44_TOKEN) await base44.auth.loginViaEmailPassword(BASE44_EMAIL, BASE44_PASSWORD);

const data = {};
for (const entity of Object.keys(SCHEMA)) {
  const rows = [];
  let page = await base44.entities[entity].list({ sort: "created_date", limit: 1000 });
  rows.push(...page.items);
  while (page.has_more) {
    page = await base44.entities[entity].list({ cursor: page.next_cursor, limit: 1000 });
    rows.push(...page.items);
  }
  data[entity] = rows;
  console.log(`${entity.padEnd(24)} ${rows.length}`);
}

await writeSnapshot(outDir, data, { app_id: appId, source: "base44" });
console.log(`\nSnapshot written to ${outDir}`);
