/**
 * The typed activity catalogue (TECHNICAL-PLAN §4.11, P2-T07).
 *
 * "Payloads snapshot human labels": a feed entry has to read like a
 * sentence without a second query, and it has to keep reading that way
 * after the thing it names is renamed, converted or erased. Every kind
 * below that can outlive its own display name carries that name in its
 * payload rather than trusting a live lookup.
 *
 * `test.*` kinds are exempt from the "unregistered kind cannot be
 * persisted" rule. Every prior Phase 2 task's tests write throwaway
 * activity kinds (`test.bind`, `test.grant-full`, and so on) as scaffolding
 * for exercising the Operation pipeline, not as product events; retrofitting
 * every one of them into this catalogue would make the catalogue describe
 * test fixtures instead of the product. A kind in this shape can never be a
 * real one: `workspace.provisioned` and `test.bind` cannot collide.
 */
import { z } from "zod";

const TEST_SCAFFOLD_KIND = /^test\./;

export const isTestScaffoldKind = (kind: string): boolean =>
  TEST_SCAFFOLD_KIND.test(kind);

/**
 * One entry per registered kind, its payload schema. `z.object({})` where a
 * kind has nothing worth snapshotting yet — an id in `subjectId` is already
 * enough to look the current row up, and nothing about it changes shape the
 * way a member's name does.
 */
