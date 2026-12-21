"use client";

import { Dialog } from "@base-ui-components/react/dialog";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  useToast,
  useTranslations,
} from "@openokr/ui";
import Link from "next/link";
import { useState, useTransition } from "react";
import { previewSampleRemoval, removeSampleCompany } from "./sample-actions";
import type {
  SamplePreview,
  SamplePreviewState,
  SampleRemoveState,
} from "./sample-state";

/**
 * Removing the sample company (docs/design/sample-data-removal.md S12, S13).
 *
 * The page draws this card only while the workspace holds a sample not yet
 * removed, and only for somebody with full access. Opening it asks the server
 * for a fresh preview, every time, and the confirmation sends that preview's
 * counts back: if anything moved in between, the server refuses and the
 * dialog shows the new counts instead of removing what nobody saw.
 */

const REMOVED_KINDS = [
  "members",
  "spaces",
  "cycles",
  "goals",
  "keyResults",
  "checkIns",
  "comments",
  "kpiCategories",
  "kpiTrees",
  "kpis",
  "kpiReadings",
  "sessions",
  "workflowItems",
] as const;
const REAL_KINDS = [
  "keyResults",
  "checkIns",
  "comments",
  "kpiReadings",
] as const;
const POINTER_KINDS = [
  "parentLinks",
  "owners",
  "reviewers",
  "managers",
  "facilitators",
] as const;

// Literal keys, so the catalogue coverage test can see each one is used.
const KIND_KEYS: Readonly<Record<(typeof REMOVED_KINDS)[number], string>> = {
  members: "admin.sample.kind.members",
  spaces: "admin.sample.kind.spaces",
  cycles: "admin.sample.kind.cycles",
  goals: "admin.sample.kind.goals",
  keyResults: "admin.sample.kind.keyResults",
  checkIns: "admin.sample.kind.checkIns",
  comments: "admin.sample.kind.comments",
  kpiCategories: "admin.sample.kind.kpiCategories",
  kpiTrees: "admin.sample.kind.kpiTrees",
  kpis: "admin.sample.kind.kpis",
  kpiReadings: "admin.sample.kind.kpiReadings",
  sessions: "admin.sample.kind.sessions",
  workflowItems: "admin.sample.kind.workflowItems",
};
const POINTER_KEYS: Readonly<Record<(typeof POINTER_KINDS)[number], string>> = {
  parentLinks: "admin.sample.pointer.parentLinks",
  owners: "admin.sample.pointer.owners",
  reviewers: "admin.sample.pointer.reviewers",
  managers: "admin.sample.pointer.managers",
  facilitators: "admin.sample.pointer.facilitators",
};
const KEPT_KEYS: Readonly<
  Record<SamplePreview["keptContainers"][number]["type"], string>
> = {
  space: "admin.sample.kept.space",
  cycle: "admin.sample.kept.cycle",
  kpi_category: "admin.sample.kept.kpi_category",
  kpi_tree: "admin.sample.kept.kpi_tree",
};

type Outcome =
  { readonly kind: "idle" } | SamplePreviewState | SampleRemoveState;

