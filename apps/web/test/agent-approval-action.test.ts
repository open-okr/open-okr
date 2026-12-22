import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The approval page's POST, S-52 (docs/design/agent-sign-up.md §8 and §17 S4,
 * plan 0.12.0 S4).
 *
 * Mocked at the service, because what is under test is the boundary: what
 * the form may send, what is refused before the service sees it, the
 * per-address limit, and how each outcome reaches the page. What the service
 * does with a decision is proved against a real database in
 * `packages/core/test/agent-sign-in.test.ts`.
 */

const LINK = "l".repeat(43);
const WORKSPACE = "0193f2a0-0000-7000-8000-000000000001";

const decideAgentSignIn = vi.fn();
const rateLimit = vi.fn();
const pool = { fake: "pool" };

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.10" }),
}));

vi.mock("../lib/agent-sign-in-deps", () => ({
  agentSignInDeps: () => ({
    pool,
    ring: undefined,
    authSecret: "secret",
    baseUrl: "https://okr.example",
    limiter: { rateLimit },
  }),
}));

vi.mock("@openokr/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openokr/core")>()),
  decideAgentSignIn: (...args: unknown[]) => decideAgentSignIn(...args),
  readAgentSignInSettings: async () => ({ anonymousCallsPerMinute: 30 }),
}));

const { decideApproval } = await import(
  "../app/(auth)/agent-approval/actions.ts"
);

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.set(key, value);
  }
  return data;
}

const idle = { kind: "idle" } as const;

beforeEach(() => {
  decideAgentSignIn.mockReset();
  rateLimit.mockReset();
  rateLimit.mockResolvedValue({ allowed: true, resetSeconds: 60 });
});

describe("decideApproval", () => {
  it("approves with the typed number, the picked workspace and the edited names", async () => {
    decideAgentSignIn.mockResolvedValue({ outcome: "approved" });

    const result = await decideApproval(
      idle,
      form({
        k: LINK,
        intent: "approve",
        number: " 47 ",
        workspaceId: WORKSPACE,
        name: "Priya Shah",
        workspaceName: "",
      }),
    );

    expect(result).toEqual({ kind: "approved" });
    expect(decideAgentSignIn).toHaveBeenCalledWith(
      expect.objectContaining({ pool }),
      {
        link: LINK,
        decision: {
          kind: "approve",
          number: 47,
          workspaceId: WORKSPACE,
          name: "Priya Shah",
        },
      },
    );
  });

  it("says how many tries are left after a wrong number", async () => {
    decideAgentSignIn.mockResolvedValue({
      outcome: "wrong_number",
      triesLeft: 2,
    });
    expect(
      await decideApproval(
        idle,
        form({ k: LINK, intent: "approve", number: "12" }),
      ),
    ).toEqual({ kind: "wrong_number", triesLeft: 2 });
  });

  it("refuses without a number when the person says it was not them", async () => {
    decideAgentSignIn.mockResolvedValue({ outcome: "refused" });
    expect(
      await decideApproval(idle, form({ k: LINK, intent: "refuse" })),
    ).toEqual({ kind: "refused" });
    expect(decideAgentSignIn.mock.calls[0]?.[1]).toEqual({
      link: LINK,
      decision: { kind: "refuse" },
    });
  });

  it.each(["", "7", "100", "4a", "05", "4.7"])(
    "answers %j as not a two-digit number without spending a try",
    async (number) => {
      expect(
        await decideApproval(
          idle,
          form({ k: LINK, intent: "approve", number }),
        ),
      ).toEqual({ kind: "invalid_number" });
      expect(decideAgentSignIn).not.toHaveBeenCalled();
    },
  );

  it("answers a missing or malformed link as expired, before any read", async () => {
    const cases: Record<string, string>[] = [
      { intent: "approve", number: "47" },
      { k: "short", intent: "approve", number: "47" },
      { k: "x".repeat(513), intent: "refuse" },
      { k: LINK, intent: "sign-in" },
    ];
    for (const fields of cases) {
      expect(await decideApproval(idle, form(fields))).toEqual({
        kind: "expired",
      });
    }
    expect(rateLimit).not.toHaveBeenCalled();
    expect(decideAgentSignIn).not.toHaveBeenCalled();
  });

  it("refuses a workspace id that is not one", async () => {
    expect(
      await decideApproval(
        idle,
        form({
          k: LINK,
          intent: "approve",
          number: "47",
          workspaceId: "'; drop",
        }),
      ),
    ).toEqual({ kind: "choose_workspace" });
    expect(decideAgentSignIn).not.toHaveBeenCalled();
  });

  it("counts per caller address and stops at the limit", async () => {
    rateLimit.mockResolvedValue({ allowed: false, resetSeconds: 40 });
    expect(
      await decideApproval(
        idle,
        form({ k: LINK, intent: "approve", number: "47" }),
      ),
    ).toEqual({ kind: "limited" });
    expect(rateLimit.mock.calls[0]?.[0]).toMatch(/^agentSignIn:approval:/);
    expect(rateLimit.mock.calls[0]?.slice(1)).toEqual([30, 60]);
    expect(decideAgentSignIn).not.toHaveBeenCalled();
  });

  it.each([
    ["second_factor", "second_factor"],
    ["sso", "sso"],
    ["policy", "other"],
    ["suspended", "other"],
  ])("explains a %s block as %s", async (reason, shown) => {
    decideAgentSignIn.mockResolvedValue({ outcome: "blocked", reason });
    expect(
      await decideApproval(
        idle,
        form({ k: LINK, intent: "approve", number: "47" }),
      ),
    ).toEqual({ kind: "blocked", reason: shown });
  });

  it("passes used and expired through as states, never as errors", async () => {
    decideAgentSignIn.mockResolvedValueOnce({ outcome: "used" });
    decideAgentSignIn.mockResolvedValueOnce({ outcome: "expired" });
    const fields = { k: LINK, intent: "approve", number: "47" };
    expect(await decideApproval(idle, form(fields))).toEqual({ kind: "used" });
    expect(await decideApproval(idle, form(fields))).toEqual({
      kind: "expired",
    });
  });

  it("answers a failure with a sentence and nothing about why", async () => {
    decideAgentSignIn.mockRejectedValue(new Error("details of the row"));
    expect(
      await decideApproval(
        idle,
        form({ k: LINK, intent: "approve", number: "47" }),
      ),
    ).toEqual({ kind: "failed" });
  });
});
