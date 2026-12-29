/**
 * The mail an agent sign-in request sends (docs/design/agent-sign-up.md §6,
 * plan 0.12.0 S3).
 *
 * **One mail in every case**, so the start answer and its side effects are
 * the same for every address (§5, enumeration). Only the mailbox owner reads
 * which case it is: an approval link to create an account or connect to one,
 * a refusal without a link when the registration policy does not take the
 * address, or a refusal without a link when the address cannot be connected.
 *
 * **The client's name is untrusted text**, always shown as "an agent that
 * calls itself {client}", and rendered escaped by the kit like every other
 * value. The scope sentences are the consent screen's, in the catalogue, with
 * `destructive` on its own line.
 */
import type { TokenScope } from "@openokr/db";
import { dateAndTime } from "./account.ts";
import type { BuiltMail } from "./mails.ts";
import { type EmailBlock, renderEmail } from "./render.ts";
import { type MailLocale, mailWords } from "./words.ts";

/** The outbox topic the relay sends the agent sign-in mail from. */
export const AGENT_SIGN_IN_MAIL_TOPIC = "agentSignIn.request";

export const AGENT_SIGN_IN_MAIL_CASES = [
  "create",
  "connect",
  "closed",
  "cannot",
  "workspace_limit",
  "join",
  "workspace_full",
  "workspace_full_inviter",
  "step_up",
] as const;

/** Which mail, decided privately at start (§4). */
export type AgentSignInMailCase =
  /** No account, the policy admits the address. */
  | "create"
  /** An account that may be connected, or one D18 will stop on the page. */
  | "connect"
  /** No account, and the policy refuses the address. No link. */
  | "closed"
  /** An account that cannot be connected at all. No link. */
  | "cannot"
  /**
   * Approved, then refused at completion because the instance made as many
   * new workspaces this hour as `newWorkspacesPerHour` allows (§17 S3). No
   * link. Plan 0.12.0 S3b.
   */
  | "workspace_limit"
  /** No account, or none with a workspace, and an open personal invitation (S6). */
  | "join"
  /** Approved to join, refused at completion: the inviting workspace is full. */
  | "workspace_full"
  /** The same refusal, told to whoever issued the invitation. No link. */
  | "workspace_full_inviter"
  /** A signed-in session asks for wider scopes for a while (T5, §14). */
  | "step_up";

export interface AgentSignInMailInput {
  readonly instanceName: string;
  readonly locale: MailLocale;
  readonly baseUrl: string;
  readonly to: string;
  readonly mailCase: AgentSignInMailCase;
  readonly clientName: string;
  readonly at: Date;
  readonly scopes: readonly TokenScope[];
  /** The approval page with its secret. Absent for `closed` and `cannot`. */
  readonly url?: string;
  /** For `connect` with exactly one workspace, and the inviting one. */
  readonly workspaceName?: string;
  /** For `workspace_full_inviter`: the invited address. */
  readonly invitee?: string;
  /** For `closed`: which rule refused. */
  readonly closedRule?: "invited" | "company";
  /** How long the link works. */
  readonly linkMinutes: number;
  /** For `step_up`: how long the wider scopes last once approved. */
  readonly stepUpMinutes?: number;
}

