import { describe, expect, it } from "vitest";
import {
  LOCALE_REPLIES,
  matchesReplyLanguage,
} from "../src/evaluation/locale-replies.ts";

/** Replies openai/gpt-6-luna gave on 24 December 2026, each called wrong before. */
const REAL_REPLIES = [
  ["ms", "Pengaktifan akaun mid-market dalam minggu pertama menyumbang."],
  ["ms", "Panggilan hari kedua berjalan baik"],
  ["id", "Aktivasi mid-market berada di 41%, di bawah target 50% [1]."],
  ["id", "Keberhasilan: Dua logo pasar menengah berhasil ditutup."],
  ["fr", "L’activation mid-market est à 41 %, sous l’objectif de 50 % [1]."],
  ["it", "Ricavi netti preservati dalla clientela esistente"],
  ["it", "3 obiettivi su 5 sono in linea. 2 check-in sono in ritardo."],
  [
    "es",
    "3 de 5 objetivos van según lo previsto. Hay 2 seguimientos vencidos.",
  ],
  ["en", "Day-two call"],
] as const;

describe("telling a reply's language", () => {
  it.each(REAL_REPLIES)("accepts a real %s reply: %s", (locale, title) => {
    expect(matchesReplyLanguage({ title }, locale, true)).toBe(true);
  });

  it.each(["ms", "id", "es", "de", "pt", "fr", "it"] as const)(
    "refuses an English sentence where %s was asked for",
    (locale) => {
      for (const title of [
        LOCALE_REPLIES.en,
        "Activation is at 41%, which is under the target of 50% [1].",
        "Two of the five goals are on track and one is overdue.",
      ]) {
        expect(matchesReplyLanguage({ title }, locale, true)).toBe(false);
      }
      expect(
        matchesReplyLanguage({ title: LOCALE_REPLIES[locale] }, locale, true),
      ).toBe(true);
    },
  );

  it("refuses English where Chinese or Arabic was asked for, and accepts nothing written", () => {
    expect(matchesReplyLanguage(LOCALE_REPLIES.en, "zh-Hans", true)).toBe(
      false,
    );
    expect(matchesReplyLanguage(LOCALE_REPLIES.en, "ar", true)).toBe(false);
    expect(matchesReplyLanguage([], "zh-Hans", true)).toBe(true);
  });
});
