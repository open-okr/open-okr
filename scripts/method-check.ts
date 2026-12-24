#!/usr/bin/env node
/**
 * The conformance suite: `pnpm method:check` (P4-T01g).
 *
 * `packages/method` is METHOD.md compiled. This is the gate that refuses the
 * build when the two disagree, which is the only thing that keeps "the method
 * is in the product" true after the first person edits one and not the other.
 *
 * It does three things, from the P4-T00 design document §16:
 *
 *  1. **Rule-key coverage.** Every key the documents cite resolves inside the
 *     package. A coaching message citing a rule nothing defines is a build
 *     failure, and this is where that is decided.
 *  2. **Threshold drift.** Every parameter METHOD.md §11 lists exists in the
 *     registry, and the registry invents none the document does not carry.
 *  3. **Corpus coverage.** Every corpus entry the design document approved is
 *     exercised by a test. An approved expectation nobody runs is not an
 *     expectation.
 *
 * It reads the documents rather than a transcription of them. A check written
 * against a copy of the document drifts with the copy.
 *
 * Usage: method-check
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALIGNMENT_CHECKS,
  BLOCKER_TYPE_DEFINITIONS,
  canonThresholds,
  CLOSE_DECISION_MEANINGS,
  coachSentence,
  COACH_LINES,
  COMMITTED_FLOOR_TEXT,
  CYCLE_CHECKS,
  compareProfiles,
  END_STATE_SHAPES,
  isTriggerKey,
  GATE_TITLES,
  METHOD_SECTIONS,
  OPERATING_PRINCIPLES,
  KEY_RESULT_CHECKS,
  MANAGEMENT_RETRO_QUESTIONS,
  MID_CYCLE_CALIBRATION,
  MONTHLY_REVIEW_ITEMS,
  OBJECTIVE_CHECKS,
  PHASE_GUIDANCE,
  PHASE_TITLES,
  PRACTICE,
  PROCESS_HEALTH_STATEMENTS,
  PROFILE_KEYS,
  PROFILES,
  QUALITY_WORD_LISTS,
  REVIEW_STAGES,
  RITUALS,
  rhythmDiagnostic,
  roomPulseRead,
  ROOT_CAUSES,
  THRESHOLDS,
  TRIGGER_CATALOGUE,
  WEEKLY_STEPS,
  WORD_CHECKS_SKIPPED_NOTICE,
} from "../packages/method/src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts: string[]) => readFileSync(join(root, ...parts), "utf8");

const method = read("docs", "specification", "METHOD.md");
const aiPlan = read("docs", "specification", "AI-NATIVE-PLAN.md");
const methodDesign = read("docs", "design", "method-package.md");
const agentDesign = read("docs", "design", "agents.md");
const qualityTests = read("packages", "method", "test", "quality.test.ts");

const NEWLINE = String.fromCharCode(10);

const problems: string[] = [];
const fail = (what: string, detail: string) =>
  problems.push(`${what}: ${detail}`);

/** The slice of a document between two headings. */
const section = (doc: string, from: string, to: string): string => {
  const start = doc.indexOf(from);
  if (start === -1) {
    fail("parse", `cannot find "${from}"`);
    return "";
  }
  const end = doc.indexOf(to, start + from.length);
  return doc.slice(start, end === -1 ? undefined : end);
};

/** Every `back-ticked.key` in the first column of a markdown table. */
const firstColumnKeys = (body: string): string[] =>
  body
    .split("\n")
    .map((line) => /^\|\s*`([A-Za-z][\w.-]*)`\s*\|/.exec(line)?.[1])
    .filter((key): key is string => key !== undefined);

/** Every plain-text label in the first column of a markdown table. */
const firstColumnLabels = (body: string): string[] =>
  body
    .split("\n")
    .map((line) => /^\|\s*([A-Z][^|`]*?)\s*\|/.exec(line)?.[1])
    .filter((label): label is string => label !== undefined)
    .filter((label) => label !== "Parameter");

const CHECK_IDS = new Set(
  [
    ...OBJECTIVE_CHECKS,
    ...KEY_RESULT_CHECKS,
    ...ALIGNMENT_CHECKS,
    ...CYCLE_CHECKS,
  ].map((entry) => entry.id),
);

// --- 1. Rule-key coverage ---------------------------------------------------

const triggerKeys = firstColumnKeys(
  section(aiPlan, "### 6.4 The full trigger catalogue", "### 6.5"),
);
// A parse that finds nothing agrees with everything, so the count is checked
// before the contents. This guard is the reason a broken regex cannot pass.
if (triggerKeys.length < 40) {
  fail(
    "rule keys",
    `only ${triggerKeys.length} trigger keys found in AI-NATIVE-PLAN.md §6.4; the parse is wrong, not the document`,
  );
}
for (const key of triggerKeys) {
  if (!isTriggerKey(key)) {
    fail("rule keys", `AI-NATIVE-PLAN.md §6.4 cites \`${key}\`, which the package does not define`);
  }
}

const watchList = firstColumnKeys(
  section(methodDesign, "## 11. The coach watch list", "## 12."),
);
const watchListRuleKeys = section(
  methodDesign,
  "## 11. The coach watch list",
  "## 12.",
)
  .split("\n")
  .map((line) => /\|\s*`([A-Za-z][\w.-]*)`\s*\|\s*$/.exec(line)?.[1])
  .filter((key): key is string => key !== undefined);
for (const key of watchListRuleKeys) {
  if (!isTriggerKey(key) && !CHECK_IDS.has(key)) {
    fail(
      "rule keys",
      `the METHOD.md §10 watch list cites \`${key}\`, which is neither a trigger nor a check the package defines`,
    );
  }
}
if (watchListRuleKeys.length < 20) {
  fail(
    "rule keys",
    `only ${watchListRuleKeys.length} watch-list keys found; METHOD.md §10 lists twenty situations`,
  );
}
void watchList;

