import { ACCESS_LEVELS, callAction, OperationError } from "@openokr/core";
import {
  Card,
  CardBody,
  CardHeader,
  Chip,
  SubmitButton,
  TextInput,
} from "@openokr/ui";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { resolveAccessLevelFor } from "../../../lib/access";
import { Attachments } from "../../../lib/attachments.tsx";
import { getPool } from "../../../lib/auth";
import { readConversation } from "../../../lib/conversation.ts";
import { CopyLink } from "../../../lib/copy-link.tsx";
import { DeleteControl } from "../../../lib/delete-control.tsx";
import { itemTitle } from "../../../lib/page-title.ts";
import { PreviousNext } from "../../../lib/previous-next.tsx";
import { shortLinkPath } from "../../../lib/short-links.ts";
import { SubjectComments } from "../../../lib/subject-comments.tsx";
import { getTranslations } from "../../../lib/translations";
import { WatchControl } from "../../../lib/watch-control.tsx";
import { requireWorkspace } from "../../../lib/workspace";
import {
  addChecklistItemAction,
  assignTaskAction,
  removeChecklistItemAction,
  setChecklistItemAction,
  setDueOnAction,
  setInitiativeAction,
  setTaskStatusAction,
  unassignTaskAction,
} from "../../board/actions.ts";
import { ActionForm } from "../../cycle/action-form.tsx";
import { InlineSelect } from "../../initiatives/inline-select.tsx";
import {
  ChecklistLine,
  DueDateField,
  InitiativeField,
  RailButton,
} from "./controls.tsx";

/** The tab reads this item's own name (lib/page-title.ts). */
export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return itemTitle(
    "pageTitle.task",
    async (context) => (await callAction(context, "tasks.read", { id })).title,
  );
}

/**
 * One task (UIUX-PLAN.md §6 S-28, P5-T11).
 *
 * Title, status, description, checklist, files, the discussion, and a right
 * rail with assignees, the due date, the initiative and the key result it
 * serves. The files and the discussion are the goal page's own two panels,
 * mounted here at completeness review M-01. Until then this page told its
 * reader a task kept neither, which the actions had allowed all along.
 *
 * **The key result on the rail is a link, not a number.** Nothing on this page
 * turns a finished task into progress.
 *
 * Each status names the catalogue key its label is read from.
 */
const STATUS_OPTIONS = [
  { value: "backlog", label: "board.backlog" },
  { value: "todo", label: "board.toDo" },
  { value: "in_progress", label: "common.inProgress" },
  { value: "done", label: "board.done" },
] as const;

