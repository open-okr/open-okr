/**
 * The instance settings map (TECHNICAL-PLAN §4.2, §4.14).
 *
 * Every instance setting is declared here with a working default, because of
 * the hard rule: nothing must be configured before the product works. A fresh
 * instance with an empty `system_settings` table and no environment beyond
 * `DATABASE_URL` resolves every one of these, and the wizard confirms them
 * rather than demanding them.
 *
 * `environment` names the variable that bootstraps a setting. It is a starting
 * value, not an override: a value written through the wizard or administration
 * wins, so changing a setting in the product survives the next restart.
 */

type InstanceSettingKind = "string" | "number" | "boolean";

export interface InstanceSettingDefinition {
  readonly key: string;
  readonly kind: InstanceSettingKind;
  /** Resolved when nothing is stored and no environment value is present. */
  readonly fallback: unknown;
  /** The bootstrap environment variable, when the setting has one. */
  readonly environment?: string;
  /** Held in the sealed columns rather than `value`. Never returned to a page. */
  readonly secret?: boolean;
  readonly summary: string;
}

/** Marks the wizard finished. Its presence is what "configured" means. */
export const SETUP_COMPLETED_AT = "setup.completed_at";

/**
 * The HMAC of the setup code the server made at first boot, never the code
 * (docs/design/setup-code.md D2, D5). Internal: no screen reads or edits it,
 * and `completeSetup` deletes it, so a claimed instance holds none.
 */
export const SETUP_CODE_HASH = "setup.codeHash";

/**
 * When any of the instance's schedulers last completed a run (plan 0.8.0 H12).
 *
 * A stamp, like the one above, not a setting anybody chooses. Kept in the
 * database so `/api/status` answers the same from every pod: the heartbeat
 * lived in one process's memory, and behind a load balancer the answer
 * depended on which pod replied.
 */
export const SCHEDULER_LAST_RUN_AT = "scheduler.last_run_at";

/**
 * What an instance is called when nobody has named it: the software's own
 * name. Every builder that is handed no name falls back to this one, so the
 * default is written once (completeness review M-33).
 */
export const DEFAULT_INSTANCE_NAME = "OpenOKR";

/**
 * The name a builder that was handed none should use.
 *
 * Here rather than beside the reader in `instance-name.ts`, so a message
 * builder or the contract generator can use it without importing a module
 * that reaches the database.
 */
export function instanceNameOr(name: string | undefined | null): string {
  return typeof name === "string" && name.trim() !== ""
    ? name.trim()
    : DEFAULT_INSTANCE_NAME;
}

/** Where the software is developed, until a provider names their own. */
/**
 * What people see for the system the FlowyTeam import reads from, until an
 * operator sets `imports.flowyteam.displayName` (OKR Institute's deployment of
 * the FlowyTeam codebase is OKRI.io).
 */
export const FLOWYTEAM_DEFAULT_DISPLAY_NAME = "OKRI.io";

export const DEFAULT_SOURCE_URL = "https://github.com/open-okr/open-okr";

