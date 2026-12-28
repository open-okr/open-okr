/**
 * The workspace mails, in the shared layout (docs/design/email-templates.md
 * §5): the invitation, the notification digest, an agent's nudge and the notice
 * that a workspace closed.
 *
 * Each builder takes data and the workspace's identity and returns the
 * subject and both parts. None reads the database: the callers already hold
 * what a mail says, and a builder that only builds is one a test can call.
 */
import { intlTagFor } from "@openokr/formats";
import type { DigestItem } from "../notifications/templates.ts";
import { withoutTrailingSlashes } from "../urls.ts";
import { type EmailBlock, renderEmail } from "./render.ts";
import type { MailWordKey } from "./words.ts";
import { type WorkspaceMail, workspaceFrame } from "./workspace.ts";

export interface BuiltMail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** Where a member changes what reaches them and when. */
const SETTINGS_PATH = "/account/channels";

export function invitationMail(input: {
  readonly mail: WorkspaceMail;
  readonly instanceName: string;
  readonly baseUrl: string;
  readonly link: string;
  readonly inviterName: string | null;
  readonly expiresAt: Date | null;
  /**
   * The address an agent signs in at, when the instance takes sign-ins from
   * agents (docs/design/agent-sign-up.md §11, plan 0.12.0 S6).
   */
  readonly agentAddress?: string;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  // A row queued with no workspace still sends, under the instance's name.
  const named = mail.name !== "";
  const workspace = named ? mail.name : input.instanceName;
  const date = input.expiresAt
    ? input.expiresAt.toLocaleDateString(intlTagFor(mail.locale), {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;
  const { html, text } = renderEmail(
    workspaceFrame(
      { ...mail, name: workspace },
      {
        baseUrl: input.baseUrl,
        preheader: input.inviterName
          ? t("invite.preheaderBy", { inviter: input.inviterName })
          : t("invite.preheader"),
        footer: t("invite.footer"),
      },
    ),
    [
      { kind: "eyebrow", text: t("invite.eyebrow") },
      {
        kind: "heading",
        text: named
          ? t("invite.heading", { workspace, instance: input.instanceName })
          : t("invite.headingNoWorkspace", { instance: input.instanceName }),
      },
      {
        kind: "paragraph",
        parts: [
          ...(input.inviterName
            ? [{ bold: input.inviterName }, t("invite.invitedBy")]
            : []),
          named ? t("invite.body", { workspace }) : t("invite.bodyNoWorkspace"),
        ],
      },
      { kind: "action", label: t("invite.action"), href: input.link },
      ...(input.agentAddress
        ? [
            {
              kind: "paragraph" as const,
              parts: [t("invite.agentJoin", { address: input.agentAddress })],
            },
          ]
        : []),
      {
        kind: "notice",
        parts: [
          date ? t("invite.noticeExpires", { date }) : t("invite.notice"),
        ],
      },
    ],
  );
  return { subject: t("invite.subject", { workspace }), html, text };
}

const REASON_WORDS: Readonly<Record<string, MailWordKey>> = {
  mentioned: "digest.reason.mentioned",
  joined: "digest.reason.joined",
  check_in: "digest.reason.check_in",
  review: "digest.reason.review",
  invited: "digest.reason.invited",
  role: "digest.reason.role",
  support_request: "digest.reason.support_request",
  support_ended: "digest.reason.support_ended",
  connection_ended: "digest.reason.connection_ended",
  self_deleted: "digest.reason.self_deleted",
  session: "digest.reason.session",
  reminder: "digest.reason.reminder",
};

/** Reasons that ask something of the reader, so their chip reads amber. */
const OBLIGATION_REASONS = new Set([
  "review",
  "check_in",
  "session",
  "reminder",
]);

/** One digest line as a row: its reason as a chip, who did it, where to go. */
function digestRows(
  mail: WorkspaceMail,
  items: readonly DigestItem[],
): EmailBlock & { readonly kind: "items" } {
  return {
    kind: "items",
    items: items.map((item) => {
      const reason = item.reason ? REASON_WORDS[item.reason] : undefined;
      return {
        ...(reason
          ? {
              chip: {
                label: mail.words(reason),
                // An obligation reads amber; news reads in the brand colour.
                tone:
                  item.reason && OBLIGATION_REASONS.has(item.reason)
                    ? ("warn" as const)
                    : ("brand" as const),
              },
            }
          : {}),
        parts: item.actorName
          ? [{ bold: item.actorName }, ` · ${item.summary}`]
          : [item.summary],
        link: { label: mail.words("digest.open"), href: item.link },
      };
    }),
  };
}

export function notificationDigestMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly items: readonly DigestItem[];
  readonly omitted: number;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const count = input.items.length + input.omitted;
  const rows = digestRows(mail, input.items);
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: input.items[0]?.summary ?? "",
      footer: t("digest.footer"),
      settingsPath: SETTINGS_PATH,
    }),
    [
      {
        kind: "heading",
        text:
          count === 1
            ? t("digest.headingOne")
            : t("digest.headingMany", { count }),
      },
      { kind: "muted", text: t("digest.muted") },
      {
        ...rows,
        ...(input.omitted > 0
          ? { more: t("digest.more", { count: input.omitted }) }
          : {}),
      },
      {
        kind: "action",
        label: t("digest.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/inbox`,
      },
    ],
  );
  return {
    subject:
      count === 1
        ? t("digest.subjectOne", { workspace: mail.name })
        : t("digest.subjectMany", { workspace: mail.name, count }),
    html,
    text,
  };
}