export default async function TaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslations();

  const { session, workspace } = await requireWorkspace();
  const context = {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };
  const { id } = await params;

  const task = await callAction(context, "tasks.read", { id }).catch(
    (error: unknown) => {
      if (error instanceof OperationError && error.code === "not_found") {
        notFound();
      }
      throw error;
    },
  );
  // A short link lands on the page at its key, which every link and form on
  // it is built from (docs/design/short-ids.md S6).
  if (task.id !== id) {
    redirect(`/tasks/${task.id}`);
  }

  // Whether this reader is watching this subject (P6-G07b). Read here rather
  // than in the control, because the control is a client component and the
  // answer is part of the page's own first paint.
  const watch = await callAction(context, "subscriptions.read", {
    subjectType: "task",
    subjectId: id,
  });

  const level = await resolveAccessLevelFor(
    workspace.workspaceId,
    workspace.memberId,
  );
  const canEdit = level >= ACCESS_LEVELS.edit;
  // The initiatives this task can move into: those of its own space, which
  // is where `tasks.update` lets it go (plan 0.8.0 I2).
  const spaceInitiatives = canEdit
    ? await callAction(context, "initiatives.list", { spaceId: task.spaceId })
    : [];

  const members = canEdit
    ? (await callAction(context, "people.directory", {})).filter(
        (one) => one.kind === "human",
      )
    : [];
  // The files and the discussion S-28 asks for (completeness review M-01).
  // Both actions took a task since P5-T12 and P6-T04b; this page said they
  // did not.
  const attachments = await callAction(context, "attachments.list", {
    subjectType: "task",
    subjectId: id,
  });
  const conversation = await readConversation(context, "task", id);

  // The tasks either side of this one on its space's board, column by column
  // in the board's own order, which the link above leads back to: the links
  // and the `[` and `]` keys (plan 0.7.0, U2).
  const board = await callAction(context, "tasks.board", {
    spaceId: task.spaceId,
    limit: 200,
  });
  const onBoard = board.columns.flatMap((column) => column.cards);
  const at = onBoard.findIndex((one) => one.id === id);
  const before = at > 0 ? onBoard[at - 1] : undefined;
  const after = at >= 0 ? onBoard[at + 1] : undefined;

  const assigned = new Set(task.assignees.map((one) => one.id));
  const statusOptions = STATUS_OPTIONS.map((one) => ({
    value: one.value,
    label: t(one.label),
  }));

  return (
    <div className="flex w-full flex-col gap-4.5 xl:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <Card>
          <CardHeader className="flex-wrap justify-between">
            <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link
                  href={`/board?space=${task.spaceId}`}
                  className="text-xs text-ink-3 hover:text-brand-text"
                >
                  {task.spaceName}
                </Link>
                <PreviousNext
                  previous={
                    before
                      ? {
                          href: `/tasks/${before.id}`,
                          label: t("tasks.detail.previous"),
                        }
                      : null
                  }
                  next={
                    after
                      ? {
                          href: `/tasks/${after.id}`,
                          label: t("tasks.detail.next"),
                        }
                      : null
                  }
                />
              </div>
              <h1 dir="auto" className="text-lg font-bold text-ink">
                {task.title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {canEdit ? (
                <InlineSelect
                  label={t("checkIn.composer.status")}
                  value={task.status}
                  options={statusOptions}
                  onSave={setTaskStatusAction.bind(null, task.id)}
                />
              ) : (
                <Chip tone="neutral">
                  {statusOptions.find((one) => one.value === task.status)
                    ?.label ?? task.status}
                </Chip>
              )}
              <WatchControl subjectType="task" subjectId={id} initial={watch} />
              <CopyLink path={shortLinkPath("task", task)} />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="justify-between">
            <h2 className="text-sm font-bold text-ink">
              {t("tasks.detail.checklist")}
            </h2>
            <span className="text-xs text-ink-3">
              {t("common.ofDone2", {
                done: task.checklist.done,
                total: task.checklist.total,
              })}
            </span>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {task.items.length === 0 ? (
              <p className="rounded-md border border-line border-dashed px-2.5 py-4 text-center text-xs text-ink-3">
                {t("tasks.detail.nothingBrokenDownYet")}
              </p>
            ) : (
              <ul className="flex flex-col gap-1" data-testid="task-checklist">
                {task.items.map((item) => (
                  <ChecklistLine
                    key={item.id}
                    title={item.title}
                    done={item.done}
                    disabled={!canEdit}
                    onToggle={setChecklistItemAction.bind(
                      null,
                      task.id,
                      item.id,
                    )}
                    onRemove={removeChecklistItemAction.bind(
                      null,
                      task.id,
                      item.id,
                    )}
                  />
                ))}
              </ul>
            )}

            {canEdit ? (
              <ActionForm
                action={addChecklistItemAction}
                className="flex flex-wrap items-end gap-2"
              >
                <input type="hidden" name="id" value={task.id} />
                <TextInput
                  label={t("tasks.detail.addALine")}
                  name="title"
                  maxLength={300}
                  placeholder={t("tasks.detail.draftTheCopy")}
                  className="flex-1"
                />
                <SubmitButton
                  bare
                  className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand"
                >
                  {t("common.add")}
                </SubmitButton>
              </ActionForm>
            ) : null}
          </CardBody>
        </Card>

        <Attachments
          subjectType="task"
          subjectId={id}
          attachments={attachments}
          canEdit={canEdit}
        />

        <Card>
          <CardBody>
            <SubjectComments
              subjectType="task"
              subjectId={id}
              comments={conversation.comments}
              reactions={conversation.reactions}
              currentMemberId={workspace.memberId}
            />
          </CardBody>
        </Card>
      </div>

      <div className="flex w-full flex-none flex-col gap-3.5 xl:w-80">
        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-ink">
              {t("tasks.detail.assignees")}
            </h2>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {task.assignees.length === 0 ? (
              <p className="text-xs text-ink-3">
                {t("tasks.detail.nobodyYet")}
              </p>
            ) : (
              <ul className="flex flex-col gap-1" data-testid="task-assignees">
                {task.assignees.map((one) => (
                  <li
                    key={one.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span dir="auto" className="truncate text-sm text-ink">
                      {one.name}
                    </span>
                    {canEdit ? (
                      <RailButton
                        // Starts with the word the button shows, so a voice
                        // command that says what it sees reaches it.
                        label={t("tasks.detail.removeName", {
                          name: one.name,
                        })}
                        text={t("common.remove")}
                        onRun={unassignTaskAction.bind(null, task.id, one.id)}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {canEdit
              ? members
                  .filter((one) => !assigned.has(one.id))
                  .map((one) => (
                    <RailButton
                      key={one.id}
                      label={t("tasks.detail.assignName", { name: one.name })}
                      text={t("tasks.detail.assignName", { name: one.name })}
                      onRun={assignTaskAction.bind(null, task.id, one.id)}
                    />
                  ))
              : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-ink">
              {t("tasks.detail.whereItSits")}
            </h2>
          </CardHeader>
          <CardBody className="flex flex-col gap-2 text-sm">
            <Row label={t("board.due")}>
              {canEdit ? (
                <DueDateField
                  dueOn={task.dueOn}
                  disabled={false}
                  onSave={setDueOnAction.bind(null, task.id)}
                />
              ) : (
                <span className="text-ink-2">
                  {task.dueOn ?? t("tasks.detail.noDate")}
                </span>
              )}
            </Row>
            <Row label={t("tasks.detail.initiative")}>
              {canEdit ? (
                <InitiativeField
                  initiativeId={task.initiativeId}
                  current={
                    task.initiativeId &&
                    !spaceInitiatives.some(
                      (one) => one.id === task.initiativeId,
                    )
                      ? {
                          id: task.initiativeId,
                          label:
                            task.initiativeTitle ??
                            t("tasks.detail.anInitiative"),
                        }
                      : null
                  }
                  options={spaceInitiatives.map((one) => ({
                    id: one.id,
                    label: one.title,
                  }))}
                  onSave={setInitiativeAction.bind(null, task.id)}
                />
              ) : task.initiativeId ? (
                <Link
                  href={`/initiatives/${task.initiativeId}`}
                  className="text-brand-text hover:underline"
                >
                  {task.initiativeTitle ?? t("tasks.detail.anInitiative")}
                </Link>
              ) : (
                <span className="text-ink-3">{t("tasks.detail.none")}</span>
              )}
            </Row>
            <Row label={t("common.keyResult")}>
              {task.keyResultTitle ? (
                <span className="text-ink-2">{task.keyResultTitle}</span>
              ) : (
                <span className="text-ink-3">{t("tasks.detail.none")}</span>
              )}
            </Row>
          </CardBody>
        </Card>
        {/*
         * **Inside the rail, not beside it** (P6-G27b). The row above holds a
         * `min-w-0 flex-1` content column and this `xl:w-80` rail; a child
         * that is neither takes its intrinsic width and squeezes the column,
         * which `two-column-rows.test.ts` now refuses.
         */}
        {level >= ACCESS_LEVELS.full ? (
          <DeleteControl subject="task" id={id} returnTo="/board" />
        ) : null}
      </div>
    </div>
  );
}

function Row({
  label,
  children,
}: {
  readonly label: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-ink-3">{label}</span>
      {children}
    </div>
  );
}
