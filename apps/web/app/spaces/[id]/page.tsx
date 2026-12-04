import {
  ACCESS_LEVELS,
  callAction,
  OperationError,
  RHYTHM_ASSIST_KEYS,
} from "@openokr/core";
import { canonThresholds, type ResolvedThresholds } from "@openokr/method";
import { buttonVariants, Card, CardBody, CardHeader, Chip } from "@openokr/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { resolveAccessLevelFor } from "../../../lib/access";
import { assistOffered } from "../../../lib/assists";
import { Attachments } from "../../../lib/attachments.tsx";
import { getPool } from "../../../lib/auth";
import { FeedPanel } from "../../../lib/feed-panel.tsx";
import { nameOf, SPACE_ROLE_NAME_KEYS } from "../../../lib/identifier-names.ts";
import { itemTitle } from "../../../lib/page-title.ts";
import { SectionBoundary } from "../../../lib/section-boundary.tsx";
import { SectionLoading } from "../../../lib/segment-loading.tsx";
import { getTranslations } from "../../../lib/translations";
import { WatchControl } from "../../../lib/watch-control.tsx";
import { WeeklyFigures } from "../../../lib/weekly-figures.tsx";
import { requireWorkspace } from "../../../lib/workspace";
import {
  readSubjectDocuments,
  SubjectDocuments,
} from "../../documents/subject-documents.tsx";
import { ScheduleSessions } from "../../sessions/schedule.tsx";
import { BlockerSummary } from "./blocker-summary.tsx";
import { SpaceManagement } from "./manage.tsx";
import { SpaceHolidaysCard } from "./space-holidays.tsx";
import { SpaceMembership } from "./space-membership";
import { SpaceSettingsCard } from "./space-settings.tsx";
import { SpaceGoals, SpaceKpiTrees } from "./space-work.tsx";

/** The tab reads this item's own name (lib/page-title.ts). */
export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return itemTitle(
    "pageTitle.space",
    async (context) => (await callAction(context, "spaces.read", { id })).name,
  );
}

/**
 * A workspace-wide read the reader is not allowed, as null.
 *
 * **A guest holds nothing on the workspace itself** (completeness review
 * M-22): they reach the one space they were invited to. The workspace's
 * calendar and its rhythm settings are workspace-wide reads, so both refuse a
 * guest with not-found, and without this the one page a guest was invited to
 * open would not render for them. What the page needs from either has a
 * default: the feed is dated in UTC and the figures are banded by the canon's
 * thresholds. Any other failure is still a failure.
 */
function refusedAsNull(error: unknown): null {
  if (error instanceof OperationError && error.code === "not_found") {
    return null;
  }
  throw error;
}

/**
 * A space home (TECHNICAL-PLAN §4.2, P3-T01).
 *
 * Started as a shell carrying only the membership model. It now answers "how
 * is this team doing": the space's open goals and its KPI trees (completeness
 * review M-22), the confidence trend and the streak (P6-G19c), last week's
 * digest as the room read it, the open blocker board (P4-T15b-b), the
 * sessions ahead (P5-T01c) and who is in the space in what role. Sessions are
 * booked here since H-08, and the space's own documents and files hang here
 * since M-01.
 *
 * **The goals and the KPI trees stream in on their own**, each behind a
 * Suspense boundary with a skeleton and an error boundary of its own, because
 * they are the two largest reads on the page and neither should hold up, or
 * take down, the team's week.
 */
