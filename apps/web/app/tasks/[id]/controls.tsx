"use client";

import {
  DateInput,
  type EntityOption,
  EntityPicker,
  guardPress,
  Spinner,
  useTranslations,
} from "@openokr/ui";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { Conflict } from "../../../lib/conflict.ts";
import { ConflictNotice } from "../../../lib/conflict-notice.tsx";
import type { WriteState } from "../../cycle/write-state.ts";

/**
 * The task page's small writes (S-28, P5-T11).
 *
 * Each one holds its own pending state and shows the server's refusal beside
 * itself, which is the same shape `InlineSelect` set: a control that reverted
 * silently tells a reader who lacks edit access nothing at all, and the sentence
 * they need is already written in `packages/core`.
 */

function useRun() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Which control started the write in flight, so only that one shows a spinner.
  const [acting, setActing] = useState<string | null>(null);
  const run = (
    name: string,
    fn: () => Promise<WriteState>,
    revert?: () => void,
  ) => {
    setError(null);
    setActing(name);
    startTransition(async () => {
      const state = await fn();
      if (state.error) {
        revert?.();
        setError(state.error);
      }
    });
  };
  return { error, pending, acting, run };
}

export function ChecklistLine({
  title,
  done,
  disabled,
  onToggle,
  onRemove,
}: {
  readonly title: string;
  readonly done: boolean;
  readonly disabled: boolean;
  readonly onToggle: (done: boolean) => Promise<WriteState>;
  /**
   * Taking the line off (P6-G27). Absent where the reader cannot edit, and
   * distinct from ticking it: a ticked line says the work was done, and a
   * removed one says it was never work.
   */
  readonly onRemove?: () => Promise<WriteState>;
}) {
  const { t } = useTranslations();
  const [ticked, setTicked] = useState(done);
  const { error, pending, acting, run } = useRun();

  return (
    <li className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={ticked}
          disabled={disabled || pending}
          onChange={(event) => {
            const next = event.target.checked;
            setTicked(next);
            run(
              "toggle",
              () => onToggle(next),
              () => setTicked(!next),
            );
          }}
          className="size-3.5 rounded border-line"
        />
        <span
          dir="auto"
          className={ticked ? "text-ink-3 line-through" : undefined}
        >
          {title}
        </span>
        {pending && acting === "toggle" ? <Spinner /> : null}
        {onRemove && !disabled ? (
          // Refused with `aria-disabled`, not `disabled`, so the button keeps
          // keyboard focus while the write is sent; see `guardPress`.
          <button
            type="button"
            aria-disabled={pending || undefined}
            aria-busy={(pending && acting === "remove") || undefined}
            aria-label={`${t("common.remove")} "${title}"`}
            onClick={guardPress(pending, () => run("remove", onRemove))}
            className="ms-auto inline-flex items-center gap-1.5 text-xs text-ink-4 hover:text-bad"
          >
            {pending && acting === "remove" ? <Spinner /> : null}
            <span>{t("common.remove")}</span>
          </button>
        ) : null}
      </label>
      {error ? (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      ) : null}
    </li>
  );
}

