import { Card, CardBody, CardHeader, Chip } from "@openokr/ui";
import Link from "next/link";
import {
  deliveryReading,
  type ProviderKeyResult,
} from "../../../lib/dependency-delivery.ts";
import { GOAL_LEVEL_NAME_KEYS, nameOf } from "../../../lib/identifier-names.ts";
import { getTranslations } from "../../../lib/translations";
import { HealthChip } from "../health-chip.tsx";

/**
 * The goal detail's right rail (UIUX-PLAN.md §4 S-14, P3-T10).
 *
 * What this goal is connected to: the parent it supports, the goals that hang
 * off it, the horizontal links it carries, and its own entries in the §5.4
 * dependency register. All four come from one read, because the rail is always
 * rendered whole.
 *
 * **Every block says something when it is empty**, rather than disappearing. A
 * goal with no parent is not a goal with a missing panel: it is a goal the
 * alignment score penalises 12 points for, and the rail is the right place to
 * say so.
 *
 * Watchers are not here. Subscriptions exist from P2-T07, but a watcher list on
 * a goal needs the subscribe control beside it to be worth anything, and that
 * belongs with the discussion at P3-T16.
 */

export interface Relations {
  readonly parent: {
    readonly id: string;
    readonly title: string;
    readonly level: string;
  } | null;
  readonly children: readonly {
    readonly id: string;
    readonly title: string;
    readonly level: string;
    readonly health: string;
    readonly progressPct: number;
  }[];
  readonly dependencies: readonly {
    readonly id: string;
    readonly goalId: string;
    readonly title: string;
    readonly note: string | null;
  }[];
  readonly register: readonly {
    readonly id: string;
    readonly keyResultTitle: string;
    readonly provider: string;
    readonly confirmed: boolean;
    readonly riskOwnerName: string | null;
    readonly blocksPublish: boolean;
    /** What delivers it, and whether it has (plan 0.7.0 O5). */
    readonly providerKeyResult: ProviderKeyResult | null;
  }[];
}

export async function Rail({
  relations,
  level,
}: {
  readonly relations: Relations;
  /** This goal's own level, so the orphan note can name it. */
  readonly level: string;
}) {
  const { t } = await getTranslations();

  return (
    <div className="flex flex-col gap-3.5">
      <Card>
        <CardHeader>
          <h2 className="text-sm font-bold text-ink">
            {t("goals.detail.rail.supports")}
          </h2>
        </CardHeader>
        <CardBody>
          {relations.parent ? (
            <Link
              href={`/goals/${relations.parent.id}`}
              className="flex flex-col gap-0.5"
            >
              <span dir="auto" className="text-sm text-ink hover:underline">
                {relations.parent.title}
              </span>
              <span className="text-xs text-ink-3">
                {nameOf(GOAL_LEVEL_NAME_KEYS, relations.parent.level, t)}
              </span>
            </Link>
          ) : level === "company" ? (
            <p className="text-xs text-ink-3">
              {t("goals.detail.rail.aCompanyObjectiveAnchors")}
            </p>
          ) : (
            <p className="text-xs text-ink-3">
              {t("goals.detail.rail.nothingAGoalWithNo", { level })}
            </p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="justify-between">
          <h2 className="text-sm font-bold text-ink">
            {t("goals.detail.rail.supportedBy")}
          </h2>
          <Chip tone="neutral">{relations.children.length}</Chip>
        </CardHeader>
        <CardBody className="flex flex-col gap-1.5">
          {relations.children.length === 0 ? (
            <p className="text-xs text-ink-3">
              {t("goals.detail.rail.noGoalsHangOff")}
            </p>
          ) : (
            relations.children.map((child) => (
              <Link
                key={child.id}
                href={`/goals/${child.id}`}
                className="flex items-center justify-between gap-2"
              >
                <span className="flex min-w-0 flex-col">
                  <span
                    dir="auto"
                    className="truncate text-sm text-ink hover:underline"
                  >
                    {child.title}
                  </span>
                  <span className="text-xs text-ink-3">
                    {nameOf(GOAL_LEVEL_NAME_KEYS, child.level, t)} ·{" "}
                    {Math.round(child.progressPct)}%
                  </span>
                </span>
                <HealthChip health={child.health} />
              </Link>
            ))
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="justify-between">
          <h2 className="text-sm font-bold text-ink">
            {t("goals.detail.rail.dependsOn")}
          </h2>
          <Chip tone="neutral">{relations.dependencies.length}</Chip>
        </CardHeader>
        <CardBody className="flex flex-col gap-1.5">
          {relations.dependencies.length === 0 ? (
            <p className="text-xs text-ink-3">
              {t("goals.detail.rail.noHorizontalLinksA")}{" "}
              <Link className="underline" href="/goals?display=diagram">
                {t("goals.detail.rail.addOneInThe")}
              </Link>
              .
            </p>
          ) : (
            relations.dependencies.map((dependency) => (
              <Link
                key={dependency.id}
                href={`/goals/${dependency.goalId}`}
                className="flex flex-col gap-0.5"
              >
                <span dir="auto" className="text-sm text-ink hover:underline">
                  {dependency.title}
                </span>
                {dependency.note ? (
                  <span className="text-xs text-ink-3">{dependency.note}</span>
                ) : null}
              </Link>
            ))
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="justify-between">
          <h2 className="text-sm font-bold text-ink">
            {t("common.dependencyRegister")}
          </h2>
          <Chip
            tone={
              relations.register.some((entry) => entry.blocksPublish)
                ? "bad"
                : "neutral"
            }
          >
            {relations.register.length}
          </Chip>
        </CardHeader>
        <CardBody className="flex flex-col gap-1.5">
          {relations.register.length === 0 ? (
            <p className="text-xs text-ink-3">
              {t("goals.detail.rail.nothingRecordedAKey")}
            </p>
          ) : (
            relations.register.map((entry) => {
              const delivery = entry.providerKeyResult
                ? deliveryReading(t, entry.providerKeyResult, entry.provider)
                : null;
              return (
                <div key={entry.id} className="flex flex-col gap-0.5">
                  <span className="text-sm text-ink">
                    {entry.keyResultTitle}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
                    <span>{entry.provider}</span>
                    {entry.confirmed ? (
                      <Chip tone="ok">{t("common.confirmed")}</Chip>
                    ) : entry.riskOwnerName ? (
                      <Chip tone="warn">
                        {t("goals.detail.rail.risk", {
                          riskOwnerName: entry.riskOwnerName,
                        })}
                      </Chip>
                    ) : (
                      <Chip tone="bad">
                        {t("goals.detail.rail.blocksPublishing")}
                      </Chip>
                    )}
                  </span>
                  {delivery ? (
                    <span
                      className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3"
                      data-testid="dependency-delivery"
                    >
                      <span>{delivery.line}</span>
                      {delivery.chip ? (
                        <Chip tone={delivery.chip.tone}>
                          {delivery.chip.label}
                        </Chip>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              );
            })
          )}
        </CardBody>
      </Card>
    </div>
  );
}