/**
 * What a nudge mail carries, kept on the channel message row and rendered
 * when the relay sends it (`deliverChannelMessage`). Blocks rather than
 * HTML: the message log stays readable, and the frame is read at sending
 * time, so it is the workspace's name and colour as they are then.
 */
export interface StoredEmail {
  readonly blocks: readonly EmailBlock[];
  readonly preheader?: string;
  readonly footer: string;
}

/**
 * One nudge as a mail: the agent who sends it, the headline, the coach's
 * line, the first button as the action, and the rule it follows.
 *
 * Built from the draft every channel shares, so a mail cannot say something
 * the chat message does not. The draft's text is the headline, then the
 * coach's line, then `Rule: <key>`; a blocker's draft carries more lines,
 * and each becomes a paragraph.
 */
export function nudgeEmail(input: {
  readonly mail: WorkspaceMail;
  readonly owner: "coach" | "champion";
  readonly ruleKey: string;
  readonly draft: {
    readonly text: string;
    readonly buttons?: readonly {
      readonly label: string;
      readonly url: string;
    }[];
  };
  /** The instance's address, for the summary's inbox button. */
  readonly baseUrl?: string;
  /** The daily summary's own rows, in place of the draft's lines. */
  readonly summary?: {
    readonly items: readonly DigestItem[];
    readonly omitted: number;
    readonly held: readonly DigestItem[];
  };
}): StoredEmail {
  const t = input.mail.words;
  const lines = input.draft.text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("Rule:"));
  const [headline = "", ...rest] = lines;
  const web = (input.draft.buttons ?? []).filter((button) =>
    /^https?:\/\//.test(button.url),
  );
  const [primary, ...others] = web;
  const blocks: EmailBlock[] = [
    {
      kind: "agent",
      initials: input.owner === "coach" ? "CO" : "CH",
      name: t(input.owner === "coach" ? "nudge.coach" : "nudge.champion"),
      badge: t("nudge.badge"),
      role: t(
        input.owner === "coach" ? "nudge.coachRole" : "nudge.championRole",
      ),
    },
  ];
  if (input.summary) {
    blocks.push({ kind: "heading", text: t("nudge.summaryHeading") });
    if (input.summary.items.length > 0) {
      blocks.push({
        ...digestRows(input.mail, input.summary.items),
        ...(input.summary.omitted > 0
          ? { more: t("digest.more", { count: input.summary.omitted }) }
          : {}),
      });
    }
    if (input.summary.held.length > 0) {
      blocks.push({ kind: "eyebrow", text: t("nudge.summaryHeld") });
      blocks.push(digestRows(input.mail, input.summary.held));
    }
    // The rows link one by one; the inbox holds them all.
    if (input.baseUrl) {
      blocks.push({
        kind: "action",
        label: t("digest.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/inbox`,
      });
    }
  } else {
    blocks.push({ kind: "heading", text: headline });
    for (const line of rest) {
      blocks.push({ kind: "paragraph", parts: [line] });
    }
  }
  if (primary) {
    blocks.push({ kind: "action", label: primary.label, href: primary.url });
  }
  if (others.length > 0) {
    blocks.push({
      kind: "items",
      items: others.map((button) => ({
        parts: [],
        link: { label: button.label, href: button.url },
      })),
    });
  }
  return {
    blocks,
    preheader: input.summary ? headline : (rest[0] ?? headline),
    footer: t("nudge.footer", { rule: input.ruleKey }),
  };
}

