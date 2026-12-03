"use client";

import { isShippedLocale } from "@openokr/formats";
import { useTranslations } from "@openokr/ui";
import { useTransition } from "react";
import { LanguageMenu } from "../../lib/language-menu";
import { setVisitorLanguage } from "./sign-in/language-action";

/**
 * The signed-out language picker. Sign-in and sign-up draw this one control,
 * so a choice on either page writes the same visitor cookie and holds on both.
 */
export function VisitorLanguageMenu() {
  const { locale } = useTranslations();
  const [pending, startLanguage] = useTransition();

  return (
    <LanguageMenu
      value={isShippedLocale(locale) ? locale : null}
      current={locale}
      testId="visitor-language"
      pending={pending}
      onChoose={(code) => {
        if (!code) {
          return;
        }
        const data = new FormData();
        data.set("language", code);
        startLanguage(async () => {
          await setVisitorLanguage(data);
        });
      }}
    />
  );
}