export function SampleCompanyCard() {
  const { t } = useTranslations();
  const { show } = useToast();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<SamplePreview | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const [loading, startLoading] = useTransition();
  const [removing, startRemoving] = useTransition();

  const load = (after?: Outcome) => {
    startLoading(async () => {
      const state = await previewSampleRemoval();
      setPreview(state.kind === "ready" ? state.preview : null);
      setOutcome(after ?? state);
    });
  };

  const remove = () => {
    if (!preview) {
      return;
    }
    startRemoving(async () => {
      const state = await removeSampleCompany({
        removed: preview.removed,
        realRowsRemoved: preview.realRowsRemoved,
      });
      if (state.kind === "changed") {
        // The new counts, read again, under the sentence saying why.
        load(state);
        return;
      }
      setOutcome(state);
      if (state.kind === "removed") {
        setPreview(null);
        // The page re-renders without this card once the ledger is empty, so
        // the toast is what tells the owner it worked.
        show({ tone: "ok", message: t("admin.sample.removed") });
      }
    });
  };

  const message = (() => {
    switch (outcome.kind) {
      case "empty":
        return t("admin.sample.empty");
      case "forbidden":
        return t("admin.sample.forbidden");
      case "failed":
        return t("admin.sample.failed");
      case "changed":
        return t("admin.sample.changed");
      case "blocked":
        return t("admin.sample.blocked", { names: outcome.names.join(", ") });
      default:
        return null;
    }
  })();

  if (outcome.kind === "removed") {
    return (
      <Card data-testid="sample-company-card">
        <CardHeader>
          <h2 className="text-sm font-semibold text-ink">
            {t("admin.sample.title")}
          </h2>
        </CardHeader>
        <CardBody>
          <p role="status" className="text-sm text-ink-2">
            {t("admin.sample.removed")}
          </p>
        </CardBody>
      </Card>
    );
  }

  const blocked = (preview?.blockedBy.length ?? 0) > 0;

  return (
    <Card data-testid="sample-company-card">
      <CardHeader>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-semibold text-ink">
            {t("admin.sample.title")}
          </h2>
          <p className="text-xs text-ink-3">{t("admin.sample.explains")}</p>
        </div>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <p className="text-sm text-ink-2">{t("admin.sample.body")}</p>
        <Dialog.Root
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) {
              setOutcome({ kind: "idle" });
              load();
            }
          }}
        >
          <div>
            <Dialog.Trigger
              render={<Button size="sm" data-testid="sample-remove-open" />}
            >
              {t("admin.sample.open")}
            </Dialog.Trigger>
          </div>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/20" />
            <Dialog.Popup
              data-testid="sample-remove-dialog"
              className={
                /* direction-neutral: Keep the element centered in its container. */
                "fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-lg border border-line bg-surface p-4 shadow-(--shadow-popover) outline-none"
              }
            >
              <Dialog.Title className="text-base font-semibold text-ink">
                {t("admin.sample.dialogTitle")}
              </Dialog.Title>
              <Dialog.Description className="text-sm text-ink-3">
                {t("admin.sample.dialogDescription")}
              </Dialog.Description>

              <div aria-live="polite" className="flex flex-col gap-3">
                {loading ? (
                  <p
                    className="text-sm text-ink-3"
                    data-testid="sample-loading"
                  >
                    {t("admin.sample.loading")}
                  </p>
                ) : null}
                {message ? (
                  <p
                    role="alert"
                    className="text-sm text-bad"
                    data-testid="sample-message"
                  >
                    {message}
                  </p>
                ) : null}
                {outcome.kind === "failed" ? (
                  <div>
                    <Button size="sm" onClick={() => load()}>
                      {t("admin.sample.retry")}
                    </Button>
                  </div>
                ) : null}
                {preview && !loading ? <PreviewBody preview={preview} /> : null}
              </div>

              <div className="flex justify-end gap-2">
                <Dialog.Close render={<Button size="sm" variant="ghost" />}>
                  {t("admin.sample.cancel")}
                </Dialog.Close>
                <Button
                  size="sm"
                  variant="primary"
                  data-testid="sample-remove-confirm"
                  disabled={!preview || loading || removing || blocked}
                  pending={removing}
                  onClick={remove}
                >
                  {t("admin.sample.confirm")}
                </Button>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </CardBody>
    </Card>
  );
}

function PreviewBody({ preview }: { readonly preview: SamplePreview }) {
  const { t } = useTranslations();
  const goes = REMOVED_KINDS.filter((kind) => preview.removed[kind] > 0);
  const real = REAL_KINDS.filter((kind) => preview.realRowsRemoved[kind] > 0);
  const pointers = POINTER_KINDS.filter(
    (kind) => preview.pointersCleared[kind] > 0,
  );

  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="sample-preview">
      {preview.blockedBy.length > 0 ? (
        <p role="alert" className="text-bad">
          {t("admin.sample.blocked", {
            names: preview.blockedBy.map((member) => member.name).join(", "),
          })}
        </p>
      ) : null}
      <section className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold text-ink-2">
          {t("admin.sample.goes")}
        </h3>
        <ul className="list-disc ps-5 text-ink-2">
          {goes.map((kind) => (
            <li key={kind}>
              {t(KIND_KEYS[kind], {
                count: preview.removed[kind],
              })}
            </li>
          ))}
        </ul>
      </section>
      {real.length > 0 ? (
        <section className="flex flex-col gap-1" data-testid="sample-real">
          <h3 className="text-xs font-semibold text-warn">
            {t("admin.sample.realHeading")}
          </h3>
          <ul className="list-disc ps-5 text-ink-2">
            {real.map((kind) => (
              <li key={kind}>
                {t(KIND_KEYS[kind], {
                  count: preview.realRowsRemoved[kind],
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {preview.keptContainers.length > 0 ? (
        <section className="flex flex-col gap-1" data-testid="sample-kept">
          <h3 className="text-xs font-semibold text-ink-2">
            {t("admin.sample.keptHeading")}
          </h3>
          <ul className="list-disc ps-5 text-ink-2">
            {preview.keptContainers.map((kept) => (
              <li key={kept.id}>
                {t(KEPT_KEYS[kept.type], { name: kept.name })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {pointers.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold text-ink-2">
            {t("admin.sample.pointersHeading")}
          </h3>
          <ul className="list-disc ps-5 text-ink-2">
            {pointers.map((kind) => (
              <li key={kind}>
                {t(POINTER_KEYS[kind], {
                  count: preview.pointersCleared[kind],
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {preview.frameKept ? (
        <p className="text-ink-3">
          {t("admin.sample.frame")}{" "}
          <Link
            href="/cycle"
            className="font-semibold text-brand-text underline"
          >
            {t("admin.sample.frameLink")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
