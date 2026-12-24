import type { LocaleCode } from "@openokr/core";

/** Synthetic prose for checking language independently of each reply schema. */
export const LOCALE_REPLIES: Readonly<Record<LocaleCode, string>> = {
  en: "The team is improving the result.",
  ms: "Pasukan sedang memperbaik hasil ini.",
  "zh-Hans": "团队正在改善结果。",
  es: "El equipo está mejorando el resultado.",
  ar: "يعمل الفريق على تحسين النتيجة.",
  de: "Das Team arbeitet an einem besseren Ergebnis.",
  pt: "A equipe está melhorando o resultado.",
  fr: "L’équipe travaille sur un meilleur résultat.",
  it: "Il gruppo sta migliorando il risultato.",
  id: "Tim sedang memperbaiki hasil ini.",
};

const PROSE_FIELDS = new Set([
  "anomalies",
  "description",
  "narrative",
  "notes",
  "openQuestions",
  "reason",
  "rewritten",
  "summary",
  "tasks",
  "text",
  "title",
  "why",
]);

/** Visit prose while retaining numeric values, references and other schema data. */
export function mapProse(
  value: unknown,
  map: (text: string) => string,
  field?: string,
): unknown {
  if (typeof value === "string") {
    return value.trim() && (field === undefined || PROSE_FIELDS.has(field))
      ? map(value)
      : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapProse(item, map, field));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        mapProse(item, map, key),
      ]),
    );
  }
  return value;
}

const SCRIPTS = {
  "zh-Hans": /\p{Script=Han}/u,
  ar: /\p{Script=Arabic}/u,
};

/** Common short words, enough that a sentence of ordinary length holds one. */
const STOP_WORDS = {
  en: "the and is are was that with from for of to in on at by has have this not it its your they their will be been what which who our than more under after an",
  ms: "yang dan untuk dengan daripada pada sedang ialah adalah ini itu tidak akan telah ke di oleh dalam atau bagi hari boleh kepada selama lebih sebuah satu dua tiga berada bawah",
  es: "el la los las del de que para con está están en un una por se su sus y es son hay más no al lo",
  de: "der die das den dem des und ein eine einem einen einer für mit ist sind von zu im auf nicht bei wird werden sich noch als aus nach",
  pt: "o a os as do da dos das de não uma um com em no na para por que se é são está mais ao e",
  fr: "le la les l des du de d et dans un une avec sur est sont à au aux en pour par que qui ne pas sous plus ce cette son sa",
  it: "il lo la gli le i l di della del delle dei dell per nel con è sono su un una in da dal dalla che non si al alla ha più",
  id: "yang dan untuk dengan dari pada adalah akan sedang ini itu tidak telah ke di oleh dalam atau bagi hari sudah selama lebih sebuah satu dua tiga berada bawah agar",
} as const satisfies Partial<Record<LocaleCode, string>>;

const countOf = (words: readonly string[], list: string): number => {
  const known = new Set(list.split(" "));
  return words.filter((word) => known.has(word)).length;
};

/**
 * Whether a reply reads as the language it was asked for.
 *
 * The failure this looks for is a model answering in English. A live reply is
 * often a title of four words with no common word in it, so finding none is no
 * evidence either way: such a reply passes, and one fails only when more of
 * its words are English than the language asked for. Until 0.12.0 finding none
 * failed, and in a run with the replies kept, every failure was a false one.
 */
export function matchesReplyLanguage(
  result: unknown,
  locale: LocaleCode,
  live: boolean,
): boolean {
  const prose: string[] = [];
  mapProse(result, (text) => {
    prose.push(text);
    return text;
  });
  if (prose.length === 0) {
    // Nothing was written, such as a review that found nothing to say.
    return true;
  }
  const text = prose.join(" ");
  if (locale === "zh-Hans" || locale === "ar") {
    return SCRIPTS[locale].test(text);
  }
  if (!live || locale === "en") {
    return true;
  }
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  return countOf(words, STOP_WORDS[locale]) >= countOf(words, STOP_WORDS.en);
}
