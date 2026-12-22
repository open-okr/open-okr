/**
 * The action contract registry (TECHNICAL-PLAN §14).
 *
 * Every read and write in the product is declared here once: a name, its
 * input and output schemas, the access level it requires, and its safety
 * class. The internal typed client below is the first projection. REST,
 * OpenAPI, the MCP tool catalogue, the command line and the chat command
 * router are the rest, and they arrive in P5-T07 onwards generated from this
 * list rather than written again.
 *
 * One permission decision, everywhere: a surface cannot reach a capability
 * that is not in here, and cannot reach one on easier terms than it declares.
 */

import { reportError } from "../errors/report.ts";
import { OperationError } from "../operations/errors.ts";
import { DryRunUnavailable, insideDryRun } from "../operations/operation.ts";
import {
  ACCESS_LEVEL_NAMES,
  defaultMetrics,
  METRIC,
  NO_METRICS,
  OUTCOME,
  type Outcome,
} from "../telemetry/recorder.ts";
import {
  admit,
  bumpConcurrentActions,
  defaultAdmission,
} from "../tenancy/admission.ts";
import {
  goalFeed,
  profileFeed,
  spaceFeed,
  workspaceFeed,
} from "./activities.ts";
import {
  planAgentRun,
  readAgentInstructions,
  restoreAgentInstructions,
  setAgentInstructions,
} from "./agent-instructions.ts";
import { listOwnToolCalls, readToolCallSummary } from "./agent-tool-calls.ts";
import {
  bindAgentScope,
  bulkApplyProposedChanges,
  bulkDismissProposedChanges,
  cancelAgentRun,
  createAgent,
  listAgentRuns,
  listProposedChanges,
  readAgentRun,
  readAgents,
  runChampion,
  runCoach,
  setAgentAutonomy,
  setAgentEnabled,
  startAgentRun,
} from "./agents.ts";
import {
  readAiAvailability,
  readOwnCredentialStatus,
  readProviderConfig,
  recordWorkspaceCredentialCheck,
  removePersonalCredential,
  removeWorkspaceCredential,
  rotateCredentials,
  setPersonalCredential,
  setWorkspaceCredential,
  updateProviderConfig,
} from "./ai.ts";
import {
  addCustomModel,
  readFeatureSettings,
  readModelCatalog,
  readPrompt,
  readTierRouting,
  removeCustomModel,
  removeTierPolicy,
  restorePrompt,
  setTierPolicy,
  updateCustomModel,
  updateFeatureSetting,
  updatePrompt,
} from "./ai-models.ts";
import { readPrivacySettings, updatePrivacySettings } from "./ai-privacy.ts";
import { listAnswerRatings } from "./ai-ratings.ts";
import {
  readBudgets,
  readUsageSummary,
  removeBudget,
  setBudget,
} from "./ai-usage.ts";
import {
  addGoalDependency,
  addKeyResultDependency,
  applyAlignmentFinding,
  confirmKeyResultDependency,
  dismissAlignmentFinding,
  escalateDependency,
  readAlignment,
  readAlignmentGraph,
  readAlignmentScore,
  removeGoalDependency,
  removeKeyResultDependency,
  setDependencyProvider,
  setDependencyRiskOwner,
} from "./alignment.ts";
import {
  createApiToken,
  decideDevice,
  listMyTokens,
  readPendingDevice,
  revokeApiToken,
} from "./api-tokens.ts";
import {
  exportAudit,
  listAudit,
  listAuditNamesAction,
  verifyAudit,
} from "./audit.ts";
import {
  buyCredits,
  changeBillingPlan,
  openPortal,
  readBilling,
  settleEnded,
  startCheckout,
} from "./billing.ts";
import {
  claimUpload,
  getBlobForDownload,
  prepareImport,
  prepareUpload,
  reapOrphanedBlobs,
} from "./blobs.ts";
import {
  raiseBlocker,
  readBlockerBoard,
  summariseBlockers,
} from "./blocker-board.ts";
import {
  connect as connectChannel,
  disconnect as disconnectChannel,
  linkIdentity,
  listConnections,
  listIdentities,
  listMessages,
  mySettings,
  readTemplateMappings,
  readTemplates,
  removeTemplateMapping,
  saveTemplateMapping,
  send as sendChannelMessage,
  startLink,
  sweepMessageLogRetention,
  syncTemplates,
  testSend,
  unlinkIdentity,
} from "./channels.ts";
import {
  acknowledgeCheckIn,
  castConfidenceVote,
  deleteCheckIn,
  editCheckIn,
  importCheckIn,
  importValue,
  listCheckIns,
  publishCheckIn,
  publishDraftedCheckIn,
  readConfidenceVotes,
  readMyStreak,
  revealConfidenceVotes,
  startCheckIn,
} from "./check-ins.ts";
import { answerCoachMention, mentionableAgents } from "./coach-mention.ts";
import {
  addReactionAction,
  createCommentAction,
  deleteCommentAction,
  importCommentAction,
  listCommentsAction,
  listReactionsAction,
  previewNotifyAction,
  removeReactionAction,
  replaceImportedBodyAction,
  updateCommentAction,
} from "./comments.ts";
import {
  listWorkspaceConnections,
  revokeConnectionAsAdmin,
  sweepToolCalls,
} from "./connections-admin.ts";
import {
  ask,
  completeRun,
  deleteThread,
  rateAnswer,
  readAvailability,
  readThread,
  readThreads,
  recordAnswer,
  stopRun,
  unrateAnswer,
} from "./copilot.ts";
import {
  applyProposal,
  dismissProposal,
  readProposals,
  recordProposal,
  undoProposal,
} from "./copilot-proposals.ts";
import {
  addIssue,
  addPriority,
  distributePack,
  publishCycle,
  readWorkflow,
  setBaselineHealth,
  setCapacityNotes,
  setFocusKeyResults,
  setIssueImpact,
  setPackItem,
  setRevalidation,
} from "./cycle-workflow.ts";
import {
  archiveCycle,
  closeCycle,
  createCycle,
  ensureCurrentCycle,
  feedForwardCycle,
  listCycles,
  readAnnualFrame,
  readAnnualObjectives,
  readCurrentCycle,
  readCycleLevels,
  readCycleRules,
  readCycleSetupAccess,
  readRhythmSettings,
  readScorecard,
  setAnnualFrame,
  setCycleClosing,
  snapshotCycle,
  updateCycle,
  updateRhythmSettings,
} from "./cycles.ts";
import type { ActionCallContext, ActionDefinition } from "./define.ts";
import { listDeletedItems } from "./deleted-items.ts";
import { postDigest } from "./digest-posts.ts";
import { createDirectoryToken } from "./directory-token.ts";
import {
  attachFile,
  createDocument,
  deleteDocument,
  detachFile,
  listAttachments,
  listDocuments,
  publishDocument,
  readDocument,
  readDocumentDifference,
  restoreDocument,
  updateDocument,
} from "./documents.ts";
import { exportList, listMyExports } from "./exports.ts";
import { parseListFilter } from "./filter-assist.ts";
import {
  draftObjective,
  suggestMeasure,
  suggestParent,
} from "./goal-assists.ts";
import { checkDraft } from "./goal-check.ts";
import { approveDraft, publishDraft } from "./goal-drafts.ts";
import { setGoalKind } from "./goal-kind.ts";
import { moveGoalToSpace } from "./goal-move.ts";
import { readGoalRelations } from "./goal-relations.ts";
import {
  changeKeyResultTarget,
  readTargetHistory,
  restoreKeyResult,
} from "./goal-targets.ts";
import {
  patchGoal,
  patchKeyResult,
  placeGoal,
  placeKeyResult,
  readCreationPolicy,
  readGoalCreateAccess,
  readGoalTree,
  readKeyResultCreateAccess,
} from "./goal-tree.ts";
import {
  closeGoal,
  createGoal,
  createKeyResult,
  deleteGoal,
  goalReviewDecision,
  linkKeyResultKpi,
  listDueGoals,
  listGoals,
  moveGoalToCycle,
  readGoal,
  readKeyResultHistory,
  reassignGoalRole,
  recordKeyResultValue,
  removeKeyResult,
  reopenGoal,
  restoreGoal,
  rewriteKeyResult,
  stopGoal,
  unlinkKeyResultKpi,
  updateGoal,
  updateKeyResult,
  updateKeyResultConfidence,
} from "./goals.ts";
import {
  finishImportRun,
  listImportRuns,
  previewImportTable,
  proposeImportMapping,
  runImportTable,
  startImportRun,
} from "./imports.ts";
import {
  flowyteamConnect,
  flowyteamConnection,
  flowyteamDisconnect,
  flowyteamFinishConnect,
  flowyteamPeople,
  flowyteamPreview,
  flowyteamRun,
} from "./imports-flowyteam.ts";
import {
  createInitiative,
  deleteInitiative,
  linkInitiativeKeyResult,
  listInitiatives,
  readCapacity,
  readInitiative,
  readInitiativeKeyResults,
  restoreInitiative,
  unlinkInitiativeKeyResult,
  updateInitiative,
} from "./initiatives.ts";
import {
  finishInstanceSetup,
  renameInstanceAction,
  setInstanceAgentSignIn,
  setInstanceEmailVerification,
  setInstanceLanguage,
  setInstanceRegistrationPolicy,
} from "./instance.ts";
import {
  acceptLink,
  createPersonalLink,
  createWorkspaceLink,
  joinByTrustedDomain,
  listInvitations,
  revokeLink,
} from "./invitations.ts";
import { suggestKpi } from "./kpi-assist.ts";
import {
  createKpi,
  createKpiCategory,
  createKpiTree,
  deleteKpiRecord,
  importKpiShare,
  launchKpiRecovery,
  listKpis,
  readKpiDetail,
  readKpiGrid,
  readKpiShares,
  readKpiTree,
  readRecoveryBoard,
  readRecoveryDraft,
  readSpaceKpiTrees,
  recordKpiResponse,
  recordKpiValue,
  setKpiFormulaAction,
  shareKpi,
  unshareKpi,
  updateKpi,
} from "./kpis.ts";
import { readLeave, setMemberLeave, setOwnLeave } from "./leave.ts";
import {
  drainNotificationBatches,
  getNotificationSettings,
  importWatcher,
  listNotifications,
  markNotificationRead,
  notificationReasonCounts,
  readSubscription,
  snoozeNotification,
  toggleSubscription,
  unreadNotificationCount,
  updateOwnNotificationSettings,
} from "./notifications.ts";
import {
  listNudgeRules,
  listNudges,
  nudgeVolume,
  runNudges,
  setNudgeRule,
  snoozeNudge,
} from "./nudges.ts";
import { listMyConnections, revokeConnection } from "./oauth-connections.ts";
import { workspaceOverview } from "./overview.ts";
import {
  convertToGuest,
  directory,
  eraseMember,
  exportMine,
  importMember,
  orgChart,
  possibleManagersFor,
  readMember,
  restoreMember,
  setAdministrator,
  suspendMember,
  updateMember,
  updateOwnProfile,
} from "./people.ts";
import { exportArchive, importArchive, listArchives } from "./portability.ts";
import {
  applyPracticeProfile,
  readPractice,
  updatePractice,
} from "./practice.ts";
import {
  applyAgentProposal,
  dismissAgentProposal,
} from "./proposal-decisions.ts";
import { reviewInbox } from "./review.ts";
import {
  clusterRetroNotes,
  draftMinutes,
  draftRetrospective,
  narrateDiagnostic,
} from "./review-assists.ts";
import { narrateDigest, narrateTrend, readDigest } from "./rhythm-assists.ts";
import {
  assignRole,
  createRole,
  deleteRole,
  listRoles,
  setRolePermission,
} from "./roles.ts";
import { removeSample, sampleRemovalPreview } from "./sample-removal.ts";
import {
  currentCeiling,
  ScopeCeilingRefused,
  withCeiling,
} from "./scope-ceiling.ts";
import {
  findEntities,
  readPaletteJump,
  readRecent,
  runSearch,
} from "./search.ts";
import {
  addRetroNote,
  addReviewAction,
  addStageMinute,
  advanceStage,
  bookCycleSessions,
  captureLearning,
  carriedCommitments,
  castRetroVote,
  castSessionVote,
  closeSession,
  closeSessionCommitments,
  completeReviewAction,
  confidenceTrend,
  confirmSessionConfidence,
  createSession,
  createSessionBlocker,
  decideObjective,
  decisionsForCycle,
  decisionsForGoal,
  giveKudos,
  givePulse,
  listMySessions,
  listParticipants,
  listSessionCommitments,
  listSessions,
  openSession,
  passMic,
  readDiagnostic,
  readForward,
  readManagementRetro,
  readMinutes,
  readMonthlyRecord,
  readNarratives,
  readProcessHealth,
  readRecognition,
  readReset,
  readRetro,
  readRoomPulse,
  readRootCauses,
  readScoringStatus,
  readSession,
  readSessionLowScores,
  readStageCompletion,
  readStreak,
  reassignSessionBlocker,
  recordDecision,
  recordDiagnostic,
  removeRetroNote,
  resolveSessionBlocker,
  revealObjectiveScore,
  revealSessionVotes,
  scoreKeyResult,
  sessionBlockerStatus,
  sessionConfidenceStatus,
  sessionVotes,
  setCoordinatorNote,
  setManagementAnswer,
  setNarrative,
  setRootCause,
  setSessionCommitments,
  setSessionNextAction,
  setSessionWins,
  setShifts,
  setStageNote,
  setTrend,
  skipSession,
  submitProcessHealth,
} from "./sessions.ts";
import {
  readSettingsForMember,
  readWorkspaceSettings,
  resetWorkspaceSettings,
  setWorkspaceBrandingImage,
  updateWorkspaceBranding,
  updateWorkspaceGeneralSettings,
  updateWorkspaceLimits,
} from "./settings.ts";
import { setupChecklist } from "./setup-checklist.ts";
import {
  addSpaceMember,
  archiveSpace,
  createSpace,
  joinSpace,
  leaveSpace,
  listSpaces,
  readSpace,
  readSpaceCreationAccess,
  readSpaceHolidays,
  removeSpaceMember,
  setSpaceHolidays,
  setSpaceMemberRole,
  updateSpace,
  updateSpaceSettings,
} from "./spaces.ts";
import {
  createSSOConnectionAction,
  listSSOConnections,
  removeSSOConnection,
  setSSOConnectionEnabled,
  updateSSOConnection,
} from "./sso.ts";
import {
  listSSODomains,
  markSSODomainVerified,
  startSSODomainVerification,
  verifySSODomain,
} from "./sso-domains.ts";
import {
  addChecklistItem,
  assignTask,
  createTask,
  deleteTask,
  listTasks,
  moveTask,
  readBoard,
  readLinkedWork,
  readTask,
  removeChecklistItem,
  restoreTask,
  setChecklistItem,
  unassignTask,
  updateTask,
} from "./tasks.ts";
import { applyStartingTemplate } from "./templates.ts";
import { finishOwnTour, readOwnTour } from "./tour.ts";
import {
  createWebhook,
  listWebhookDeliveries,
  listWebhooks,
  redeliverWebhook,
  removeWebhook,
  rotateWebhookSecret,
  testWebhook,
  updateWebhook,
} from "./webhooks.ts";
import { decomposeKeyResult, summariseThread } from "./work-assists.ts";
import {
  changeWorkspacePlan,
  finishOnboarding,
  provisionWorkspace,
  renameWorkspace,
  reopenOnboarding,
  setWorkspaceLifecycle,
  setWorkspaceState,
} from "./workspace.ts";