export const ACTIVITY_PAYLOAD_SCHEMAS = {
  "workspace.provisioned": z.object({ name: z.string(), slug: z.string() }),
  // The cloud flag was turned on after this workspace was made. No payload: the
  // audit row beside it names the region.
  "workspace.adopted": z.object({}),
  "workspace.renamed": z.object({ from: z.string(), to: z.string() }),
  // docs/design/sample-data-removal.md S9. The counts, for the sentence; the
  // audit row beside it carries the rest.
  "workspace.sample_removed": z.object({
    goals: z.number(),
    members: z.number(),
  }),
  // P6-G26. No payload: the fact is the event, and who did it is on the
  // audit row beside it.
  "workspace.onboarded": z.object({}),
  // Completeness review L-08. The same fact in the other direction: S-34 is
  // offered again, and the feed says so for the same reason it says it
  // finished.
  "workspace.onboarding_reopened": z.object({}),
  "workspace.state_changed": z.object({
    from: z.enum(["active", "read_only", "frozen"]),
    to: z.enum(["active", "read_only", "frozen"]),
  }),
  // P8-T02c. The cloud lifecycle, which projects onto the three states
  // above rather than replacing them. Both are recorded: this one says what
  // a customer was told, and `workspace.state_changed` says what the freeze
  // overlay will read.
  // P8-T04a. Both appear in the workspace own feed, because somebody from
  // outside entering is news for everybody in it, not only the owner.
  "support.granted": z.object({
    hours: z.number(),
    level: z.number(),
  }),
  "support.ended": z.object({ reason: z.string() }),
  // Plan 0.7.0 P2: an operator asked. On the feed like the grant, without the
  // reason, which may name an internal ticket (support-access.md §10 D10).
  "support.requested": z.object({}),
  // Plan 0.7.0 B10: the limits card, or a cloud operator setting the two
  // limits that are the provider's.
  "workspace.limits_updated": z.object({ keys: z.array(z.string()) }),
  "workspace.erasure_reminded": z.object({ eraseOn: z.string() }),
  // A trial set, extended or removed by an operator, and a trial's end
  // (tenant-lifecycle.md §11, plan 0.7.0 P4). The reason is on the audit row.
  "workspace.trial_set": z.object({
    endsAt: z.string().nullable(),
    plan: z.string().nullable(),
  }),
  "workspace.trial_reminded": z.object({ endsAt: z.string() }),
  "workspace.trial_ended": z.object({
    outcome: z.enum(["subscribed", "moved", "suspended"]),
    plan: z.string().nullable(),
  }),
  "workspace.lifecycle_changed": z.object({
    state: z.enum(["active", "suspended", "closed"]),
  }),
  // Completeness review H-21. In the feed because a plan change can change
  // what everybody's invitations do.
  "billing.subscription_changed": z.object({ status: z.string() }),
  "billing.credits_purchased": z.object({ credits: z.number() }),
  // Private, in the list below: opening the billing portal is nobody's news.
  "billing.requested": z.object({ action: z.string() }),
  "workspace.plan_changed": z.object({
    plan: z.string(),
    seats: z.number().nullable(),
  }),
  "member.profile_updated": z.object({ name: z.string() }),
  // Completeness review L-08. Private, in the list below: nobody else in the
  // workspace needs to read that one person closed a tour.
  "member.tour_finished": z.object({}),
  "channel.templatesSynced": z.object({
    recorded: z.number(),
    withdrawn: z.number(),
  }),
  "channel.templateMapped": z.object({
    ruleKey: z.string(),
    templateId: z.string(),
  }),
  "channel.templateUnmapped": z.object({ ruleKey: z.string() }),
  "connection.revoked": z.object({ grantId: z.string() }),
  // A directory-sync token was minted. The label only: never the token or its
  // digest.
  "directory.token_created": z.object({ label: z.string() }),
  "api_token.created": z.object({
    name: z.string(),
    audience: z.string(),
  }),
  "api_token.revoked": z.object({ name: z.string() }),
  "device.approved": z.object({ clientName: z.string() }),
  "device.denied": z.object({ clientName: z.string() }),
  "member.updated": z.object({ name: z.string() }),
  /** A member's leave was marked or changed (METHOD.md §7.4, P9-T19b-b). */
  "member.leaveSet": z.object({ name: z.string(), count: z.number() }),
  "member.suspended": z.object({ name: z.string() }),
  "member.restored": z.object({ name: z.string() }),
  // Workspace roles (P8-G13a). The role name travels on the first three
  // because the feed entry has to read as a sentence after a role is renamed
  // or removed.
  "role.created": z.object({ name: z.string() }),
  "role.deleted": z.object({ name: z.string() }),
  "role.permission_set": z.object({
    role: z.string(),
    domain: z.string(),
    level: z.number(),
  }),
  "role.assigned": z.object({}),
  // Full access granted or returned to standard (completeness review H-14).
  "member.administrator_set": z.object({
    name: z.string(),
    administrator: z.boolean(),
  }),
  "member.converted_to_guest": z.object({ name: z.string() }),
  // No name since completeness review M-18: the event is that somebody was
  // erased, and writing who into a row every member can read undid it.
  "member.erased": z.object({}),
  /**
   * A member deleted their own account and this workspace erased them
   * (account-deletion.md §3.3, plan 0.8.0 Y7). Counts of what now needs an
   * owner, never titles: the row is on the feed every member reads, and a
   * private goal's title is not theirs to see.
   */
  "member.self_deleted": z.object({
    goals: z.number().int().nonnegative(),
    keyResults: z.number().int().nonnegative(),
    reviews: z.number().int().nonnegative(),
  }),
  /**
   * A member an import created or claimed (P6-T03a).
   *
   * `matched` says which of the three it was: a placeholder written now, a row
   * an earlier run already wrote, or a member who was already here under the
   * same address. The feed shows the import as one act; the audit rows name
   * each row it touched.
   */
  "member.imported": z.object({
    name: z.string(),
    legacyId: z.string().optional(),
    matched: z.enum(["legacy", "email"]).optional(),
  }),
  "invitation.link_created": z.object({}).catchall(z.unknown()),
  "invitation.link_revoked": z.object({}),
  "invitation.accepted": z.object({}).catchall(z.unknown()),
  "invitation.joined_by_trusted_domain": z.object({}).catchall(z.unknown()),
  /**
   * A member an identity provider or a directory put here (P8-T07b).
   *
   * Separate from the invitation kinds because nobody invited them: the
   * workspace configured a provider, or issued a directory-sync token, and
   * that is what vouched for the person.
   */
  "member.joined_by_directory": z.object({
    via: z.enum(["sso", "directory_sync"]),
  }),
  // A single sign-on connection changed, was switched or was removed. The
  // name people see on the sign-in button, snapshotted because a removed
  // connection has no row left to look it up in. Never a client id, a domain
  // or a secret: the audit row carries what an administrator needs.
  "sso.connection_created": z.object({ name: z.string() }),
  "sso.connection_updated": z.object({ name: z.string() }),
  "sso.connection_switched": z.object({
    name: z.string(),
    enabled: z.boolean(),
  }),
  "sso.connection_removed": z.object({ name: z.string() }),
  // A single sign-on domain's proof (docs/design/sso-domain-verification.md).
  // The domain only: never a token, its hash or a record's value.
  "sso.domain_verification_started": z.object({ domain: z.string() }),
  "sso.domain_checked": z.object({ domain: z.string() }),
  "sso.domain_verified": z.object({
    domain: z.string(),
    by: z.enum(["administrator"]).optional(),
  }),
  "sso.domain_check_failed": z.object({ domain: z.string() }),
  "sso.domain_check_recovered": z.object({ domain: z.string() }),
  "sso.domain_unverified": z.object({ domain: z.string() }),
  // Channels (P5-T01b-a). The provider, never a credential and never a
  // message body: an activity row is read by people.
  "channel.connected": z.object({ provider: z.string() }),
  "channel.disconnected": z.object({ provider: z.string() }),
  "channel.identity_linked": z.object({ provider: z.string() }),
  "channel.identity_unlinked": z.object({ provider: z.string() }),
  // The provider only. The code itself is never in a row anybody reads
  // (P5-T02a).
  "channel.link_started": z.object({ provider: z.string() }),
  "channel.message_queued": z.object({
    provider: z.string(),
    /** True when this key had already been queued, so nothing new was sent. */
    duplicate: z.boolean(),
  }),
  "blob.prepared": z.object({}),
  "blob.claimed": z.object({}).catchall(z.unknown()),
  /**
   * A held file's virus scan finished (completeness review M-24). The verdict
   * only: the signature a scanner named is on the audit row, not in a feed.
   */
  "blob.scanned": z.object({
    verdict: z.enum(["clean", "found", "refused", "missing"]),
  }),
  /** A space set its own §4.14 settings (P6-G18b). */
  "space.settingsChanged": z.object({ name: z.string() }),
  /** A space marked its holidays (METHOD.md §7.4, P9-T19b-a). */
  "space.holidaysChanged": z.object({ name: z.string(), count: z.number() }),
  /** An agent's write policy was moved (P6-G13b). */
  "agent.autonomy_changed": z.object({ from: z.string(), to: z.string() }),
  /** A workspace turned one §6.4 rule down, or back up (P6-G21). */
  "nudge.rule_changed": z.object({
    ruleKey: z.string(),
    configured: z.boolean(),
  }),
  /** The orphan reap's own row, so the removal is accountable (P6-G01c). */
  "blob.reaped": z.object({
    discarded: z.number().int(),
    bytesLeft: z.number().int(),
    olderThanMinutes: z.number().int(),
  }),
  /** The retention sweep's own row, so the deletion is accountable (P7-T08c). */
  "channel.log_swept": z.object({
    deleted: z.number().int(),
    retentionDays: z.number().int(),
  }),
  "notification.read": z.object({}),
  "notification.snoozed": z.object({}),
  "notification_settings.updated": z.object({}),
  "subscription.added": z.object({}),
  "subscription.canceled": z.object({}),
  "workspace.general_settings_updated": z
    .object({ keys: z.array(z.string()) })
    .catchall(z.unknown()),
  "workspace.branding_updated": z.object({}).catchall(z.unknown()),
  "workspace.settings_reset": z
    .object({ keys: z.array(z.string()) })
    .catchall(z.unknown()),
  "ai.provider_config_updated": z.object({ provider: z.string() }),
  "ai.workspace_credential_set": z.object({ provider: z.string() }),
  "ai.workspace_credential_removed": z.object({ provider: z.string() }),
  "ai.workspace_credential_checked": z.object({
    provider: z.string(),
    status: z.string(),
  }),
  "ai.personal_credential_set": z.object({ provider: z.string() }),
  "ai.personal_credential_removed": z.object({ provider: z.string() }),
  "ai.credentials_rotated": z.object({
    examined: z.number().int(),
    rewrapped: z.number().int(),
  }),
  "ai.custom_model_added": z.object({}).catchall(z.unknown()),
  "ai.custom_model_updated": z.object({}).catchall(z.unknown()),
  "ai.custom_model_removed": z.object({}),
  "ai.tier_policy_set": z.object({}).catchall(z.unknown()),
  "ai.tier_policy_removed": z.object({ tier: z.string() }),
  "ai.feature_setting_updated": z.object({ featureKey: z.string() }),
  "ai.prompt_updated": z.object({
    promptKey: z.string(),
    version: z.number().int(),
  }),
  "ai.prompt_restored": z.object({ promptKey: z.string() }),
  "ai.usage_recorded": z
    .object({ provider: z.string(), modelId: z.string() })
    .catchall(z.unknown()),
  "ai.budget_set": z.object({}).catchall(z.unknown()),
  "ai.budget_removed": z.object({}),
  // Completeness review M-10. The privacy card's save, and what its controls
  // did to a request: counts and a host, never the text.
  "ai.privacy_updated": z.object({ keys: z.array(z.string()) }),
  "ai.egress_withheld": z.object({
    provider: z.string(),
    outcome: z.enum(["refused", "redacted"]),
  }),
  // Plan 0.7.0 A3: an agent connection asked for a tool beyond its scope.
  "agent.scope_refused": z.object({ tool: z.string(), needed: z.string() }),
  // Plan 0.7.0 A2: the tool call record's retention sweep.
  "connection.tool_calls_swept": z.object({
    deleted: z.number(),
    /** Answer ratings removed by the same window (plan 0.9.0 FB1). */
    ratingsDeleted: z.number().optional(),
    retentionDays: z.number(),
  }),
  // Plan 0.7.0 A4: an administrator ended a member's agent connection.
  "connection.ended_by_admin": z.object({
    kind: z.string(),
    id: z.string(),
    memberId: z.string(),
  }),
  "agent.created": z.object({}).catchall(z.unknown()),
  "agent.enabled_changed": z.object({ enabled: z.boolean() }),
  // Plan 0.7.0 A7: a new version of a stage's instructions, saved or restored.
  "agent.instructions_saved": z.object({
    stage: z.string(),
    version: z.number(),
    restoredFrom: z.number().optional(),
  }),
  "agent.scope_bound": z.object({}).catchall(z.unknown()),
  "agent.run_started": z.object({}).catchall(z.unknown()),
  "agent.run_task_processed": z.object({
    taskIndex: z.number().int(),
    outcome: z.enum(["denied", "simulated", "proposed", "applied", "error"]),
  }),
  "agent.run_cancelled": z.object({}).catchall(z.unknown()),
  "agent.run_completed": z.object({}).catchall(z.unknown()),
  "agent.run_failed": z.object({}).catchall(z.unknown()),
  "proposed_change.bulk_applied": z.object({}).catchall(z.unknown()),
  "proposed_change.bulk_dismissed": z.object({}).catchall(z.unknown()),
  // One proposal decided from the review inbox (completeness review M-08).
  // The action name travels so the feed can say what kind of change it was;
  // what the change did is the applied action's own activity row.
  "proposed_change.applied": z.object({ action: z.string() }),
  "proposed_change.dismissed": z.object({ action: z.string() }),
  // Spaces (P3-T01). The name is snapshotted for the same reason a member's is:
  // a feed entry saying "renamed Marketing" has to keep saying that after the
  // space is renamed again.
  "space.created": z.object({ name: z.string() }),
  "space.updated": z.object({ name: z.string() }),
  "space.archived": z.object({ name: z.string() }),
  "space.member_added": z.object({
    name: z.string(),
    role: z.enum(["member", "manager", "coordinator"]),
  }),
  "space.member_removed": z.object({
    role: z.enum(["member", "manager", "coordinator"]),
  }),
  "space.member_role_changed": z.object({
    from: z.enum(["member", "manager", "coordinator"]),
    to: z.enum(["member", "manager", "coordinator"]),
  }),
  "space.joined": z.object({}),
  "space.left": z.object({}),
  // Cycles and the rhythm (P3-T02).
  // `inheritedFrom` names the closed cycle that fed this one at creation
  // (M-05). Absent when nothing was waiting for it, which is most creations.
  "cycle.created": z.object({
    name: z.string(),
    inheritedFrom: z.string().optional(),
  }),
  "cycle.resolved": z.object({ name: z.string() }),
  // The fields that moved, so a webhook can tell a phase change from a rename
  // (outbound-webhooks.md §2). Absent on rows written before 0.7.0.
  "cycle.updated": z.object({
    name: z.string(),
    fields: z.array(z.string()).optional(),
  }),
  // A cycle moved to closing, by its end date passing or by its facilitator,
  // and a facilitator taking that back (okr-core-domain.md §10, plan 0.7.0 O2).
  "cycle.closing_started": z.object({
    cycleId: z.uuid(),
    name: z.string(),
    by: z.enum(["date", "facilitator"]),
  }),
  "cycle.closing_undone": z.object({ cycleId: z.uuid(), name: z.string() }),
  "cycle.archived": z.object({ name: z.string() }),
  "rhythm.updated": z.object({ keys: z.array(z.string()) }),
  // The METHOD.md §12 practice settings (P9-T01).
  "practice.updated": z.object({ keys: z.array(z.string()) }),
  "practice.profile_applied": z.object({ from: z.string(), to: z.string() }),
  "frame.set": z.object({ yearLabel: z.string() }),
  // An agreed frame revised within its year, with why (P9-T13-c-c, §2.1).
  "frame.revised": z.object({
    yearLabel: z.string(),
    fields: z.array(z.string()),
    reason: z.string(),
  }),
  // The guided cycle workflow (P3-T03).
  "cycle.pack_item_set": z.object({
    itemKey: z.number().int(),
    gathered: z.boolean(),
  }),
  "cycle.pack_distributed": z.object({ name: z.string() }),
  "cycle.issue_added": z.object({
    impact: z.number().int(),
    source: z.string(),
  }),
  "cycle.issue_reranked": z.object({ impact: z.number().int() }),
  "cycle.priority_added": z.object({ promoted: z.boolean() }),
  "cycle.revalidated": z.object({ holds: z.boolean(), changed: z.boolean() }),
  "cycle.baseline_health_set": z.object({}),
  "cycle.capacity_recorded": z.object({}),
  "cycle.focus_set": z.object({ count: z.number().int() }),
  "cycle.calibrated": z.object({}),
  "cycle.published": z.object({
    name: z.string(),
    // Which gates were unmet when somebody published anyway (P4-T03).
    // Empty on a normal publication, which is most of them.
    overrodeGates: z.array(z.number().int()).optional(),
    // Which step this was (METHOD.md §4.5, P9-T03b): the company set, or the
    // whole set. Absent on rows written before the two steps existed.
    published: z.enum(["company", "set"]).optional(),
  }),
  // The nudge run (P4-T04a). One activity per run rather than per nudge:
  // the nudges are rows of their own, and a feed with one entry per message
  // sent would bury everything a person actually did.
  "nudges.run": z.object({ recorded: z.number().int() }),
  // The batch drain (P6-G01b). One activity per pass rather than per digest,
  // for the same reason the nudge run has one: a feed with an entry per mail
  // would bury everything a person actually did.
  "notifications.drained": z.object({ claimed: z.number().int() }),
  // A snooze silences the nudge and never the obligation, which is why it
  // is worth recording: somebody chose to stop being messaged about a
  // thing they still owe.
  "nudge.snoozed": z.object({ until: z.string() }),
  // Goals and key results (P3-T04). A goal's title is snapshotted for the same
  // reason a member's name is: "closed Raise activation" has to keep reading that
  // way after the goal is renamed or erased.
  "goal.created": z.object({
    title: z.string(),
    level: z.string(),
    // Started mid-cycle, and why, where it was (P9-T13-a, METHOD.md §2.9).
    addedMidCycle: z.boolean().optional(),
    reason: z.string().nullable().optional(),
    // Started as a draft that waits for a person (P9-T13-b-b).
    draft: z.boolean().optional(),
  }),
  "goal.updated": z.object({ title: z.string() }),
  // A blocker an owner raises outside a session (mcp-audit-2026-10-29, 10)
  "goal.blocker_raised": z.object({
    keyResultId: z.string(),
    type: z.string(),
  }),
  // A draft published by its owner, live or now with its reviewer, and a
  // draft approved by its reviewer (METHOD.md §2.9, P9-T13-b-b).
  "goal.draft_published": z.object({
    title: z.string(),
    awaitingApproval: z.boolean(),
  }),
  "goal.draft_approved": z.object({ title: z.string() }),
  "goal.closed": z.object({
    successStatus: z.enum(["achieved", "missed"]),
    closeDecision: z.enum(["achieved", "keep", "modify", "defer", "abandon"]),
  }),
  "goal.reopened": z.object({}),
  // A move between spaces, both named (P9-T13a, METHOD.md §2.9).
  "goal.moved_space": z.object({
    title: z.string(),
    // Null when it was the company's (P9-T22c-e-a).
    fromSpaceId: z.uuid().nullable(),
    fromSpace: z.string(),
    toSpaceId: z.uuid(),
    toSpace: z.string(),
  }),
  // §2.9's stop, closed as abandoned with its one-line reason (P9-T13-c-a).
  "goal.stopped": z.object({ title: z.string(), reason: z.string() }),
  // The title, because a feed entry about a goal being removed has to read as
  // a sentence after the goal is gone (P4-T14b-a).
  "goal.deleted": z.object({ title: z.string() }),
  // The counterpart of the line above, and the title travels for the same
  // reason: a feed line has to read as a sentence on its own (M-13).
  "goal.restored": z.object({ title: z.string() }),
  "goal.role_reassigned": z.object({ role: z.enum(["champion", "reviewer"]) }),
  // Arriving in a running cycle is a start mid-cycle, with its reason where
  // one was given, and a draft where the practice holds additions (§2.9).
  "goal.moved_to_cycle": z.object({
    title: z.string(),
    addedMidCycle: z.boolean().optional(),
    reason: z.string().nullable().optional(),
    draft: z.boolean().optional(),
  }),
  // Initiatives (P5-T10a). The title travels for the same reason a goal's does:
  // "deleted Rebuild the activation flow" has to keep reading as a sentence
  // after the initiative is gone.
  "initiative.created": z.object({ title: z.string(), spaceId: z.uuid() }),
  // The new status where it moved, so `initiative.completed` needs no read
  // (outbound-webhooks.md §2).
  "initiative.updated": z.object({
    fields: z.array(z.string()),
    status: z.string().optional(),
  }),
  "initiative.deleted": z.object({ title: z.string() }),
  "initiative.restored": z.object({ title: z.string() }),
  // The key result, because the feed entry a reader wants is "this work is now
  // behind that number" rather than "an initiative changed".
  "initiative.linked": z.object({ keyResultId: z.uuid() }),
  "initiative.unlinked": z.object({ keyResultId: z.uuid() }),
  // Exports (P5-T13). An export is the one action that takes data out of the
  // product, so it leaves a trail in the feed as well as in the audit log.
  "export.taken": z.object({
    list: z.string(),
    rowCount: z.number().int(),
  }),
  // Imports (P6-T01a). The counterpart of the line above: an import brings a
  // quarter of somebody else's history in, and the run behind it is the thing
  // an administrator asks about later. Neither notifies.
  "import.started": z.object({
    source: z.string(),
    mode: z.string(),
    entity: z.string().optional(),
  }),
  "import.finished": z.object({
    status: z.string(),
    rowsWritten: z.number().int(),
    rowsSkipped: z.number().int(),
  }),
  // Archive import (P6-T05b). An archive carries a whole workspace, so the
  // feed records whether it was a dry run and what digest identified it.
  "import.archive": z.object({
    mode: z.string(),
    digest: z.string(),
  }),
  // Documents and attachments (P5-T12). Drafting emits an activity but no
  // notification: the author's own record that they started one, with nothing
  // in anybody else's feed about something they cannot open.
  "document.drafted": z.object({ title: z.string() }),
  "document.edited": z.object({}),
  "document.published": z.object({
    title: z.string(),
    version: z.number().int(),
  }),
  "document.deleted": z.object({ title: z.string() }),
  "document.restored": z.object({ title: z.string() }),
  "attachment.added": z.object({ duplicate: z.boolean() }),
  "attachment.removed": z.object({}),
  // Tasks (P5-T11). The title travels on create and delete for the reason a
  // goal's does: a feed line has to read as a sentence after the row is gone.
  "task.created": z.object({ title: z.string(), assigned: z.number().int() }),
  // The new status where it moved, as `task.moved` carries it, so a task
  // marked done from its own form completes it for a webhook too.
  "task.updated": z.object({
    fields: z.array(z.string()),
    status: z.string().optional(),
  }),
  "task.moved": z.object({ status: z.string() }),
  "task.assigned": z.object({ memberId: z.uuid() }),
  "task.unassigned": z.object({ memberId: z.uuid() }),
  "task.checklist_changed": z.object({ change: z.string() }),
  "task.deleted": z.object({ title: z.string() }),
  "task.restored": z.object({ title: z.string() }),
  "key_result.created": z.object({
    title: z.string(),
    // Started mid-cycle, and why, where it was (P9-T13-a, METHOD.md §2.9).
    addedMidCycle: z.boolean().optional(),
    reason: z.string().nullable().optional(),
  }),
  // Which fields moved, and a baseline's old and new value where it moved: a
  // baseline is a fact rather than a target, so it asks no reason, but the
  // trail keeps what it was.
  "key_result.updated": z.object({
    keys: z.array(z.string()).optional(),
    baselineFrom: z.number().nullable().optional(),
    baselineTo: z.number().optional(),
  }),
  "key_result.value_recorded": z.object({ value: z.number() }),
  // A confidence set outside a check-in (okr-writing.md §4.2, plan 0.7.0 O4),
  // with where it moved from: null when nobody had set one.
  "key_result.confidence_updated": z.object({
    keyResultId: z.uuid(),
    from: z.number().nullable(),
    to: z.number(),
  }),
  "key_result.removed": z.object({ title: z.string() }),
  // A target moved, and whether it eased (P9-T06b). The reason is in the
  // target history, not the feed, where it would be read out of context.
  "key_result.target_changed": z.object({
    keyResultId: z.uuid(),
    // Null when the key result had no target before (P9-T13-b-a).
    from: z.number().nullable(),
    to: z.number(),
    eased: z.boolean(),
  }),
  "key_result.restored": z.object({ title: z.string() }),
  // An order changed in the OKR list (P9-T07b-b). Which way is in the list.
  "key_result.placed": z.object({
    keyResultId: z.uuid(),
    afterId: z.uuid().nullable(),
  }),
  "goal.placed": z.object({ afterId: z.uuid().nullable() }),
  // The kind of promise changed (METHOD.md §2.8, P9-T11b-a). The reason is
  // kept here, because the close reads what an objective was promised as and
  // why that changed, and there is no other record of it.
  "goal.kind_changed": z.object({
    from: z.enum(["committed", "aspirational"]),
    to: z.enum(["committed", "aspirational"]),
    reason: z.string().nullable(),
  }),
  "key_result.kpi_linked": z.object({ kpiId: z.uuid() }),
  "key_result.kpi_unlinked": z.object({}),
  // Check-ins (P3-T07). A draft emits only that a composer was opened; nothing
  // about the goal, because a draft is silent about the goal by design.
  "check_in.draft_opened": z.object({ reopened: z.boolean() }),
  "check_in.published": z.object({
    status: z.enum(["on_track", "caution", "off_track"]),
    valuesWritten: z.number().int(),
    // Which check-in, so a webhook can report each key result it covered
    // (outbound-webhooks.md §2). Absent on rows written before 0.7.0.
    checkInId: z.uuid().optional(),
  }),
  "check_in.edited": z.object({}),
  "check_in.deleted": z.object({ rolledBack: z.boolean() }),
  "check_in.acknowledged": z.object({ repeat: z.boolean() }),
  // Alignment (P3-T09). Every one of these changes the structure, which is what
  // the score reads, so each is worth a line in the feed even though none of
  // them moves a number a reader watches.
  "alignment.dependency_added": z.object({ note: z.boolean() }),
  "alignment.dependency_removed": z.object({}),
  "alignment.register_added": z.object({ provider: z.string() }),
  "alignment.register_confirmed": z.object({}),
  "alignment.register_risk_owned": z.object({}),
  // Escalated to the cycle's sponsor (§5.4, P9-T16b-b).
  "alignment.register_escalated": z.object({}),
  // The key result that delivers it named, changed or cleared (plan 0.7.0
  // O5). Whether the change took the providing team's confirmation away is
  // the part of it a reader of the feed needs.
  "alignment.register_provider_named": z.object({
    named: z.boolean(),
    confirmationCleared: z.boolean(),
  }),
  "alignment.register_removed": z.object({}),
  "alignment.finding_dismissed": z.object({ ruleKey: z.string() }),
  // The one finding kind with a mechanical fix (§5.3, P4-T06b-b). The re-parent
  // itself emits `goal.updated` from its own action; this records the decision
  // that caused it, which is the part a reader cannot infer from the goal.
  "alignment.finding_applied": z.object({ parentGoalId: z.string() }),
  // KPIs (P3-T12). Recording a value is worth a line: it is the one write that
  // moves a corridor state, and a state change is what a nudge reads later.
  "kpi.category_created": z.object({ name: z.string() }),
  "kpi.created": z.object({ title: z.string(), frequency: z.string() }),
  // KPI sharing (0.10.0 K6, KA-D6, §7.2).
  "kpi.shared": z.object({
    memberId: z.string(),
    level: z.enum(["view", "edit"]),
    imported: z.boolean().optional(),
  }),
  "kpi.unshared": z.object({
    memberId: z.string(),
  }),
  // How an unhealthy KPI was answered (§6.5, P9-T18b).
  "kpi.responded": z.object({ response: z.enum(["fix_now", "key_result"]) }),
  "kpi.value_recorded": z.object({
    periodStart: z.string(),
    created: z.boolean(),
  }),
  // Undo of a value the copilot recorded for a period that had none. Not a
  // webhook event: absent from the route table, so nothing is sent.
  "kpi.value_removed": z.object({ periodStart: z.string() }),
  "kpi.formula_set": z.object({ references: z.number().int() }),
  // The recovery loop (P3-T14). Launching one is a commitment by the team, so
  // it belongs in the feed beside the objectives it creates.
  "kpi.tree_created": z.object({ name: z.string() }),
  "kpi.updated": z.object({ fields: z.array(z.string()) }),
  // Closing a cycle out (P3-T15). Both are worth a line in the feed: one
  // records what happened, the other decides what the next cycle inherits.
  // `cycle.archived` above is P3-T02's soft delete. This is §8.9's archive,
  // which records what the cycle achieved, so it is named for what it writes.
  "cycle.snapshotted": z.object({
    snapshots: z.number().int(),
    verdict: z.string().nullable(),
  }),
  "cycle.fed_forward": z.object({
    priorScores: z.number().int(),
    issues: z.number().int(),
  }),
  // §8.9's close as one act (M-05). The verdict and the successor's name are
  // snapshotted, because the line has to read the same after either changes.
  "cycle.closed": z.object({
    name: z.string(),
    verdict: z.string().nullable(),
    fedInto: z.string().nullable(),
  }),
  "kpi.recovery_launched": z.object({
    goalId: z.string(),
    keyResults: z.number().int(),
  }),
  "check_in.vote_cast": z.object({ changed: z.boolean() }),
  "check_in.votes_revealed": z.object({ revealed: z.number().int() }),
  // The staleness sweep (P3-T06). A health flip nobody triggered still has to be
  // visible: it is the product saying a goal went quiet, not a person acting.
  "cadence.staleness_swept": z.object({
    examined: z.number().int(),
    flipped: z.number().int(),
  }),
  // Comments and reactions (P3-T16). Each is worth a line: a comment is a
  // conversation someone started, an edit keeps the thread honest, and a
  // reaction is the lightest form of engagement that still feeds engagement
  // signals.
  "comment.created": z.object({
    subjectType: z.string(),
    excerpt: z.string(),
  }),
  "comment.updated": z.object({
    subjectType: z.string(),
    excerpt: z.string(),
  }),
  "comment.deleted": z.object({ subjectType: z.string() }),
  // P6-T04c. Not `comment.updated`: nobody edited anything. An import writes a
  // comment's words in one pass and the files it held inline in a later one,
  // because a picture here points at a file that did not exist yet.
  "comment.filesResolved": z.object({
    subjectType: z.string(),
    attachments: z.number().int(),
  }),
  "reaction.added": z.object({
    emoji: z.string(),
    subjectType: z.string(),
  }),
  "reaction.removed": z.object({
    emoji: z.string(),
    subjectType: z.string(),
  }),
  // Sessions (P4-T07a)
  "session.created": z.object({ kind: z.string(), title: z.string() }),
  // A whole cycle's rituals booked in one write (completeness review H-08).
  "session.cycleBooked": z.object({
    cycleId: z.string(),
    booked: z.number().int(),
  }),
  "session.opened": z.object({ kind: z.string() }),
  "session.stageAdvanced": z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
  }),
  "session.skipped": z.object({ kind: z.string() }),
  "session.closed": z.object({ kind: z.string() }),
  // Confidence round (P4-T07b)
  "session.voteCast": z.object({ keyResultId: z.string() }),
  "session.votesRevealed": z.object({
    keyResultId: z.string(),
    count: z.number(),
  }),
  "session.confidenceConfirmed": z.object({
    keyResultId: z.string(),
    confidence: z.number(),
  }),
  // The week's wins (P9-T19a-d-c)
  "session.winsNamed": z.object({ count: z.number() }),
  // A low score's next action (P9-T19a-b)
  "session.nextActionSet": z.object({ keyResultId: z.string() }),
  // Blockers (P4-T07c)
  "session.blockerCreated": z.object({
    keyResultId: z.string(),
    type: z.string(),
  }),
  "session.blockerResolved": z.object({ type: z.string() }),
  "session.blockerReassigned": z.object({
    type: z.string(),
    ownerName: z.string(),
  }),
  // Commitments, digest, streaks (P4-T08)
  "session.commitmentsSet": z.object({ count: z.number() }),
  "session.commitmentsClosed": z.object({ count: z.number() }),
  "session.coordinatorNoteSet": z.object({}),
  // The week's digest posted to the space's own channel (completeness review
  // M-23). The providers, never the channel ids.
  "session.digestPosted": z.object({ channels: z.array(z.string()) }),
  // The monthly review (METHOD.md §7.5, P4-T09). A trend and a decision both
  // hang off the goal rather than the session, because the goal page is where
  // somebody comes looking for them a month later.
  "session.trendRecorded": z.object({
    trend: z.string(),
    sessionId: z.string(),
  }),
  "session.shiftsRecorded": z.object({ sessionId: z.string() }),
  "session.decisionRecorded": z.object({
    sessionId: z.string(),
    keyResultId: z.string().nullable(),
  }),
  // The quarterly review's pacing (METHOD.md §8.1, P4-T10a-a). Neither payload
  // carries the note: an activity row is read by everybody who can see the
  // space, and the note is the one thing that is private.
  "session.minuteAdded": z.object({
    stageKey: z.string(),
    added: z.number(),
  }),
  "session.stageNoteSet": z.object({ stageKey: z.string() }),
  // The pulse and the word are deliberately absent: an activity row is read by
  // everybody who can see the space, and section 8.2 gives the room's read to
  // the facilitator alone.
  "session.pulseGiven": z.object({ sessionId: z.string() }),
  // No score in the payload: section 8.3 hides the objective score until the
  // room reveals it, and a feed announcing each grade would reveal it one entry
  // at a time.
  "session.keyResultScored": z.object({ sessionId: z.string() }),
  // No score in the payload: the feed reaches the whole space and the reveal
  // was to the room in the review (P4-T10b-b).
  "session.objectiveScoreRevealed": z.object({ sessionId: z.string() }),
  // No goal title, no narrative text and no recognition words: all three reach
  // the whole space and all three were written for the room (P4-T10c).
  "session.micPassed": z.object({ sessionId: z.string() }),
  "session.narrativeWritten": z.object({ sessionId: z.string() }),
  "session.kudosGiven": z.object({ sessionId: z.string() }),
  // No note text, no column and no answer: the feed reaches the whole space, an
  // anonymous retro note would lose its anonymity to it, and the management
  // retro is read by two roles inside that space (P4-T11a).
  "session.retroNoteAdded": z.object({ sessionId: z.string() }),
  "session.retroNoteRemoved": z.object({ sessionId: z.string() }),
  "session.retroVoteCast": z.object({ sessionId: z.string() }),
  "session.managementAnswerRecorded": z.object({ sessionId: z.string() }),
  // No cause number and no scores. §8.4 says look for the system, not the
  // person, and a space-wide entry naming a cause against a named key result
  // invites the opposite. The survey's payload matters more still: an activity
  // row carries its actor, so scores in it would attribute an anonymous
  // answer in the one place everybody reads (P4-T11b).
  "session.rootCauseNamed": z.object({ sessionId: z.string() }),
  "session.processHealthSubmitted": z.object({ sessionId: z.string() }),
  // The verdict travels because §8.6 makes it a statement about the quarter's
  // system rather than about anybody in it. The decision travels for the same
  // reason; the why stays in the room it was given to (P4-T11c-a).
  "session.diagnosticRead": z.object({
    sessionId: z.string(),
    verdict: z.string(),
  }),
  "session.learningCaptured": z.object({ sessionId: z.string() }),
  "session.nextCycleDrafted": z.object({ sessionId: z.string() }),
  "session.actionAgreed": z.object({ sessionId: z.string() }),
  "session.actionCompleted": z.object({ sessionId: z.string() }),
  "session.objectiveDecided": z.object({
    sessionId: z.string(),
    decision: z.string(),
  }),
  // The copilot writes an activity row because the Operation pipeline requires
  // one, and neither of these belongs in anybody else's feed. See
  // PRIVATE_ACTIVITY_KINDS below (P4-T14a-a).
  "copilot.asked": z.object({ threadId: z.string() }),
  "copilot.answered": z.object({
    threadId: z.string(),
    stopped: z.boolean(),
    /** A background run ended early, and said why (P4-T14b-b). */
    halted: z.boolean().optional(),
    /** The relay delivered the same run twice and the second found it done. */
    redelivered: z.boolean().optional(),
  }),
  /** A member stopped a background run (plan 0.8.1 W4). False when it had ended. */
  "copilot.stopped": z.object({ threadId: z.string(), stopped: z.boolean() }),
  // The action name travels; the payload does not. A proposal's content is the
  // member's own conversation, and the audit row already holds what an
  // administrator needs (P4-T14b-a).
  "copilot.proposed": z.object({
    threadId: z.string(),
    action: z.string(),
  }),
  "copilot.proposalApplied": z.object({ action: z.string() }),
  "copilot.proposalDismissed": z.object({ action: z.string() }),
  "copilot.proposalUndone": z.object({ action: z.string() }),
  // A member deleting one of their own conversations (plan 0.8.1 CP2). The
  // id, never the title, which is their question.
  "copilot.threadDeleted": z.object({ threadId: z.string() }),
  // A thumbs up or down on an answer (plan 0.9.0 FB1). The value and whether
  // it was shared with AI administrators, never the note.
  "copilot.rated": z.object({
    threadId: z.string(),
    rating: z.enum(["up", "down"]),
    shared: z.boolean(),
  }),
  "copilot.unrated": z.object({ removed: z.boolean() }),
  // Outbound webhooks (outbound-webhooks.md, plan 0.7.0 D5). The name, never
  // the address, which can carry a receiver's own token, and never a secret.
  "webhook.created": z.object({ name: z.string() }),
  "webhook.updated": z.object({
    name: z.string(),
    fields: z.array(z.string()),
  }),
  "webhook.secret_rotated": z.object({ name: z.string() }),
  "webhook.removed": z.object({ name: z.string() }),
  "webhook.tested": z.object({ name: z.string() }),
  "webhook.redelivered": z.object({ name: z.string(), event: z.string() }),
  // Turned off by the system after a run of failures (W9).
  "webhook.turned_off": z.object({
    name: z.string(),
    failures: z.number().int(),
  }),
} as const satisfies Record<string, z.ZodType>;

