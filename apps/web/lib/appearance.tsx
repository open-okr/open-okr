"use client";

import {
  isShippedLocale,
  LOCALES,
  type LocaleCode,
  sortLocalesByLabel,
} from "@openokr/formats";
import { SelectInput, Tooltip, useTheme, useTranslations } from "@openokr/ui";
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { setAppearance } from "./appearance-action.ts";

/**
 * Theme and density, on the member rather than on the browser (P6-G23,
 * GAP-AUDIT G-09).
 *
 * **`setTheme` and `setDensity` have existed since P2-T10 and nothing ever
 * called them.** UIUX-PLAN §9 asks every interface task to verify both themes
 * and both densities, and neither state was reachable from the product: the
 * only way into dark mode was to change the operating system.
 *
 * **Written twice, on purpose.** The provider applies the change now and
 * stores it where the pre-hydration script reads it, so there is no flash on
 * the next load. The action stores it on the member, so the choice follows
 * them to another machine. Neither alone is the whole answer: a server-only
 * write would flash, and a browser-only write is what this task exists to fix.
 */

/** Each theme as an icon, its word its name and tooltip (Akmal, 11 November 2026). */
const THEMES = [
  { value: "light", label: "appearance.light", icon: <Sun /> },
  { value: "dark", label: "appearance.dark", icon: <Moon /> },
  { value: "system", label: "appearance.system", icon: <Monitor /> },
] as const;

const WIDTHS = [
  { value: "compact", label: "appearance.widthCompact" },
  { value: "full", label: "appearance.widthFull" },
] as const;

const DENSITIES = [
  { value: "comfortable", label: "appearance.comfortable" },
  { value: "compact", label: "appearance.compact" },
] as const;

/**
 * The locales with a catalogue, read from the registry (docs/design/languages.md §4.2).
 */
const LANGUAGES = LOCALES.filter((l) => l.shipped).map((l) => ({
  value: l.code,
  label: l.endonymKey,
}));

