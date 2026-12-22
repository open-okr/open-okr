import { callAction, type SettingSource } from "@openokr/core";
import { CardHeader } from "@openokr/ui";
import { revalidatePath } from "next/cache";
import { instanceActionContext } from "../../../lib/instance-administrator";
import { SettingsFormCard } from "../../../lib/settings-form-card";
import { getTranslations } from "../../../lib/translations";

/**
 * Whether people may sign up and sign in from an AI agent (docs/design/
 * agent-sign-up.md §9, plan 0.12.0 S8).
 *
 * Beside the registration card and built like it: shown only to the instance
 * administrator, absent on a managed cloud, and saved through
 * `instance.setAgentSignIn`, which writes `instance.agent_sign_in_set` to the
 * instance audit chain. A value saved here beats `OPENOKR_AGENT_SIGN_IN`, as
 * the registration policy's beats its variable, so the card stays editable
 * and says where the value in force came from.
 */

async function save(formData: FormData): Promise<void> {
  "use server";
  // Gated here as well as by the page: a server action is directly
  // reachable. Only the instance administrator passes; anybody else gets
  // not-found, and on a cloud nobody does.
  const context = await instanceActionContext();
  const chosen = String(formData.get("agentSignIn") ?? "");
  if (chosen !== "on" && chosen !== "off") {
    return;
  }
  await callAction(context, "instance.setAgentSignIn", {
    enabled: chosen === "on",
  });
  revalidatePath("/admin/general");
}

const CHOICES = [
  {
    value: "on",
    title: "admin.general.agentSignIn.on",
    hint: "admin.general.agentSignIn.onHint",
  },
  {
    value: "off",
    title: "admin.general.agentSignIn.off",
    hint: "admin.general.agentSignIn.offHint",
  },
] as const;

export async function AgentSignInCard({
  enabled,
  source,
}: {
  readonly enabled: boolean;
  readonly source: SettingSource;
}) {
  const { t } = await getTranslations();
  const current = enabled ? "on" : "off";

  return (
    <SettingsFormCard
      formId="agent-sign-in-form"
      testId="agent-sign-in-card"
      unsavedLabel={t("admin.general.agentSignIn.title")}
      action={save}
      header={
        <CardHeader>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-sm font-semibold text-ink">
              {t("admin.general.agentSignIn.title")}
            </h2>
            <p className="text-xs text-ink-3">
              {t("admin.general.agentSignIn.lead")}
            </p>
          </div>
        </CardHeader>
      }
    >
      <fieldset className="contents">
        <legend className="sr-only">
          {t("admin.general.agentSignIn.title")}
        </legend>
        {CHOICES.map((choice) => (
          <label
            key={choice.value}
            className="col-span-12 flex cursor-pointer items-start gap-2.5 rounded-control border border-line p-3 text-sm text-ink hover:border-line-2 has-[:checked]:border-brand-line has-[:checked]:bg-brand-weak md:col-span-6"
          >
            <input
              type="radio"
              name="agentSignIn"
              value={choice.value}
              defaultChecked={choice.value === current}
              data-testid={`agent-sign-in-${choice.value}`}
              className="mt-0.5 size-4 flex-none accent-brand"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold text-ink">{t(choice.title)}</span>
              <span className="text-xs text-ink-3">{t(choice.hint)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p
        className="col-span-12 text-xs text-ink-3"
        data-testid="agent-sign-in-source"
      >
        {source === "database"
          ? t("admin.general.agentSignIn.fromHere")
          : source === "environment"
            ? t("admin.general.agentSignIn.fromVariable")
            : t("admin.general.agentSignIn.fromDefault")}
      </p>
    </SettingsFormCard>
  );
}
