import {
  REGISTRATION_POLICIES,
  type RegistrationPolicy,
  type SettingSource,
  setRegistrationPolicy,
} from "@openokr/core";
import { CardHeader } from "@openokr/ui";
import { revalidatePath } from "next/cache";
import { requireInstanceAdministrator } from "../../../lib/instance-administrator";
import { getPool } from "../../../lib/pool";
import { getKeyRing } from "../../../lib/secrets";
import { SettingsFormCard } from "../../../lib/settings-form-card";
import { getTranslations } from "../../../lib/translations";

/**
 * Who may create an account on this instance (docs/design/
 * registration-policy.md §4).
 *
 * The policy was written once by the setup wizard and by nothing after it, so
 * opening registration meant editing the database by hand. The card mirrors
 * the instance name card beside it: `full` in the instance's first workspace
 * only (agent-sign-up.md §19 Q4), absent on a managed cloud,
 * and every change written to the instance audit chain.
 */

async function save(formData: FormData): Promise<void> {
  "use server";
  // Gated here as well as by the page: a server action is directly
  // reachable. Only a `full` member of the instance's first workspace passes
  // (agent-sign-up.md §19 Q4); anybody else gets not-found.
  // On a cloud the policy is the operator's, shared by every customer (D5),
  // and the guard refuses it there.
  const access = await requireInstanceAdministrator();
  const pool = getPool();
  const chosen = String(formData.get("registrationPolicy") ?? "");
  const policy = REGISTRATION_POLICIES.find((one) => one === chosen);
  if (policy === undefined) {
    return;
  }
  await setRegistrationPolicy(pool, getKeyRing(), {
    policy,
    userId: access.userId,
    workspaceId: access.workspaceId,
  });
  // The sign-up page reads the policy per request; this card is the only
  // other place that shows it.
  revalidatePath("/admin/general");
}

/** Each choice's title and line, in the order the card offers them. */
const CHOICES: readonly {
  readonly value: RegistrationPolicy;
  readonly title: string;
  readonly hint: string;
}[] = [
  {
    value: "invite_only",
    title: "admin.general.registration.inviteOnly",
    hint: "admin.general.registration.inviteOnlyHint",
  },
  {
    value: "company_domains",
    title: "admin.general.registration.company",
    hint: "admin.general.registration.companyHint",
  },
  {
    value: "open",
    title: "admin.general.registration.anyone",
    hint: "admin.general.registration.anyoneHint",
  },
];

export async function RegistrationCard({
  policy,
  source,
}: {
  readonly policy: RegistrationPolicy;
  readonly source: SettingSource;
}) {
  const { t } = await getTranslations();

  return (
    <SettingsFormCard
      formId="registration-form"
      testId="registration-card"
      unsavedLabel={t("admin.general.registration.title")}
      action={save}
      header={
        <CardHeader>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-sm font-semibold text-ink">
              {t("admin.general.registration.title")}
            </h2>
            <p className="text-xs text-ink-3">
              {t("admin.general.registration.lead")}
            </p>
          </div>
        </CardHeader>
      }
    >
      <fieldset className="contents">
        <legend className="sr-only">
          {t("admin.general.registration.title")}
        </legend>
        {CHOICES.map((choice) => (
          <label
            key={choice.value}
            className="col-span-12 flex cursor-pointer items-start gap-2.5 rounded-control border border-line p-3 text-sm text-ink hover:border-line-2 has-[:checked]:border-brand-line has-[:checked]:bg-brand-weak md:col-span-4"
          >
            <input
              type="radio"
              name="registrationPolicy"
              value={choice.value}
              defaultChecked={choice.value === policy}
              data-testid={`registration-${choice.value}`}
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
        data-testid="registration-source"
      >
        {source === "database"
          ? t("admin.general.registration.fromHere")
          : source === "environment"
            ? t("admin.general.registration.fromVariable")
            : t("admin.general.registration.fromDefault")}
      </p>
    </SettingsFormCard>
  );
}