export const INSTANCE_SETTINGS: readonly InstanceSettingDefinition[] = [
  {
    key: SETUP_COMPLETED_AT,
    kind: "string",
    fallback: "",
    summary:
      "When the first-run wizard finished. Empty means the instance is unconfigured.",
  },
  {
    key: SETUP_CODE_HASH,
    kind: "string",
    fallback: "",
    summary:
      "The HMAC of a setup code the server made at first boot, kept until setup finishes. Internal, not editable. Empty means no generated code is waiting.",
  },
  {
    key: SCHEDULER_LAST_RUN_AT,
    kind: "string",
    fallback: "",
    summary:
      "When a scheduler last completed a run, written by whichever pod ran it, so /api/status answers the same from every pod. Empty until the first run.",
  },
  {
    key: "instance.name",
    kind: "string",
    fallback: DEFAULT_INSTANCE_NAME,
    environment: "OPENOKR_INSTANCE_NAME",
    summary:
      "What this deployment calls itself: the page title, the sign-in and setup headings, every email and chat message, the authenticator entry and the passkey prompt. Changed from the wizard or admin, General.",
  },
  {
    key: "instance.sourceUrl",
    kind: "string",
    fallback: DEFAULT_SOURCE_URL,
    environment: "OPENOKR_SOURCE_URL",
    summary:
      "Where every member is offered this instance's source, which AGPL-3.0 section 13 asks for. A provider who changed the code points this at their own.",
  },
  {
    key: "instance.termsUrl",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_TERMS_URL",
    summary:
      "The terms a sign-up agrees to, as a web address. Empty means the sign-up page names none.",
  },
  {
    key: "instance.privacyUrl",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_PRIVACY_URL",
    summary:
      "The privacy policy a sign-up can read, as a web address. Empty means the sign-up page names none.",
  },
  {
    key: "instance.supportEmail",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_SUPPORT_EMAIL",
    summary:
      "Who a customer writes to about their plan. Empty means the plan screen names the instance and no address.",
  },
  {
    key: "instance.language",
    kind: "string",
    fallback: "en",
    environment: "OPENOKR_DEFAULT_LANGUAGE",
    summary: "The default language for new workspaces. English unless set.",
  },
  {
    key: "registration.policy",
    kind: "string",
    fallback: "auto",
    environment: "OPENOKR_REGISTRATION",
    summary:
      "'auto' is open until the instance is claimed and closed afterwards. 'open', 'company_domains' and 'invite_only' fix it; 'company_domains' refuses free mail addresses without an invitation. A value saved on General wins.",
  },
  {
    // Plan 0.8.0 S4, docs/design/email-verification.md §11.
    key: "auth.emailVerification",
    kind: "string",
    fallback: "auto",
    environment: "OPENOKR_EMAIL_VERIFICATION",
    summary:
      "'auto' requires a new account to confirm its email exactly when this instance can deliver mail. 'off' lets it be used at once. Under the company_domains registration policy confirmation stays required. A value saved on General, or on a cloud by the operator, wins.",
  },
  // Signing up and signing in from an AI agent (plan 0.12.0 S3,
  // docs/design/agent-sign-up.md §9). Security limits rather than practice,
  // so none is a METHOD.md threshold. Stored settings with no screen yet
  // (Q5); only the switch has an environment variable.
  {
    key: "auth.agentSignIn",
    kind: "string",
    fallback: "on",
    environment: "OPENOKR_AGENT_SIGN_IN",
    summary:
      "'on' lets a person sign up or sign in through their AI agent wherever the registration policy admits the address. 'off' answers every agent the same sentence. The registration policy stays the only rule about who may have an account (agent-sign-up.md D9).",
  },
  {
    key: "auth.agentSignIn.linkMinutes",
    kind: "number",
    fallback: 15,
    summary: "Minutes the link in an agent sign-in mail works for.",
  },
  {
    key: "auth.agentSignIn.collectMinutes",
    kind: "number",
    fallback: 15,
    summary:
      "Minutes an approved agent sign-in waits for the agent to collect it. Then it expires with nothing created.",
  },
  {
    key: "auth.agentSignIn.perCallerPerHour",
    kind: "number",
    fallback: 5,
    summary: "Agent sign-in requests one network address may start in an hour.",
  },
  {
    key: "auth.agentSignIn.openPerAddress",
    kind: "number",
    fallback: 3,
    summary:
      "Agent sign-in requests one email address may have started within one link's lifetime.",
  },
  {
    key: "auth.agentSignIn.openPerSession",
    kind: "number",
    fallback: 3,
    summary:
      "Agent sign-in requests one MCP session may have started within one link's lifetime.",
  },
  {
    key: "auth.agentSignIn.newWorkspacesPerHour",
    kind: "number",
    fallback: 20,
    summary:
      "Workspaces agent sign-ups may create on this instance in an hour (agent-sign-up.md Q7).",
  },
  {
    key: "auth.agentSignIn.anonymousCallsPerMinute",
    kind: "number",
    fallback: 30,
    summary:
      "Calls one network address may make to the agent endpoint's sign-in address without a token, per minute.",
  },
  {
    key: "auth.agentSignIn.sessionIdleHours",
    kind: "number",
    fallback: 24,
    summary:
      "Hours an MCP session signed in through an agent sign-in may sit idle before it closes.",
  },
  {
    key: "auth.agentSignIn.tokenDays",
    kind: "number",
    fallback: 365,
    summary: "Days the agent token an approved sign-in mints lives.",
  },
  {
    key: "auth.agentSignIn.tokenUnusedDays",
    kind: "number",
    fallback: 90,
    summary: "Days without use after which that token stops working.",
  },
  {
    key: "auth.agentSignIn.stepUpMinutes",
    kind: "number",
    fallback: 60,
    summary:
      "Minutes a session may use the scopes a person approved in a step-up.",
  },
  // The cloud tenancy settings (P8-T02a). All three default to the
  // self-hosted answer, so an instance that never touches them is a
  // self-hosted one. Design: docs/design/tenant-lifecycle.md.
  {
    key: "cloud.enabled",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_CLOUD",
    summary:
      "Vendor operation. Off means no tenant row is written, no operator console exists and no billing surface appears. The one setting that separates a cloud instance from a self-hosted one.",
  },
  {
    key: "cloud.region",
    kind: "string",
    fallback: "local",
    environment: "OPENOKR_CLOUD_REGION",
    summary:
      "Recorded on every tenant this deployment provisions. Recorded and never routed on: a residency claim is a contract, not a column.",
  },
  {
    key: "cloud.plans",
    kind: "string",
    fallback: "[]",
    environment: "OPENOKR_CLOUD_PLANS",
    summary:
      'The plans an operator can put a workspace on, as a JSON list: [{"key":"team","name":"Team","seats":20,"aiCredits":2000}]. Seats null is unlimited. Without it the only plan is Free.',
  },
  {
    key: "cloud.defaultPlan",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_CLOUD_DEFAULT_PLAN",
    summary:
      "The plan a new workspace starts on, as a key from the catalogue. Empty means a new workspace has no plan and no seat limit. A key the catalogue does not hold reads as empty, so a typo cannot refuse a sign-up.",
  },
  // A trial a sign-up starts by itself (docs/design/tenant-lifecycle.md §11
  // Q1, plan 0.7.0 P4b). Both must name something, or nobody starts one.
  {
    key: "cloud.trialDays",
    kind: "number",
    fallback: 0,
    environment: "OPENOKR_CLOUD_TRIAL_DAYS",
    summary:
      "How many days a trial runs for a workspace somebody signs up for. Zero means sign-ups start no trial; an operator can still set one on a workspace.",
  },
  {
    key: "cloud.trialPlan",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_CLOUD_TRIAL_PLAN",
    summary:
      "The catalogue plan a sign-up's trial runs on. Empty, or a key the catalogue does not hold, means no trial, so a typo starts nobody on a plan that does not exist.",
  },
  {
    key: "cloud.creditValueUsd",
    kind: "number",
    fallback: 0.01,
    environment: "OPENOKR_CLOUD_CREDIT_VALUE_USD",
    summary:
      "What one AI credit is worth in model cost, in US dollars, because the model price list is. A provider sells credits in whatever currency it likes.",
  },
  {
    key: "cloud.agentCreditShare",
    kind: "number",
    fallback: 0.5,
    environment: "OPENOKR_CLOUD_AGENT_CREDIT_SHARE",
    summary:
      "How much of a month's AI allowance the Coach and the Champion may spend, so background work cannot pause the copilot. From 0 to 1.",
  },
  {
    key: "cloud.closureRetentionDays",
    kind: "number",
    fallback: 0,
    environment: "OPENOKR_CLOUD_CLOSURE_RETENTION_DAYS",
    summary:
      "Days to keep a closed workspace before erasing it. Zero means never erase, because not configured must never mean delete everything (P7-T08c).",
  },
  {
    key: "outbox.retentionDays",
    kind: "number",
    fallback: 30,
    environment: "OPENOKR_OUTBOX_RETENTION_DAYS",
    summary:
      "Days to keep an outbox row after it was delivered or given up on. Delivery bookkeeping rather than anybody's data, and the scheduler purges it daily. Zero keeps every row (completeness review M-19).",
  },
  // The two admission limits (P8-T06a). Instance scope, because they
  // describe the deployment rather than any customer, and both default to
  // unlimited so a self-hosted instance is never limited by a number nobody
  // chose. Design: docs/design/tenant-limits.md §4.
  {
    key: "cloud.limits.freeWorkspacesPerPerson",
    kind: "number",
    fallback: 1,
    environment: "OPENOKR_CLOUD_FREE_WORKSPACES_PER_PERSON",
    summary:
      "How many workspaces on the default plan one person may own. Zero means unlimited. With no default plan it does not apply, so a group is never limited, and an operator is not held to it.",
  },
  {
    key: "cloud.limits.actionsPerMinute",
    kind: "number",
    fallback: 0,
    environment: "OPENOKR_CLOUD_ACTIONS_PER_MINUTE",
    summary:
      "Actions one workspace may call a minute, across every surface. Zero means unlimited, which is every self-hosted instance. Below 60 is refused: one action a minute is an outage rather than a limit.",
  },
  {
    key: "cloud.limits.concurrentActions",
    kind: "number",
    fallback: 0,
    environment: "OPENOKR_CLOUD_CONCURRENT_ACTIONS",
    summary:
      "Actions one workspace may have running at once. Zero means unlimited. This is the one a per-minute window cannot see: sixty calls in one second pass a per-minute limit and empty the connection pool.",
  },
  // The outbox rate (docs/design/tenant-limits.md §10, plan 0.7.0 P6 and P7).
  {
    key: "cloud.limits.outboxRowsPerMinute",
    kind: "number",
    fallback: 0,
    environment: "OPENOKR_CLOUD_OUTBOX_ROWS_PER_MINUTE",
    summary:
      "Outbox rows the relay may claim for one workspace a minute, retries included. Zero means unlimited, which is every self-hosted instance. Below 60 is refused. Nothing is refused or dropped: a workspace over its rate waits, so one tenant's import cannot hold up everybody else's mail and nudges.",
  },
  // The optional virus scan (completeness review M-24). Off unless a host is
  // named, because Postgres is the only service the product requires and a
  // scanner is a second one. With a host, every claimed file waits in
  // `scanning` until clamd's verdict arrives. Design: packages/core/src/blobs/scan.ts.
  {
    key: "scan.clamd.host",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_CLAMD_HOST",
    summary:
      "The ClamAV daemon (clamd) that scans every uploaded file before anyone can open it. Empty means no scan, and a file is available as soon as it is uploaded.",
  },
  {
    key: "scan.clamd.port",
    kind: "number",
    fallback: 3310,
    environment: "OPENOKR_CLAMD_PORT",
    summary:
      "clamd's TCP port. 3310 is clamd's own default. Read only when a host is named.",
  },
  // Not telemetry, though it is a request out: it carries no instance data,
  // and GitHub sees only the server's address (docs/design/version-footer.md
  // §1). On, because an administrator who never hears of a release runs an
  // old one; an air-gapped operator sets OPENOKR_UPDATE_CHECK=off.
  {
    key: "instance.updateCheck",
    kind: "boolean",
    fallback: true,
    environment: "OPENOKR_UPDATE_CHECK",
    summary:
      "Asks GitHub once a day for the newest release, so an administrator sees when this instance is behind. Sends nothing about the instance.",
  },
  {
    key: "instance.telemetry",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_TELEMETRY",
    summary: "Anonymous usage reporting. Off unless deliberately turned on.",
  },
  // The two rows below are not that one, and reusing it for them would be the
  // direct route to failing P7-T06's "zero external calls" (P7-T06a).
  // `instance.telemetry` is data leaving the instance and is off.
  // `observability.metrics` is the instance measuring itself for its own
  // operator and sends nothing anywhere, which is why it is on.
  // `observability.otlp.endpoint` is the only setting in this product that can
  // make a measurement leave the host, and it is empty.
  {
    key: "observability.metrics",
    kind: "boolean",
    fallback: true,
    environment: "OPENOKR_OBSERVABILITY_METRICS",
    summary:
      "Serve this instance's own metrics at /api/metrics, for an instance administrator only. Local. Nothing leaves the host.",
  },
  {
    key: "observability.otlp.endpoint",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_OTLP_ENDPOINT",
    summary:
      "Where to export traces and metrics. Empty means no exporter is built and nothing is ever sent. The only setting that can make measurements leave this host.",
  },
  {
    key: "mail.transport",
    kind: "string",
    fallback: "console",
    environment: "OPENOKR_MAIL_TRANSPORT",
    summary:
      "'console' writes mail to the log, 'smtp' sends it. Console is the default, so a fresh instance needs no mail server.",
  },
  {
    key: "mail.host",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_MAIL_HOST",
    summary: "SMTP host.",
  },
  {
    key: "mail.port",
    kind: "number",
    fallback: 587,
    environment: "OPENOKR_MAIL_PORT",
    summary: "SMTP port. 587 for STARTTLS, 465 for implicit TLS.",
  },
  {
    key: "mail.secure",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_MAIL_SECURE",
    summary:
      "Implicit TLS from the first byte. False means STARTTLS, which is what port 587 expects.",
  },
  {
    key: "mail.requireTls",
    kind: "boolean",
    fallback: true,
    environment: "OPENOKR_MAIL_REQUIRE_TLS",
    summary:
      "Refuse to send over a connection that is not encrypted. On by default, because a password sent in the clear is worse than mail that does not go. Turn it off only for a relay on the same machine or a trusted network that offers no TLS, such as Mailpit in a test instance.",
  },
  {
    key: "mail.user",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_MAIL_USER",
    summary: "SMTP username. Empty means an unauthenticated relay.",
  },
  {
    key: "mail.password",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_MAIL_PASSWORD",
    secret: true,
    summary: "SMTP password. Envelope-encrypted, never returned to a page.",
  },
  {
    key: "mail.from",
    kind: "string",
    fallback: "openokr@localhost",
    environment: "OPENOKR_MAIL_FROM",
    summary: "The From address on everything the instance sends.",
  },
  // The status endpoint thresholds (P8-T06c). The relay and scheduler
  // checks compare their lag against these to decide whether a component
  // is operational, degraded or unavailable. All four default to a value
  // that fires on a stopped process and not on a busy one.
  // Design: docs/design/status-and-capacity.md §2.5 and §2.6.
  {
    key: "status.relayDegradedSeconds",
    kind: "number",
    fallback: 300,
    environment: "OPENOKR_STATUS_RELAY_DEGRADED_SECONDS",
    summary:
      "Oldest pending outbox row age, in seconds, above which /api/status reports the relay as degraded. Default 300 (5 minutes).",
  },
  {
    key: "status.relayUnavailableSeconds",
    kind: "number",
    fallback: 1800,
    environment: "OPENOKR_STATUS_RELAY_UNAVAILABLE_SECONDS",
    summary:
      "Oldest pending outbox row age, in seconds, above which /api/status reports the relay as unavailable. Default 1800 (30 minutes).",
  },
  {
    key: "status.schedulerDegradedSeconds",
    kind: "number",
    fallback: 7200,
    environment: "OPENOKR_STATUS_SCHEDULER_DEGRADED_SECONDS",
    summary:
      "Seconds without a successful scheduler run before /api/status reports it as degraded. Default 7200 (2 hours).",
  },
  {
    key: "status.schedulerUnavailableSeconds",
    kind: "number",
    fallback: 14400,
    environment: "OPENOKR_STATUS_SCHEDULER_UNAVAILABLE_SECONDS",
    summary:
      "Seconds without a successful scheduler run before /api/status reports it as unavailable. Default 14400 (4 hours).",
  },
  {
    key: "billing.provider",
    kind: "string",
    fallback: "none",
    environment: "OPENOKR_BILLING_PROVIDER",
    summary:
      "Which payment provider takes subscriptions: none or stripe. None means an operator sets each plan by hand, and nothing is loaded or called.",
  },
  {
    key: "billing.stripe.secretKey",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_STRIPE_SECRET_KEY",
    secret: true,
    summary:
      "Stripe's secret key. Envelope-encrypted, never returned to a page.",
  },
  {
    key: "billing.stripe.webhookSecret",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_STRIPE_WEBHOOK_SECRET",
    secret: true,
    summary:
      "The signing secret of the webhook pointed at /api/billing/webhook. Envelope-encrypted, never returned to a page.",
  },
  {
    key: "billing.creditPack",
    kind: "string",
    fallback: "{}",
    environment: "OPENOKR_BILLING_CREDIT_PACK",
    summary:
      'The extra AI credits a plan with top-ups can buy, as JSON: {"priceId":"price_1Xyz","credits":1000,"months":12}. The price, and its currency, are set in the payment provider. A pack lasts `months` from the day it is bought, twelve when left out. Empty means nothing is on sale.',
  },
  {
    key: "billing.stripe.automaticTax",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_STRIPE_AUTOMATIC_TAX",
    summary:
      "Whether a checkout has Stripe Tax work out the tax. It also has to be set up in the Stripe account.",
  },
  {
    key: "ai.allowPrivateEndpoints",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_AI_ALLOW_PRIVATE_ENDPOINTS",
    summary:
      "With the cloud flag on, whether a workspace administrator's AI base URL may name an address inside the network. Off is right for a public cloud. A group running its own model turns it on, trusting every workspace's administrators.",
  },
  // Outbound webhooks (docs/design/outbound-webhooks.md Q1, approved 10
  // November 2026). Off, because the guard's whole job is to refuse a private
  // address, and a self-hosted group posting to its own intranet says so on
  // purpose. Never honoured with the cloud flag on, where an administrator is
  // not the operator. The metadata ranges stay refused either way.
  {
    key: "webhooks.allowPrivateTargets",
    kind: "boolean",
    fallback: false,
    environment: "OPENOKR_WEBHOOKS_ALLOW_PRIVATE",
    summary:
      "Whether a webhook may post to an address inside the network, and over plain http there. Off. Ignored with the cloud flag on. Cloud metadata addresses are refused either way.",
  },
  {
    key: "ai.deployment.tierModels",
    kind: "string",
    fallback: "{}",
    environment: "OPENOKR_AI_TIER_MODELS",
    summary:
      'Which model each tier uses on the deployment key, as JSON, such as {"balanced":"claude-haiku-5-5"}. A model the catalogue cannot price is ignored. Empty means the catalogue\'s default for each tier.',
  },
  {
    key: "ai.deployment.prices",
    kind: "string",
    fallback: "{}",
    environment: "OPENOKR_AI_PRICES",
    summary:
      'Corrects a model\'s price on the deployment key without a release, because prices move, as JSON: {"model":{"costInPerMillion":1,"costOutPerMillion":5,"costCachedInPerMillion":0.1}}.',
  },
  {
    key: "ai.deployment.provider",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_AI_PROVIDER",
    summary:
      "The deployment-wide fallback AI provider: the deployment-level AI key. Empty means no deployment default; AI is off until a workspace or member supplies their own key.",
  },
  {
    key: "ai.deployment.apiKey",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_AI_API_KEY",
    secret: true,
    summary:
      "The deployment-wide fallback provider's key. Envelope-encrypted, never returned to a page.",
  },
  {
    key: "ai.deployment.baseUrl",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_AI_BASE_URL",
    summary:
      "Base URL for the deployment default, when the provider needs one (ollama, openai-compatible).",
  },
  // Connecting FlowyTeam from Admin > Import (docs/design/flowyteam-connect.md
  // §4.4). Instance scope, because the FlowyTeam address and the OAuth client
  // describe the deployment, not a workspace.
  {
    key: "imports.flowyteam.displayName",
    kind: "string",
    fallback: FLOWYTEAM_DEFAULT_DISPLAY_NAME,
    environment: "OPENOKR_FLOWYTEAM_NAME",
    summary:
      "The name shown to people for the system the FlowyTeam import reads from. Empty means OKRI.io. Only text on screen and in reports changes, never an action name, route or stored value.",
  },
  {
    key: "imports.flowyteam.baseUrl",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_FLOWYTEAM_URL",
    summary:
      "The FlowyTeam deployment a workspace may connect to and import from. Empty means okri.io, https://okri.io, on every instance. `off` hides the connect step, for an air-gapped instance, which imports with the command line instead.",
  },
  {
    key: "imports.flowyteam.clientId",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_FLOWYTEAM_CLIENT_ID",
    summary:
      "The OAuth client FlowyTeam registered for this deployment. Empty means this instance identifies itself with its own client metadata document, which FlowyTeam accepts for a public client using PKCE.",
  },
  {
    key: "imports.flowyteam.clientSecret",
    kind: "string",
    fallback: "",
    environment: "OPENOKR_FLOWYTEAM_CLIENT_SECRET",
    secret: true,
    summary:
      "The registered client's secret. Envelope-encrypted, never returned to a page. Empty with a client id set means FlowyTeam treats the client as public.",
  },
];

const BY_KEY = new Map(
  INSTANCE_SETTINGS.map((setting) => [setting.key, setting]),
);

export function getInstanceSetting(
  key: string,
): InstanceSettingDefinition | undefined {
  return BY_KEY.get(key);
}

/**
 * Reads a setting's bootstrap value out of an environment record.
 *
 * Returns undefined for a variable that is absent or blank, because container
 * runtimes deliver "unset" as an empty string and an empty SMTP host is not a
 * deliberate choice to have none.
 */
export function environmentValue(
  definition: InstanceSettingDefinition,
  environment: Record<string, string | undefined>,
): unknown | undefined {
  if (!definition.environment) {
    return undefined;
  }
  const raw = environment[definition.environment];
  if (raw === undefined || raw.trim() === "") {
    return undefined;
  }

  switch (definition.kind) {
    case "number": {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : undefined;
    }
    case "boolean":
      // Accepts what an operator would actually write in a compose file.
      return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
    default:
      return raw;
  }
}