/**
 * The registry, keyed by name so the typed client can infer an action's input
 * and output from the name alone.
 */
export const ACTION_MAP = {
  "workspace.overview": workspaceOverview,
  "workspace.deletedItems": listDeletedItems,
  "workspace.rename": renameWorkspace,
  "workspace.finishOnboarding": finishOnboarding,
  "workspace.applyStartingTemplate": applyStartingTemplate,
  "workspace.sampleRemovalPreview": sampleRemovalPreview,
  "workspace.removeSample": removeSample,
  "workspace.setupChecklist": setupChecklist,
  "workspace.reopenOnboarding": reopenOnboarding,
  "workspace.changePlan": changeWorkspacePlan,
  "billing.summary": readBilling,
  "billing.startCheckout": startCheckout,
  "billing.openPortal": openPortal,
  "billing.buyCredits": buyCredits,
  "billing.changePlan": changeBillingPlan,
  "billing.settleEnded": settleEnded,
  "workspace.setLifecycle": setWorkspaceLifecycle,
  "workspace.setState": setWorkspaceState,
  "workspace.provision": provisionWorkspace,
  "instance.finishSetup": finishInstanceSetup,
  "instance.setRegistrationPolicy": setInstanceRegistrationPolicy,
  "instance.setEmailVerification": setInstanceEmailVerification,
  "instance.rename": renameInstanceAction,
  "instance.setLanguage": setInstanceLanguage,
  "instance.setAgentSignIn": setInstanceAgentSignIn,
  "people.updateOwnProfile": updateOwnProfile,
  "people.readOwnTour": readOwnTour,
  "people.finishOwnTour": finishOwnTour,
  "people.exportMine": exportMine,
  "people.importMember": importMember,
  "people.updateMember": updateMember,
  "people.setAdministrator": setAdministrator,
  "people.suspend": suspendMember,
  "people.restore": restoreMember,
  "people.convertToGuest": convertToGuest,
  "people.erase": eraseMember,
  "people.directory": directory,
  "people.readMember": readMember,
  "people.orgChart": orgChart,
  "people.possibleManagers": possibleManagersFor,
  "invitations.list": listInvitations,
  "invitations.createWorkspaceLink": createWorkspaceLink,
  "invitations.createPersonalLink": createPersonalLink,
  "invitations.revokeLink": revokeLink,
  "invitations.acceptLink": acceptLink,
  "invitations.joinByTrustedDomain": joinByTrustedDomain,
  "channels.listConnections": listConnections,
  "channels.connect": connectChannel,
  "channels.disconnect": disconnectChannel,
  "channels.listIdentities": listIdentities,
  "channels.linkIdentity": linkIdentity,
  "channels.startLink": startLink,
  "channels.unlinkIdentity": unlinkIdentity,
  "channels.send": sendChannelMessage,
  "channels.listMessages": listMessages,
  "channels.sweepMessageLog": sweepMessageLogRetention,
  "channels.mySettings": mySettings,
  "channels.testSend": testSend,
  "channels.templates": readTemplates,
  "channels.syncTemplates": syncTemplates,
  "channels.templateMappings": readTemplateMappings,
  "channels.saveTemplateMapping": saveTemplateMapping,
  "channels.removeTemplateMapping": removeTemplateMapping,
  "connections.mine": listMyConnections,
  "connections.revoke": revokeConnection,
  // Plan 0.7.0 A4: the administrator's view, browser only.
  "connections.list": listWorkspaceConnections,
  "connections.revokeAsAdmin": revokeConnectionAsAdmin,
  // Plan 0.7.0 A2: the tool call record's retention, run daily.
  "connections.sweepToolCalls": sweepToolCalls,
  // Plan 0.7.0 D5: outbound webhooks, an administrator's, never an agent's.
  "webhooks.list": listWebhooks,
  "webhooks.create": createWebhook,
  "webhooks.update": updateWebhook,
  "webhooks.rotateSecret": rotateWebhookSecret,
  "webhooks.remove": removeWebhook,
  "webhooks.test": testWebhook,
  "webhooks.deliveries": listWebhookDeliveries,
  "webhooks.redeliver": redeliverWebhook,
  // Plan 0.7.0 A2: a member's own agent calls, and the admin totals.
  "connections.toolCalls": listOwnToolCalls,
  "ai.readToolCallSummary": readToolCallSummary,
  "ai.answerRatings": listAnswerRatings,
  "tokens.mine": listMyTokens,
  "tokens.create": createApiToken,
  "tokens.revoke": revokeApiToken,
  "tokens.pendingDevice": readPendingDevice,
  "tokens.approveDevice": decideDevice,
  "copilot.ask": ask,
  "copilot.completeRun": completeRun,
  "copilot.stopRun": stopRun,
  "copilot.recordAnswer": recordAnswer,
  "copilot.thread": readThread,
  "copilot.threads": readThreads,
  "copilot.availability": readAvailability,
  "copilot.recordProposal": recordProposal,
  "copilot.proposals": readProposals,
  "copilot.applyProposal": applyProposal,
  "copilot.dismissProposal": dismissProposal,
  "copilot.undoProposal": undoProposal,
  "copilot.deleteThread": deleteThread,
  "copilot.rate": rateAnswer,
  "copilot.unrate": unrateAnswer,
  "blobs.prepareUpload": prepareUpload,
  "blobs.reapOrphans": reapOrphanedBlobs,
  // P6-T04c. Reserves a blob for a file an import found, keeping its uploader.
  "blobs.prepareImport": prepareImport,
  "blobs.claimUpload": claimUpload,
  "blobs.getForDownload": getBlobForDownload,
  "notifications.drainBatches": drainNotificationBatches,
  "notifications.list": listNotifications,
  "notifications.unreadCount": unreadNotificationCount,
  "notifications.reasonCounts": notificationReasonCounts,
  "notifications.markRead": markNotificationRead,
  "notifications.snooze": snoozeNotification,
  "notifications.getSettings": getNotificationSettings,
  "notifications.updateSettings": updateOwnNotificationSettings,
  "subscriptions.read": readSubscription,
  "subscriptions.toggle": toggleSubscription,
  // P6-T04b. Restores a watcher an import found, by name.
  "subscriptions.importWatcher": importWatcher,
  "activities.goalFeed": goalFeed,
  "activities.profileFeed": profileFeed,
  "activities.spaceFeed": spaceFeed,
  "activities.workspaceFeed": workspaceFeed,
  // P6-T05a. The whole workspace as one sealed, checksummed file (§7.3).
  "workspace.exportArchive": exportArchive,
  "workspace.listArchives": listArchives,
  // P6-T05b. An archive into another instance (§7.3).
  "workspace.importArchive": importArchive,
  // P8-T10. The audit trail, filtered out as a file, and the chain checked.
  "audit.export": exportAudit,
  "audit.verify": verifyAudit,
  // Completeness review L-19. The trail read a page at a time, for the screen.
  "audit.list": listAudit,
  // guided-inputs §4.11. The names the filter offers, read from the trail.
  "audit.names": listAuditNamesAction,
  "settings.readWorkspaceSettings": readWorkspaceSettings,
  // P8-G05. The member-visible half, so an ordinary member is not refused on
  // their own Overview by an admin read.
  "settings.readForMember": readSettingsForMember,
  "settings.updateWorkspaceGeneral": updateWorkspaceGeneralSettings,
  "settings.updateWorkspaceBranding": updateWorkspaceBranding,
  // Plan 0.7.0 B10: the five limits nothing could write.
  "settings.updateWorkspaceLimits": updateWorkspaceLimits,
  "settings.setWorkspaceBrandingImage": setWorkspaceBrandingImage,
  "settings.resetWorkspaceSettings": resetWorkspaceSettings,
  "ai.readProviderConfig": readProviderConfig,
  // P8-G05. One boolean, so a member screen never asks the admin read.
  "ai.readAvailability": readAiAvailability,
  "ai.updateProviderConfig": updateProviderConfig,
  "ai.setWorkspaceCredential": setWorkspaceCredential,
  "ai.recordCredentialCheck": recordWorkspaceCredentialCheck,
  "ai.removeWorkspaceCredential": removeWorkspaceCredential,
  "ai.setPersonalCredential": setPersonalCredential,
  "ai.removePersonalCredential": removePersonalCredential,
  "ai.readOwnCredentialStatus": readOwnCredentialStatus,
  "ai.rotateCredentials": rotateCredentials,
  "ai.readModelCatalog": readModelCatalog,
  "ai.addCustomModel": addCustomModel,
  "ai.updateCustomModel": updateCustomModel,
  "ai.removeCustomModel": removeCustomModel,
  "ai.readTierRouting": readTierRouting,
  "ai.setTierPolicy": setTierPolicy,
  "ai.removeTierPolicy": removeTierPolicy,
  "ai.readFeatureSettings": readFeatureSettings,
  "ai.updateFeatureSetting": updateFeatureSetting,
  "ai.readPrompt": readPrompt,
  "ai.updatePrompt": updatePrompt,
  "ai.restorePrompt": restorePrompt,
  "ai.readBudgets": readBudgets,
  "ai.setBudget": setBudget,
  "ai.removeBudget": removeBudget,
  "ai.readUsageSummary": readUsageSummary,
  "ai.readPrivacySettings": readPrivacySettings,
  "ai.updatePrivacySettings": updatePrivacySettings,
  // Single sign-on connections. Adding one is still `POST /api/v1/admin/sso`,
  // which predates these; changing, switching and removing one are here.
  "directory.createToken": createDirectoryToken,
  "sso.listConnections": listSSOConnections,
  "sso.createConnection": createSSOConnectionAction,
  "sso.updateConnection": updateSSOConnection,
  "sso.setConnectionEnabled": setSSOConnectionEnabled,
  "sso.removeConnection": removeSSOConnection,
  "sso.listDomains": listSSODomains,
  "sso.startDomainVerification": startSSODomainVerification,
  "sso.verifyDomain": verifySSODomain,
  "sso.markDomainVerified": markSSODomainVerified,
  "agents.list": readAgents,
  "agents.create": createAgent,
  "agents.setAutonomy": setAgentAutonomy,
  "agents.setEnabled": setAgentEnabled,
  "agents.bindScope": bindAgentScope,
  "agents.startRun": startAgentRun,
  "agents.readRun": readAgentRun,
  "agents.cancelRun": cancelAgentRun,
  "agents.runChampion": runChampion,
  "agents.runCoach": runCoach,
  "agents.answerMention": answerCoachMention,
  "agents.mentionable": mentionableAgents,
  "agents.listRuns": listAgentRuns,
  "agents.instructions": readAgentInstructions,
  "agents.setInstructions": setAgentInstructions,
  "agents.restoreInstructions": restoreAgentInstructions,
  "agents.planRun": planAgentRun,
  "proposals.list": listProposedChanges,
  "proposals.bulkApply": bulkApplyProposedChanges,
  "proposals.bulkDismiss": bulkDismissProposedChanges,
  "proposals.apply": applyAgentProposal,
  "proposals.dismiss": dismissAgentProposal,
  "spaces.list": listSpaces,
  "spaces.creationAccess": readSpaceCreationAccess,
  "spaces.read": readSpace,
  "spaces.create": createSpace,
  "spaces.update": updateSpace,
  "spaces.updateSettings": updateSpaceSettings,
  "spaces.setHolidays": setSpaceHolidays,
  "spaces.holidays": readSpaceHolidays,
  "people.setLeave": setOwnLeave,
  "people.setMemberLeave": setMemberLeave,
  "people.leave": readLeave,
  "spaces.archive": archiveSpace,
  "spaces.addMember": addSpaceMember,
  "spaces.setMemberRole": setSpaceMemberRole,
  "spaces.removeMember": removeSpaceMember,
  "spaces.join": joinSpace,
  "spaces.leave": leaveSpace,
  "cycles.list": listCycles,
  "cycles.levelsInUse": readCycleLevels,
  "cycles.rules": readCycleRules,
  "cycles.current": readCurrentCycle,
  "cycles.setupAccess": readCycleSetupAccess,
  "cycles.ensureCurrent": ensureCurrentCycle,
  "cycles.create": createCycle,
  "cycles.update": updateCycle,
  "cycles.setClosing": setCycleClosing,
  "cycles.archive": archiveCycle,
  "cycles.snapshot": snapshotCycle,
  "cycles.feedForward": feedForwardCycle,
  "cycles.close": closeCycle,
  "cycles.scorecard": readScorecard,
  "roles.list": listRoles,
  "roles.setPermission": setRolePermission,
  "roles.create": createRole,
  "roles.delete": deleteRole,
  "roles.assign": assignRole,
  "rhythm.read": readRhythmSettings,
  "rhythm.update": updateRhythmSettings,
  "practice.read": readPractice,
  "practice.update": updatePractice,
  "practice.applyProfile": applyPracticeProfile,
  "frame.annualObjectives": readAnnualObjectives,
  "frame.read": readAnnualFrame,
  "frame.set": setAnnualFrame,
  "workflow.read": readWorkflow,
  "workflow.setPackItem": setPackItem,
  "workflow.distributePack": distributePack,
  "workflow.addIssue": addIssue,
  "workflow.setIssueImpact": setIssueImpact,
  "workflow.addPriority": addPriority,
  "workflow.setRevalidation": setRevalidation,
  "workflow.setBaselineHealth": setBaselineHealth,
  "workflow.setCapacityNotes": setCapacityNotes,
  "workflow.setFocusKeyResults": setFocusKeyResults,
  "workflow.publish": publishCycle,
  "documents.list": listDocuments,
  "documents.read": readDocument,
  "documents.difference": readDocumentDifference,
  "documents.create": createDocument,
  "documents.update": updateDocument,
  "documents.publish": publishDocument,
  "documents.delete": deleteDocument,
  "documents.restore": restoreDocument,
  "attachments.list": listAttachments,
  "attachments.attach": attachFile,
  "attachments.detach": detachFile,
  "search.query": runSearch,
  "search.jump": readPaletteJump,
  "search.entities": findEntities,
  "search.recent": readRecent,
  "exports.list": exportList,
  "exports.mine": listMyExports,
  "imports.listRuns": listImportRuns,
  "imports.proposeMapping": proposeImportMapping,
  "imports.previewTable": previewImportTable,
  "imports.runTable": runImportTable,
  "imports.startRun": startImportRun,
  "imports.finishRun": finishImportRun,
  "imports.flowyteamConnection": flowyteamConnection,
  "imports.flowyteamConnect": flowyteamConnect,
  "imports.flowyteamFinishConnect": flowyteamFinishConnect,
  "imports.flowyteamDisconnect": flowyteamDisconnect,
  "imports.flowyteamPeople": flowyteamPeople,
  "imports.flowyteamPreview": flowyteamPreview,
  "imports.flowyteamRun": flowyteamRun,
  "tasks.board": readBoard,
  "tasks.list": listTasks,
  "tasks.read": readTask,
  "tasks.create": createTask,
  "tasks.update": updateTask,
  "tasks.move": moveTask,
  "tasks.assign": assignTask,
  "tasks.unassign": unassignTask,
  "tasks.addChecklistItem": addChecklistItem,
  "tasks.setChecklistItem": setChecklistItem,
  "tasks.removeChecklistItem": removeChecklistItem,
  "tasks.delete": deleteTask,
  "tasks.restore": restoreTask,
  "tasks.linkedWork": readLinkedWork,
  "initiatives.list": listInitiatives,
  "initiatives.read": readInitiative,
  "initiatives.keyResults": readInitiativeKeyResults,
  "initiatives.create": createInitiative,
  "initiatives.update": updateInitiative,
  "initiatives.delete": deleteInitiative,
  "initiatives.restore": restoreInitiative,
  "initiatives.linkKeyResult": linkInitiativeKeyResult,
  "initiatives.unlinkKeyResult": unlinkInitiativeKeyResult,
  "initiatives.capacity": readCapacity,
  "goals.list": listGoals,
  "goals.read": readGoal,
  "goals.create": createGoal,
  "goals.update": updateGoal,
  "goals.close": closeGoal,
  "goals.delete": deleteGoal,
  "goals.restore": restoreGoal,
  "goals.reviewDecision": goalReviewDecision,
  "goals.reopen": reopenGoal,
  "goals.stop": stopGoal,
  "goals.reassignRole": reassignGoalRole,
  "goals.moveToCycle": moveGoalToCycle,
  "goals.addKeyResult": createKeyResult,
  "goals.updateKeyResult": updateKeyResult,
  "goals.tree": readGoalTree,
  "goals.creationPolicy": readCreationPolicy,
  "goals.createAccess": readGoalCreateAccess,
  "goals.keyResultCreateAccess": readKeyResultCreateAccess,
  "goals.place": placeGoal,
  "goals.placeKeyResult": placeKeyResult,
  "goals.patch": patchGoal,
  "goals.patchKeyResult": patchKeyResult,
  "goals.changeTarget": changeKeyResultTarget,
  "goals.setKind": setGoalKind,
  "goals.moveToSpace": moveGoalToSpace,
  "goals.publishDraft": publishDraft,
  "goals.approveDraft": approveDraft,
  "goals.targetHistory": readTargetHistory,
  "goals.restoreKeyResult": restoreKeyResult,
  "goals.recordValue": recordKeyResultValue,
  "goals.updateConfidence": updateKeyResultConfidence,
  "goals.removeKeyResult": removeKeyResult,
  "goals.linkKpi": linkKeyResultKpi,
  "goals.unlinkKpi": unlinkKeyResultKpi,
  "goals.keyResultHistory": readKeyResultHistory,
  "goals.due": listDueGoals,
  "goals.myStreak": readMyStreak,
  "goals.checkIns": listCheckIns,
  "goals.rewriteKeyResult": rewriteKeyResult,
  "goals.draftObjective": draftObjective,
  "goals.suggestMeasure": suggestMeasure,
  "goals.suggestParent": suggestParent,
  "goals.parseFilter": parseListFilter,
  // §2.4's decomposition, which no task had built (completeness review M-09).
  "goals.decomposeKeyResult": decomposeKeyResult,
  "goals.startCheckIn": startCheckIn,
  "goals.publishCheckIn": publishCheckIn,
  "goals.importCheckIn": importCheckIn,
  "goals.importValue": importValue,
  "goals.publishDraftedCheckIn": publishDraftedCheckIn,
  "goals.editCheckIn": editCheckIn,
  "goals.deleteCheckIn": deleteCheckIn,
  "goals.acknowledgeCheckIn": acknowledgeCheckIn,
  "goals.vote": castConfidenceVote,
  "goals.revealVotes": revealConfidenceVotes,
  "goals.readVotes": readConfidenceVotes,
  "goals.addDependency": addGoalDependency,
  "goals.removeDependency": removeGoalDependency,
  "goals.addKeyResultDependency": addKeyResultDependency,
  "goals.confirmDependency": confirmKeyResultDependency,
  "goals.setDependencyRiskOwner": setDependencyRiskOwner,
  "goals.setDependencyProvider": setDependencyProvider,
  "goals.escalateDependency": escalateDependency,
  "goals.removeKeyResultDependency": removeKeyResultDependency,
  "alignment.read": readAlignment,
  "alignment.score": readAlignmentScore,
  "alignment.graph": readAlignmentGraph,
  "goals.relations": readGoalRelations,
  "kpis.createCategory": createKpiCategory,
  "kpis.create": createKpi,
  "kpis.record": recordKpiValue,
  "kpis.deleteRecord": deleteKpiRecord,
  "kpis.grid": readKpiGrid,
  "kpis.list": listKpis,
  "kpis.setFormula": setKpiFormulaAction,
  "kpis.createTree": createKpiTree,
  "kpis.launchRecovery": launchKpiRecovery,
  "kpis.recordResponse": recordKpiResponse,
  "kpis.recoveryDraft": readRecoveryDraft,
  "kpis.recoveryBoard": readRecoveryBoard,
  "kpis.tree": readKpiTree,
  "kpis.spaceTrees": readSpaceKpiTrees,
  "kpis.detail": readKpiDetail,
  "kpis.shares": readKpiShares,
  "kpis.share": shareKpi,
  "kpis.unshare": unshareKpi,
  "kpis.importShare": importKpiShare,
  "kpis.update": updateKpi,
  "alignment.dismissFinding": dismissAlignmentFinding,
  "alignment.applyFinding": applyAlignmentFinding,
  "review.inbox": reviewInbox,
  // Comments and reactions (P3-T16)
  "comments.list": listCommentsAction,
  // §2.4's thread summary (completeness review M-09).
  "comments.summarise": summariseThread,
  "comments.create": createCommentAction,
  // P6-T04b. A comment an import found, kept as its author wrote it.
  "comments.importComment": importCommentAction,
  // P6-T04c. The second phase of the reference rewrite: an imported body
  // gains the attachments its inline images became.
  "comments.replaceImportedBody": replaceImportedBodyAction,
  "comments.update": updateCommentAction,
  "comments.delete": deleteCommentAction,
  "comments.previewNotify": previewNotifyAction,
  "nudges.run": runNudges,
  "nudges.rules": listNudgeRules,
  "nudges.setRule": setNudgeRule,
  "nudges.list": listNudges,
  "nudges.snooze": snoozeNudge,
  "nudges.volume": nudgeVolume,
  "reactions.list": listReactionsAction,
  "reactions.add": addReactionAction,
  "reactions.remove": removeReactionAction,
  // Sessions (P4-T07a)
  "sessions.create": createSession,
  "sessions.bookCycle": bookCycleSessions,
  "sessions.open": openSession,
  "sessions.advanceStage": advanceStage,
  "sessions.skip": skipSession,
  "sessions.close": closeSession,
  "sessions.read": readSession,
  "sessions.list": listSessions,
  "sessions.mine": listMySessions,
  "sessions.participants": listParticipants,
  // Confidence round (P4-T07b)
  "sessions.castVote": castSessionVote,
  "sessions.revealVotes": revealSessionVotes,
  "sessions.confirmConfidence": confirmSessionConfidence,
  "sessions.votes": sessionVotes,
  "sessions.confidenceStatus": sessionConfidenceStatus,
  // Blockers (P4-T07c)
  "sessions.setNextAction": setSessionNextAction,
  "sessions.setWins": setSessionWins,
  "sessions.lowScores": readSessionLowScores,
  "sessions.createBlocker": createSessionBlocker,
  "sessions.resolveBlocker": resolveSessionBlocker,
  "sessions.reassignBlocker": reassignSessionBlocker,
  "sessions.blockerStatus": sessionBlockerStatus,
  "blockers.board": readBlockerBoard,
  "blockers.raise": raiseBlocker,
  "goals.checkDraft": checkDraft,
  "blockers.summarise": summariseBlockers,
  // Commitments, digest, streaks (P4-T08)
  "sessions.setCommitments": setSessionCommitments,
  "sessions.closeCommitments": closeSessionCommitments,
  "sessions.carriedCommitments": carriedCommitments,
  "sessions.confidenceTrend": confidenceTrend,
  "sessions.listCommitments": listSessionCommitments,
  "sessions.setCoordinatorNote": setCoordinatorNote,
  "sessions.postDigest": postDigest,
  "sessions.readStreak": readStreak,
  "sessions.digest": readDigest,
  "sessions.narrateDigest": narrateDigest,
  "kpis.narrateTrend": narrateTrend,
  "kpis.suggest": suggestKpi,

  "sessions.addMinute": addStageMinute,
  "sessions.givePulse": givePulse,
  "sessions.scoreKeyResult": scoreKeyResult,
  "sessions.revealObjectiveScore": revealObjectiveScore,
  "sessions.passMic": passMic,
  "sessions.setNarrative": setNarrative,
  "sessions.narratives": readNarratives,
  "sessions.giveKudos": giveKudos,
  "sessions.recognition": readRecognition,
  "sessions.addRetroNote": addRetroNote,
  "sessions.removeRetroNote": removeRetroNote,
  "sessions.castRetroVote": castRetroVote,
  "sessions.retro": readRetro,
  "sessions.setManagementAnswer": setManagementAnswer,
  "sessions.managementRetro": readManagementRetro,
  "sessions.setRootCause": setRootCause,
  "sessions.rootCauses": readRootCauses,
  "sessions.submitProcessHealth": submitProcessHealth,
  "sessions.processHealth": readProcessHealth,
  "sessions.recordDiagnostic": recordDiagnostic,
  "sessions.diagnostic": readDiagnostic,
  "sessions.clusterRetro": clusterRetroNotes,
  "sessions.narrateDiagnostic": narrateDiagnostic,
  "sessions.draftMinutes": draftMinutes,
  "goals.draftRetrospective": draftRetrospective,
  "sessions.decideObjective": decideObjective,
  "sessions.reset": readReset,
  "sessions.captureLearning": captureLearning,
  "sessions.addAction": addReviewAction,
  "sessions.completeAction": completeReviewAction,
  "sessions.forward": readForward,
  "sessions.minutes": readMinutes,
  "sessions.scoringStatus": readScoringStatus,
  // Each stage's completion condition, shown and not enforced (plan 0.7.0, S1).
  "sessions.stageCompletion": readStageCompletion,
  "sessions.roomPulse": readRoomPulse,
  "sessions.setStageNote": setStageNote,

  "sessions.setTrend": setTrend,
  "sessions.setShifts": setShifts,
  "sessions.recordDecision": recordDecision,
  "sessions.monthlyRecord": readMonthlyRecord,
  "decisions.forGoal": decisionsForGoal,
  "decisions.forCycle": decisionsForCycle,
} as const;

