import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The instance setting actions on Admin > General (agent-sign-up.md §19 Q4).
 *
 * Each used to ask for `full` in the caller's current workspace, which every
 * person who signs up on an open instance holds over their own. These pin
 * that each action now asks the one core rule, refuses with not-found when it
 * says no and writes nothing, and names the first workspace in what it
 * writes when it says yes.
 */

const resolveInstanceAdministrator = vi.fn();
const callAction = vi.fn();

class NotFound extends Error {}

vi.mock("@openokr/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openokr/core")>()),
  resolveInstanceAdministrator: (...args: unknown[]) =>
    resolveInstanceAdministrator(...args),
  callAction: (...args: unknown[]) => callAction(...args),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new NotFound();
  },
  redirect: () => {
    throw new Error("redirect");
  },
}));
vi.mock("../lib/pool", () => ({ getPool: () => ({ pool: true }) }));
vi.mock("../lib/secrets", () => ({ getKeyRing: () => ({ ring: true }) }));
vi.mock("../lib/session", () => ({
  requireSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("../lib/operator", () => ({ requireOperator: vi.fn() }));
vi.mock("../lib/auth", () => ({ readConfirmationRuleAgain: () => undefined }));

const { saveSelfHostedLanguage } = await import(
  "../lib/instance-language-action.ts"
);
const { saveEmailConfirmation } = await import(
  "../app/admin/general/email-confirmation-actions.ts"
);

const form = (fields: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
};

beforeEach(() => {
  resolveInstanceAdministrator.mockReset();
  callAction.mockReset().mockResolvedValue({});
});

describe("an instance setting action", () => {
  it("refuses somebody the rule does not name, as not-found, and writes nothing", async () => {
    resolveInstanceAdministrator.mockResolvedValue(null);
    await expect(
      saveSelfHostedLanguage(form({ language: "en" })),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(
      saveEmailConfirmation(form({ emailVerification: "off" })),
    ).rejects.toBeInstanceOf(NotFound);
    expect(callAction).not.toHaveBeenCalled();
  });

  it("asks the rule about the signed-in person", async () => {
    resolveInstanceAdministrator.mockResolvedValue(null);
    await expect(
      saveSelfHostedLanguage(form({ language: "en" })),
    ).rejects.toBeInstanceOf(NotFound);
    expect(resolveInstanceAdministrator).toHaveBeenCalledWith(
      { pool: true },
      "user-1",
    );
  });

  it("calls the registry action in the first workspace, as the administrator", async () => {
    resolveInstanceAdministrator.mockResolvedValue({
      workspaceId: "first-workspace",
      memberId: "member-1",
      userId: "user-1",
    });
    await saveSelfHostedLanguage(form({ language: "en" }));
    await saveEmailConfirmation(form({ emailVerification: "off" }));
    expect(callAction).toHaveBeenCalledTimes(2);
    expect(callAction.mock.calls[0]?.[0]).toMatchObject({
      workspaceId: "first-workspace",
      actor: { kind: "human", userId: "user-1" },
    });
    expect(callAction.mock.calls[0]?.[1]).toBe("instance.setLanguage");
    expect(callAction.mock.calls[0]?.[2]).toEqual({ language: "en" });
    expect(callAction.mock.calls[1]?.[1]).toBe("instance.setEmailVerification");
    expect(callAction.mock.calls[1]?.[2]).toEqual({ mode: "off" });
  });
});
