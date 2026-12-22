import {
  checkAuthoriseRequestFor,
  checkAuthoriseRequestForVisitor,
  readAgentSignInSettings,
  redirectWith,
  resolveCanSendMail,
  SCOPE_DESCRIPTIONS,
} from "@openokr/core";
import { Card, CardBody, CardHeader, Chip } from "@openokr/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getInstanceName } from "../../../lib/instance-name";
import { instanceIssuer } from "../../../lib/issuer";
import { pageTitle } from "../../../lib/page-title.ts";
import { getPool } from "../../../lib/pool";
import { currentSession } from "../../../lib/session";
import { getTranslations } from "../../../lib/translations";
import { requireWorkspace } from "../../../lib/workspace";
import { AuthCard } from "../../(auth)/auth-card";
import { VisitorLanguageMenu } from "../../(auth)/visitor-language-menu";
import { ConsentForm } from "./consent-form.tsx";
import { EmailSignInForm } from "./email-sign-in-form.tsx";
import { authorizeQuery, OAUTH_FIELDS, oauthFrom } from "./email-state.ts";

export const generateMetadata = pageTitle("pageTitle.connectAgent");

/**
 * Screen S-40: connecting an external agent (AI-NATIVE-PLAN.md §8.2, P5-T08c).
 *
 * **Consent needs a person, and a signed-out visitor is offered two ways to
 * be one** (plan 0.12.0 S7, agent-sign-up.md §13). "Continue with your email"
 * comes first: an address, a number typed on the approval page, and the code
 * goes to the client with no password and no browser session. "Sign in with a
 * password instead" is below it. An instance that cannot send mail, or that
 * takes no sign-ins from agents, draws neither and sends the visitor to sign
 * in and back here, as before.
 *
 * **Everything is validated before a person is shown anything.** An unknown
 * client, an unregistered address, a missing challenge: all refused at the point
 * the browser arrives. A screen that asks "do you allow this?" about a request
 * the server was always going to refuse wastes the one thing a person brought to
 * it.
 *
 * **Where a refusal goes depends on whether the redirect can be trusted.** An
 * error about the client's identity or its address is shown here, because
 * bouncing it to an address that failed validation hands the error, and the
 * request's state, to whoever supplied that address. Everything else goes back
 * to the client, which is what lets an agent report a refusal properly.
 *
 * **The client's name is its own claim.** It is rendered as text and read as
 * nothing: an agent calling itself "Finance Copilot" has only said so.
 */
