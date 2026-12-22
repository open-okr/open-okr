/**
 * The session an external agent holds while it works (P5-T09b).
 *
 * A session is bound to a grant, or since migration 0178 to an agent token,
 * and is a record rather than an authority: every request is still resolved
 * from scratch. See
 * migration 0063 for why the identifier is stored as a digest anyway.
 */
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { newId } from "../id.ts";
import { apiTokens, type TokenScope } from "./api-tokens.ts";
import { oauthGrants } from "./oauth.ts";
import { workspaces } from "./workspaces.ts";

export const mcpSessions = pgTable(
  "mcp_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    /** Null when the session is bound to an agent token instead (D13). */
    grantId: uuid("grant_id").references(() => oauthGrants.id, {
      onDelete: "cascade",
    }),
    /**
     * The agent token the session is bound to (agent-sign-up.md D13, D14,
     * migration 0178). Exactly one of this and `grantId` is set.
     */
    apiTokenId: uuid("api_token_id").references(() => apiTokens.id, {
      onDelete: "cascade",
    }),
    sessionHash: text("session_hash").notNull(),
    protocolVersion: text("protocol_version").notNull(),
    clientName: text("client_name"),
    clientVersion: text("client_version"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** What a person approved beyond the token's scopes, until when (T5). */
    stepUpScopes: text("step_up_scopes").array().$type<TokenScope[]>(),
    stepUpUntil: timestamp("step_up_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("mcp_sessions_hash_idx").on(table.sessionHash),
    index("mcp_sessions_grant_idx").on(table.workspaceId, table.grantId),
    index("mcp_sessions_token_idx").on(table.workspaceId, table.apiTokenId),
  ],
);

export type McpSession = typeof mcpSessions.$inferSelect;