export type ActionName = keyof typeof ACTION_MAP;

export const ACTIONS: readonly ActionDefinition[] = Object.values(
  ACTION_MAP,
) as unknown as readonly ActionDefinition[];

export function actionNames(): ActionName[] {
  return Object.keys(ACTION_MAP) as ActionName[];
}

export function getAction(name: string): ActionDefinition | undefined {
  return (ACTION_MAP as Record<string, ActionDefinition | undefined>)[name];
}

type ActionInput<K extends ActionName> = (typeof ACTION_MAP)[K] extends {
  input: { parse(value: unknown): infer I };
}
  ? I
  : never;

type ActionOutput<K extends ActionName> = Awaited<
  ReturnType<(typeof ACTION_MAP)[K]["handler"]>
>;

/**
 * The internal typed projection: call an action by name and get its own input
 * and output types, not `unknown`.
 *
 * This is what the web app uses. It is deliberately the same entry point the
 * generated surfaces will use, so a bug in permission handling shows up
 * everywhere at once rather than on five surfaces independently.
 */
export async function callAction<K extends ActionName>(
  context: ActionCallContext,
  name: K,
  input: ActionInput<K>,
): Promise<ActionOutput<K>> {
  try {
    return await admitAndCall(context, name, input);
  } catch (error) {
    // **The one door is the one place that sees every unexpected error**
    // (docs/design/error-reporting.md D2, plan 0.7.0 E1). REST, the agent
    // endpoint and the chat commands turn a fault into `internal` before
    // Next could see it, and many server actions answer with a sentence.
    // Held, not sent: the request around this call adds the digest Next
    // shows the person, and a refusal returns from the classifier at once.
    reportError(
      error,
      {
        source: "action",
        action: name,
        workspaceId: context.workspaceId,
        memberId: context.actor.memberId ?? null,
        userId: context.actor.userId ?? null,
      },
      { hold: true },
    );
    throw error;
  }
}

