import * as path from "path";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseDatabase } from "../src/types/supabase";
import { loadDrillMetadataRows, syncDrillsWithClient } from "./lib/drillMetadata";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const repoRoot = path.resolve(__dirname, "..");
  const drillsDir = path.join(repoRoot, "drills");

  const rows = loadDrillMetadataRows(drillsDir);
  if (rows.length === 0) {
    throw new Error(`No drill definitions found in ${drillsDir}; aborting sync.`);
  }

  if (dryRun) {
    const firstSlug = rows[0].slug;
    const lastSlug = rows[rows.length - 1].slug;
    console.log(`[dry-run] Loaded ${rows.length} drill(s) from ${drillsDir}.`);
    console.log(`[dry-run] First slug: ${firstSlug}, last slug: ${lastSlug}.`);
    console.log("[dry-run] No changes were written to Supabase.");
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim() || "";
  const supabaseKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing required environment variables: SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)."
    );
  }

  const client = createClient<SupabaseDatabase>(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const result = await syncDrillsWithClient(client, rows);
  console.log(`Synced ${result.upsertedCount} active drill(s) to Supabase.`);
  if (result.deactivatedSlugs.length > 0) {
    console.log(
      `Soft-archived ${result.deactivatedSlugs.length} removed drill(s): ${result.deactivatedSlugs.join(", ")}`
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