const agentTriggerKeys = firstColumnKeys(
  section(agentDesign, "## 3. The trigger catalogue", "### 3.3"),
);
for (const key of agentTriggerKeys) {
  if (!isTriggerKey(key)) {
    fail(
      "rule keys",
      `the P4-T00 agent design cites \`${key}\`, which the package does not define`,
    );
  }
}

// --- 2. Threshold drift -----------------------------------------------------

const documented = new Set(
  firstColumnLabels(section(method, "## 11. The threshold registry", "\n---\n")),
);
if (documented.size < 40) {
  fail(
    "thresholds",
    `only ${documented.size} parameters found in METHOD.md §11; the parse is wrong, not the document`,
  );
}
const registered = new Map(
  Object.entries(THRESHOLDS).map(([key, param]) => [param.label, key]),
);
// Rows that state a rule in §11's table rather than a value, so there is
// nothing to register and nothing for a workspace to set. Named one by one,
// so a misspelt parameter still fails rather than passing as a rule. "Blocker
// clock" became one at P9-T19a-a, when METHOD v2 made it the next check-in
// rather than twenty-four hours.
const RULE_ROWS: ReadonlySet<string> = new Set(["Blocker clock"]);
for (const label of RULE_ROWS) {
  if (!documented.has(label)) {
    fail(
      "thresholds",
      `"${label}" is listed as a §11 rule row and METHOD.md §11 no longer has it`,
    );
  }
}
for (const label of documented) {
  if (RULE_ROWS.has(label)) {
    continue;
  }
  if (!registered.has(label)) {
    fail(
      "thresholds",
      `METHOD.md §11 lists "${label}" and the registry has no parameter with that label`,
    );
  }
}
for (const [label, key] of registered) {
  if (!documented.has(label)) {
    fail(
      "thresholds",
      `the registry carries \`${key}\` labelled "${label}", which METHOD.md §11 does not list. A value not in the registry is not a setting`,
    );
  }
}

// --- 2b. Practice settings (P9-T01) -----------------------------------------
//
// The §12.1 rows against the `PRACTICE` registry, both directions, the same
// rule §11 holds the thresholds to: a setting that is in one and not the other
// either does nothing or cannot be found. Several registry entries share one
// row (each check, each gate, each level, each key result kind), so the
// comparison is between the document's rows and the registry's distinct
// labels. §12.2's profile names are compared the same way.

const practiceRows = new Set(
  firstColumnLabels(
    section(method, "### 12.1 The settings", "### 12.2"),
  ).filter((label) => label !== "Setting"),
);
if (practiceRows.size < 20) {
  fail(
    "practice",
    `only ${practiceRows.size} settings found in METHOD.md §12.1; the parse is wrong, not the document`,
  );
}
const practiceLabels = new Set(
  Object.values(PRACTICE).map((entry) => entry.label as string),
);
for (const label of practiceRows) {
  if (!practiceLabels.has(label)) {
    fail(
      "practice",
      `METHOD.md §12.1 lists "${label}" and the practice registry has no setting with that label`,
    );
  }
}
for (const label of practiceLabels) {
  if (!practiceRows.has(label)) {
    fail(
      "practice",
      `the practice registry carries "${label}", which METHOD.md §12.1 does not list. A setting not in §12 does not exist`,
    );
  }
}

// Each option's words against §12.1's options column (P9-T05), because the
// settings screen shows the registry's words and a reader holds them against
// the document's. A row whose options are a list separated by "·" is compared
// both ways; a row that describes its options in a sentence instead ("each on
// or off") has nothing to split, and is skipped. The one option a column may
// leave out is the default, which §12.1 names in the next column instead: "As
// §4" is every check's default and is not repeated among Block, Warn and Off.
let optionRows = 0;
let summaryRows = 0;
for (const line of section(
  method,
  "### 12.1 The settings",
  "### 12.2",
).split("\n")) {
  const cells = line
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
  const [label, summaryCell, optionsCell, defaultCell] = cells;
  const entry = Object.values(PRACTICE).find(
    (candidate) => candidate.label === label,
  );
  // "What it decides" is shown when somebody hovers the setting's name, so
  // the screen's sentence and the document's are held to be one sentence.
  if (entry && summaryCell !== entry.summary) {
    fail(
      "practice",
      `"${label}" decides "${summaryCell ?? ""}" in METHOD.md §12.1 and "${entry.summary}" in the registry`,
    );
  }
  if (entry) {
    summaryRows += 1;
  }
  if (
    label === undefined ||
    optionsCell === undefined ||
    defaultCell === undefined ||
    !optionsCell.includes(" · ")
  ) {
    continue;
  }
  if (!entry) {
    continue;
  }
  optionRows += 1;
  // "Each check: Block · Warn · Off" lists the options after the colon.
  const listed = optionsCell
    .replace(/^[^·]*?:\s+/, "")
    .split(" · ")
    .map((option) => option.trim());
  const worded = Object.values(
    entry.optionLabels as Record<string, string>,
  );
  for (const option of listed) {
    if (!worded.includes(option)) {
      fail(
        "practice",
        `METHOD.md §12.1 offers "${option}" for "${label}", and the registry words none of that setting's options that way`,
      );
    }
  }
  for (const option of worded) {
    if (!listed.includes(option) && option !== defaultCell) {
      fail(
        "practice",
        `the registry words an option of "${label}" as "${option}", which METHOD.md §12.1 does not offer`,
      );
    }
  }
}
if (optionRows < 15) {
  fail(
    "practice",
    `only ${optionRows} option lists compared in METHOD.md §12.1; the parse is wrong, not the document`,
  );
}
if (summaryRows !== practiceLabels.size) {
  fail(
    "practice",
    `${summaryRows} of the registry's ${practiceLabels.size} settings were found with a "What it decides" sentence in METHOD.md §12.1; the parse is wrong, not the document`,
  );
}

// --- 2b'. Section links -----------------------------------------------------
//
// The screens link a reader to the exact section a setting or threshold comes
// from, through `METHOD_SECTIONS`. Its headings against the document's, both
// directions, and every section the registries cite against it, so a renamed
// heading fails here instead of leaving a link to the top of the page.