/** Admission, then the measured call: what `callAction` was before E1. */
async function admitAndCall<K extends ActionName>(
  context: ActionCallContext,
  name: K,
  input: ActionInput<K>,
): Promise<ActionOutput<K>> {
  const action = ACTION_MAP[name];
  holdToCeiling(context, name, action as ActionDefinition);
  // A write reached from inside a dry run must be one too (plan D4). A write
  // built from one operation inherits it; any other could commit on its own
  // connection, so the check is refused rather than the write let through.
  if (
    insideDryRun() &&
    (action as ActionDefinition).safety !== "read" &&
    !(action as ActionDefinition).validate
  ) {
    throw new DryRunUnavailable(name);
  }
  // The cast is the one place the registry's heterogeneous shapes meet a
  // single call signature; the public types above keep callers honest.
  const call = () =>
    (action as ActionDefinition).handler(context, input) as Promise<
      ActionOutput<K>
    >;
  return withScopes(context, () =>
    admitted(context, name, action as ActionDefinition, call),
  );
}

/**
 * The token's ceiling, checked before anything runs (token-scope-ceiling.md
 * C1, C2): the call's own scopes where it brings them, otherwise the ceiling
 * of the call that started this one. No token, no ceiling.
 */
function holdToCeiling(
  context: ActionCallContext,
  name: string,
  action: ActionDefinition,
): void {
  const ceiling = context.scopes ?? currentCeiling();
  if (ceiling && !ceiling.includes(action.safety)) {
    throw new ScopeCeilingRefused(name, action.safety, ceiling);
  }
}

