import { workerDb } from "@openokr/test-support/db";
import { beforeEach, describe, expect, it } from "vitest";
import { callAction } from "../src/actions/registry.ts";
import {
  SETUP_ITEM_KEYS,
  SETUP_ITEMS,
  type SetupChecklist,
} from "../src/actions/setup-checklist.ts";
import {
  agentInstructions,
  INSTRUCTION_TOOLS,
} from "../src/api/mcp/instructions.ts";
import {
  MCP_TOOLS,
  offeredTools,
  parseToolsets,
  type ToolsetName,
} from "../src/index.ts";
import { provisionWorkspaceForUser } from "../src/workspaces/provisioning.ts";

/**
 * The setup checklist and the instructions at `initialize` (plan 0.12.0 T1).
 *
 * A fresh workspace has a cycle, because provisioning makes one, and nothing
 * else a person has chosen. The wizard's writes are then made through the same
 * actions the wizard calls, and the items they cover read as done.
 */

const OWNER = "checklist-owner";

let workspaceId: string;

const ctx = async () => ({
  pool: (await workerDb()).appPool,
  workspaceId,
  actor: { kind: "human" as const, userId: OWNER },
});

const checklist = async (): Promise<SetupChecklist> =>
  (await callAction(await ctx(), "workspace.setupChecklist", {})) as never;

const doneKeys = (list: SetupChecklist) =>
  list.items.filter((item) => item.done).map((item) => item.key);

beforeEach(async () => {
  const wb = await workerDb();
  await wb.truncateAllTables();
  await wb.admin.query(
    "insert into users (id, name, email) values ($1, 'Owner', $2)",
    [OWNER, "checklist-owner@example.com"],
  );
  workspaceId = (
    await provisionWorkspaceForUser(wb.appPool, { id: OWNER, name: "Owner" })
  ).workspaceId;
});

describe("a fresh workspace", () => {
  it("answers every item not done except the cycle", async () => {
    const list = await checklist();
    expect(doneKeys(list)).toEqual(["cycle"]);
    expect(list.allDone).toBe(false);
    expect(list.next).toBe("workspace");
    // Self-hosted tests carry no billing gateway, so there is no plan item.
    expect(list.items.map((item) => item.key)).toEqual(
      SETUP_ITEM_KEYS.filter((key) => key !== "plan"),
    );
  });

  it("stores nothing: asking twice is the same answer and writes no audit row", async () => {
    const wb = await workerDb();
    const audit = () =>
      wb.admin.query<{ n: string }>(
        "select count(*) as n from audit_events where workspace_id = $1",
        [workspaceId],
      );
    const before = (await audit()).rows[0]?.n;
    const first = await checklist();
    const second = await checklist();
    expect(second).toEqual(first);
    expect((await audit()).rows[0]?.n).toBe(before);
  });
});

describe("after the welcome wizard's writes", () => {
  it("reads the name, the time zone, the rhythm, the template and an invitation as done", async () => {
    const context = await ctx();
    await callAction(context, "workspace.rename", { name: "Northwind" });
    await callAction(context, "settings.updateWorkspaceGeneral", {
      timezone: "Europe/Berlin",
    });
    await callAction(context, "rhythm.update", {
      defaultCheckInFrequency: "weekly",
    });
    await callAction(context, "workspace.applyStartingTemplate", {
      template: "starter",
    });
    await callAction(context, "invitations.createPersonalLink", {
      email: "second@example.com",
    });
    const list = await checklist();
    expect(doneKeys(list).sort()).toEqual(
      [
        "cycle",
        "keyResult",
        "objective",
        "person",
        "rhythm",
        "workspace",
      ].sort(),
    );
    // The only step the wizard does not cover.
    expect(list.next).toBe("checkIn");
  });

  it("leaves the check-in until one is published", async () => {
    const context = await ctx();
    await callAction(context, "workspace.applyStartingTemplate", {
      template: "starter",
    });
    expect(doneKeys(await checklist())).not.toContain("checkIn");
  });
});

describe("the tools the answer and the instructions name", () => {
  const offered = offeredTools(
    MCP_TOOLS,
    ["read", "write", "destructive"],
    parseToolsets(null).kind === "ok"
      ? (parseToolsets(null) as { toolsets: ReadonlySet<ToolsetName> }).toolsets
      : new Set<ToolsetName>(),
  ).map((tool) => tool.name);

  it("are all offered to a connection that names no toolset", () => {
    const named = Object.values(SETUP_ITEMS).flatMap((item) => item.tools);
    expect(named.filter((name) => !offered.includes(name))).toEqual([]);
    expect(INSTRUCTION_TOOLS.filter((name) => !offered.includes(name))).toEqual(
      [],
    );
  });

  it("appear in the instructions only when the tool is offered", () => {
    const full = agentInstructions(
      MCP_TOOLS.filter((t) => offered.includes(t.name)),
    );
    expect(full).toContain("workspace.setupChecklist");
    expect(full).toContain("goals.checkDraft");
    const without = agentInstructions(
      MCP_TOOLS.filter((tool) => tool.name === "search"),
    );
    expect(without).not.toContain("workspace.setupChecklist");
    expect(without).not.toContain("goals.checkDraft");
  });

  it("tell the agent never to ask for a password", () => {
    expect(agentInstructions([])).toMatch(
      /never ask the person for a password/i,
    );
  });
});