export function RailButton({
  label,
  text,
  onRun,
}: {
  readonly label: string;
  readonly text: string;
  readonly onRun: () => Promise<WriteState>;
}) {
  const { error, pending, run } = useRun();
  return (
    <span className="flex flex-col items-start gap-1">
      {/* Refused with `aria-disabled`, not `disabled`, so the button keeps
       * keyboard focus while the write is sent; see `guardPress`. */}
      <button
        type="button"
        aria-label={label}
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
        onClick={guardPress(pending, () => run("run", onRun))}
        className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs text-ink-2 hover:border-brand disabled:text-ink-4 aria-disabled:text-ink-4"
      >
        {pending ? <Spinner /> : null}
        <span>{text}</span>
      </button>
      {error ? (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The due date, saved as it is picked.
 *
 * **It sends the date it was drawn with beside the new one** (D3,
 * optimistic-concurrency.md V4), so a date somebody else changed since is
 * refused rather than overwritten, with keep mine and take theirs.
 */
export function DueDateField({
  dueOn,
  disabled,
  onSave,
}: {
  readonly dueOn: string | null;
  readonly disabled: boolean;
  readonly onSave: (dueOn: string, read: string) => Promise<WriteState>;
}) {
  const { t } = useTranslations();

  const [value, setValue] = useState(dueOn ?? "");
  // What the field was last drawn with or saved as: the read it sends.
  const [read, setRead] = useState(dueOn ?? "");
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const { error, pending, run } = useRun();

  const save = (next: string, before: string, previous: string) => {
    setValue(next);
    setConflict(null);
    run(
      "due",
      async () => {
        const state = await onSave(next, before);
        if (state.conflict) {
          setConflict(state.conflict);
        } else if (!state.error) {
          setRead(next);
        }
        return state;
      },
      () => setValue(previous),
    );
  };
  const stored = () => {
    const theirs = conflict?.current.dueOn;
    return typeof theirs === "string" ? theirs : "";
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-1.5">
        {pending ? <Spinner /> : null}
        <DateInput
          label={t("tasks.detail.controls.dueDate")}
          hideLabel
          value={value}
          disabled={disabled || pending}
          onValueChange={(chosen) => save(chosen ?? "", read, value)}
          inputClassName="h-auto py-1"
        />
      </span>
      {error ? (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      ) : null}
      {conflict ? (
        <ConflictNotice
          conflict={conflict}
          pending={pending}
          onKeepMine={() => save(value, stored(), read)}
          onTakeTheirs={() => {
            const theirs = stored();
            setValue(theirs);
            setRead(theirs);
            setConflict(null);
          }}
        />
      ) : null}
    </span>
  );
}

/**
 * The initiative a task belongs to, changed where it is read (plan 0.8.0 I2,
 * docs/design/work-layer.md §3.6): the initiatives of the task's space, and
 * None. Saved as it is picked, sending the initiative it was drawn with, as
 * the due date does (V4). A refusal, such as an initiative the reader cannot
 * edit, is said under the picker and the choice goes back.
 */
export function InitiativeField({
  initiativeId,
  current,
  options,
  onSave,
}: {
  readonly initiativeId: string | null;
  /** The initiative it is in when that is not among `options`. */
  readonly current: EntityOption | null;
  readonly options: readonly EntityOption[];
  readonly onSave: (initiativeId: string, read: string) => Promise<WriteState>;
}) {
  const { t } = useTranslations();

  const [value, setValue] = useState(initiativeId);
  const [read, setRead] = useState(initiativeId ?? "");
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const { error, pending, run } = useRun();

  const save = (
    next: string | null,
    before: string,
    previous: string | null,
  ) => {
    setValue(next);
    setConflict(null);
    run(
      "initiative",
      async () => {
        const state = await onSave(next ?? "", before);
        if (state.conflict) {
          setConflict(state.conflict);
        } else if (!state.error) {
          setRead(next ?? "");
        }
        return state;
      },
      () => setValue(previous),
    );
  };
  const stored = () => {
    const theirs = conflict?.current.initiativeId;
    return typeof theirs === "string" ? theirs : "";
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-1.5">
        {pending ? <Spinner /> : null}
        <EntityPicker
          label={t("tasks.detail.controls.initiative")}
          hideLabel
          value={value}
          current={current}
          options={options}
          noneLabel={t("tasks.detail.none")}
          disabled={pending}
          onValueChange={(chosen) => save(chosen, read, value)}
          className="w-52"
        />
      </span>
      {value ? (
        <Link
          href={`/initiatives/${value}`}
          className="text-xs text-brand-text hover:underline"
        >
          {t("tasks.detail.openInitiative")}
        </Link>
      ) : null}
      {error ? (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      ) : null}
      {conflict ? (
        <ConflictNotice
          conflict={conflict}
          pending={pending}
          onKeepMine={() => save(value, stored(), read === "" ? null : read)}
          onTakeTheirs={() => {
            const theirs = stored();
            setValue(theirs === "" ? null : theirs);
            setRead(theirs);
            setConflict(null);
          }}
        />
      ) : null}
    </span>
  );
}
