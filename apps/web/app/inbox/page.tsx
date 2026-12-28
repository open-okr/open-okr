import { ACCESS_LEVELS, callAction } from "@openokr/core";
import { trigger } from "@openokr/method";
import {
  AgentFace,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
} from "@openokr/ui";
import Link from "next/link";
import { resolveAccessLevelFor } from "../../lib/access.ts";
import { faceForTrigger } from "../../lib/agent-moods.ts";
import { AreaTabs } from "../../lib/area-tabs.tsx";
import { getPool } from "../../lib/auth";
import { TRIGGER_NAME_KEYS } from "../../lib/identifier-names.ts";
import { triggerFires } from "../../lib/method-texts.ts";
import { pageTitle } from "../../lib/page-title.ts";
import { getTranslations } from "../../lib/translations";
import { requireWorkspace } from "../../lib/workspace";
import { ActionForm } from "../cycle/action-form.tsx";
import { markRead, mute, snooze } from "./actions.ts";
import { InboxLive } from "./inbox-live.tsx";
import { SNOOZE_CHOICES } from "./snooze-choices.ts";
import {
  REASON_FALLBACK_KEYS,
  REASON_LABEL_KEYS,
  subjectLink,
  subjectNameKey,
} from "./subject-link.ts";

export const generateMetadata = pageTitle("pageTitle.inbox");

/**
 * Inbox, "what happened" (UIUX-PLAN.md §4 S-03, P6-G07a).
 *
 * **The notification spine had no screen for nine tasks.** P2-T06 built
 * subscriptions, recipient resolution, batching, settings and five actions;
 * P2-T07 built the fan-out that calls them. Nothing in `apps/web` listed a
 * single row, and `notifications.list`, `markRead`, `snooze`,
 * `getSettings`, `updateSettings` and `subscriptions.toggle` all had no
 * caller anywhere. The gap audit of 7 September 2026 recorded it as B-06.
 *
 * **It says what happened. It does not say what you owe.** That is S-02's job
 * and the two are deliberately separate: this page has unread state and a
 * mark-as-read, Review has neither, and a snooze here never hides a review
 * obligation because the two lists are computed from different things
 * entirely.
 *
 * **Grouped by subject, newest group first**, which is §4's "grouped by entity
 * with reason chips and unread dots". The grouping is by the subject the row
 * carries, which is a column on the row since migration 0074: before that it
 * was recoverable only through a nullable activity join, and two of the three
 * producers wrote no activity id at all.
 *
 * **Every proactive message shows its rule** (§3). A nudge row carries the
 * trigger key and the condition the catalogue states in METHOD.md's own words,
 * so a reader can see why they were messaged rather than only that they were.
 *
 * **One pane, not two.** §4 describes a list on the left and a preview of the
 * target on the right. The preview is the target's own screen, and every row
 * links to it, so a second pane here would be a partial copy of nine other
 * pages that could disagree with them. The link is the preview.
 */

type Row = Awaited<ReturnType<typeof callAction<"notifications.list">>>[number];

