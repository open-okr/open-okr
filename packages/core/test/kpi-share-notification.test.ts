/**
 * Telling the person a KPI is shared with (0.11.0 F7,
 * docs/design/kpi-access.md §9.1, criteria N1 to N7).
 */
import { workerDb } from "@openokr/test-support/db";
import { beforeEach, describe, expect, it } from "vitest";
import type { ActionCallContext } from "../src/actions/define.ts";
import { callAction } from "../src/actions/registry.ts";
import { renderActivity } from "../src/activities/renderers.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

let workspaceId: string;
let ownerUserId: string;
let ownerMemberId: string;
let adminUserId: string;
let memberUserId: string;
let memberMemberId: string;
let guestUserId: string;
let guestMemberId: string;
let kpiId: string;
let appPool: ActionCallContext["pool"];

function as(userId: string): ActionCallContext {
  return { workspaceId, actor: { kind: "human", userId }, pool: appPool };
}

interface InboxRow {
  reason: string;
  subjectType: string | null;
  subjectId: string | null;
  rendered: string | null;
  readAt: string | null;
}

async function inbox(userId: string): Promise<InboxRow[]> {
  const rows = (await callAction(
    as(userId),
    "notifications.list",
    {},
  )) as InboxRow[];
  return rows.filter((row) => row.subjectId === kpiId);
}

async function share(
  memberId: string,
  level: "view" | "edit",
  by = ownerUserId,
) {
  await callAction(as(by), "kpis.share", { kpiId, memberId, level });
}

describe("KPI share notification (F7)", () => {
  beforeEach(async () => {
    const wb = await workerDb();
    appPool = wb.appPool;
    const run = Math.random().toString(36).slice(2, 9);
    ownerUserId = `kpi-note-owner-${run}`;
    adminUserId = `kpi-note-admin-${run}`;
    memberUserId = `kpi-note-member-${run}`;
    guestUserId = `kpi-note-guest-${run}`;

    await wb.admin.query(
      `insert into users (id, name, email) values
        ($1, 'Owner', $5), ($2, 'Admin', $6), ($3, 'Member', $7), ($4, 'Guest', $8)`,
      [
        ownerUserId,
        adminUserId,
        memberUserId,
        guestUserId,
        `owner-${run}@example.com`,
        `admin-${run}@example.com`,
        `member-${run}@example.com`,
        `guest-${run}@example.com`,
      ],
    );

    const provisioned = await provisionWorkspaceForUser(wb.appPool, {
      id: ownerUserId,
      name: "Owner",
    });
    workspaceId = provisioned.workspaceId;

    const roleId = async (key: string) =>
      (
        await wb.admin.query<{ id: string }>(
          "select id from workspace_roles where workspace_id = $1 and builtin_key = $2",
          [workspaceId, key],
        )
      ).rows[0]!.id;
    const addMember = async (
      userId: string,
      name: string,
      kind: "human" | "guest",
      role: string | null,
    ) =>
      (
        await wb.admin.query<{ id: string }>(
          `insert into workspace_members (id, workspace_id, user_id, name, kind, status, role_id)
           values (gen_random_uuid(), $1, $2, $3, $4, 'active', $5) returning id`,
          [workspaceId, userId, name, kind, role],
        )
      ).rows[0]!.id;

    ownerMemberId = (
      await wb.admin.query<{ id: string }>(
        "select id from workspace_members where workspace_id = $1 and user_id = $2",
        [workspaceId, ownerUserId],
      )
    ).rows[0]!.id;
    await addMember(adminUserId, "Admin", "human", await roleId("admin"));
    memberMemberId = await addMember(
      memberUserId,
      "Member",
      "human",
      await roleId("member"),
    );
    guestMemberId = await addMember(guestUserId, "Guest", "guest", null);

    kpiId = (
      (await callAction(as(ownerUserId), "kpis.create", {
        title: "Net revenue retention",
        frequency: "monthly",
        direction: "higher_better",
        indicatorType: "leading",
        ownerKind: "workspace",
        ownerMemberId,
        aggregate: "sum",
      })) as { id: string }
    ).id;
  });

  it("N1: a first share gives the person one unread row with reason role, addressed to them", async () => {
    await share(memberMemberId, "view");
    const rows = await inbox(memberUserId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      reason: "role",
      subjectType: "kpi",
      readAt: null,
      rendered: "A KPI was shared with you at view",
    });
  });

  it("N2: a repeat share at the same level writes no new row", async () => {
    await share(memberMemberId, "view");
    await share(memberMemberId, "view");
    expect(await inbox(memberUserId)).toHaveLength(1);
  });

  it("N3 and N4: raising to edit tells them again, lowering back to view does not", async () => {
    await share(memberMemberId, "view");
    await share(memberMemberId, "edit");
    const raised = await inbox(memberUserId);
    expect(raised).toHaveLength(2);
    expect(raised.map((row) => row.rendered)).toContain(
      "A KPI was shared with you at edit",
    );
    await share(memberMemberId, "view");
    expect(await inbox(memberUserId)).toHaveLength(2);
  });

  it("N5: an Admin's share reaches the guest and not the Admin", async () => {
    await share(guestMemberId, "view", adminUserId);
    expect(await inbox(guestUserId)).toHaveLength(1);
    expect(await inbox(adminUserId)).toHaveLength(0);
    expect(await inbox(ownerUserId)).toHaveLength(0);
  });

  it("N6: the row reads in the recipient's own language", async () => {
    const wb = await workerDb();
    await wb.admin.query(
      "update workspace_members set language = 'id' where id = $1",
      [memberMemberId],
    );
    await share(memberMemberId, "view");
    const [row] = await inbox(memberUserId);
    expect(row?.rendered).toBe("KPI dibagikan kepada Anda dengan akses lihat");
  });

  it("N7: anybody else reads the feed's own sentence, not the addressed one", () => {
    const payload = { memberId: memberMemberId, level: "view" };
    expect(renderActivity("kpi.shared", payload, "en")).toBe(
      "A KPI was shared at view",
    );
    expect(renderActivity("kpi.shared", payload, "en", guestMemberId)).toBe(
      "A KPI was shared at view",
    );
    expect(renderActivity("kpi.shared", payload, "en", memberMemberId)).toBe(
      "A KPI was shared with you at view",
    );
  });
});