export default async function AuthorisePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getTranslations();

  const params = await searchParams;
  const one = (key: string): string => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };

  const request = {
    clientId: one("client_id"),
    redirectUri: one("redirect_uri"),
    responseType: one("response_type") || "code",
    codeChallenge: one("code_challenge"),
    codeChallengeMethod: one("code_challenge_method") || "S256",
    scope: one("scope"),
    state: one("state"),
    resource: one("resource"),
  };

  const bounced = one("error_message");
  const issuer = instanceIssuer();

  if (!(await currentSession())) {
    return signedOut(params, issuer);
  }

  const { workspace, memberships } = await requireWorkspace();

  const check = await checkAuthoriseRequestFor(getPool(), {
    workspaceId: workspace.workspaceId,
    request,
    issuer,
    // The command line is named for this instance (M-33).
    instanceName: await getInstanceName(),
  });

  if (check.kind === "refused" && check.refusal.kind === "redirect") {
    // The address is the client's own, so the error may travel to it. `state`
    // is echoed exactly as it arrived; its whole purpose is that the client
    // recognises it.
    redirect(
      redirectWith(request.redirectUri, {
        error: check.refusal.error,
        error_description: check.refusal.description,
        state: request.state,
      }),
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4.5">
      <Card>
        <CardHeader>
          <h1 className="text-lg font-bold text-ink">
            {t("oauth.authorize.connectAnAgent")}
          </h1>
        </CardHeader>
        <CardBody className="flex flex-col gap-3">
          {bounced ? (
            // What the decision handler could not do, said on the screen it
            // sent the person back to.
            <p
              role="alert"
              className="rounded-md bg-bad-bg px-2.5 py-2 text-sm text-bad"
            >
              {bounced}
            </p>
          ) : null}
          {check.kind === "refused" ? (
            <p
              role="alert"
              className="rounded-md bg-bad-bg px-2.5 py-2 text-sm text-bad"
            >
              {/* Only the "show" kind reaches here: the redirect kind left
                  the page above. */}
              {check.refusal.kind === "show"
                ? check.refusal.message
                : check.refusal.description}
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-3">
                <span className="font-medium text-ink">{check.clientName}</span>{" "}
                {t("oauth.authorize.askedToActAs")}
              </p>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-2">
                  {t("oauth.authorize.whatItWillBe")}
                </span>
                <ul className="flex flex-col gap-1">
                  {check.scopes.map((scope) => (
                    <li
                      key={scope}
                      className="flex items-center gap-2 text-sm text-ink"
                      data-testid="consent-scope"
                    >
                      <Chip tone={scope === "read" ? "neutral" : "warn"}>
                        {scope}
                      </Chip>
                      {SCOPE_DESCRIPTIONS[scope] ?? scope}
                    </li>
                  ))}
                </ul>
              </div>

              <ConsentForm
                request={request}
                clientName={check.clientName}
                workspaces={memberships.map((membership) => ({
                  id: membership.workspaceId,
                  name: membership.name,
                }))}
                activeWorkspaceId={workspace.workspaceId}
              />
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/**
 * The consent screen for a visitor nobody has signed in (plan 0.12.0 S7).
 * The request is checked first, exactly as for a member, so nobody types an
 * address for a request that was always going to be refused.
 */
async function signedOut(
  params: Record<string, string | string[] | undefined>,
  issuer: string,
) {
  const { t } = await getTranslations();
  const one = (key: string): string => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const oauth = oauthFrom(one);
  const pool = getPool();

  const here = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      here.set(key, value);
    }
  }
  const signInPath = `/sign-in?next=${encodeURIComponent(`/oauth/authorize?${here.toString()}`)}`;

  const check = await checkAuthoriseRequestForVisitor(pool, {
    request: { ...oauth, responseType: one("response_type") || "code" },
    issuer,
    instanceName: await getInstanceName(),
  });
  // No refusal sends a signed-out visitor to the client's address. Anybody may
  // register a client, so a link that is broken on purpose would otherwise turn
  // this instance's own address into one that forwards strangers to a site of
  // somebody else's choosing (RFC 9700 §4.11). After sign-in the member's own
  // screen tells the client what was wrong, as it always has.
  const [settings, canSend] = await Promise.all([
    readAgentSignInSettings(pool),
    resolveCanSendMail(pool),
  ]);
  if (check.kind === "refused" || !settings.enabled || !canSend) {
    // Neither choice to offer: sign in as before, and the screen says what
    // was wrong with the request once there is somebody to say it to.
    redirect(signInPath);
  }

  const authorizePath = `/oauth/authorize?${authorizeQuery(oauth)}`;
  const fields: Record<string, string> = {};
  for (const [key, name] of OAUTH_FIELDS) {
    fields[name] = oauth[key];
  }

  return (
    <AuthCard
      title={t("oauth.authorize.connectAnAgent")}
      description={t("oauth.authorize.email.intro", {
        client: check.clientName,
      })}
      footer={
        <div className="flex flex-col gap-3">
          <Link
            href={signInPath}
            className="font-medium text-brand-text hover:underline"
            data-testid="consent-password-instead"
          >
            {t("oauth.authorize.email.passwordInstead")}
          </Link>
          <VisitorLanguageMenu />
        </div>
      }
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink-2">
          {t("oauth.authorize.whatItWillBe")}
        </span>
        <ul className="flex flex-col gap-1">
          {check.scopes.map((scope) => (
            <li
              key={scope}
              className="flex items-center gap-2 text-sm text-ink"
              data-testid="consent-scope"
            >
              <Chip tone={scope === "read" ? "neutral" : "warn"}>{scope}</Chip>
              {SCOPE_DESCRIPTIONS[scope] ?? scope}
            </li>
          ))}
        </ul>
      </div>
      <EmailSignInForm
        params={fields}
        continuePath={`/sign-in/continue?next=${encodeURIComponent(authorizePath)}`}
      />
    </AuthCard>
  );
}