const FILTERS: readonly {
  readonly id: string;
  /** A catalogue key for the filters this page owns. */
  readonly labelKey?: string;
}[] = [
  { id: "", labelKey: "search.everything" },
  { id: "unread", labelKey: "inbox.unread" },
  ...Object.entries(REASON_LABEL_KEYS).map(([id, labelKey]) => ({
    id,
    labelKey,
  })),
];

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { t } = await getTranslations();
  const headingFor = (subjectType: string | null): string => {
    const key = subjectNameKey(subjectType);
    return key ? t(key) : (subjectType ?? "");
  };
  // The type alone ("Goal") over every group left the reader unable to tell
  // one objective's notifications from another's, so the title follows it, in
  // its own case: an uppercased sentence is hard to read.
  const heading = (subjectType: string | null, subjectTitle: string | null) => (
    <>
      <span>{headingFor(subjectType)}</span>
      {subjectTitle ? (
        <span className="min-w-0 truncate text-sm font-semibold normal-case tracking-normal text-ink">
          {subjectTitle}
        </span>
      ) : null}
    </>
  );

  const { session, workspace } = await requireWorkspace();
  const context = {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };
  const level = await resolveAccessLevelFor(
    workspace.workspaceId,
    workspace.memberId,
  );
  const { filter } = await searchParams;
  const active = FILTERS.some((one) => one.id === filter) ? (filter ?? "") : "";

  if (level < ACCESS_LEVELS.view) {
    // Not reachable by an active member, who holds edit on the workspace's own
    // context through workspace_standard. It is here for the member whose
    // access was narrowed while they had the page open, and because a screen
    // with no denied state is a screen that trusts the sidebar to hide it.
    return (
      <Card>
        <CardBody>
          {/* A guest lands here as well as a member whose access was
              narrowed, so the sentence says limited rather than lost: "ask an
              administrator to restore it" told a guest something had been
              taken away (UAT BUG-018). */}
          <p className="text-sm text-ink-2">{t("inbox.limitedAccess")}</p>
          <p className="mt-1 text-xs text-ink-3">
            {t("inbox.limitedAccessHelp")}
          </p>
        </CardBody>
      </Card>
    );
  }

  const rows = await callAction(context, "notifications.list", {
    ...(active === "unread" ? { unreadOnly: true } : {}),
    ...(active !== "" && active !== "unread"
      ? { reason: active as Row["reason"] }
      : {}),
  });

  // Grouped in the order the rows arrive, so the group holding the newest
  // notification is first. A map preserves insertion order, which is what
  // makes that true without a second sort.
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = `${row.subjectType ?? ""}:${row.subjectId ?? ""}`;
    const held = groups.get(key);
    if (held) {
      held.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  // Counted on the server: the rows are one page of at most 50, so counting
  // them said "50 Unread" beside a badge of 257 (usability review D1).
  // One read for the header and every pill (usability review I1).
  const counts = await callAction(context, "notifications.reasonCounts", {});
  const { unread } = counts;
  const countFor = (id: string): number =>
    id === ""
      ? counts.total
      : id === "unread"
        ? counts.unread
        : (counts.byReason[id] ?? 0);

  return (
    <>
      <AreaTabs area="updates" current="/inbox" t={t} />
      <div className="flex flex-col gap-4.5">
        <Card>
          <CardHeader className="justify-between">
            <div className="flex min-w-0 flex-col">
              <h1 className="text-lg font-bold text-ink">
                {t("inbox.whatHappened")}
              </h1>
              <p className="text-xs text-ink-3">{t("inbox.groupedByWhatIt")}</p>
              <InboxLive />
            </div>
            <div className="flex flex-none items-center gap-3.5">
              <div className="flex flex-col items-end">
                <span className="text-lg font-bold tabular-nums text-ink">
                  {unread}
                </span>
                <span className="text-xs text-ink-3">{t("inbox.unread")}</span>
              </div>
            </div>
          </CardHeader>
          <CardBody className="flex flex-wrap gap-1.5">
            {FILTERS.map((one) => (
              <Link
                key={one.id || "all"}
                href={one.id === "" ? "/inbox" : `/inbox?filter=${one.id}`}
                className={
                  one.id === active
                    ? "rounded-full bg-brand-weak px-2.5 py-1 text-xs font-semibold text-brand-text"
                    : "rounded-full bg-raised px-2.5 py-1 text-xs font-semibold text-ink-3 hover:text-ink"
                }
              >
                {one.labelKey ? t(one.labelKey) : one.id}
                <span className="ms-1 font-normal tabular-nums opacity-75">
                  {countFor(one.id)}
                </span>
              </Link>
            ))}
          </CardBody>
        </Card>

        {rows.length === 0 ? (
          <Card>
            <CardBody>
              <p className="text-sm text-ink-2">
                {active === ""
                  ? t("inbox.nothingNew")
                  : t("inbox.nothingHereUnderThat")}
              </p>
              <p className="mt-1 text-xs text-ink-3">
                {t("inbox.aRowAppearsWhen")}
              </p>
            </CardBody>
          </Card>
        ) : (
          /* A named region around the groups, so the list is addressable
           separately from the filter row above it. The filter chips carry
           the same words as the reason chips by design, which makes "is
           there a Joined row" unanswerable without this: the end-to-end
           spec asked exactly that and matched the filter link instead. A
           labelled region is the right answer for a screen reader too,
           which otherwise meets an unnamed run of sections. */
          <section
            aria-label={t("inbox.notifications")}
            className="flex flex-col gap-4.5"
          >
            {[...groups.entries()].map(([key, held]) => {
              const first = held[0];
              if (!first) {
                return null;
              }
              const href = subjectLink(first.subjectType, first.subjectId);
              return (
                <section key={key} className="flex flex-col gap-1.5">
                  <h2 className="flex items-center gap-2 px-0.5 text-xs font-bold uppercase tracking-wide text-ink-3">
                    {href ? (
                      <Link
                        href={href}
                        className="flex min-w-0 items-center gap-2 hover:text-ink hover:underline"
                      >
                        {heading(first.subjectType, first.subjectTitle)}
                      </Link>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2">
                        {heading(first.subjectType, first.subjectTitle)}
                      </span>
                    )}
                    <span className="rounded-full bg-raised px-1.5 py-0.5 text-xs font-semibold text-ink-3">
                      {held.length}
                    </span>
                    {first.watching ? (
                      <ActionForm action={mute}>
                        <input
                          type="hidden"
                          name="subjectType"
                          value={first.subjectType ?? ""}
                        />
                        <input
                          type="hidden"
                          name="subjectId"
                          value={first.subjectId ?? ""}
                        />
                        <input type="hidden" name="subscribe" value="false" />
                        <Button
                          type="submit"
                          size="sm"
                          className="h-5 px-1.5 text-xs font-semibold normal-case"
                        >
                          {t("inbox.mute")}
                        </Button>
                      </ActionForm>
                    ) : null}
                  </h2>
                  <div className="flex flex-col gap-1.5">
                    {held.map((row) => (
                      <NotificationRow key={row.id} row={row} href={href} />
                    ))}
                  </div>
                </section>
              );
            })}
          </section>
        )}
      </div>
    </>
  );
}