export type ActivityKind = keyof typeof ACTIVITY_PAYLOAD_SCHEMAS;

/**
 * Kinds the activity feed never shows, whatever the reader's access.
 *
 * An activity with no `contextId` is workspace-public by construction, which is
 * right for a rename and wrong for "Agung asked the copilot something". A
 * copilot thread is one member's conversation: the audit row records that the
 * call happened and what it cost, which is what an administrator needs, and the
 * feed is where the workspace reads about the workspace.
 *
 * Filtered by kind in `queryFeed` rather than by omitting the activity row. The
 * pipeline lets a write that has an audit row leave the activity out, but other
 * readers, such as webhooks and embedding, still want the event. Central, so it
 * cannot be applied to one surface and forgotten on the next.
 */
export const PRIVATE_ACTIVITY_KINDS: ReadonlySet<string> = new Set([
  "billing.requested",
  "copilot.asked",
  "copilot.answered",
  "copilot.stopped",
  // A proposal is a suggestion in one member's conversation. What it *does* when
  // applied writes its own activity through the applied action's own operation,
  // and that one belongs in the feed because the change does (P4-T14b-a).
  "copilot.proposed",
  "copilot.proposalApplied",
  "copilot.proposalDismissed",
  "copilot.proposalUndone",
  "copilot.threadDeleted",
  "copilot.rated",
  "copilot.unrated",
  // A request one member's assist or question made, withheld or redacted
  // (M-10). Which member asked is theirs; the audit row is where an
  // administrator reads that the control acted.
  "ai.egress_withheld",
  // Somebody closing their own first-visit tour (L-08). The pipeline needs the
  // row; the workspace's feed has no reader for it.
  "member.tour_finished",
  // An agent connection refused a tool beyond its scope (plan 0.7.0 A3).
  // A retrying agent would fill the feed; the audit row is the record.
  "agent.scope_refused",
  // It names a colleague and their tool (agent-connections-admin.md D6).
  "connection.ended_by_admin",
  // Housekeeping with no reader on the feed (plan 0.7.0 A2).
  "connection.tool_calls_swept",
  // The same, for the other scheduled sweeps (plan 0.12.0 Q5). Old rows stay
  // in the table and drop out of the feed because the filter is on the read.
  "notifications.drained",
  "blob.reaped",
  "channel.log_swept",
  // A webhook is an administrator's configuration of where workspace events
  // go (outbound-webhooks.md W11). The audit row is the record, and the feed
  // is where the workspace reads about its OKRs.
  "webhook.created",
  "webhook.updated",
  "webhook.secret_rotated",
  "webhook.removed",
  "webhook.tested",
  "webhook.redelivered",
  "webhook.turned_off",
]);

