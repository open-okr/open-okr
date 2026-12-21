"use client";

import {
  Button,
  NumberInput,
  SelectInput,
  TextInput,
  useTranslations,
} from "@openokr/ui";
import { useActionState } from "react";
import {
  type ApprovalResult,
  isFinal,
  NOTHING_DECIDED,
} from "./approval-state.ts";
import { OutcomeSentence } from "./outcome-sentence.tsx";

/**
 * The decision on S-52 (docs/design/agent-sign-up.md §8, plan 0.12.0 S4).
 *
 * **The guard sentence sits above the one field**, because it is the only
 * defence against a person typing a number somebody else told them (§5).
 *
 * **Two buttons, not a toggle**, as on the device page. "This was not me"
 * needs no number: refusing should never be harder than approving.
 *
 * **The outcome is drawn from the action's answer.** Once decided the link is
 * spent, so a reload would only say "already used" and leave a person unsure
 * whether their click landed.
 */
export function ApprovalForm({
  action,
  link,
  mailCase,
  workspaces,
  name,
  workspaceName,
  triesLeft,
  deviceUrl,
  instanceName,
}: {
  readonly action: (
    previous: ApprovalResult,
    form: FormData,
  ) => Promise<ApprovalResult>;
  readonly link: string;
  /** `step_up` shows no field: it is for the one session that asked (T5). */
  readonly mailCase: "create" | "connect" | "join" | "step_up";
  readonly workspaces: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  readonly name?: string;
  readonly workspaceName?: string;
  readonly triesLeft: number;
  readonly deviceUrl: string;
  readonly instanceName: string;
}) {
  const { t } = useTranslations();
  const [state, formAction, pending] = useActionState(action, NOTHING_DECIDED);

  if (isFinal(state)) {
    return <OutcomeSentence result={state} deviceUrl={deviceUrl} />;
  }

  const left = state.kind === "wrong_number" ? state.triesLeft : triesLeft;
  const problem =
    state.kind === "wrong_number"
      ? t("agentApproval.wrongNumber")
      : state.kind === "invalid_number"
        ? t("agentApproval.invalidNumber")
        : state.kind === "choose_workspace"
          ? t("agentApproval.chooseWorkspace")
          : state.kind === "limited"
            ? t("agentApproval.limited")
            : state.kind === "failed"
              ? t("agentApproval.failed")
              : null;

  return (
    <form
      action={formAction}
      aria-busy={pending}
      className="flex flex-col gap-3"
      data-testid="agent-approval-form"
    >
      <input type="hidden" name="k" value={link} />

      {mailCase === "join" ? (
        <TextInput
          label={t("agentApproval.yourName")}
          name="name"
          defaultValue={name ?? ""}
          maxLength={120}
          autoComplete="name"
        />
      ) : mailCase === "create" ? (
        <>
          <TextInput
            label={t("agentApproval.yourName")}
            name="name"
            defaultValue={name ?? ""}
            maxLength={120}
            autoComplete="name"
          />
          <TextInput
            label={t("agentApproval.workspaceName")}
            name="workspaceName"
            defaultValue={workspaceName ?? ""}
            maxLength={120}
            autoComplete="organization"
          />
        </>
      ) : workspaces.length > 1 ? (
        <SelectInput
          label={t("agentApproval.whichWorkspace")}
          name="workspaceId"
          defaultValue={workspaces[0]?.id}
          data-testid="agent-approval-workspace"
        >
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </SelectInput>
      ) : null}

      <p
        className="rounded-md bg-warn-bg px-2.5 py-2 text-sm text-ink"
        data-testid="agent-approval-guard"
      >
        {t("agentApproval.guard", { instance: instanceName })}
      </p>

      <NumberInput
        label={t("agentApproval.numberLabel")}
        name="number"
        min={10}
        max={99}
        step={1}
        description={t("agentApproval.triesLeft", { count: left })}
        error={problem}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="submit"
          name="intent"
          value="refuse"
          variant="ghost"
          size="sm"
          formNoValidate
        >
          {t("agentApproval.notMe")}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="approve"
          variant="primary"
          size="sm"
        >
          {t("agentApproval.approve")}
        </Button>
      </div>
    </form>
  );
}