const documentedHeadings = new Map(
  [...method.matchAll(/^#{2,3} (\d+(?:\.\d+)*)\.? (.+)$/gm)].map((match) => [
    match[1] ?? "",
    (match[2] ?? "").trim(),
  ]),
);
if (documentedHeadings.size < 50) {
  fail(
    "sections",
    `only ${documentedHeadings.size} numbered headings found in METHOD.md; the parse is wrong, not the document`,
  );
}
for (const [number, title] of documentedHeadings) {
  if (METHOD_SECTIONS[number] !== title) {
    fail(
      "sections",
      `METHOD.md heads section ${number} "${title}", and the package's section table has ${METHOD_SECTIONS[number] === undefined ? "no such section" : `"${METHOD_SECTIONS[number]}"`}`,
    );
  }
}
for (const number of Object.keys(METHOD_SECTIONS)) {
  if (!documentedHeadings.has(number)) {
    fail(
      "sections",
      `the package's section table has ${number}, which METHOD.md has no heading for`,
    );
  }
}
// §1's principles, which threshold reasons cite by number: a screen shows the
// title beside "(principle 5)", so the two are held to one wording.
const documentedPrinciples = new Map(
  [
    ...section(method, "## 1. The operating principles", "\n---").matchAll(
      /^(\d+)\. \*\*(.+?)\*\*/gm,
    ),
  ].map((match) => [Number(match[1]), match[2] ?? ""]),
);
if (documentedPrinciples.size < 10) {
  fail(
    "principles",
    `only ${documentedPrinciples.size} principles found in METHOD.md §1; the parse is wrong, not the document`,
  );
}
for (const [number, title] of documentedPrinciples) {
  const coded = OPERATING_PRINCIPLES.find((entry) => entry.number === number);
  if (coded?.title !== title) {
    fail(
      "principles",
      `METHOD.md §1 names principle ${number} "${title}", and the package has ${coded ? `"${coded.title}"` : "no such principle"}`,
    );
  }
}
for (const { number } of OPERATING_PRINCIPLES) {
  if (!documentedPrinciples.has(number)) {
    fail(
      "principles",
      `the package has principle ${number}, which METHOD.md §1 does not`,
    );
  }
}

for (const [registry, entries] of [
  ["practice", Object.entries(PRACTICE)],
  ["threshold", Object.entries(THRESHOLDS)],
] as const) {
  for (const [key, entry] of entries) {
    for (const cited of entry.section.split(",").map((part) => part.trim())) {
      if (!documentedHeadings.has(cited)) {
        fail(
          "sections",
          `the ${registry} registry's \`${key}\` cites section ${cited}, which METHOD.md has no heading for`,
        );
      }
    }
  }
}

const documentedProfiles = section(method, "### 12.2 Profiles", "### 12.3")
  .split(NEWLINE)
  .map((line) => /^\|\s*\*\*([^*]+)\*\*\s*\|/.exec(line)?.[1])
  .filter((label): label is string => label !== undefined);
const registeredProfiles = PROFILE_KEYS.map((key) => PROFILES[key].label);
if (documentedProfiles.join("|") !== registeredProfiles.join("|")) {
  fail(
    "practice",
    `METHOD.md §12.2 names the profiles ${documentedProfiles.join(", ") || "(none found)"}; the package defines ${registeredProfiles.join(", ")}`,
  );
}

// §12.2's source links, compared word for word in both directions: a link in
// the document the package lacks, or one the package has that the document
// lacks, fails. Each is `- **Profile:** [title](url)`.
const documentedSources = section(method, "### 12.2 Profiles", "### 12.3")
  .split(NEWLINE)
  .map((line) => /^-\s+\*\*([^*]+):\*\*\s+\[([^\]]+)\]\(([^)]+)\)\s*$/.exec(line))
  .filter((match): match is RegExpExecArray => match !== null)
  .map((match) => `${match[1]}|${match[2]}|${match[3]}`);
const registeredSources = PROFILE_KEYS.flatMap((key) => {
  const { label, source } = PROFILES[key];
  return source ? [`${label}|${source.title}|${source.url}`] : [];
});
if (documentedSources.length === 0) {
  fail(
    "practice",
    "no profile source link found in METHOD.md §12.2; the parse is wrong, not the document",
  );
}
if (documentedSources.join("\n") !== registeredSources.join("\n")) {
  fail(
    "practice",
    `METHOD.md §12.2 links ${documentedSources.join("; ") || "(none)"}; the package defines ${registeredSources.join("; ") || "(none)"}`,
  );
}

// --- 2c. The profiles compared ----------------------------------------------
//
// §12.3's table against `compareProfiles`, cell by cell, row order included,
// in both directions. Until November 2026 only the names were compared, and
// §12.2 listed four "differences" that were the defaults already with nothing
// to notice. The function this is compared with is held to `switchProfile` by
// its own test, so the table is held to what choosing a profile does.

const comparisonLines = section(
  method,
  "### 12.3 The profiles compared",
  "\n---",
)
  .split(NEWLINE)
  .filter((line) => line.startsWith("|") && !/^\|\s*-/.test(line))
  .map((line) =>
    line
      .slice(1, line.lastIndexOf("|"))
      .split("|")
      .map((cell) => cell.trim()),
  );
