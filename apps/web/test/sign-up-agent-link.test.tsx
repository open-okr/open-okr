// @vitest-environment jsdom
import { TranslationsProvider } from "@openokr/ui";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// agent-sign-up.md S9: the sign-up page points at the agent setup
// instructions only while `auth.agentSignIn` is on. The page reads the switch
// on the server and passes it as `agentSignUp`.

vi.mock("../lib/auth-client", () => ({
  authClient: { signUp: { email: vi.fn() } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const { SignUpForm } = await import("../app/(auth)/sign-up/sign-up-form");

let host: HTMLDivElement;
let root: Root;

const render = async (agentSignUp: boolean) => {
  await act(async () => {
    root.render(
      <TranslationsProvider locale="en">
        <SignUpForm
          agentSignUp={agentSignUp}
          legal={{ termsUrl: null, privacyUrl: null }}
          instanceName="Northwind OKRs"
        />
      </TranslationsProvider>,
    );
  });
};

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("sign up from an AI agent", () => {
  test("links to the setup instructions while agent sign-in is on", async () => {
    await render(true);
    const link = host.querySelector<HTMLAnchorElement>(
      '[data-testid="agent-sign-up"] a',
    );
    expect(link?.textContent).toBe("Sign up from your AI agent");
    expect(link?.getAttribute("href")).toBe("/agent-setup/prompt.md");
  });

  test("shows nothing while agent sign-in is off", async () => {
    await render(false);
    expect(host.querySelector('[data-testid="agent-sign-up"]')).toBeNull();
    expect(host.textContent).not.toContain("Sign up from your AI agent");
  });
});
