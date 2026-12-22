/**
 * Who may change an instance-wide setting (docs/design/agent-sign-up.md §0,
 * §19 Q4 answered "a"): a live `full` member of the instance's first
 * workspace on a self-hosted instance, and nobody else.
 */
import { workerDb } from "@openokr/test-support/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  isInstanceAdministrator,
  resolveInstanceAdministrator,
} from "../src/workspaces/instance-administrator.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

const FOUNDER = "instance-admin-founder";
const STRANGER = "instance-admin-stranger";

let firstWorkspaceId = "";
let founderMemberId = "";

const addUser = async (id: string) => {
  const wb = await workerDb();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, $1, $2)",
    [id, `${id}@example.com`],
  );
};

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await addUser(FOUNDER);
  const first = await provisionWorkspaceForUser(wb.appPool, {
    id: FOUNDER,
    name: "Founder",
  });
  firstWorkspaceId = first.workspaceId;
  founderMemberId = first.memberId;
  // A second person signs up on an open instance and owns a workspace of
  // their own at `full`. Made a moment later so the order is unambiguous.
  await new Promise((resolve) => setTimeout(resolve, 5));
  await addUser(STRANGER);
  await provisionWorkspaceForUser(wb.appPool, {
    id: STRANGER,
    name: "Stranger",
  });
});

afterAll(async () => {
  const wb = await workerDb();
  await wb.close();
});

describe("an instance administrator", () => {
  it("is a full member of the instance's first workspace", async () => {
    const wb = await workerDb();
    expect(await resolveInstanceAdministrator(wb.appPool, FOUNDER)).toEqual({
      workspaceId: firstWorkspaceId,
      memberId: founderMemberId,
      userId: FOUNDER,
    });
    expect(await isInstanceAdministrator(wb.appPool, FOUNDER)).toBe(true);
  });

  it("is never the full owner of another workspace", async () => {
    const wb = await workerDb();
    expect(await resolveInstanceAdministrator(wb.appPool, STRANGER)).toBeNull();
  });

  it("is never a suspended member, even one who held full", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update workspace_members set status = 'suspended' where id = $1",
      [founderMemberId],
    );
    expect(await resolveInstanceAdministrator(wb.appPool, FOUNDER)).toBeNull();
  });

  it("is nobody once the first workspace is deleted, rather than the next oldest", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update workspaces set deleted_at = now() where id = $1",
      [firstWorkspaceId],
    );
    expect(await resolveInstanceAdministrator(wb.appPool, FOUNDER)).toBeNull();
    expect(await resolveInstanceAdministrator(wb.appPool, STRANGER)).toBeNull();
  });

  it("is nobody on a cloud, where the operator decides", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "insert into system_settings (key, value) values ('cloud.enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value",
    );
    expect(await resolveInstanceAdministrator(wb.appPool, FOUNDER)).toBeNull();
  });

  it("is nobody who has no account", async () => {
    const wb = await workerDb();
    expect(
      await resolveInstanceAdministrator(wb.appPool, "nobody-at-all"),
    ).toBeNull();
  });
});
