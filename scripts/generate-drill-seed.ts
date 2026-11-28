import * as fs from "fs";
import * as path from "path";
import { buildDrillSeedSql, loadDrillMetadataRows } from "./lib/drillMetadata";

function main(): void {
  const repoRoot = path.resolve(__dirname, "..");
  const drillsDir = path.join(repoRoot, "drills");
  const seedOutputPath = path.join(repoRoot, "supabase", "seed.sql");

  const rows = loadDrillMetadataRows(drillsDir);
  if (rows.length === 0) {
    throw new Error(`No drill definitions found in ${drillsDir}`);
  }

  const sql = buildDrillSeedSql(rows);
  fs.mkdirSync(path.dirname(seedOutputPath), { recursive: true });
  fs.writeFileSync(seedOutputPath, sql, "utf8");

  console.log(`Generated ${seedOutputPath} with ${rows.length} drill(s).`);
}

main();
