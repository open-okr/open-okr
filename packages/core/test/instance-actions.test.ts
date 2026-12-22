/**
 * The instance settings as registry actions (plan 0.12.0 S8,
 * docs/design/agent-sign-up.md §12 and §17 "S8").
 *
 * Called by the instance administrator in the first workspace, each applies
 * its setting and writes the instance audit row the screens wrote before.
 * Anybody else, a call made in another workspace, and any call on a cloud
 * answer not-found.
 */
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import { readSetting } from "../src/secrets/instance-settings.ts";
import { parseKeyRing } from "../src/secrets/key-ring.ts";
import { readSetupState } from "../src/setup/state.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";
import { readRegistrationPolicy } from "../src/workspaces/registration.ts";

const ring = parseKeyRing({
  current: "5UB2Ez1oQ0Rr8sT1n5x7yWl4qKcM9vHfJbGdApXeZi0=",
});
const FOUNDER = "instance-actions-founder";
const STRANGER = "instance-actions-stranger";

let pool: Awaited<ReturnType<typeof workerDb>>["appPool"];
let firstWorkspaceId = "";
let strangerWorkspaceId = "";

const as = (userId: string, workspaceId: string) => ({
  pool,
  workspaceId,
  actor: { kind: "human" as const, userId },
  ring,
});

async function instanceAudit(action: string) {
  const wb = await workerDb();
  const { rows } = await wb.admin.query<{
    payload: Record<string, unknown>;
  }>("select payload from instance_audit_events where action = $1", [action]);
  return rows.map((row) => row.payload);
}

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  pool = wb.appPool;
  for (const [id, name] of [
    [FOUNDER, "Founder"],
    [STRANGER, "Stranger"],
  ] as const) {
    await wb.admin.query(
      "insert into users (id, name, email) values ($1, $2, $3)",
      [id, name, `${id}@example.com`],
    );
  }
  firstWorkspaceId = (
    await provisionWorkspaceForUser(pool, { id: FOUNDER, name: "Founder" })
  ).workspaceId;
  await new Promise((resolve) => setTimeout(resolve, 5));
  strangerWorkspaceId = (
    await provisionWorkspaceForUser(pool, { id: STRANGER, name: "Stranger" })
  ).workspaceId;
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("the instance administrator", () => {
  it("sets the registration policy, audited on the instance chain as the screen's is", async () => {
    expect(
      await callAction(
        as(FOUNDER, firstWorkspaceId),
        "instance.setRegistrationPolicy",
        { policy: "open" },
      ),
    ).toEqual({ changed: true });
    expect((await readRegistrationPolicy(pool)).value).toBe("open");
    expect(await instanceAudit("instance.registration_changed")).toEqual([
      expect.objectContaining({
        to: "open",
        userId: FOUNDER,
        workspaceId: firstWorkspaceId,
      }),
    ]);
  });

  it("finishes setup once, storing no name when it is the one the instance already has", async () => {
    const result = await callAction(
      as(FOUNDER, firstWorkspaceId),
      "instance.finishSetup",
      { instanceName: "OpenOKR" },
    );
    expect(typeof result.completedAt).toBe("string");
    expect((await readSetupState(pool)).configured).toBe(true);
    expect(await readSetting(pool, "instance.name")).toBeUndefined();
    await expect(
      callAction(as(FOUNDER, firstWorkspaceId), "instance.finishSetup", {}),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("finishes setup storing a name that was typed", async () => {
    await callAction(as(FOUNDER, firstWorkspaceId), "instance.finishSetup", {
      instanceName: " Acme OKR ",
    });
    expect(await readSetting(pool, "instance.name")).toBe("Acme OKR");
  });

  it("renames the instance, sets the language and turns agent sign-in off", async () => {
    await callAction(as(FOUNDER, firstWorkspaceId), "instance.rename", {
      name: "Acme",
    });
    await callAction(as(FOUNDER, firstWorkspaceId), "instance.setLanguage", {
      language: "id",
    });
    await callAction(as(FOUNDER, firstWorkspaceId), "instance.setAgentSignIn", {
      enabled: false,
    });
    expect(await readSetting(pool, "instance.name")).toBe("Acme");
    expect(await readSetting(pool, "instance.language")).toBe("id");
    expect(await readSetting(pool, "auth.agentSignIn")).toBe("off");
    expect(await instanceAudit("instance.agent_sign_in_set")).toEqual([
      expect.objectContaining({ to: "off", userId: FOUNDER }),
    ]);
  });
});

describe("anybody else", () => {
  it("is refused as not-found, the owner of another workspace included, and nothing changes", async () => {
    await expect(
      callAction(
        as(STRANGER, strangerWorkspaceId),
        "instance.setRegistrationPolicy",
        { policy: "open" },
      ),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await readSetting(pool, "registration.policy")).toBeUndefined();
  });

  it("is refused when the administrator calls from another workspace", async () => {
    const wb = await workerDb();
    // The founder joins the stranger's workspace; the call made there names
    // a workspace that is not the first.
    await wb.admin.query(
      `insert into workspace_members (id, workspace_id, user_id, name, kind, status)
       values (gen_random_uuid(), $1, $2, 'Founder', 'human', 'active')`,
      [strangerWorkspaceId, FOUNDER],
    );
    await expect(
      callAction(as(FOUNDER, strangerWorkspaceId), "instance.rename", {
        name: "Elsewhere",
      }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("includes everybody on a cloud, where the operator decides", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into system_settings (key, value) values ('cloud.enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value",
    );
    await expect(
      callAction(as(FOUNDER, firstWorkspaceId), "instance.setAgentSignIn", {
        enabled: false,
      }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});
