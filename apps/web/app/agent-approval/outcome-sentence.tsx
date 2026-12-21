"use client";

import { useTranslations } from "@openokr/ui";
import { useEffect, useRef } from "react";
import type { ApprovalResult } from "./approval-state.ts";

/**
 * One sentence and its next step for every finished state of S-52 (§8), never
 * an error code. Shared by the page's GET, which may already be finished, and
 * the form's answer. Focus moves to it when it replaces the form, so the
 * change is read out.
 */
export function OutcomeSentence({
  result,
  deviceUrl,
  focus = true,
}: {
  readonly result: ApprovalResult;
  readonly deviceUrl: string;
  readonly focus?: boolean;
}) {
  const { t } = useTranslations();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (focus) {
      ref.current?.focus();
    }
  }, [focus]);

  let text: string;
  let tone = "bg-raised text-ink-2";
  switch (result.kind) {
    case "approved":
      text = t("agentApproval.state.approved");
      tone = "bg-ok-bg text-ok";
      break;
    case "refused":
      text = t("agentApproval.state.refused");
      break;
    case "used":
      text = t("agentApproval.state.used");
      break;
    case "blocked":
      text =
        result.reason === "other"
          ? t("agentApproval.state.blockedOther")
          : t(
              result.reason === "sso"
                ? "agentApproval.state.blockedSso"
                : "agentApproval.state.blockedSecondFactor",
              { deviceUrl },
            );
      break;
    default:
      text = t("agentApproval.state.expired");
  }

  return (
    <p
      ref={ref}
      tabIndex={-1}
      role="status"
      data-testid="agent-approval-outcome"
      data-outcome={result.kind}
      className={`rounded-md px-2.5 py-2 text-sm outline-none ${tone}`}
    >
      {text}
    </p>
  );
}