export function AppearanceControl({
  compact = false,
  language = null,
  layout = "stack",
}: {
  /** Laid out for the avatar menu rather than for a settings card. */
  readonly compact?: boolean;
  /**
   * `grid` is the account page's: theme, language and density side by side on
   * the 12-column grid (docs/design/settings-page-layout.md §E), each control
   * filling its column. The default is the menu's and the old card's stack.
   */
  readonly layout?: "stack" | "grid";
  /**
   * The member's stored language, or null for "follow the workspace"
   * (P6-G22a). Passed in from the server, because unlike the theme there is
   * no provider holding it: the catalogue is chosen while the page renders.
   */
  readonly language?: LocaleCode | null;
}) {
  const { t } = useTranslations();
  // Endonyms are the same in every UI language, so one fixed collation.
  const languages = sortLocalesByLabel(LANGUAGES, (o) => t(o.label));
  const { theme, density, width, setTheme, setDensity, setWidth } = useTheme();
  const [problem, setProblem] = useState<string | null>(null);
  const [pendingLanguage, setPendingLanguage] = useState<LocaleCode | null>(
    language,
  );
  const [savingLanguage, setSavingLanguage] = useState(false);

  const grid = layout === "grid";
  const fieldset = grid
    ? "col-span-12 flex flex-col gap-1.5 md:col-span-6 lg:col-span-3"
    : "flex flex-col gap-1";
  const legend = grid
    ? "text-sm font-semibold text-ink-2"
    : "text-xs font-semibold text-ink-3";
  const group = grid ? "flex w-full gap-1.5" : "flex gap-1.5";
  const grow = grid
    ? "h-7.5 flex-1 inline-flex items-center justify-center"
    : "";
  const pad = grid ? "px-2" : "px-2 py-1";

  const remember = (input: Parameters<typeof setAppearance>[0]) => {
    void setAppearance(input).then((result) => setProblem(result.error));
  };

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-2 px-2 py-1.5"
          : grid
            ? "grid grid-cols-12 gap-x-6 gap-y-4"
            : "flex flex-col gap-3.5"
      }
    >
      <fieldset className={fieldset}>
        <legend className={legend}>{t("appearance.theme")}</legend>
        <div className={group}>
          {THEMES.map((option) => (
            <Tooltip key={option.value} label={t(option.label)}>
              <button
                type="button"
                data-testid={`theme-${option.value}`}
                aria-label={t(option.label)}
                aria-pressed={theme === option.value}
                onClick={() => {
                  setTheme(option.value);
                  remember({ theme: option.value });
                }}
                className={
                  theme === option.value
                    ? `flex items-center justify-center rounded-md border border-brand-600 bg-brand text-on-brand [&>svg]:size-4 ${grid ? "h-7.5 flex-1" : "h-8 w-8"}`
                    : `flex items-center justify-center rounded-md border border-line text-ink-2 hover:border-ink-4 [&>svg]:size-4 ${grid ? "h-7.5 flex-1" : "h-8 w-8"}`
                }
              >
                {option.icon}
              </button>
            </Tooltip>
          ))}
        </div>
      </fieldset>

      {/*
       * Which catalogue renders (§8, P6-G22a).
       *
       * **Not in the compact menu.** A theme applies the instant it is
       * clicked, so it belongs anywhere. A language does not: the text comes
       * from the server, so choosing one navigates, and a control that
       * navigates does not belong in a dropdown somebody opened to change
       * something else.
       */}
      {compact ? null : (
        <SelectInput
          label={t("admin.general.generalSettingsForm.language")}
          data-testid="member-language"
          className={fieldset}
          value={pendingLanguage ?? ""}
          disabled={savingLanguage}
          description={grid ? undefined : t("appearance.bahasaMelayuNote")}
          onChange={async (event) => {
            const choice = event.currentTarget.value;
            if (choice !== "" && !isShippedLocale(choice)) {
              return;
            }
            const next = choice === "" ? null : choice;
            setPendingLanguage(next);
            setSavingLanguage(true);
            try {
              const { error } = await setAppearance({ language: next });
              setProblem(error);
              if (error) {
                setPendingLanguage(pendingLanguage);
              }
            } finally {
              setSavingLanguage(false);
            }
          }}
        >
          <option value="">{t("appearance.followWorkspace")}</option>
          {languages.map((option) => (
            <option key={option.value} value={option.value} lang={option.value}>
              {t(option.label)}
            </option>
          ))}
          {pendingLanguage && !isShippedLocale(pendingLanguage) ? (
            <option value={pendingLanguage} disabled>
              {t("admin.general.generalSettingsForm.unavailableLanguage", {
                code: pendingLanguage,
              })}
            </option>
          ) : null}
        </SelectInput>
      )}

      <fieldset className={fieldset}>
        <legend className={legend}>{t("appearance.density")}</legend>
        <div className={group}>
          {DENSITIES.map((option) => (
            <button
              key={option.value}
              type="button"
              data-testid={`density-${option.value}`}
              aria-pressed={density === option.value}
              onClick={() => {
                setDensity(option.value);
                remember({ density: option.value });
              }}
              className={
                density === option.value
                  ? `rounded-md border border-brand-600 bg-brand ${pad} text-xs font-semibold text-on-brand ${grow}`
                  : `rounded-md border border-line ${pad} text-xs font-semibold text-ink-2 hover:border-ink-4 ${grow}`
              }
            >
              {t(option.label)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className={legend}>{t("appearance.width")}</legend>
        <div className={group}>
          {WIDTHS.map((option) => (
            <button
              key={option.value}
              type="button"
              data-testid={`width-${option.value}`}
              aria-pressed={width === option.value}
              onClick={() => {
                setWidth(option.value);
                remember({ width: option.value });
              }}
              className={
                width === option.value
                  ? `rounded-md border border-brand-600 bg-brand ${pad} text-xs font-semibold text-on-brand ${grow}`
                  : `rounded-md border border-line ${pad} text-xs font-semibold text-ink-2 hover:border-ink-4 ${grow}`
              }
            >
              {t(option.label)}
            </button>
          ))}
        </div>
      </fieldset>

      {grid && !compact ? (
        <p className="col-span-12 text-xs text-ink-3">
          {t("appearance.bahasaMelayuNote")}
        </p>
      ) : null}

      {problem ? (
        <span role="alert" className="col-span-12 text-xs text-bad">
          {problem}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Applies a member's stored choice to a browser that has never seen it.
 *
 * **The server value wins once, not every render.** A member who changes the
 * theme in this tab has just written both, so re-applying the stored value on
 * every render would fight the control. It runs on mount, and only where the
 * browser and the member disagree.
 *
 * Renders nothing. Mounted in the shell, so every signed-in page carries it.
 */
export function AppearanceSync({
  theme: stored,
  density: storedDensity,
  width: storedWidth,
}: {
  readonly theme: "light" | "dark" | "system" | null;
  readonly density: "comfortable" | "compact" | null;
  readonly width: "compact" | "full" | null;
}) {
  const { theme, density, width, setTheme, setDensity, setWidth } = useTheme();
  const applied = useRef(false);

  useEffect(() => {
    if (applied.current) {
      return;
    }
    applied.current = true;
    if (stored && stored !== theme) {
      setTheme(stored);
    }
    if (storedDensity && storedDensity !== density) {
      setDensity(storedDensity);
    }
    if (storedWidth && storedWidth !== width) {
      setWidth(storedWidth);
    }
  }, [
    stored,
    storedDensity,
    storedWidth,
    theme,
    density,
    width,
    setTheme,
    setDensity,
    setWidth,
  ]);

  return null;
}
