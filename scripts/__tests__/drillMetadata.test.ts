import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { DrillMetadataRow } from "../../src/types/supabase";
import {
  buildDrillSeedSql,
  extractDrillMetadataRow,
  loadDrillMetadataRows,
  syncDrillsWithClient,
  type DrillMetadataClient,
  type DrillUpsertPayload,
} from "../lib/drillMetadata";

function createSampleRow(overrides: Partial<DrillMetadataRow> = {}): DrillMetadataRow {
  return {
    slug: "sample-drill",
    name: "Sample Drill",
    description: "Sample description",
    drill_creation_date: "2026-01-15",
    drill_updated_date: null,
    is_active: true,
    team_drill: false,
    skill_levels: ["beginner"],
    age_levels: ["12U"],
    fundamental_skills: ["skating"],
    skating_skills: ["shuffle"],
    equipment: [],
    space_required: ["half_zone"],
    game_situations: [],
    has_image: false,
    has_video: false,
    video_url: null,
    progression_count: 0,
    ...overrides,
  };
}

describe("drillMetadata", () => {
  describe("loadDrillMetadataRows", () => {
    it("parses real repository drills sorted deterministically by slug", () => {
      const drillsDir = path.resolve(__dirname, "../..", "drills");
      const rows = loadDrillMetadataRows(drillsDir);

      expect(rows.length).toBeGreaterThanOrEqual(50);

      const slugs = rows.map((row) => row.slug);
      const sortedSlugs = [...slugs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      expect(slugs).toEqual(sortedSlugs);

      const activationDrill = rows.find(
        (row) => row.slug === "end-zone-breakout-forecheck-activation-game"
      );
      expect(activationDrill).toEqual({
        slug: "end-zone-breakout-forecheck-activation-game",
        name: "End Zone Breakout/Forecheck Activation Game",
        description:
          "O's break out while X's forecheck in an end-zone activation game that starts with a dumped puck and scales from small numbers up to 5v5.",
        drill_creation_date: "2026-06-06",
        drill_updated_date: null,
        is_active: true,
        team_drill: true,
        skill_levels: ["advanced"],
        age_levels: ["16U_and_older"],
        fundamental_skills: [
          "skating",
          "positioning",
          "stance",
          "save_selection",
          "rebound_control",
          "recovery",
        ],
        skating_skills: ["shuffle", "t_push", "c_cut", "butterfly", "power_push"],
        equipment: [],
        space_required: ["whole_zone"],
        game_situations: ["macro_game"],
        has_image: true,
        has_video: false,
        video_url: null,
        progression_count: 0,
      });
    });

    it("returns an empty array when the drills directory does not exist", () => {
      const missingDir = path.join(os.tmpdir(), "goalie-gen-nonexistent-drills-dir");
      expect(loadDrillMetadataRows(missingDir)).toEqual([]);
    });

    it("parses FAILSAFE_SCHEMA dates, optional fields, and progressions from a temp directory", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "goalie-gen-drills-"));

      try {
        fs.mkdirSync(path.join(tmpDir, "z-drill"));
        fs.writeFileSync(
          path.join(tmpDir, "z-drill", "drill.yml"),
          [
            'name: "Goalie\'s Crease Drill"',
            "drill_creation_date: 2025-02-03",
            "drill_updated_date: 2026-04-05",
            "video: https://youtu.be/abc123",
            "drill_image: diagram.png",
            "tags:",
            '  team_drill: "no"',
            "  space_required:",
            "    - crease_only",
            "drill_progressions:",
            "  - progression_name: Step 1",
            "    progression_description: First progression",
            "  - progression_name: Step 2",
            "    progression_description: Second progression",
          ].join("\n"),
          "utf8"
        );

        fs.mkdirSync(path.join(tmpDir, "a-drill"));
        fs.writeFileSync(
          path.join(tmpDir, "a-drill", "drill.yml"),
          [
            "name: Simple Drill",
            'description: "   "',
            "drill_creation_date: 2024-11-01",
            "tags:",
            '  team_drill: "yes"',
            "  space_required:",
            "    - flexible",
          ].join("\n"),
          "utf8"
        );

        // Folder without drill.yml should be ignored
        fs.mkdirSync(path.join(tmpDir, "empty-folder"));

        const rows = loadDrillMetadataRows(tmpDir);
        expect(rows.map((row) => row.slug)).toEqual(["a-drill", "z-drill"]);

        expect(rows[0]).toEqual({
          slug: "a-drill",
          name: "Simple Drill",
          description: null,
          drill_creation_date: "2024-11-01",
          drill_updated_date: null,
          is_active: true,
          team_drill: true,
          skill_levels: [],
          age_levels: [],
          fundamental_skills: [],
          skating_skills: [],
          equipment: [],
          space_required: ["flexible"],
          game_situations: [],
          has_image: false,
          has_video: false,
          video_url: null,
          progression_count: 0,
        });

        expect(rows[1]).toMatchObject({
          slug: "z-drill",
          name: "Goalie's Crease Drill",
          description: null,
          drill_creation_date: "2025-02-03",
          drill_updated_date: "2026-04-05",
          team_drill: false,
          space_required: ["crease_only"],
          has_image: true,
          has_video: true,
          video_url: "https://youtu.be/abc123",
          progression_count: 2,
        });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it("throws descriptive errors on invalid drill YAML objects", () => {
      expect(() => extractDrillMetadataRow("bad-drill", null)).toThrow(
        "[bad-drill] drill.yml must contain an object"
      );
      expect(() =>
        extractDrillMetadataRow("bad-drill", { drill_creation_date: "2026-01-01" })
      ).toThrow("[bad-drill] drill.yml missing required field 'name'");
      expect(() => extractDrillMetadataRow("bad-drill", { name: "Test" })).toThrow(
        "[bad-drill] drill.yml missing required field 'drill_creation_date'"
      );
      expect(() =>
        extractDrillMetadataRow("bad-drill", {
          name: "Test",
          drill_creation_date: "2026-01-01",
        })
      ).toThrow("[bad-drill] drill.yml missing required field 'tags'");
    });
  });

  describe("buildDrillSeedSql", () => {
    it("returns header only when no rows are provided", () => {
      expect(buildDrillSeedSql([])).toBe(
        "-- Generated by scripts/generate-drill-seed.ts. Do not edit manually.\n"
      );
    });

    it("escapes quotes, formats text arrays, sorts by slug, and preserves engagement stats", () => {
      const sql = buildDrillSeedSql([
        createSampleRow({
          slug: "z-quote-drill",
          name: "Goalie's 'Quick' Read",
          description: "Track O's and X's.\nStay patient.",
          drill_updated_date: "2026-07-01",
          team_drill: true,
          skill_levels: ["intermediate", "advanced"],
          equipment: [],
          space_required: ["half_zone"],
          game_situations: ["odd_man_rush"],
          has_image: true,
          has_video: true,
          video_url: "https://youtu.be/test'1",
          progression_count: 3,
        }),
        createSampleRow({
          slug: "a-minimal-drill",
          name: "Minimal Drill",
          description: null,
          skill_levels: [],
          age_levels: [],
          fundamental_skills: [],
          skating_skills: [],
          equipment: [],
          space_required: ["flexible"],
          game_situations: [],
        }),
      ]);

      const expectedHeader =
        "-- Generated by scripts/generate-drill-seed.ts. Do not edit manually.\n";
      expect(sql.startsWith(expectedHeader)).toBe(true);
      expect(sql).toContain("INSERT INTO public.drills (");
      expect(sql).toContain("'Goalie''s ''Quick'' Read'");
      expect(sql).toContain("'Track O''s and X''s.\nStay patient.'");
      expect(sql).toContain("'https://youtu.be/test''1'");
      expect(sql).toContain("ARRAY['intermediate', 'advanced']::text[]");
      expect(sql).toContain("'{}'::text[]");
      expect(sql).toContain("'2026-01-15'::date");
      expect(sql).toContain("'2026-07-01'::date");

      // Deterministic ordering puts a-minimal-drill before z-quote-drill
      expect(sql.indexOf("'a-minimal-drill'")).toBeLessThan(sql.indexOf("'z-quote-drill'"));

      const conflictSection = sql.slice(sql.indexOf("ON CONFLICT (slug) DO UPDATE SET"));
      expect(conflictSection).toContain("synced_at = now();");
      expect(conflictSection).not.toContain("favorite_count");
      expect(conflictSection).not.toContain("rating_count");
      expect(conflictSection).not.toContain("rating_sum");
      expect(conflictSection).not.toContain("average_rating");
    });
  });

  describe("syncDrillsWithClient", () => {
    function createMockClient(options: {
      activeSlugs: string[];
      upsertError?: string;
      selectError?: string;
      updateError?: string;
    }) {
      const upsertCalls: Array<{
        values: DrillUpsertPayload[];
        options?: { onConflict?: string };
      }> = [];
      const updateCalls: Array<{
        values: { is_active: boolean; synced_at?: string };
        slugs: string[];
      }> = [];

      const client: DrillMetadataClient = {
        from: (table) => {
          expect(table).toBe("drills");
          return {
            upsert: async (values, upsertOptions) => {
              upsertCalls.push({ values, options: upsertOptions });
              return {
                error: options.upsertError ? { message: options.upsertError } : null,
              };
            },
            select: (columns) => {
              expect(columns).toBe("slug");
              return {
                eq: async (column, value) => {
                  expect(column).toBe("is_active");
                  expect(value).toBe(true);
                  if (options.selectError) {
                    return { data: null, error: { message: options.selectError } };
                  }
                  return {
                    data: options.activeSlugs.map((slug) => ({ slug })),
                    error: null,
                  };
                },
              };
            },
            update: (values) => ({
              in: async (column, slugs) => {
                expect(column).toBe("slug");
                updateCalls.push({ values, slugs });
                return {
                  error: options.updateError ? { message: options.updateError } : null,
                };
              },
            }),
          };
        },
      };

      return { client, upsertCalls, updateCalls };
    }

    it("upserts active metadata without engagement fields and archives removed drills", async () => {
      const rows = [
        createSampleRow({ slug: "beta-drill", name: "Beta Drill" }),
        createSampleRow({ slug: "alpha-drill", name: "Alpha Drill" }),
      ];

      const { client, upsertCalls, updateCalls } = createMockClient({
        activeSlugs: ["alpha-drill", "removed-z", "beta-drill", "removed-a"],
      });

      const result = await syncDrillsWithClient(client, rows);

      expect(result).toEqual({
        upsertedCount: 2,
        deactivatedSlugs: ["removed-a", "removed-z"],
      });

      expect(upsertCalls).toHaveLength(1);
      expect(upsertCalls[0].options).toEqual({ onConflict: "slug" });
      expect(upsertCalls[0].values.map((entry) => entry.slug)).toEqual([
        "alpha-drill",
        "beta-drill",
      ]);

      for (const payload of upsertCalls[0].values) {
        expect(payload.synced_at).toEqual(expect.any(String));
        expect(payload).not.toHaveProperty("favorite_count");
        expect(payload).not.toHaveProperty("rating_count");
        expect(payload).not.toHaveProperty("rating_sum");
        expect(payload).not.toHaveProperty("average_rating");
        expect(payload).not.toHaveProperty("updated_at");
      }

      expect(updateCalls).toHaveLength(1);
      expect(updateCalls[0].values).toEqual({
        is_active: false,
        synced_at: expect.any(String),
      });
      expect(updateCalls[0].slugs).toEqual(["removed-a", "removed-z"]);
    });

    it("does not call update when no active drills were removed", async () => {
      const rows = [createSampleRow({ slug: "only-drill" })];
      const { client, upsertCalls, updateCalls } = createMockClient({
        activeSlugs: ["only-drill"],
      });

      const result = await syncDrillsWithClient(client, rows);

      expect(result).toEqual({
        upsertedCount: 1,
        deactivatedSlugs: [],
      });
      expect(upsertCalls).toHaveLength(1);
      expect(updateCalls).toHaveLength(0);
    });

    it("skips upsert and archives all active drills when rows array is empty", async () => {
      const { client, upsertCalls, updateCalls } = createMockClient({
        activeSlugs: ["stale-drill"],
      });

      const result = await syncDrillsWithClient(client, []);

      expect(result).toEqual({
        upsertedCount: 0,
        deactivatedSlugs: ["stale-drill"],
      });
      expect(upsertCalls).toHaveLength(0);
      expect(updateCalls).toHaveLength(1);
      expect(updateCalls[0].slugs).toEqual(["stale-drill"]);
    });

    it("throws clear errors when Supabase operations fail", async () => {
      const rows = [createSampleRow({ slug: "alpha-drill" })];

      await expect(
        syncDrillsWithClient(
          createMockClient({ activeSlugs: [], upsertError: "upsert boom" }).client,
          rows
        )
      ).rejects.toThrow("Failed to upsert drills into Supabase: upsert boom");

      await expect(
        syncDrillsWithClient(
          createMockClient({ activeSlugs: [], selectError: "select boom" }).client,
          rows
        )
      ).rejects.toThrow("Failed to read active drills from Supabase: select boom");

      await expect(
        syncDrillsWithClient(
          createMockClient({ activeSlugs: ["removed-drill"], updateError: "update boom" }).client,
          rows
        )
      ).rejects.toThrow("Failed to archive removed drills in Supabase: update boom");
    });
  });
});
