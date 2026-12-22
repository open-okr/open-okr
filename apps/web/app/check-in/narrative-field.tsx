"use client";

import { RichTextField, useTranslations } from "@openokr/ui";
import { useEffect, useRef, useState } from "react";

/** True when the editor's document holds nothing a reader could see. */
export function isBlankNarrative(raw: string | null): boolean {
  if (raw === null) {
    return true;
  }
  let node: unknown;
  try {
    node = JSON.parse(raw);
  } catch {
    // Malformed is the server's to name, with its own sentence.
    return false;
  }
  const visit = (value: unknown): boolean => {
    if (typeof value !== "object" || value === null) {
      return true;
    }
    const { type, text, content } = value as {
      type?: string;
      text?: string;
      content?: unknown[];
    };
    if (type === "text") {
      return (text ?? "").trim() === "";
    }
    if (Array.isArray(content)) {
      return content.every(visit);
    }
    // A leaf that is not text (a mention, an image) is content.
    return type === undefined || type === "doc" || type === "paragraph"
      ? true
      : type === "hardBreak";
  };
  return visit(node);
}

/**
 * The check-in's narrative, said to be required before Publish rather than
 * after the round trip. The server still refuses an empty one: this only
 * stops the submit that is plainly empty and puts the message under the field.
 */
export function NarrativeField({
  label,
  placeholder,
}: {
  readonly label: string;
  readonly placeholder: string;
}) {
  const { t } = useTranslations();
  const wrapper = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const message = t("checkIn.actions.needsANarrative");

  useEffect(() => {
    const form = wrapper.current?.closest("form");
    if (!form) {
      return;
    }
    const onSubmit = (event: Event) => {
      const field = form.elements.namedItem("narrative");
      const value = field instanceof HTMLInputElement ? field.value : null;
      if (!isBlankNarrative(value)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setError(message);
      wrapper.current
        ?.querySelector<HTMLElement>('[contenteditable="true"]')
        ?.focus();
    };
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, [message]);

  return (
    // The editor fires `input` as it is typed in, which clears the message.
    <div ref={wrapper} onInput={() => setError(null)}>
      <RichTextField
        label={label}
        name="narrative"
        placeholder={placeholder}
        description={t("checkIn.composer.narrativeRequired")}
        error={error}
      />
    </div>
  );
}