/** A stored nudge mail, framed in the workspace as it is now. */
export function renderStoredEmail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly stored: StoredEmail;
}): { readonly html: string; readonly text: string } {
  return renderEmail(
    workspaceFrame(input.mail, {
      baseUrl: input.baseUrl,
      ...(input.stored.preheader ? { preheader: input.stored.preheader } : {}),
      footer: input.stored.footer,
      settingsPath: SETTINGS_PATH,
      settingsLabel: input.mail.words("snoozeOrChangeChannel"),
    }),
    input.stored.blocks,
  );
}

const mailDate = (mail: WorkspaceMail, date: Date): string =>
  date.toLocaleDateString(intlTagFor(mail.locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/**
 * The notice that a workspace closed, to its owners and administrators
 * (docs/design/workspace-erasure.md §3): who closed it, when it will be deleted,
 * how to export it, and whether they can undo it.
 */
export function closureMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  /** Null when the provider closed it. */
  readonly closedByName: string | null;
  readonly closedAt: Date;
  /** Null while retention is off: nothing will delete it. */
  readonly eraseOn: Date | null;
  readonly ownerMayReopen: boolean;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const workspace = mail.name;
  const closed = mailDate(mail, input.closedAt);
  const erase = input.eraseOn ? mailDate(mail, input.eraseOn) : null;
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: erase
        ? t("closed.preheader", { date: erase })
        : t("closed.preheaderKept"),
      footer: t("closed.footer", { workspace }),
    }),
    [
      { kind: "eyebrow", text: t("closed.eyebrow") },
      { kind: "heading", text: t("closed.heading", { workspace }) },
      {
        kind: "paragraph",
        parts: input.closedByName
          ? [{ bold: input.closedByName }, t("closed.by", { date: closed })]
          : [t("closed.byProvider", { date: closed })],
      },
      {
        kind: "paragraph",
        parts: [
          erase ? t("closed.deletedOn", { date: erase }) : t("closed.kept"),
        ],
      },
      {
        kind: "action",
        label: t("closed.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/admin/backups`,
      },
      {
        kind: "notice",
        parts: [
          input.ownerMayReopen
            ? t("closed.mayReopen")
            : t("closed.providerReopens"),
        ],
      },
    ],
  );
  return { subject: t("closed.subject", { workspace }), html, text };
}

/**
 * The reminder seven days before a closed workspace is erased
 * (docs/design/workspace-erasure.md §12, decision 3). The last chance to export it.
 */
