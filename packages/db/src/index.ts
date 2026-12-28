export const PACKAGE_NAME = "@openokr/db";

export {
  type ColumnExpectation,
  type DataChangeBatchResult,
  type DataChangeClient,
  DataChangeError,
  type DataChangeOutcome,
  type DataChangeScript,
  type RunDataChangesOptions,
  runDataChanges,
} from "./data-change.ts";
// Exported so the application's own test can open what it sealed, through
// the reader a sign-in uses (completeness review L-11).
export { sealAccountTokens } from "./data-changes/0011_seal_account_tokens.ts";
export { REASON_OF_RULE } from "./data-changes/0041_reminder_reasons.ts";
export {
  APPEND_ONLY_TABLES,
  type GrantOptions,
  grantAppPrivileges,
} from "./grants.ts";
export {
  idTimestamp,
  newId,
  newShortId,
  SHORT_ID_ALPHABET,
  SHORT_ID_LENGTH,
} from "./id.ts";
export {
  type MigrationClient,
  MigrationError,
  type RunMigrationsOptions,
  runMigrations,
} from "./migrate.ts";
export {
  lintMigrationDirs,
  lintMigrationSql,
  type MigrationLintResult,
  notTenantScopedTables,
} from "./migration-lint.ts";
export {
  enqueueOutbox,
  type OutboxMessage,
  type OutboxPayload,
} from "./outbox.ts";
export {
  type EnsureLoginRoleOptions,
  type EnsureRolesOptions,
  ensureLoginRole,
  ensureRoles,
  type SqlRunner,
} from "./roles.ts";
export {
  type AccessBinding,
  type AccessContext,
  type AccessGroup,
  type AccessGroupKind,
  type AccessGroupMembership,
  type AccessRoleTag,
  accessBindings,
  accessContexts,
  accessGroupMemberships,
  accessGroups,
} from "./schema/access.ts";
export {
  type AccountDeletion,
  accountDeletions,
} from "./schema/account-deletions.ts";
export {
  AGENT_SIGN_IN_ORIGINS,
  AGENT_SIGN_IN_PURPOSES,
  AGENT_SIGN_IN_REFUSALS,
  type AgentSignInOrigin,
  type AgentSignInPurpose,
  type AgentSignInRefusal,
  type AgentSignInRequest,
  agentSignInRequests,
} from "./schema/agent-sign-in-requests.ts";
export {
  AGENT_AUTONOMIES,
  AGENT_KINDS,
  AGENT_RUN_LOG_CODES,
  AGENT_RUN_STATUSES,
  AGENT_SCHEDULES,
  type Agent,
  type AgentAutonomy,
  type AgentKind,
  type AgentRun,
  type AgentRunLogCode,
  type AgentRunLogEntry,
  type AgentRunStatus,
  type AgentSchedule,
  type AgentTask,
  agentRuns,
  agents,
  PROPOSED_CHANGE_STATUSES,
  type ProposedChange,
  type ProposedChangeStatus,
  proposedChanges,
} from "./schema/agents.ts";
export {
  AI_PROVIDER_KINDS,
  type AICredential,
  type AICredentialStatus,
  type AIProviderConfig,
  type AIProviderKind,
  aiCredentials,
  aiProviders,
} from "./schema/ai.ts";
export { aiCreditBalances, aiCreditPacks } from "./schema/ai-credits.ts";
export {
  type AIFeatureSetting,
  type AIModel,
  type AIModelPolicy,
  type AIPrompt,
  aiFeatureSettings,
  aiModelPolicies,
  aiModels,
  aiPrompts,
  MODEL_TIERS,
  type ModelTier,
} from "./schema/ai-models.ts";
export {
  AI_ANSWER_RATINGS,
  AI_MESSAGE_ROLES,
  type AiAnswerRating,
  type AiAnswerRatingValue,
  type AiCitation,
  type AiMessage,
  type AiMessageRole,
  type AiThread,
  aiAnswerRatings,
  aiMessages,
  aiThreads,
} from "./schema/ai-threads.ts";
export {
  aiToolCalls,
  TOOL_CALL_OUTCOMES,
  type ToolCallOutcome,
} from "./schema/ai-tool-calls.ts";
export {
  type AIBudget,
  type AIUsageEvent,
  aiBudgets,
  aiUsageEvents,
  BUDGET_METRICS,
  BUDGET_PERIODS,
  BUDGET_SCOPES,
  type BudgetMetric,
  type BudgetPeriod,
  type BudgetScope,
  USAGE_SOURCES,
  type UsageSource,
  type UsageStatus,
} from "./schema/ai-usage.ts";
export {
  ALIGNMENT_FINDING_KINDS,
  ALIGNMENT_FINDING_SCOPES,
  ALIGNMENT_FINDING_SOURCES,
  ALIGNMENT_FINDING_STATES,
  ALIGNMENT_SEVERITIES,
  type AlignmentFindingKind,
  type AlignmentFindingRow,
  type AlignmentFindingScope,
  type AlignmentFindingSource,
  type AlignmentFindingState,
  type AlignmentScoreBreakdown,
  type AlignmentSeverity,
  alignmentFindings,
  alignmentScores,
  type GoalDependencyRow,
  goalDependencies,
  type KeyResultDependencyRow,
  keyResultDependencies,
} from "./schema/alignment.ts";
export {
  type ApiToken,
  apiTokens,
  TOKEN_AUDIENCES,
  TOKEN_SCOPES,
  type TokenAudience,
  type TokenScope,
} from "./schema/api-tokens.ts";
export {
  type Activity,
  type ActorKind,
  type AuditEvent,
  activities,
  auditEvents,
} from "./schema/audit.ts";
export {
  accounts,
  authSchema,
  passkeys,
  sessions,
  ssoProviders,
  twoFactors,
  users,
  verifications,
} from "./schema/auth.ts";
export {
  type BillingAccount,
  billingAccounts,
  billingEvents,
} from "./schema/billing.ts";
export { type Blob, type BlobStatus, blobs } from "./schema/blobs.ts";
export {
  BLOCKER_SOURCES,
  BLOCKER_TYPES,
  type Blocker,
  type BlockerSource,
  type BlockerType,
  blockers,
} from "./schema/blockers.ts";
export {
  CHANNEL_CONNECTION_PROVIDERS,
  CHANNEL_MESSAGE_PROVIDERS,
  type ChannelConnection,
  type ChannelConnectionProvider,
  type ChannelConversation,
  type ChannelIdentity,
  type ChannelInstallation,
  type ChannelLinkCode,
  type ChannelMessage,
  channelConnections,
  channelConversations,
  channelIdentities,
  channelInstallations,
  channelLinkCodes,
  channelMessages,
} from "./schema/channels.ts";
export {
  CHECK_IN_STATES,
  CHECK_IN_STATUSES,
  type CheckIn,
  type CheckInSnapshot,
  type CheckInState,
  type CheckInStatus,
  type CheckInVote,
  checkInSnapshots,
  checkIns,
  checkInVotes,
  type SnapshotEntry,
} from "./schema/check-ins.ts";
export {
  COMMENT_SUBJECT_TYPES,
  type Comment,
  type CommentSubjectType,
  comments,
  type Reaction,
  reactions,
} from "./schema/comments.ts";
export {
  type Commitment,
  commitments,
} from "./schema/commitments.ts";
export {
  type CycleBaselineHealth,
  type CycleCapacityNote,
  type CycleFocusKeyResult,
  type CycleGateStateRow,
  type CycleIssue,
  type CyclePackItem,
  type CyclePriority,
  type CyclePriorScore,
  type CycleRevalidation,
  cycleBaselineHealth,
  cycleCapacityNotes,
  cycleFocusKeyResults,
  cycleGateState,
  cycleIssues,
  cyclePackItems,
  cyclePriorities,
  cyclePriorScores,
  cycleRevalidations,
  ISSUE_SOURCES,
  type IssueSource,
} from "./schema/cycle-workflow.ts";
export {
  type AnnualFrame,
  type AnnualStrategy,
  annualFrameRevisions,
  annualFrames,
  annualStrategies,
  CYCLE_CADENCES,
  CYCLE_MODES,
  CYCLE_STATUSES,
  type Cycle,
  type CycleCadence,
  type CycleMode,
  type CycleSessionDate,
  type CycleStatus,
  cycles,
  FRAME_FIELDS,
  type FrameField,
  GOAL_LEVELS,
  type GoalLevel,
  type RhythmSettingsRow,
  rhythmSettings,
} from "./schema/cycles.ts";
export {
  type Decision,
  decisions,
  OBJECTIVE_TRENDS,
  type ObjectiveTrend,
  type ObjectiveTrendRow,
  objectiveTrends,
} from "./schema/decisions.ts";
export {
  type DeviceAuthorisation,
  deviceAuthorisations,
} from "./schema/device-authorisations.ts";
export {
  DIGEST_PERIODS,
  DIGEST_SCOPES,
  type Digest,
  type DigestBody,
  type DigestPeriod,
  type DigestScope,
  digests,
} from "./schema/digests.ts";
export {
  type DirectorySyncGroup,
  type DirectorySyncLogEntry,
  type DirectorySyncToken,
  directorySyncGroups,
  directorySyncLog,
  directorySyncTokens,
} from "./schema/directory-sync.ts";
export {
  ATTACHMENT_ORIGINS,
  ATTACHMENT_SUBJECT_TYPES,
  type Attachment,
  type AttachmentOrigin,
  type AttachmentSubjectType,
  attachments,
  DOCUMENT_STATES,
  DOCUMENT_SUBJECT_TYPES,
  type Document,
  type DocumentState,
  type DocumentSubjectType,
  type DocumentVersion,
  documents,
  documentVersions,
} from "./schema/documents.ts";
export {
  EMBEDDABLE_ENTITY_TYPES,
  type EmbeddableEntityType,
  type Embedding,
  embeddings,
} from "./schema/embeddings.ts";
export {
  type ExportFormat,
  type ExportRun,
  type ExportRunState,
  exportRuns,
} from "./schema/exports.ts";
export {
  CAPACITY_VERDICTS,
  type CapacityVerdict,
  GOAL_CLOSE_DECISIONS,
  GOAL_DRAFT_STATES,
  GOAL_HEALTH,
  GOAL_KINDS,
  GOAL_OWNER_KINDS,
  GOAL_SUCCESS_STATUSES,
  type Goal,
  type GoalCloseDecision,
  type GoalDraftState,
  type GoalHealth,
  type GoalKind,
  type GoalOwnerKind,
  type GoalRetrospective,
  type GoalSuccessStatus,
  type GoalTimeframe,
  goalRetrospectives,
  goals,
  INDICATOR_TYPES,
  type IndicatorType,
  KEY_RESULT_DIRECTIONS,
  KEY_RESULT_KINDS,
  type KeyResult,
  type KeyResultDirection,
  type KeyResultKind,
  type KeyResultValue,
  keyResults,
  keyResultTargetChanges,
  keyResultValues,
  VALUE_SOURCES,
  type ValueSource,
} from "./schema/goals.ts";
export {
  IMPORT_CONNECTION_SOURCES,
  type ImportConnection,
  type ImportConnectionSource,
  type ImportRun,
  type ImportRunMode,
  type ImportRunSource,
  type ImportRunStatus,
  importConnections,
  importRuns,
} from "./schema/imports.ts";
export {
  INITIATIVE_STATUSES,
  type Initiative,
  type InitiativeKeyResult,
  type InitiativeStatus,
  initiativeKeyResults,
  initiatives,
} from "./schema/initiatives.ts";
export {
  type InstanceAuditEvent,
  instanceAuditEvents,
} from "./schema/instance-audit.ts";
export {
  type InstanceOperator,
  instanceOperators,
} from "./schema/instance-operators.ts";
export {
  INVITE_MEMBER_KINDS,
  type InviteLink,
  type InviteMode,
  inviteLinks,
} from "./schema/invitations.ts";
export {
  KPI_AGGREGATES,
  KPI_DIRECTIONS as KPI_DIRECTION_VALUES,
  KPI_FREQUENCIES as KPI_FREQUENCY_VALUES,
  KPI_OWNER_KINDS,
  KPI_STATES as KPI_STATE_VALUES,
  KPI_TIERS,
  type KpiAggregate,
  type KpiCategoryRow,
  type KpiDependencyRow,
  type KpiDirectionValue,
  type KpiFrequencyValue,
  type KpiOwnerKind,
  type KpiRecordRow,
  type KpiRow,
  type KpiStateValue,
  type KpiTier,
  type KpiTreeRow,
  kpiCategories,
  kpiDependencies,
  kpiRecords,
  kpis,
  kpiTrees,
} from "./schema/kpis.ts";
export { type Kudo, kudos } from "./schema/kudos.ts";
export { type McpSession, mcpSessions } from "./schema/mcp.ts";
export { memberLeave } from "./schema/member-leave.ts";
export {
  NOTIFICATION_REASONS,
  type Notification,
  type NotificationBatch,
  type NotificationBatchStatus,
  type NotificationReason,
  type NotificationRouting,
  type NotificationSettingsRow,
  notificationBatches,
  notificationSettings,
  notifications,
  type Subscription,
  type SubscriptionList,
  type SubscriptionReason,
  subscriptionLists,
  subscriptions,
} from "./schema/notifications.ts";
export { type NudgeRule, nudgeRules } from "./schema/nudge-rules.ts";
export {
  NUDGE_KINDS,
  NUDGE_SUBJECT_TYPES,
  NUDGE_SUPPRESSION_REASONS,
  type Nudge,
  type NudgeKind,
  type NudgeSubjectType,
  type NudgeSuppressionReason,
  nudges,
} from "./schema/nudges.ts";
export {
  OAUTH_CLIENT_SOURCES,
  type OAuthAccessToken,
  type OAuthClient,
  type OAuthCode,
  type OAuthGrant,
  type OAuthRefreshToken,
  oauthAccessTokens,
  oauthClients,
  oauthCodes,
  oauthGrants,
  oauthRefreshTokens,
} from "./schema/oauth.ts";
export {
  OPERATOR_SESSION_END_REASONS,
  type OperatorSession,
  type OperatorSessionEndReason,
  operatorSessions,
} from "./schema/operator-sessions.ts";
export {
  type OperatorWorkspaceUsage,
  operatorWorkspaceUsage,
} from "./schema/operator-usage.ts";
export { outbox } from "./schema/outbox.ts";
export {
  type ManagementAnswer,
  managementAnswers,
  RETRO_COLUMNS,
  type RetroColumn,
  type RetroNote,
  type RetroVote,
  retroNotes,
  retroVotes,
} from "./schema/retros.ts";
export {
  type ProcessHealthResponse,
  processHealthResponses,
  type RootCause,
  rootCauses,
} from "./schema/review-diagnosis.ts";
export {
  LEARNING_SOURCES,
  type Learning,
  type LearningSource,
  learnings,
  type NextCycleDraft,
  nextCycleDrafts,
  type ReviewAction,
  reviewActions,
} from "./schema/review-forward.ts";
export {
  type ReviewNarrative,
  reviewNarratives,
} from "./schema/review-narratives.ts";
export {
  DIAGNOSIS_VERDICTS,
  type DiagnosisVerdict,
  type ReviewDecision,
  type ReviewDiagnostic,
  reviewDecisions,
  reviewDiagnostics,
} from "./schema/review-reset.ts";
export { type ReviewScore, reviewScores } from "./schema/review-scores.ts";
export {
  SAMPLE_SUBJECT_TYPES,
  type SampleRecord,
  type SampleSubjectType,
  sampleRecords,
} from "./schema/sample-records.ts";
export {
  type PerformanceSnapshotRow,
  PORTFOLIO_VERDICTS,
  type PortfolioVerdictValue,
  performanceSnapshots,
  type ScorecardSettingsRow,
  type ScoreEntryRow,
  SNAPSHOT_OWNER_KINDS,
  type SnapshotOwnerKind,
  scorecardSettings,
  scoreEntries,
} from "./schema/scorecard.ts";
export {
  type SearchDocumentRow,
  searchDocuments,
} from "./schema/search.ts";
export {
  type SessionConfidence,
  sessionConfidences,
} from "./schema/session-confidences.ts";
export {
  type SessionParticipant,
  sessionParticipants,
} from "./schema/session-participants.ts";
export {
  SESSION_KINDS,
  SESSION_STATES,
  type Session,
  type SessionKind,
  type SessionState,
  sessions as okrSessions,
} from "./schema/sessions.ts";
export {
  SITE_MESSAGE_LEVELS,
  type SiteMessage,
  type SiteMessageLevel,
  siteMessageDismissals,
  siteMessages,
} from "./schema/site-messages.ts";
export {
  SPACE_ROLES,
  type Space,
  type SpaceMember,
  type SpaceRole,
  type SpaceSettings,
  spaceHolidays,
  spaceMembers,
  spaces,
} from "./schema/spaces.ts";
export {
  type SSOConnection,
  type SSODomain,
  ssoConnections,
  ssoDomains,
} from "./schema/sso.ts";
export {
  type Streak,
  streaks,
} from "./schema/streaks.ts";
export { systemSettings } from "./schema/system-settings.ts";
export {
  type ChecklistItem,
  checklistItems,
  TASK_STATUSES,
  type Task,
  type TaskAssignee,
  type TaskOrderingState,
  type TaskStatus,
  taskAssignees,
  tasks,
} from "./schema/tasks.ts";
export {
  TENANT_STATES,
  type Tenant,
  type TenantState,
  tenants,
} from "./schema/tenants.ts";
export {
  WEBHOOK_DELIVERY_OUTCOMES,
  WEBHOOK_OFF_REASONS,
  webhookDeliveries,
  webhooks,
} from "./schema/webhooks.ts";
export {
  type WhatsAppTemplateMapping,
  whatsappTemplateMappings,
} from "./schema/whatsapp-mappings.ts";
export {
  type WhatsAppTemplate,
  whatsappTemplates,
} from "./schema/whatsapp-templates.ts";
export {
  type WorkspaceImport,
  workspaceImports,
} from "./schema/workspace-imports.ts";
export {
  BUILTIN_ROLE_KEYS,
  type BuiltinRoleKey,
  ROLE_DOMAINS,
  type RoleDomain,
  type RolePermission,
  rolePermissions,
  type WorkspaceRole,
  workspaceRoles,
} from "./schema/workspace-roles.ts";
export {
  type QuietHours,
  type Workspace,
  type WorkspaceMember,
  type WorkspaceSettings,
  workspaceMembers,
  workspaces,
} from "./schema/workspaces.ts";
export {
  activeOnly,
  includeDeleted,
  type SoftDeletable,
  softDeleteRows,
} from "./soft-delete.ts";
export {
  collectSoftDeletableTables,
  lintSoftDeleteUsage,
  type SoftDeleteViolation,
  type SourceFile,
} from "./soft-delete-lint.ts";
export {
  INSTANCE_ADMIN_SETTING,
  SYSTEM_SCAN_SETTING,
  type TenantContext,
  USER_SETTING,
  WORKSPACE_SETTING,
  type WorkspaceTx,
  withAgentRequest,
  withApiToken,
  withContext,
  withDeviceCode,
  withDirectoryToken,
  withInstanceAdmin,
  withInviteEmail,
  withInviteToken,
  withOAuthSecret,
  withOperator,
  withProviderTeam,
  withSSOLookup,
  withSystemScan,
  withTrustedEmailDomain,
  withUser,
  withWorkspace,
} from "./tenant.ts";
