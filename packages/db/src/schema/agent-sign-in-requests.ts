import {
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { newId } from "../id.ts";
import type { TokenScope } from "./api-tokens.ts";
import { users } from "./auth.ts";
import { mcpSessions } from "./mcp.ts";
import { workspaces } from "./workspaces.ts";

/** What a request asks for: a sign-in, or more scopes for one session (T5). */
export const AGENT_SIGN_IN_PURPOSES = ["sign_in", "step_up"] as const;
export type AgentSignInPurpose = (typeof AGENT_SIGN_IN_PURPOSES)[number];

/** Where a request started: the agent endpoint, or the consent screen (S7). */
export const AGENT_SIGN_IN_ORIGINS = ["mcp", "consent_screen"] as const;
export type AgentSignInOrigin = (typeof AGENT_SIGN_IN_ORIGINS)[number];

/** Why a request was refused. For the audit row; never told to the agent. */
export const AGENT_SIGN_IN_REFUSALS = [
  "person",
  "wrong_number",
  "policy",
  "second_factor",
  "sso",
  "suspended",
  "workspace_limit",
  /** The inviting workspace had no seat left at completion (S6, 0181). */
  "workspace_full",
] as const;
export type AgentSignInRefusal = (typeof AGENT_SIGN_IN_REFUSALS)[number];

/**
 * A sign-in or sign-up an AI agent asked for (docs/design/agent-sign-up.md
 * §3.2, plan 0.12.0 S2).
 *
 * Migration 0178 holds the policy, including the second key that lets the row
 * be written and read before a workspace is known, and the reasoning for each
 * column.
 */
export const agentSignInRequests = pgTable(
  "agent_sign_in_requests",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    /** Null until approval (existing account) or completion (new one). */
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "cascade",
    }),
    purpose: text("purpose", { enum: AGENT_SIGN_IN_PURPOSES }).notNull(),
    origin: text("origin", { enum: AGENT_SIGN_IN_ORIGINS }).notNull(),
    linkHash: text("link_hash").notNull(),
    holderHash: text("holder_hash").notNull(),
    emailHmac: text("email_hmac").notNull(),
    detailsCiphertext: text("details_ciphertext").notNull(),
    detailsDataKey: text("details_data_key").notNull(),
    detailsKeyId: text("details_key_id").notNull(),
    number: smallint("number").notNull(),
    wrongNumbers: smallint("wrong_numbers").notNull().default(0),
    clientName: text("client_name").notNull(),
    requestedScopes: text("requested_scopes")
      .array()
      .$type<TokenScope[]>()
      .notNull(),
    inviteLinkId: uuid("invite_link_id"),
    oauthParams: jsonb("oauth_params").$type<Record<string, string>>(),
    targetSessionId: uuid("target_session_id").references(
      () => mcpSessions.id,
      { onDelete: "cascade" },
    ),
    approvedUserId: text("approved_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    refusedAt: timestamp("refused_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    refusal: text("refusal", { enum: AGENT_SIGN_IN_REFUSALS }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastPolledAt: timestamp("last_polled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("agent_sign_in_requests_link_idx").on(table.linkHash),
    index("agent_sign_in_requests_holder_idx").on(table.holderHash),
    index("agent_sign_in_requests_expires_idx").on(table.expiresAt),
  ],
);

export type AgentSignInRequest = typeof agentSignInRequests.$inferSelect;