function reasonTone(reason: Row["reason"]): "info" | "warn" | "neutral" {
  if (reason === "mentioned" || reason === "review") {
    return "warn";
  }
  if (reason === "check_in" || reason === "session" || reason === "reminder") {
    return "info";
  }
  return "neutral";
}

async function NotificationRow({
  row,
  href,
}: {
  readonly row: Row;
  readonly href: string | null;
}) {
  const { t } = await getTranslations();

  // The rule's own condition, in METHOD.md's words, for a nudge row. The
  // nudge's channel message is deliberately one generic line for every rule
  // (see `draftFor` in packages/core/src/nudges/deliver.ts), so this is where
  // the reader finds out what actually fired.
  const rule = row.ruleKey ? trigger(row.ruleKey) : undefined;
  // The rule's name for the chip, which carried the key (P8-G11d). Falls back
  // to the key, so a trigger with no name still labels the row.
  const named = row.ruleKey ? TRIGGER_NAME_KEYS[row.ruleKey] : undefined;
  const ruleName =
    row.ruleKey === null || row.ruleKey === undefined
      ? null
      : named === undefined
        ? row.ruleKey
        : t(named);
  // Who sent it, the Coach or the Champion, and how they look saying it.
  const face = row.ruleKey ? faceForTrigger(row.ruleKey) : null;
  // Who did it, when a person did (UAT M10-04): "Commented on a goal" alone
  // left the reader guessing who had written to them.
  const line =
    (row.rendered && row.actorName
      ? `${row.actorName} · ${row.rendered}`
      : row.rendered) ??
    (rule ? triggerFires(t, rule.key, rule.fires) : null) ??
    (ruleName === null
      ? t(REASON_FALLBACK_KEYS[row.reason] ?? "inbox.somethingHappenedHere")
      : t("inbox.reminder", { rule: ruleName }));

  return (
    // `group`, so resting anywhere on the row plays the sender's face.
    <div className="group flex flex-wrap items-start gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5">
      <span
        aria-hidden
        className={
          row.readAt === null
            ? "mt-1.5 size-2 flex-none rounded-full bg-brand"
            : "mt-1.5 size-2 flex-none rounded-full bg-transparent"
        }
      />
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone={reasonTone(row.reason)}>
            {REASON_LABEL_KEYS[row.reason]
              ? t(REASON_LABEL_KEYS[row.reason] as string)
              : row.reason}
          </Chip>
          {row.readAt === null ? (
            <span className="sr-only">{t("inbox.unread")}</span>
          ) : null}
          {ruleName === null ? null : (
            <span className="inline-flex items-center gap-1">
              {face ? (
                <AgentFace
                  agent={face.agent}
                  mood={face.mood}
                  className="size-4.5"
                />
              ) : null}
              <Chip tone="agent">{ruleName}</Chip>
            </span>
          )}
          <span className="text-xs text-ink-3">
            {new Date(row.createdAt)
              .toISOString()
              .slice(0, 16)
              .replace("T", " ")}
          </span>
        </div>
        {href ? (
          <Link href={href} className="text-sm text-ink hover:underline">
            {line}
          </Link>
        ) : (
          <p className="text-sm text-ink">{line}</p>
        )}
      </div>
      <div className="flex w-full flex-wrap items-center gap-1.5 ps-4.5 sm:w-auto sm:flex-none sm:ps-0">
        {row.readAt === null ? (
          <ActionForm action={markRead}>
            <input type="hidden" name="notificationId" value={row.id} />
            <Button type="submit" size="sm">
              {t("inbox.markRead")}
            </Button>
          </ActionForm>
        ) : null}
        {SNOOZE_CHOICES.map((choice) => (
          <ActionForm key={choice.minutes} action={snooze}>
            <input type="hidden" name="notificationId" value={row.id} />
            <input
              type="hidden"
              name="untilMinutes"
              value={String(choice.minutes)}
            />
            <Button type="submit" variant="ghost" size="sm">
              {t(choice.labelKey)}
            </Button>
          </ActionForm>
        ))}
      </div>
    </div>
  );
}