export function agentSignInMail(input: AgentSignInMailInput): BuiltMail {
  const t = mailWords(input.locale);
  const instance = input.instanceName;
  const host = new URL(input.baseUrl).host;
  const { date, time, zone } = dateAndTime(input.at, input.locale);
  const address = input.to;
  const client = input.clientName;

  const blocks: EmailBlock[] = [
    { kind: "eyebrow", text: t("agentSignIn.eyebrow") },
  ];

  if (
    input.mailCase === "workspace_full" ||
    input.mailCase === "workspace_full_inviter"
  ) {
    const workspace = input.workspaceName ?? instance;
    const inviter = input.mailCase === "workspace_full_inviter";
    blocks.push(
      {
        kind: "heading",
        text: inviter
          ? t("agentSignIn.workspaceFullInviterHeading", {
              address: input.invitee ?? "",
              workspace,
            })
          : t("agentSignIn.workspaceFullHeading", { workspace }),
      },
      {
        kind: "paragraph",
        parts: [
          inviter
            ? t("agentSignIn.workspaceFullInviterBody", {
                address: input.invitee ?? "",
                workspace,
              })
            : t("agentSignIn.workspaceFullBody", { address, workspace }),
        ],
      },
    );
  } else if (input.mailCase === "workspace_limit") {
    blocks.push(
      { kind: "heading", text: t("agentSignIn.closedHeading") },
      {
        kind: "paragraph",
        parts: [t("agentSignIn.workspaceLimitBody", { address, instance })],
      },
      { kind: "notice", parts: [t("agentSignIn.ignore")] },
    );
  } else if (input.mailCase === "closed" || input.mailCase === "cannot") {
    const closed = input.mailCase === "closed";
    blocks.push(
      {
        kind: "heading",
        text: closed
          ? t("agentSignIn.closedHeading")
          : t("agentSignIn.cannotHeading"),
      },
      {
        kind: "paragraph",
        parts: [
          closed
            ? input.closedRule === "company"
              ? t("agentSignIn.closedCompany", { address, instance })
              : t("agentSignIn.closedInvited", { address, instance })
            : t("agentSignIn.cannotBody", { address }),
        ],
      },
      { kind: "notice", parts: [t("agentSignIn.ignore")] },
    );
  } else {
    if (!input.url) {
      throw new Error("An approval mail needs its link.");
    }
    const asked =
      input.mailCase === "step_up"
        ? t("agentSignIn.askedStepUp", {
            client,
            address,
            date,
            time,
            zone,
            workspace: input.workspaceName ?? instance,
          })
        : input.mailCase === "create"
          ? t("agentSignIn.askedCreate", { client, address, date, time, zone })
          : input.mailCase === "join"
            ? t("agentSignIn.askedJoin", {
                client,
                address,
                date,
                time,
                zone,
                workspace: input.workspaceName ?? instance,
              })
            : input.workspaceName
              ? t("agentSignIn.askedConnectWorkspace", {
                  client,
                  address,
                  date,
                  time,
                  zone,
                  workspace: input.workspaceName,
                })
              : t("agentSignIn.askedConnect", {
                  client,
                  address,
                  date,
                  time,
                  zone,
                });
    blocks.push(
      { kind: "heading", text: t("agentSignIn.heading") },
      { kind: "paragraph", parts: [asked] },
      { kind: "paragraph", parts: [t("agentSignIn.canDo")] },
    );
    for (const scope of input.scopes) {
      // `destructive` in its own block, after the others (§6).
      blocks.push({
        kind: scope === "destructive" ? "notice" : "paragraph",
        parts: [t(`agentSignIn.scope.${scope}`)],
      });
    }
    if (input.mailCase === "step_up") {
      blocks.push({
        kind: "paragraph",
        parts: [
          t("agentSignIn.stepUpFor", { minutes: input.stepUpMinutes ?? 60 }),
        ],
      });
    }
    blocks.push(
      { kind: "notice", parts: [t("agentSignIn.guard", { instance })] },
      { kind: "action", label: t("agentSignIn.action"), href: input.url },
    );
    if (input.mailCase === "create" || input.mailCase === "join") {
      blocks.push({
        kind: "paragraph",
        parts: [t("agentSignIn.noPassword", { instance })],
      });
    }
    blocks.push({
      kind: "muted",
      text: t("agentSignIn.expiry", { minutes: input.linkMinutes }),
    });
  }

  const outcome = blocks.find((block) => block.kind === "heading")?.text ?? "";
  const { html, text } = renderEmail(
    {
      lang: input.locale,
      brand: { name: instance },
      // Only an approval mail has something waiting. The others say their
      // outcome, so an inbox never asks for an approval that does not exist.
      preheader: input.url ? t("agentSignIn.preheader") : outcome,
      footer: [t("agentSignIn.footer", { instance, host })],
      labels: { linkFallback: t("linkFallback") },
    },
    blocks,
  );
  return {
    subject: t(
      input.url ? "agentSignIn.subject" : "agentSignIn.subjectNoLink",
      {
        instance,
      },
    ),
    html,
    text,
  };
}