export default async function SpacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** The feed's cursor, which is the only thing this page reads (P6-G11b). */
  searchParams: Promise<{ at?: string; id?: string }>;
}) {
  const { t } = await getTranslations();

  const { id } = await params;
  const { session, workspace } = await requireWorkspace();
  // Built once. It was written out at each call site, and P6-G19c would have
  // added three more copies of it.
  const actor = {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };

  // The feed for this surface (S-31, P6-G11b). Both halves of the cursor or
  // neither: a half cursor is a link somebody edited by hand.
  const feedParams = await searchParams;
  const feedCursor =
    feedParams.at && feedParams.id
      ? { at: feedParams.at, id: feedParams.id }
      : undefined;
  const [feedItems, feedDirectory, feedSettings] = await Promise.all([
    callAction(actor, "activities.spaceFeed", {
      spaceId: id,
      ...(feedCursor ? { cursor: feedCursor } : {}),
    }),
    callAction(actor, "people.directory", {}),
    callAction(actor, "settings.readForMember", {}).catch(refusedAsNull),
  ]);
  const feedNames = new Map(
    feedDirectory.map((member) => [member.id, member.name]),
  );

  // Whether this reader is watching this subject (P6-G07b). Read here rather
  // than in the control, because the control is a client component and the
  // answer is part of the page's own first paint.
  const watch = await callAction(actor, "subscriptions.read", {
    subjectType: "space",
    subjectId: id,
  });

  let space: Awaited<ReturnType<typeof callAction<"spaces.read">>>;
  try {
    space = await callAction(actor, "spaces.read", { id });
  } catch (error) {
    // A space the reader may not see is indistinguishable from one that does
    // not exist (§8.1 layer 2).
    if (error instanceof OperationError && error.code === "not_found") {
      notFound();
    }
    throw error;
  }

  // The space's holidays (METHOD.md §7.4, P9-T19b-a), which every reader
  // of the space may see, because they say when nothing is due.
  const holidays = await callAction(actor, "spaces.holidays", { id });

  // This space's own sessions (P5-T01c). The space is where a session is
  // scheduled and run, so this is the entry point that matters most: a
  // facilitator opening their team home should see the room they are about to
  // run without going anywhere else first.
  const sessions = await callAction(actor, "sessions.list", { spaceId: id });
  const liveOrAhead = sessions.filter(
    (row) => row.state === "running" || row.state === "scheduled",
  );

  // The board, ranked by §11's ladder. Deterministic and needs no provider
  // (P4-T15b-b).
  const board = await callAction(actor, "blockers.board", { spaceId: id });
  // Its summary, offered only over a board with something on it and only
  // where a provider may write it (M-09). The board is the same either way.
  const summaryOffered =
    board.blockers.length > 0 &&
    (await assistOffered(
      workspace.workspaceId,
      RHYTHM_ASSIST_KEYS.summariseBlockers,
      "balanced",
      session.user.id,
    ));

  // **The team's own week (P6-G19c, GAP-AUDIT B-10).** The trend, the streak
  // and the last closed week's figures. The blocker board below already
  // arrived at P4-T15b-b; these are the three the space home was missing.
  //
  // The reads are scoped by the same context every other read on this page
  // uses, and `spaces.read` above has already answered not-found for a space
  // the reader may not see, so there is nothing extra to refuse here.
  const TREND_WEEKS = 12;
  const [trend, streak, rhythm, practice] = await Promise.all([
    callAction(actor, "sessions.confidenceTrend", {
      spaceId: id,
      weeks: TREND_WEEKS,
    }),
    callAction(actor, "sessions.readStreak", { spaceId: id }),
    callAction(actor, "rhythm.read", {}).catch(refusedAsNull),
    callAction(actor, "practice.read", {}).catch(refusedAsNull),
  ]);

  // Last week is the last session this space closed, and its digest is what
  // the room read at the time. A running session is deliberately not it: the
  // figures move until it closes.
  const lastClosed = sessions
    .filter((row) => row.state === "closed")
    .sort((left, right) =>
      right.scheduledFor.localeCompare(left.scheduledFor),
    )[0];
  const lastWeek = lastClosed
    ? await callAction(actor, "sessions.digest", { sessionId: lastClosed.id })
    : null;

  // Managing a space (P6-G18a). `spaces.update`, `addMember`, `setMemberRole`
  // and `removeMember` all declare `edit`, which a space manager holds through
  // their own binding; `archive` declares `full`, because a space is where a
  // team's whole history lives. The controls are drawn to match, and each
  // action refuses independently.
  const level = await resolveAccessLevelFor(
    workspace.workspaceId,
    workspace.memberId,
  );
  const canManage = level >= ACCESS_LEVELS.full || space.ownRole === "manager";
  // Which providers this workspace has connected, so the settings card offers
  // a channel only where one could post (M-23). The member's own read, which
  // any member may make; the connections list itself is an administrator's.
  const connectedProviders = canManage
    ? (await callAction(actor, "channels.mySettings", {})).connected
    : [];
  const candidates = canManage
    ? (await callAction(actor, "people.directory", {})).filter(
        (member) =>
          !space.members.some((inSpace) => inSpace.memberId === member.id),
      )
    : [];

  // The space's own documents and files (REQUIREMENTS §4: "team homes with
  // their own goals, sessions, documents", completeness review M-01). Both
  // read through the space, which `spaces.read` above has already answered
  // for. A refusal leaves the card off rather than the page, the same as the
  // two workspace-wide reads above, because this is a guest's one door.
  const [documents, attachments] = await Promise.all([
    readSubjectDocuments(actor, "space", id).catch(refusedAsNull),
    callAction(actor, "attachments.list", {
      subjectType: "space",
      subjectId: id,
    }).catch(refusedAsNull),
  ]);
  const canWrite = level >= ACCESS_LEVELS.edit;

  return (
    <div className="stagger flex flex-col gap-4.5">
      <Card>
        <CardHeader>
          <h1 dir="auto" className="text-lg font-bold text-ink">
            {space.name}
          </h1>
          {space.mission ? (
            <p className="text-sm text-ink-3">{space.mission}</p>
          ) : null}
        </CardHeader>
        <CardBody className="flex flex-col gap-3.5">
          <SpaceMembership spaceId={space.id} ownRole={space.ownRole} />
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-ink-2">
              {t("spaces.detail.members", { memberCount: space.memberCount })}
            </h2>
            <ul className="flex flex-col gap-1.5">
              {space.members.map((member) => (
                <li
                  key={member.memberId}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-ink">{member.name}</span>
                  <span className="flex items-center gap-2">
                    <Chip tone={member.role === "member" ? "neutral" : "brand"}>
                      {nameOf(SPACE_ROLE_NAME_KEYS, member.role, t)}
                    </Chip>
                    {member.memberId === space.coordinatorMemberId ? (
                      <Chip tone="info">
                        {t("spaces.detail.runsTheWeeklySession")}
                      </Chip>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
            {space.coordinatorMemberId &&
            !space.members.some(
              (member) =>
                member.memberId === space.coordinatorMemberId &&
                member.role === "coordinator",
            ) ? (
              <p className="text-sm text-ink-3">
                {t("spaces.detail.noCoordinatorIsNamed")}
              </p>
            ) : null}
          </div>
        </CardBody>
      </Card>

      {/* The team's own work (completeness review M-22). */}
      <SectionBoundary headingKey="spaces.detail.goalsFailed">
        <Suspense fallback={<SectionLoading rows={3} />}>
          <SpaceGoals context={actor} spaceId={space.id} />
        </Suspense>
      </SectionBoundary>
      <SectionBoundary headingKey="spaces.detail.kpiTreesFailed">
        <Suspense fallback={<SectionLoading rows={2} />}>
          <SpaceKpiTrees
            context={actor}
            spaceId={space.id}
            canEdit={level >= ACCESS_LEVELS.edit}
          />
        </Suspense>
      </SectionBoundary>

      {documents ? (
        <SubjectDocuments
          subjectType="space"
          subjectId={space.id}
          documents={documents}
          canEdit={canWrite}
        />
      ) : null}
      {attachments ? (
        <Attachments
          subjectType="space"
          subjectId={space.id}
          attachments={attachments}
          canEdit={canWrite}
        />
      ) : null}

      {/* §4.14's space scope (P6-G18b). Placed under the management card
          because it is the same audience and the rarer thing to change. */}
      {/* Absent for a reader who cannot read the workspace's rhythm, which is
          a guest: the card is about what this space inherits from it. */}
      {rhythm ? (
        <SpaceSettingsCard
          spaceId={space.id}
          settings={space.settings}
          // The workspace is strict through its practice's strict mode since
          // P9-T05, and the old column only for a workspace an older
          // release wrote to; either means what a space inherits is strict.
          workspaceStrictness={
            practice?.practice.strictMode === "on"
              ? "strict"
              : rhythm.coachStrictness
          }
          workspaceFrequency={rhythm.defaultCheckInFrequency}
          canManage={canManage}
          connectedProviders={connectedProviders}
        />
      ) : null}

      <SpaceHolidaysCard
        spaceId={space.id}
        holidays={holidays}
        canManage={canManage}
      />

      <SpaceManagement
        spaceId={space.id}
        name={space.name}
        mission={space.mission}
        members={space.members}
        candidates={candidates.map((member) => ({
          id: member.id,
          name: member.name,
          title: member.title,
          kind: member.kind,
        }))}
        canManage={canManage}
        canArchive={level >= ACCESS_LEVELS.full}
      />

      <WeeklyFigures
        trend={[...trend]}
        streakWeeks={streak.currentWeeks}
        weeks={TREND_WEEKS}
        thresholds={
          rhythm
            ? (rhythm.thresholds as unknown as ResolvedThresholds)
            : canonThresholds()
        }
      />

      {/* Last week's figures, as the digest recorded them (P6-G19c). */}
      <Card>
        <CardHeader className="justify-between">
          <span>{t("common.lastWeek")}</span>
          {lastWeek ? (
            <span className="text-xs text-ink-3">
              {t("spaces.detail.weekOf", { weekStart: lastWeek.weekStart })}
            </span>
          ) : null}
          <WatchControl subjectType="space" subjectId={id} initial={watch} />
        </CardHeader>
        <CardBody>
          {lastWeek === null ? (
            <p className="text-sm text-ink-3">
              {t("spaces.detail.noWeekHasClosed")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {lastWeek.lines.map((line) => (
                <li key={line} className="text-sm text-ink-2">
                  {line}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* P5-T01c: the door to S-22 to S-25, which nothing linked to. */}
      <Card>
        <CardHeader className="justify-between">
          <span>{t("common.sessions")}</span>
          <Link className={buttonVariants({ size: "sm" })} href="/sessions">
            {t("spaces.detail.allSessions")}
          </Link>
        </CardHeader>
        <CardBody>
          {liveOrAhead.length === 0 ? (
            <p className="text-sm text-ink-3">
              {t("spaces.detail.nothingScheduledInThis")}
            </p>
          ) : (
            <ul
              aria-label={t("common.sessions")}
              className="flex flex-col gap-1.5"
            >
              {liveOrAhead.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/session/${row.id}`}
                    className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 transition-colors hover:border-brand hover:bg-raised"
                  >
                    <span
                      dir="auto"
                      className="truncate text-sm font-medium text-ink"
                    >
                      {row.title}
                    </span>
                    {row.state === "running" ? (
                      <Chip tone="brand">{t("common.inProgress")}</Chip>
                    ) : null}
                    <span className="ms-auto flex-none text-xs font-semibold text-brand-text">
                      {row.state === "running"
                        ? t("spaces.detail.rejoin")
                        : t("cycle.drafting.open")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Booking this room's rhythm, here where the team is (H-08). */}
      <ScheduleSessions spaceId={space.id} />

      {/* P4-T15b-b: the open-blocker board REQUIREMENTS §7 asks for. */}
      <Card>
        <CardHeader>{t("common.openBlockers")}</CardHeader>
        <CardBody className="flex flex-col gap-3">
          {summaryOffered ? <BlockerSummary spaceId={space.id} /> : null}
          {board.blockers.length === 0 ? (
            <p className="text-sm text-ink-3">
              {t("spaces.detail.nothingIsStuckIn")}
            </p>
          ) : (
            <ol
              aria-label={t("common.openBlockers")}
              className="flex flex-col gap-2.5"
            >
              {board.blockers.map((blocker) => (
                <li key={blocker.id} className="flex flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Chip tone="neutral">
                      {blocker.type.replace(/_/g, " ")}
                    </Chip>
                    {blocker.pastTheClock ? (
                      <Chip tone="bad">{t("spaces.detail.pastTheClock")}</Chip>
                    ) : null}
                    {blocker.escalation === "none" ? null : (
                      <Chip tone="warn">
                        {t("spaces.detail.escalatedTo", {
                          escalation: blocker.escalation,
                        })}
                      </Chip>
                    )}
                    <span className="text-xs text-ink-4">
                      {blocker.ageHours}h
                    </span>
                  </span>
                  <p className="text-sm text-ink">{blocker.nextAction}</p>
                  <p className="text-xs text-ink-3">
                    {blocker.blockedTitle
                      ? blocker.ownerName !== null
                        ? t("spaces.detail.ownerBlocks", {
                            owner: blocker.ownerName,
                            title: blocker.blockedTitle,
                          })
                        : t("spaces.detail.noOwnerBlocks", {
                            title: blocker.blockedTitle,
                          })
                      : (blocker.ownerName ?? t("spaces.detail.noOwnerNamed"))}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>
      <FeedPanel
        title={t("common.activity")}
        explains={t("spaces.detail.feedExplains")}
        items={feedItems}
        names={feedNames}
        timeZone={String(feedSettings?.settings.timezone ?? "UTC")}
        basePath={`/spaces/${id}`}
        paged={feedCursor !== undefined}
        live={{ scope: "space", subjectId: id }}
      />
    </div>
  );
}
