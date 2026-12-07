import { guidanceForPhase, HORIZONS } from "@openokr/method";
import { Card, CardBody, CardHeader } from "@openokr/ui";
import {
  horizonText,
  phaseGuidance,
  phaseOutput,
} from "../../lib/method-texts.ts";
import { getTranslations } from "../../lib/translations";

/**
 * The right rail (UIUX-PLAN.md §4 S-04: "the facilitator guidance for this
 * phase, the phase's key output, and the mode note for annual versus
 * quarterly").
 *
 * Every word here comes from `packages/method`. Nothing on this screen is
 * allowed to encourage, warn or advise in its own voice: METHOD.md is the only
 * source of OKR practice, and a rail that wrote its own tips would be a second
 * one.
 */
export async function GuidanceRail({
  phase,
  mode,
}: {
  readonly phase: number;
  readonly mode: "annual" | "quarterly";
}) {
  const { t } = await getTranslations();

  const guidance = guidanceForPhase(phase);
  const horizon = HORIZONS[mode];

  return (
    <Card>
      <CardHeader>
        <h2 className="text-sm font-bold text-ink">
          {t("cycle.guidanceRail.facilitatorGuidance")}
        </h2>
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        {guidance ? (
          <>
            <section className="flex flex-col gap-1.5">
              <h3 className="text-xs font-bold tracking-wide text-ink-3 uppercase">
                {t("cycle.guidanceRail.keyOutput")}
              </h3>
              <p className="border-brand-line border-s-2 ps-2.5 text-sm text-ink italic">
                {phaseOutput(t, phase) || guidance.output}
              </p>
            </section>
            <section className="flex flex-col gap-1.5">
              <h3 className="text-xs font-bold tracking-wide text-ink-3 uppercase">
                {t("cycle.guidanceRail.watchFor")}
              </h3>
              <ul className="flex list-disc flex-col gap-1.5 ps-4 text-sm text-ink-2">
                {phaseGuidance(t, phase, guidance.guidance).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs font-bold tracking-wide text-ink-3 uppercase">
            {t("common.mode", { mode })}
          </h3>
          <p className="text-sm text-ink-2">
            {horizonText(t, mode, "note", horizon.note)}
          </p>
          <dl className="flex flex-col gap-1 text-xs text-ink-3">
            <div className="flex gap-1.5">
              <dt className="font-semibold">{t("cycle.guidanceRail.runs")}</dt>
              <dd>{horizonText(t, mode, "runs", horizon.runs)}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="font-semibold">
                {t("cycle.guidanceRail.revisited")}
              </dt>
              <dd>{horizonText(t, mode, "revisited", horizon.revisited)}</dd>
            </div>
          </dl>
        </section>
      </CardBody>
    </Card>
  );
}
