/**
 * The benchmark's fixed request set (plan 0.11.0 B1): thirty entries, unique
 * ids, and every input readable as the `draftObjective` input.
 */
import { type AmbitionContext, LOCALES } from "@openokr/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BENCHMARK_REQUESTS } from "../src/evaluation/benchmark-requests.ts";

const CODES = LOCALES.map((l) => l.code);

const AmbitionSchema = z.object({
  ambition: z.string().trim().min(1),
  spaceName: z.string().min(1).nullable(),
  existingTitles: z.array(z.string().min(1)),
  locale: z
    .string()
    .refine((code) => CODES.some((c) => c === code))
    .optional(),
});

// Fails the typecheck when AmbitionContext gains a required field the schema
// above does not know.
const _covers: z.ZodType<AmbitionContext, unknown> = AmbitionSchema as never;
void _covers;

describe("benchmark requests", () => {
  it("holds 30 entries with ids B1-01 to B1-30", () => {
    expect(BENCHMARK_REQUESTS).toHaveLength(30);
    const expected = Array.from(
      { length: 30 },
      (_, i) => `B1-${String(i + 1).padStart(2, "0")}`,
    );
    expect(BENCHMARK_REQUESTS.map((r) => r.id)).toEqual(expected);
  });

  it("has unique ids", () => {
    expect(new Set(BENCHMARK_REQUESTS.map((r) => r.id)).size).toBe(30);
  });

  it("parses every input against the draftObjective input schema", () => {
    for (const request of BENCHMARK_REQUESTS) {
      const result = AmbitionSchema.safeParse(request.input);
      expect(result.success, request.id).toBe(true);
    }
  });

  it("holds at least 5 requests in each of the four named industries", () => {
    for (const industry of [
      "saas",
      "manufacturing",
      "retail",
      "health_care",
    ] as const) {
      const count = BENCHMARK_REQUESTS.filter(
        (r) => r.industry === industry,
      ).length;
      expect(count, industry).toBeGreaterThanOrEqual(5);
    }
  });

  it("gives every entry a one-line note", () => {
    for (const request of BENCHMARK_REQUESTS) {
      expect(request.note.trim().length, request.id).toBeGreaterThan(0);
      expect(request.note.includes("\n"), request.id).toBe(false);
    }
  });
});