export function erasureReminderMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly closedAt: Date;
  readonly eraseOn: Date;
  readonly ownerMayReopen: boolean;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const workspace = mail.name;
  const date = mailDate(mail, input.eraseOn);
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: t("reminder.preheader"),
      footer: t("closed.footer", { workspace }),
    }),
    [
      { kind: "eyebrow", text: t("reminder.eyebrow") },
      { kind: "heading", text: t("reminder.heading", { workspace, date }) },
      {
        kind: "paragraph",
        parts: [
          t("reminder.body", {
            closed: mailDate(mail, input.closedAt),
            date,
          }),
        ],
      },
      {
        kind: "action",
        label: t("closed.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/admin/backups`,
      },
      {
        kind: "notice",
        parts: [
          input.ownerMayReopen
            ? t("closed.mayReopen")
            : t("closed.providerReopens"),
        ],
      },
    ],
  );
  return { subject: t("reminder.subject", { workspace, date }), html, text };
}

/**
 * Seven days before a trial ends (docs/design/tenant-lifecycle.md §11 Q2,
 * plan 0.7.0 P4c): the day, the plan, and what happens if nobody chooses.
 */
export function trialReminderMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly endsAt: Date;
  readonly planName: string;
  readonly fallbackName: string;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const workspace = mail.name;
  const date = mailDate(mail, input.endsAt);
  const plan = input.planName;
  const fallback = input.fallbackName;
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: t("trial.preheader"),
      footer: t("closed.footer", { workspace }),
    }),
    [
      { kind: "eyebrow", text: t("trial.eyebrow") },
      { kind: "heading", text: t("trial.heading", { plan, date }) },
      {
        kind: "paragraph",
        parts: [t("trial.body", { workspace, fallback })],
      },
      {
        kind: "action",
        label: t("trial.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/admin/plan`,
      },
    ],
  );
  return {
    subject: t("trial.subject", { workspace, plan, date }),
    html,
    text,
  };
}

/** What the end of a trial did (§11 Q2). */
export function trialEndedMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly outcome: "subscribed" | "moved" | "suspended";
  readonly fallbackName: string;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const workspace = mail.name;
  const fallback = input.fallbackName;
  const said =
    input.outcome === "moved"
      ? t("trial.endedMoved", { fallback })
      : input.outcome === "suspended"
        ? t("trial.endedSuspended", { fallback })
        : t("trial.endedSubscribed");
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: t("trial.endedPreheader"),
      footer: t("closed.footer", { workspace }),
    }),
    [
      { kind: "eyebrow", text: t("trial.endedEyebrow") },
      { kind: "heading", text: t("trial.endedHeading", { workspace }) },
      { kind: "paragraph", parts: [said] },
      {
        kind: "action",
        label: t("trial.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/admin/plan`,
      },
    ],
  );
  return { subject: t("trial.endedSubject", { workspace }), html, text };
}

/**
 * A webhook turned itself off after a run of failed deliveries, to whoever
 * made it (docs/design/outbound-webhooks.md W9). The host, never the address,
 * which can carry the receiver's own token.
 */
export function webhookTurnedOffMail(input: {
  readonly mail: WorkspaceMail;
  readonly baseUrl: string;
  readonly name: string;
  readonly host: string;
  readonly failures: number;
}): BuiltMail {
  const { mail } = input;
  const t = mail.words;
  const workspace = mail.name;
  const count = String(input.failures);
  const { html, text } = renderEmail(
    workspaceFrame(mail, {
      baseUrl: input.baseUrl,
      preheader: t("webhookOff.preheader", { count }),
      footer: t("webhookOff.footer", { workspace }),
    }),
    [
      { kind: "eyebrow", text: t("webhookOff.eyebrow") },
      { kind: "heading", text: t("webhookOff.heading", { name: input.name }) },
      {
        kind: "paragraph",
        parts: [t("webhookOff.body", { count, host: input.host })],
      },
      {
        kind: "action",
        label: t("webhookOff.action"),
        href: `${withoutTrailingSlashes(input.baseUrl)}/admin/webhooks`,
      },
    ],
  );
  return {
    subject: t("webhookOff.subject", { workspace, name: input.name }),
    html,
    text,
  };
}