/** Runs `fn` under the call's scopes, when it brings any and none is set. */
function withScopes<T>(
  context: ActionCallContext,
  fn: () => Promise<T>,
): Promise<T> {
  return context.scopes && !currentCeiling()
    ? withCeiling(context.scopes, fn)
    : fn();
}

/**
 * A write checked without committing (plan D4, TECHNICAL-PLAN §14 "validation
 * endpoints").
 *
 * The write itself, run as a dry run: the same parse, load, authorisation and
 * checks, then rolled back. So it answers the parsed input with its defaults
 * filled in and the result the write would have returned, or throws exactly
 * what the write would have thrown. Through the same door as `callAction`,
 * admission and measurement included, because it costs what the write costs.
 *
 * Null for an action that cannot be run this way: a read, which commits
 * nothing anyway, and a write whose handler is written by hand rather than
 * built from one operation, which could do work outside the transaction.
 */
export async function validateAction<K extends ActionName>(
  context: ActionCallContext,
  name: K,
  input: unknown,
): Promise<{
  readonly input: ActionInput<K>;
  readonly result: ActionOutput<K>;
} | null> {
  const action = ACTION_MAP[name] as ActionDefinition;
  const validate = action.validate;
  if (!validate) {
    return null;
  }
  holdToCeiling(context, name, action);
  const call = () =>
    validate(context, input) as Promise<{
      readonly input: ActionInput<K>;
      readonly result: ActionOutput<K>;
    }>;
  return withScopes(context, () => admitted(context, name, action, call));
}