/**
 * Kinds the feed hides only when the system wrote them (plan 0.12.0 Q5).
 *
 * A scheduled agent run is housekeeping and the run log in Admin > Agents is
 * where it is read. The same kind written for a run somebody started by hand
 * is news, so the actor decides.
 */
export const SYSTEM_PRIVATE_ACTIVITY_KINDS: ReadonlySet<string> = new Set([
  "agent.run_completed",
]);

/**
 * True when the feed never shows this activity. One answer for the feed read
 * and for the live ping, so a row the feed hides never wakes an open feed.
 */
export function isHiddenFromFeed(kind: string, actorKind: string): boolean {
  return (
    PRIVATE_ACTIVITY_KINDS.has(kind) ||
    (actorKind === "system" && SYSTEM_PRIVATE_ACTIVITY_KINDS.has(kind))
  );
}

/**
 * The kinds a feed renderer collapses consecutive same-actor rows into one
 * entry for: an edit to something, restated five times in five minutes, is
 * one story. Every other kind is a narrative event — a status changed, a
 * relationship formed — and is never collapsed, even next to an identical
 * one, because "suspended, then restored, then suspended again" is not the
 * same event three times.
 */
export const AGGREGATABLE_KINDS: ReadonlySet<string> = new Set([
  "member.profile_updated",
  "member.updated",
  // An import writes one per person. A company of two hundred would otherwise
  // be two hundred feed rows about one act somebody performed once.
  "member.imported",
  "workspace.general_settings_updated",
  "workspace.branding_updated",
  "workspace.limits_updated",
  // Every real AI call writes one of these; the feed would otherwise be
  // mostly usage noise the instant a real feature calls a provider.
  "ai.usage_recorded",
]);