const [comparisonHeader, ...comparisonRows] = comparisonLines;
if (comparisonHeader?.slice(1).join("|") !== registeredProfiles.join("|")) {
  fail(
    "profiles compared",
    `METHOD.md §12.3's columns are ${comparisonHeader?.slice(1).join(", ") || "(none found)"}; the package defines ${registeredProfiles.join(", ")}`,
  );
}
if (comparisonRows.length < 10) {
  fail(
    "profiles compared",
    `only ${comparisonRows.length} rows found in METHOD.md §12.3; the parse is wrong, not the document`,
  );
}
const compared = compareProfiles();
const documentedComparison = new Map(
  comparisonRows.map((cells) => [cells[0] ?? "", cells.slice(1)]),
);
for (const row of compared) {
  const expected = PROFILE_KEYS.map((key) => row.values[key]);
  const cells = documentedComparison.get(row.name);
  if (cells === undefined) {
    fail(
      "profiles compared",
      `${row.differs.map((key) => PROFILES[key].label).join(", ")} set "${row.name}" differently from Recommended, and METHOD.md §12.3 has no row for it`,
    );
  } else if (cells.join("|") !== expected.join("|")) {
    fail(
      "profiles compared",
      `"${row.name}" reads ${cells.join(", ")} in METHOD.md §12.3 and ${expected.join(", ")} in the package`,
    );
  }
}
const comparedNames = compared.map((row) => row.name);
for (const name of documentedComparison.keys()) {
  if (!comparedNames.includes(name)) {
    fail(
      "profiles compared",
      `METHOD.md §12.3 has a row "${name}", which no profile sets differently from Recommended`,
    );
  }
}
if (
  [...documentedComparison.keys()].join("|") !== comparedNames.join("|") &&
  documentedComparison.size === compared.length
) {
  fail(
    "profiles compared",
    "METHOD.md §12.3 lists its rows in another order than the package, which is the order the practice screen shows them in",
  );
}

// --- 3. Word lists ----------------------------------------------------------

// The lists §4 fires on, compared term by term against §4.1's and §4.2's own
// tables. This check was added after "prefer" was missing from the state words
// and METHOD.md §4.6's own strong example warned against its own rule for it.
// A word list is data the practice depends on, so a term added to one and not
// the other is drift like any other.
const LIST_ROWS: readonly (readonly [string, keyof typeof QUALITY_WORD_LISTS])[] =
  [
    ["| Output verbs |", "outputVerbs"],
    ["| Movement verbs |", "movementVerbs"],
    ["| State words |", "stateWords"],
    ["| Why markers |", "whyMarkers"],
    ["| Activity nouns |", "activityNouns"],
    ["| Impact words |", "impactWords"],
  ];

for (const [rowLabel, listName] of LIST_ROWS) {
  const line = method
    .split(NEWLINE)
    .find((candidate) => candidate.startsWith(rowLabel));
  if (!line) {
    fail("word lists", `METHOD.md has no "${rowLabel.trim()}" row`);
    continue;
  }
  const documentedTerms = (line.split("|")[2] ?? "")
    .replace(/\(and plurals\)/i, "")
    .split(",")
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term !== "");
  const defined = new Set<string>(QUALITY_WORD_LISTS[listName]);
  for (const term of documentedTerms) {
    // The activity nouns row ends "(and plurals)", so a plural the package
    // carries is expected to be absent from the document rather than missing
    // from the package. The document's own singulars all have to be present.
    if (!defined.has(term)) {
      fail(
        "word lists",
        `METHOD.md lists "${term}" under ${rowLabel.trim()} and the package's ${listName} does not carry it`,
      );
    }
  }
  for (const term of defined) {
    const plural = term.endsWith("s") && documentedTerms.includes(term.slice(0, -1));
    const irregular =
      term === "activities" && documentedTerms.includes("activity");
    if (!documentedTerms.includes(term) && !plural && !irregular) {
      fail(
        "word lists",
        `the package's ${listName} carries "${term}" and METHOD.md does not list it`,
      );
    }
  }
}

// --- 4. Corpus coverage -----------------------------------------------------

const corpusEntries = [
  ...section(methodDesign, "## 15. The OKR corpus", "## 16.").matchAll(
    /^### Corpus entry (\d+): (.+)$/gm,
  ),
].map((match) => ({ number: match[1] as string, title: match[2] as string }));

if (corpusEntries.length === 0) {
  fail("corpus", "no corpus entries found in the design document");
}
for (const entry of corpusEntries) {
  // The test names the entry it drives, so the link is readable in the test
  // output rather than kept in somebody's head.
  if (!qualityTests.includes(`corpus entry ${entry.number}`)) {
    fail(
      "corpus",
      `corpus entry ${entry.number} ("${entry.title}") is approved and no test names it`,
    );
  }
}

// --- §8.2's read of the room (P4-T10a-b) ------------------------------------
//
// A facilitator acts on these three sentences, so the package must carry them
// word for word. The method test suite already asserts each one appears in
// METHOD.md; this is the other direction, and the one that matters when
// somebody edits the document: every read the document lists has to be a read
// the package can produce.

const roomPulseSection = section(method, "### 8.2 Room pulse", "### 8.3");
const documentedReads = roomPulseSection
  .split(NEWLINE)
  .map((line) => /^\|\s*(?:[^|]+)\|\s*([^|]+?)\s*\|$/.exec(line)?.[1])
  .filter((read): read is string => read !== undefined && read !== "Read")
  .filter((read) => !/^-+$/.test(read));

if (documentedReads.length !== 3) {
  fail(
    "room pulse",
    `found ${documentedReads.length} reads in METHOD.md §8.2; the parse is wrong, not the document`,
  );
}

const packageReads = [
  roomPulseRead([5], canonThresholds()),
  roomPulseRead([3.5], canonThresholds()),
  roomPulseRead([1], canonThresholds()),
].map((entry) => entry?.read);

for (const documentedRead of documentedReads) {
  if (!packageReads.includes(documentedRead)) {
    fail(
      "room pulse",
      `METHOD.md §8.2 reads "${documentedRead}", which packages/method does not produce for any band`,
    );
  }
}

/**
 * How many of METHOD.md's own lists are compared below.
 *
 * Printed on success, because a conformance suite that says "passed" without
 * saying what it looked at is a suite nobody notices has stopped looking.
 * Raise it when you add a list.
 */
const ENUMERATIONS_CHECKED = 25;