/** Admission, then the measured call: the one door every action comes through. */
async function admitted<T>(
  context: ActionCallContext,
  name: ActionName,
  action: ActionDefinition,
  call: () => Promise<T>,
): Promise<T> {
  // Measured here rather than per action, because this is the one door every
  // surface comes through: the web app, the REST projection, the command
  // line, the agent tool catalogue and the chat commands (P7-T06a). An
  // action instrumented at its own definition would be measured once per
  // definition and missed entirely by whichever one forgot.
  // The context wins when it names one, which is how a test measures a single
  // call without touching the process. Otherwise the host's, which is how the
  // other four hundred call sites are measured without being edited.
  // **Admission first, before the span and before the handler** (P8-T06a).
  //
  // The ordering is the design rather than a detail. A limiter that runs
  // after the action has started has already let the action take a pool
  // connection and hold it for the length of its query, which is the
  // resource one tenant takes from another. Refusing here costs the cache
  // round trip and nothing else.
  //
  // It wraps the metrics branch rather than sitting inside it, because an
  // instance that is not measuring itself is still an instance whose tenants
  // share a database. Tying admission to telemetry would mean turning off
  // the meter turned off the protection.
  const admission = context.admission ?? defaultAdmission();
  if (admission === undefined) {
    // Self-hosted with no admission installed. Still track the process-local
    // concurrent-actions counter for the capacity gauge (P8-T06c).
    bumpConcurrentActions(1);
    try {
      return await callMeasured(context, name, action, call);
    } finally {
      bumpConcurrentActions(-1);
    }
  }
  const metrics = context.metrics ?? defaultMetrics();
  const onRefusal = (reason: string): void => {
    metrics.count(METRIC.admissionRefusalsTotal, { reason });
  };
  const release = await admit(admission, context.workspaceId, onRefusal);
  try {
    return await callMeasured(context, name, action, call);
  } finally {
    await release();
  }
}

