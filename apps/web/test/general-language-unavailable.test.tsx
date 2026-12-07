// @vitest-environment jsdom
import { TranslationsProvider, translate } from "@openokr/ui";
import { CATALOGUES } from "@openokr/ui/catalogues";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

/**
 * The workspace language picker when the stored language is not available
 * (languages AC-13, the picker half). The resolution half, members falling
 * back to the instance language and another field saving without touching
 * the code, is `packages/core/test/language-settings.test.ts`.
 */

vi.mock("../app/admin/general/actions.ts", () => ({
  submitGeneral: async () => ({}),
}));

const { GeneralSettingsForm } = await import(
  "../app/admin/general/general-settings-form.tsx"
);

it("shows a disabled 'Not available: xx' option and keeps the stored code selected", () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <TranslationsProvider locale="en" catalogue={CATALOGUES.en}>
      <GeneralSettingsForm
        settings={{ language: "xx", timezone: "Asia/Kuala_Lumpur" }}
        zones={["Asia/Kuala_Lumpur"]}
      />
    </TranslationsProvider>,
  );
  const select = host.querySelector<HTMLSelectElement>("select#language");
  expect(select).not.toBeNull();
  const option = Array.from(select?.options ?? []).find(
    (candidate) => candidate.value === "xx",
  );
  expect(option?.textContent).toBe(
    translate(
      CATALOGUES.en,
      "admin.general.generalSettingsForm.unavailableLanguage",
      {
        code: "xx",
      },
    ),
  );
  expect(option?.textContent).toBe("Not available: xx");
  expect(option?.disabled).toBe(true);
});

it("offers no such option when the stored language is available", () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <TranslationsProvider locale="en" catalogue={CATALOGUES.en}>
      <GeneralSettingsForm
        settings={{ language: "ms", timezone: "Asia/Kuala_Lumpur" }}
        zones={["Asia/Kuala_Lumpur"]}
      />
    </TranslationsProvider>,
  );
  expect(host.textContent).not.toContain("Not available");
});
