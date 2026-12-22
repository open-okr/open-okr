import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The wizard's last step (completeness review M-33, plan 0.12.0 S8).
 *
 * The wizard now finishes setup through the `instance.finishSetup` registry
 * action, as an agent does, so the rule about which name is stored (none
 * when the field is left as pre-filled) is proved against a real database in
 * `packages/core/test/instance-actions.test.ts`. This proves the server
 * action hands the action what was typed, as the instance administrator in
 * the first workspace, and refuses what it must before calling it.
 */

const callAction = vi.fn();
const resolveInstanceAdministrator = vi.fn();

vi.mock("@openokr/core", async (original) => ({
  ...(await original<typeof import("@openokr/core")>()),
  callAction: (...args: unknown[]) => callAction(...args),
  resolveInstanceAdministrator: (...args: unknown[]) =>
    resolveInstanceAdministrator(...args),
  readSetupState: async () => ({ configured: false, hasUser: true }),
}));
vi.mock("../lib/auth", () => ({ getPool: () => ({}) }));
vi.mock("../lib/secrets", () => ({ getKeyRing: () => ({}) }));
vi.mock("../lib/session", () => ({
  currentSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("../lib/translations", () => ({
  getTranslations: async () => ({ t: (key: string) => key }),
}));

const { OperationError } = await import("@openokr/core");
const { finishSetup } = await import("../app/setup/account/actions");

beforeEach(() => {
  callAction.mockReset().mockResolvedValue({
    completedAt: "2026-09-29T00:00:00.000Z",
  });
  resolveInstanceAdministrator.mockReset().mockResolvedValue({
    workspaceId: "first-workspace",
    memberId: "member-1",
    userId: "user-1",
  });
});

describe("finishing the wizard", () => {
  it("calls instance.finishSetup with what was typed, in the first workspace", async () => {
    expect(await finishSetup({ instanceName: " Acme OKR " })).toEqual({
      ok: true,
    });
    expect(callAction).toHaveBeenCalledTimes(1);
    expect(callAction.mock.calls[0]?.[0]).toMatchObject({
      workspaceId: "first-workspace",
      actor: { kind: "human", userId: "user-1" },
    });
    expect(callAction.mock.calls[0]?.[1]).toBe("instance.finishSetup");
    expect(callAction.mock.calls[0]?.[2]).toEqual({
      instanceName: " Acme OKR ",
    });
  });

  it("refuses a name over the limit and calls nothing", async () => {
    const result = await finishSetup({ instanceName: "x".repeat(121) });
    expect(result.ok).toBe(false);
    expect(callAction).not.toHaveBeenCalled();
  });

  it("refuses an account that is not the instance's administrator", async () => {
    resolveInstanceAdministrator.mockResolvedValue(null);
    expect(await finishSetup({ instanceName: "" })).toEqual({
      ok: false,
      message: "setup.account.actions.signInAsThatAccount",
    });
    expect(callAction).not.toHaveBeenCalled();
  });

  it("says the instance is already set up when the action finds it so", async () => {
    callAction.mockRejectedValue(
      new OperationError("conflict", "This instance is already set up."),
    );
    expect(await finishSetup({ instanceName: "" })).toEqual({
      ok: false,
      message: "setup.account.actions.alreadySetUp",
    });
  });
});