/**
 * The measured call, which is everything `callAction` used to be.
 *
 * Split out at P8-T06a so admission can wrap it without indenting two
 * hundred lines of comment that explain the measurement.
 */
async function callMeasured<T>(
  context: ActionCallContext,
  name: ActionName,
  action: ActionDefinition,
  call: () => Promise<T>,
): Promise<T> {
  const metrics = context.metrics ?? defaultMetrics();
  if (metrics === NO_METRICS) {
    // The instance is not measuring itself. Skip the timer and the labels
    // rather than paying for them and throwing the answer away.
    return call();
  }

  const started = performance.now();
  let outcome: Outcome = OUTCOME.ok;
  try {
    // One span per action, and it is the root of everything the action does
    // (P7-T06c). The Operation underneath it, the access reads and the
    // outbox row it enqueues all happen inside this call, so they nest
    // without any of them having to know a trace exists. The attributes are
    // the action's own name and its declared level: both fixed by the
    // registry, and a span leaves the host so nothing else may go here.
    return await metrics.span(
      `action ${name}`,
      {
        action: name,
        required: ACCESS_LEVEL_NAMES[action.access] ?? String(action.access),
      },
      call,
    );
  } catch (error) {
    outcome = outcomeOf(error);
    throw error;
  } finally {
    // The action's own name is a label because the set of them is fixed by
    // the registry. Nothing from `input` is, and nothing from `context`:
    // neither the workspace nor the actor may become a label, because both
    // are unbounded and one of them is a person.
    const labels = { action: name, outcome };
    metrics.count(METRIC.actionsTotal, labels);
    metrics.observe(
      METRIC.actionDuration,
      (performance.now() - started) / 1000,
      { action: name },
    );

    // The authorisation series is counted here too rather than down in the
    // access layer, because this is the only place that knows both halves:
    // the level the action declared it needs, and whether the call got past
    // it. Splitting it would mean instrumenting the read path and the write
    // path separately and keeping two counters agreeing about one decision.
    //
    // `required` is the declared level's name, which is one of five. The
    // subject is not a label and never can be: what was refused is an
    // operator's question, which row it was is the member's own business.
    if (outcome === OUTCOME.ok || outcome === OUTCOME.refused) {
      metrics.count(METRIC.authorisationTotal, {
        action: name,
        required: ACCESS_LEVEL_NAMES[action.access] ?? String(action.access),
        outcome,
      });
    }
  }
}

/**
 * Which of the four outcomes an error means.
 *
 * `forbidden` and `not_found` are the access model answering, and the two are
 * counted apart even though the product deliberately returns the same thing
 * to a caller in most cases: an operator watching a spike of refusals needs
 * to know which kind, and the counter never leaves the instance.
 */
function outcomeOf(error: unknown): Outcome {
  if (error instanceof OperationError) {
    return error.code === "forbidden" ? OUTCOME.refused : OUTCOME.notFound;
  }
  return OUTCOME.error;
}