// --- 5. The enumerations (P7-T07) -------------------------------------------
//
// **The gap this audit found.** Everything above checks the rules that fire
// and the numbers they fire on: the trigger keys, the §11 registry, the word
// lists, the corpus. None of it checked a single one of METHOD.md's
// *enumerations*, and those are most of what §2, §7 and §8 are made of: the
// eight phases, the six publish gates, the eight root causes, the five
// blocker types, the three rituals, the four weekly steps, the
// process-health statements and the management retro questions.
//
// A taxonomy that has drifted is drift like any other. The five blocker
// types are a closed list a facilitator picks from during a session, so an
// item added to the document and not to the package is an option the product
// will never offer, and nothing before this would have said so.
//
// Each list is compared in both directions and in order. Order matters for
// the phases because they are a sequence people walk through, and for the
// rest because a list that reads in one order in the document and another on
// the screen is the same problem as a missing item.

/** Every numbered item in an ordered markdown list. */
const numberedItems = (body: string): string[] =>
  body
    .split(NEWLINE)
    .map((line) => /^\d+\.\s+(.+?)\s*$/.exec(line)?.[1])
    .filter((item): item is string => item !== undefined);

/** One column of a markdown table, header row dropped. */
const tableColumn = (body: string, index: number): string[] =>
  body
    .split(NEWLINE)
    .filter((line) => line.trimStart().startsWith("|"))
    .filter((line) => !/^\|[\s|:-]+\|$/.test(line.trim()))
    .map((line) =>
      line
        .trim()
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
    .slice(1)
    .map((cells) => cells[index])
    .filter((cell): cell is string => cell !== undefined && cell !== "");

const compare = (
  what: string,
  documented: readonly string[],
  inPackage: readonly string[],
  floor: number,
): void => {
  // A parse that finds nothing agrees with everything, so every list is
  // floored before its contents are trusted. This is the guard that stops a
  // broken regex passing silently, the same one the trigger-key check uses.
  if (documented.length < floor) {
    fail(
      what,
      `found ${documented.length} item(s) in METHOD.md where at least ${floor} were expected; the parse is wrong, not the document`,
    );
    return;
  }
  if (documented.length !== inPackage.length) {
    fail(
      what,
      `METHOD.md lists ${documented.length} and packages/method carries ${inPackage.length}`,
    );
  }
  documented.forEach((item, index) => {
    if (inPackage[index] !== item) {
      fail(
        what,
        `position ${index + 1}: METHOD.md says "${item}" and packages/method says "${inPackage[index] ?? "nothing"}"`,
      );
    }
  });
};

// §2.2. The phase a workspace is in is stored as a number, so a list that
// reordered would renumber every cycle in the database.
compare(
  "the eight phases",
  tableColumn(section(method, "### 2.2 The eight phases", "### 2.3"), 1),
  PHASE_TITLES,
  8,
);

// §8.4. Exactly one primary cause per key result under 0.7, picked from a
// closed list in a live session.
compare(
  "the root causes",
  numberedItems(section(method, "### 8.4 Root causes", "### 8.5")),
  ROOT_CAUSES,
  9,
);

// §7.3. The seven a blocker must be one of. A type in the document and not in
// the package is a type the picker will never offer.
compare(
  "the blocker taxonomy",
  tableColumn(section(method, "### 7.3 Blocker taxonomy", "### 7.4"), 0),
  BLOCKER_TYPE_DEFINITIONS.map((entry) => entry.label),
  7,
);
compare(
  "the blocker definitions",
  tableColumn(section(method, "### 7.3 Blocker taxonomy", "### 7.4"), 1),
  BLOCKER_TYPE_DEFINITIONS.map((entry) => entry.definition),
  7,
);

// §7.1. Length, frequency and purpose are what a facilitator books a calendar
// from, so all three are compared rather than the name alone.
const ritualRows = section(method, "### 7.1 The three rituals", "### 7.2");
compare("the rituals: name", tableColumn(ritualRows, 0), RITUALS.map((r) => r.name), 3);
compare("the rituals: length", tableColumn(ritualRows, 1), RITUALS.map((r) => r.length), 3);
compare("the rituals: frequency", tableColumn(ritualRows, 2), RITUALS.map((r) => r.frequency), 3);
compare("the rituals: purpose", tableColumn(ritualRows, 3), RITUALS.map((r) => r.purpose), 3);

// §7.5. The monthly review's agenda, and what each row is recorded as. The
// moves row arrived at P9-T19a-d-d; before it the review's screen had four
// panels and the document five rows, and nothing here could see the gap.
const monthlyRows = section(method, "### 7.5 Monthly review", "### 7.6");
compare(
  "the monthly review items",
  tableColumn(monthlyRows, 0),
  MONTHLY_REVIEW_ITEMS.map((row) => row.item),
  5,
);
compare(
  "the monthly review records",
  tableColumn(monthlyRows, 1),
  MONTHLY_REVIEW_ITEMS.map((row) => row.recordedAs),
  5,
);

// §8.5. Statements a room scores itself against. Wording is the whole of a
// statement, so these are compared word for word.
compare(
  "the process-health statements",
  numberedItems(section(method, "### 8.5 Process health", "### 8.6")),
  PROCESS_HEALTH_STATEMENTS,
  3,
);

// §8.7. What management is asked, in a room where the wording decides
// whether anybody answers honestly.
compare(
  "the management retro questions",
  numberedItems(section(method, "### 8.7 Management retro", "### 8.8")),
  MANAGEMENT_RETRO_QUESTIONS,
  3,
);

// §9 (P9-T21). What a facilitator is told at each phase, sentence for
// sentence. The phase rail shows it and the coach speaks from it. `guidance.ts`
// has said since P3-T03 that this suite compared it, and nothing did: the
// revised §9 landed and the package went on telling a facilitator to refuse
// Phase 4 without a complete input pack, which the method no longer says.
const guidanceRows = section(method, "## 9. Facilitator guidance", "## 10.");
compare(
  "the facilitator guidance phases",
  tableColumn(guidanceRows, 0),
  PHASE_GUIDANCE.map((entry) => `${entry.phase} ${entry.title}`),
  8,
);
compare(
  "the facilitator guidance",
  tableColumn(guidanceRows, 1),
  PHASE_GUIDANCE.map((entry) => entry.guidance.join(". ")),
  8,
);

// §10 (P9-T21). The coach's lines, word for word, and the rule each cites.
// They reach people in nudges, so a line the package carries and the
// document does not is the coach saying something nobody approved.
const coachRows = section(method, "## 10. What the coach watches for", "\n---");
compare(
  "the coach's situations",
  tableColumn(coachRows, 0),
  COACH_LINES.map((line) => line.situation),
  20,
);
compare(
  "the coach's lines",
  tableColumn(coachRows, 1),
  COACH_LINES.map((line) => line.says),
  20,
);
for (const line of COACH_LINES) {
  if (!isTriggerKey(line.ruleKey) && !CHECK_IDS.has(line.ruleKey)) {
    fail(
      "rule keys",
      `the coach's line for "${line.situation}" cites \`${line.ruleKey}\`, which is neither a trigger nor a check the package defines`,
    );
  }
}

// --- 2c. Threshold defaults ------------------------------------------------
//
// The labels above prove a parameter exists on both sides; they cannot see a
// default changed on one side only. So every number in a parameter's default
// has to appear in its §11 row. A few rows say a number in words, and each is
// named here with the word it is said as, so a changed number still fails.

const registryRows = new Map<string, string>();
for (const line of section(
  method,
  "## 11. The threshold registry",
  "\n---\n",
).split(NEWLINE)) {
  const cells = line.trim().split("|").slice(1, -1).map((cell) => cell.trim());
  if (cells.length === 2 && cells[0] && cells[1] && cells[0] !== "Parameter") {
    registryRows.set(cells[0], cells[1]);
  }
}
const SAID_IN_WORDS: Readonly<Record<string, Readonly<Record<number, string>>>> =
  {
    "cadence.anchorDay": {
      1: "Monday",
      2: "Tuesday",
      3: "Wednesday",
      4: "Thursday",
      5: "Friday",
      6: "Saturday",
      7: "Sunday",
    },
    "cadence.dormantAfter": { 2: "two" },
    "cadence.nudgeDeduplicationHours": { 24: "per day" },
    "scoring.closeTooSafeShare": { 0.75: "Three quarters" },
  };
// Compared against §8.1's own table below, where the row points.
const COMPARED_WITH_THEIR_TABLE: ReadonlySet<string> = new Set([
  "sessions.quarterlyStageMinutes",
]);
const numbersIn = (value: unknown): number[] =>
  typeof value === "number"
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(numbersIn)
      : value !== null && typeof value === "object"
        ? Object.values(value).flatMap(numbersIn)
        : [];
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let defaultsCompared = 0;
for (const [key, param] of Object.entries(THRESHOLDS)) {
  const row = registryRows.get(param.label);
  if (row === undefined || COMPARED_WITH_THEIR_TABLE.has(key)) {
    continue;
  }
  for (const value of numbersIn(param.default)) {
    defaultsCompared += 1;
    const said = SAID_IN_WORDS[key]?.[value];
    const forms = [
      String(value),
      value.toFixed(1),
      value.toFixed(2),
      `${Math.round(value * 100)}%`,
    ];
    const found =
      (said !== undefined && row.includes(said)) ||
      forms.some((form) =>
        new RegExp(`(^|[^\\d.])${escaped(form)}($|[^\\d])`).test(row),
      );
    if (!found) {
      fail(
        "thresholds",
        `\`${key}\` defaults to ${value}, and METHOD.md §11's "${param.label}" row does not say so: "${row}"`,
      );
    }
  }
}
if (defaultsCompared < 60) {
  fail(
    "thresholds",
    `only ${defaultsCompared} default values compared against §11; the parse is wrong, not the document`,
  );
}

// §8.1. Eleven stages, in order, with the act each belongs to, and the
// minutes each stage defaults to against the registry's own default.
const stageRows = section(method, "### 8.1 The stages", "### 8.2");
{
  const documentedMinutes = tableColumn(stageRows, 3).map(Number);
  const registryMinutes = numbersIn(
    THRESHOLDS["sessions.quarterlyStageMinutes"].default,
  );
  if (
    documentedMinutes.length !== 11 ||
    documentedMinutes.join(",") !== registryMinutes.join(",")
  ) {
    fail(
      "thresholds",
      `§8.1's stage minutes are ${documentedMinutes.join(", ")} and the registry's default is ${registryMinutes.join(", ")}`,
    );
  }
}
compare(
  "the review stages",
  tableColumn(stageRows, 1),
  REVIEW_STAGES.map((stage) => stage.title),
  11,
);
compare(
  "the review stage acts",
  tableColumn(stageRows, 2).map((act) => act.toLowerCase()),
  REVIEW_STAGES.map((stage) => stage.act),
  11,
);
compare(
  "the review stage purposes",
  tableColumn(stageRows, 4),
  REVIEW_STAGES.map((stage) => stage.purpose),
  11,
);

// §7.2. Four steps, named in bold at the head of each paragraph.
compare(
  "the weekly steps",
  [
    ...section(method, "### 7.2 The weekly check-in", "### 7.3").matchAll(
      /\*\*Step \d+\.\s*([^.*]+)\.?\*\*/g,
    ),
  ].map((match) => (match[1] ?? "").trim()),
  WEEKLY_STEPS.map((step) => step.title),
  4,
);

// §7.6. One paragraph, compared sentence by sentence (completeness review
// M-06). Phase 6 shows it beside the form that records the calibration, so
// the rule a facilitator reads there is the document's and nobody's gloss.
compare(
  "the mid-cycle calibration",
  section(method, "### 7.6 Mid-cycle calibration", `${NEWLINE}---`)
    .split(NEWLINE)
    .slice(1)
    .join(" ")
    .split(/\.\s+|\.$/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== ""),
  MID_CYCLE_CALIBRATION,
  4,
);

// §4.5. **Counted and ordered, not compared word for word, and this is the
// one weaker check in the file.**
//
// The six gates carry the same six rules in the same order in both places,
// and four of them are worded differently: the document writes full
// sentences for a reader, the package writes titles for a screen. One of the
// document's sentences is "Every key result passes the §4.2 checks", and a
// section reference is not something to put on a publish button.
//
// So this asserts that there are six and that none has been added or
// removed, which is the part a machine can judge. Whether a title still says
// what its rule says is a human's call, and the wording differences are
// recorded in STATUS.md for P7-T07 rather than quietly resolved here in
// either direction.
const documentedGates = numberedItems(
  section(method, "### 4.5 Publish gates", "### 4.6"),
);
if (documentedGates.length !== GATE_TITLES.length) {
  fail(
    "the publish gates",
    `METHOD.md §4.5 lists ${documentedGates.length} and packages/method carries ${GATE_TITLES.length}. A gate in one and not the other is a set that can be published without a rule the practice requires, or a rule nobody can satisfy.`,
  );
}

// §8.8. Three decisions, and the one-line meaning beside each. A member
// picks one of these to close an objective, so a meaning that has drifted is
// a member choosing on the strength of a sentence the practice no longer
// says.
const closeRows = section(method, "### 8.8 Keep, modify, abandon", "### 8.9");
compare(
  "the close decisions",
  tableColumn(closeRows, 0).map((label) => label.toLowerCase()),
  Object.keys(CLOSE_DECISION_MEANINGS),
  5,
);
compare(
  "the close decision meanings",
  tableColumn(closeRows, 1),
  Object.values(CLOSE_DECISION_MEANINGS),
  5,
);

// §8.6. **The diagnostic METHOD.md calls the most valuable output of the
// review**, so every diagnosis and every prescription is compared word for
// word. Getting the two lower rows backwards is the failure the section
// exists to prevent: pushing a team that already ran the rhythm, or
// rewriting objectives for a team that never met. A prescription that
// drifted into the wrong row would do exactly that, and would read as
// perfectly sensible advice.
const diagnosticRows = section(
  method,
  "### 8.6 The rhythm diagnostic",
  "### 8.7",
);
const canon = canonThresholds();
const cycleFloor = canon["sessions.diagnosticCycleScore"];
const rhythmFloor = canon["sessions.diagnosticRhythm"];
const producedDiagnoses = [
  // Above the cycle floor, the rhythm is not consulted at all. The second
  // argument is deliberately the failing one, to prove it is ignored.
  rhythmDiagnostic(cycleFloor, rhythmFloor / 2, canon),
  rhythmDiagnostic(cycleFloor - 0.01, rhythmFloor, canon),
  rhythmDiagnostic(cycleFloor - 0.01, rhythmFloor - 0.01, canon),
];
compare(
  "the rhythm diagnostic: diagnoses",
  tableColumn(diagnosticRows, 1),
  producedDiagnoses.map((entry) => entry.diagnosis),
  3,
);
compare(
  "the rhythm diagnostic: prescriptions",
  tableColumn(diagnosticRows, 2),
  producedDiagnoses.map((entry) => entry.prescription),
  3,
);

// §4.1's end-state shapes (P7-T07a). Compared like the word lists above and
// for the same reason: a shape is data the practice depends on, so one added
// to the document and not the package is a sentence the coach will still
// warn about, and one added to the package and not the document is the
// product deciding practice on its own.
compare(
  "the end-state shapes",
  tableColumn(section(method, "**End-state shapes.**", "**OBJ-2"), 0),
  END_STATE_SHAPES,
  3,
);

// --- 6. Condition tables, in order (completeness review M-27) ---------------
//
// §4's condition tables are first match wins, so their order is part of the
// rule. OBJ-1's evaluator asked "contains an output verb anywhere" second to
// last while the table asks it second, and every gate stayed green because
// nothing compared the rows at all. Each check whose METHOD entry opens a
// table is compared row by row, condition and status, in both directions.

const QUALITY_CHECKS = [
  ...OBJECTIVE_CHECKS,
  ...KEY_RESULT_CHECKS,
  ...ALIGNMENT_CHECKS,
  ...CYCLE_CHECKS,
];
let tablesCompared = 0;
for (const check of QUALITY_CHECKS) {
  const heading = method.indexOf(`**${check.id} `);
  if (heading === -1) {
    continue;
  }
  const lines = method.slice(heading).split(NEWLINE).slice(1);
  let at = 0;
  while (at < lines.length && (lines[at] ?? "").trim() === "") {
    at += 1;
  }
  if (!(lines[at] ?? "").startsWith("| Condition |")) {
    continue;
  }
  const rows: string[] = [];
  for (const line of lines.slice(at + 2)) {
    if (!line.startsWith("|")) {
      break;
    }
    const cells = line.split("|").map((cell) => cell.trim());
    rows.push(`${cells[1]} -> ${cells[2]}`);
  }
  const coded = check.conditions.map(
    (entry) => `${entry.condition} -> ${entry.status}`,
  );
  tablesCompared += 1;
  if (rows.join(" | ") !== coded.join(" | ")) {
    fail(
      "condition order",
      `${check.id} reads [${rows.join("; ")}] in METHOD.md and [${coded.join("; ")}] in the package`,
    );
  }
}
if (tablesCompared < 3) {
  fail(
    "condition order",
    `only ${tablesCompared} condition tables found in METHOD.md §4; OBJ-1, OBJ-2 and KR-5 have one, so the parse is wrong`,
  );
}

// English method messages are sourced from the package. Translations use
// these same keys, so changing a rule's words must update its source message.
const englishUI: Record<string, unknown> = JSON.parse(
  read("packages", "ui", "src", "i18n", "messages", "en.json"),
);
const englishServer: Record<string, unknown> = JSON.parse(
  read("packages", "core", "src", "i18n", "messages", "en.json"),
);
function compareMessage(
  catalogue: Record<string, unknown>,
  key: string,
  text: string,
): void {
  if (catalogue[key] !== text) {
    fail("method message", `${key} must match the English text in packages/method`);
  }
}
for (const check of QUALITY_CHECKS) {
  const key = `method.rule.${check.id}`;
  compareMessage(englishUI, `${key}.title`, check.title);
  check.conditions.forEach((row, index) => {
    const condition = `${key}.condition.${index + 1}`;
    compareMessage(englishUI, `${condition}.label`, row.condition);
    compareMessage(englishUI, `${condition}.prompt`, row.prompt);
  });
}
for (const rule of TRIGGER_CATALOGUE) {
  compareMessage(englishServer, `method.rule.${rule.key}.title`, rule.title);
}
for (const line of COACH_LINES) {
  compareMessage(englishServer, `method.coach.${line.ruleKey}`, coachSentence(line));
}
// The method's other words a screen shows (languages.md §13, D5b): phases,
// phase outputs, gates, agenda stages, process-health statements, and when a
// trigger fires and who hears it. Checked both ways: every package entry has
// its key with the same English, and no key under these prefixes names an
// entry the package does not have.
const methodTexts = new Map<string, string>();
for (const entry of PHASE_GUIDANCE) {
  methodTexts.set(`method.phase.${entry.phase}.title`, entry.title);
  methodTexts.set(`method.phase.${entry.phase}.output`, entry.output);
  entry.guidance.forEach((sentence, index) => {
    methodTexts.set(`method.phase.${entry.phase}.guidance.${index + 1}`, sentence);
  });
}
// 0.10.1: the words D5b left English. Root causes, management retro
// questions, close-decision meanings and phase guidance on screens; root
// causes, questions and trigger fires in the minutes and the email digest.
ROOT_CAUSES.forEach((cause, index) => {
  methodTexts.set(`method.rootCause.${index + 1}`, cause);
});
MANAGEMENT_RETRO_QUESTIONS.forEach((question, index) => {
  methodTexts.set(`method.managementRetro.${index + 1}`, question);
});
for (const [decision, meaning] of Object.entries(CLOSE_DECISION_MEANINGS)) {
  methodTexts.set(`method.closeDecision.${decision}`, meaning);
}
GATE_TITLES.forEach((title, index) => {
  methodTexts.set(`method.gate.${index + 1}.title`, title);
});
for (const step of WEEKLY_STEPS) {
  methodTexts.set(`method.weeklyStep.${step.step}.title`, step.title);
  methodTexts.set(`method.weeklyStep.${step.step}.purpose`, step.purpose);
}
for (const stage of REVIEW_STAGES) {
  methodTexts.set(`method.reviewStage.${stage.stage}.title`, stage.title);
  methodTexts.set(`method.reviewStage.${stage.stage}.purpose`, stage.purpose);
}
PROCESS_HEALTH_STATEMENTS.forEach((statement, index) => {
  methodTexts.set(`method.processHealth.${index + 1}`, statement);
});
for (const rule of TRIGGER_CATALOGUE) {
  methodTexts.set(`method.trigger.${rule.key}.fires`, rule.fires);
  methodTexts.set(`method.trigger.${rule.key}.recipient`, rule.recipient);
}
const METHOD_TEXT_PREFIXES = [
  "method.phase.",
  "method.gate.",
  "method.weeklyStep.",
  "method.reviewStage.",
  "method.processHealth.",
  "method.trigger.",
  "method.rootCause.",
  "method.managementRetro.",
  "method.closeDecision.",
];
for (const [key, text] of methodTexts) {
  compareMessage(englishUI, key, text);
}
// The minutes document is rendered from the server catalogue, which holds the
// statements only.
PROCESS_HEALTH_STATEMENTS.forEach((statement, index) => {
  compareMessage(englishServer, `method.processHealth.${index + 1}`, statement);
});
// So do the minutes' root causes and management questions, and the email
// digest's trigger lines.
ROOT_CAUSES.forEach((cause, index) => {
  compareMessage(englishServer, `method.rootCause.${index + 1}`, cause);
});
MANAGEMENT_RETRO_QUESTIONS.forEach((question, index) => {
  compareMessage(englishServer, `method.managementRetro.${index + 1}`, question);
});
for (const rule of TRIGGER_CATALOGUE) {
  compareMessage(englishServer, `method.trigger.${rule.key}.fires`, rule.fires);
}
for (const [name, catalogue] of [
  ["packages/ui", englishUI],
  ["packages/core", englishServer],
] as const) {
  for (const key of Object.keys(catalogue)) {
    if (
      METHOD_TEXT_PREFIXES.some((prefix) => key.startsWith(prefix)) &&
      !methodTexts.has(key)
    ) {
      fail(
        "method message",
        `${key} in ${name} names nothing in packages/method; remove it or add the entry to the package`,
      );
    }
  }
}
compareMessage(englishUI, "method.coach.quality.committed_floor", COMMITTED_FLOOR_TEXT);
compareMessage(englishUI, "method.wordChecksSkipped", WORD_CHECKS_SKIPPED_NOTICE);
if (!method.includes(`"${WORD_CHECKS_SKIPPED_NOTICE}"`)) {
  fail("method message", "METHOD.md §4 must quote the word-check notice");
}

// --- Report -----------------------------------------------------------------

if (problems.length > 0) {
  console.error(
    `Conformance failed. METHOD.md and packages/method disagree in ${problems.length} place(s):\n`,
  );
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  console.error(
    "\nThe document is the authority on practice. Change the package, or ask a human to change the document.",
  );
  process.exit(1);
}

const terms = Object.values(QUALITY_WORD_LISTS).reduce(
  (sum, list) => sum + list.length,
  0,
);
console.log(
  `Conformance passed. ${triggerKeys.length} trigger keys, ${CHECK_IDS.size} checks, ` +
    `${documented.size} thresholds, ${practiceRows.size} practice settings, ` +
    `${documentedHeadings.size} section links, ${documentedPrinciples.size} principles, ` +
    `${documentedProfiles.length} profiles compared on ${compared.length} rows, ${terms} word-list terms, ` +
    `${corpusEntries.length} corpus entries and ${ENUMERATIONS_CHECKED} enumerations ` +
    `agree with the documents.`,
);
