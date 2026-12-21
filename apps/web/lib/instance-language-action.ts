"use server";

import { callAction, writeSettings } from "@openokr/core";
import { isShippedLocale } from "@openokr/formats";
import { revalidatePath } from "next/cache";
import { instanceActionContext } from "./instance-administrator";
import { requireOperator } from "./operator";
import { getPool } from "./pool";
import { getKeyRing } from "./secrets";

async function save(
  form: FormData,
  actor: { userId: string; workspaceId?: string },
  source: "admin" | "operator",
): Promise<void> {
  const language = form.get("language");
  if (!isShippedLocale(language)) {
    return;
  }
  await writeSettings(
    getPool(),
    getKeyRing(),
    [{ key: "instance.language", value: language, source }],
    {
      action: "instance.language_set",
      payload: { ...actor, language, source },
    },
  );
  revalidatePath("/", "layout");
}

export async function saveSelfHostedLanguage(form: FormData): Promise<void> {
  // A `full` member of the instance's first workspace, never on a cloud
  // (agent-sign-up.md §19 Q4), through the registry action (plan 0.12.0 S8).
  const context = await instanceActionContext();
  const language = form.get("language");
  if (!isShippedLocale(language)) {
    return;
  }
  await callAction(context, "instance.setLanguage", { language });
  revalidatePath("/", "layout");
}

export async function saveOperatorLanguage(form: FormData): Promise<void> {
  const { userId } = await requireOperator();
  await save(form, { userId }, "operator");
}
