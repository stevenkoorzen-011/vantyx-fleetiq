/**
 * A data snapshot is one folder: one `<Entity>.json` per entity plus `manifest.json`
 * with the row count and SHA-256 of every file. The export writes it, the import
 * refuses it if a file was changed or is missing.
 *
 * Snapshots hold real site data: keep them out of git (`data/` is ignored).
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

export async function writeSnapshot(dir, data, meta = {}) {
  await mkdir(dir, { recursive: true });
  const entities = {};
  for (const [name, rows] of Object.entries(data)) {
    const sorted = [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const text = JSON.stringify(sorted, null, 1);
    await writeFile(join(dir, `${name}.json`), text);
    entities[name] = { count: sorted.length, sha256: sha256(text) };
  }
  const manifest = { format: 1, exported_at: new Date().toISOString(), ...meta, entities };
  await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  return manifest;
}

export async function readSnapshot(dir) {
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
  const data = {};
  for (const [name, { count, sha256: expected }] of Object.entries(manifest.entities)) {
    const text = await readFile(join(dir, `${name}.json`), "utf8");
    if (sha256(text) !== expected) throw new Error(`${name}.json does not match its checksum in manifest.json`);
    const rows = JSON.parse(text);
    if (rows.length !== count) throw new Error(`${name}.json has ${rows.length} rows, manifest says ${count}`);
    data[name] = rows;
  }
  return { manifest, data };
}