export class UnregisteredActivityKindError extends Error {
  /** The kind is a code value, so a report may carry it (error-reporting.md D5). */
  readonly safeMessage = true;

  constructor(kind: string) {
    super(
      `"${kind}" is not in the activity catalogue ` +
        `(packages/core/src/activities/catalogue.ts). Register it there, ` +
        `with a payload schema, before an operation can persist it.`,
    );
    this.name = "UnregisteredActivityKindError";
  }
}

export class InvalidActivityPayloadError extends Error {
  constructor(kind: string, issues: string) {
    super(`Activity "${kind}" has an invalid payload: ${issues}`);
    this.name = "InvalidActivityPayloadError";
  }
}

/**
 * Throws for a kind outside the catalogue, or a payload that does not match
 * its own kind's schema — "an event kind outside the catalogue cannot be
 * persisted" as a build-time check would only catch a typo written today;
 * this catches one written by whoever adds the nineteenth kind next year.
 */
export function validateActivityPayload(
  kind: string,
  payload: Record<string, unknown>,
): void {
  if (isTestScaffoldKind(kind)) {
    return;
  }
  const schema = (
    ACTIVITY_PAYLOAD_SCHEMAS as Record<string, z.ZodType | undefined>
  )[kind];
  if (!schema) {
    throw new UnregisteredActivityKindError(kind);
  }
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new InvalidActivityPayloadError(kind, result.error.message);
  }
}
