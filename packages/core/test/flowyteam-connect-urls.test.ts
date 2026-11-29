import { describe, expect, it } from "vitest";
import {
  FLOWYTEAM_CALLBACK_PATH,
  FLOWYTEAM_CLIENT_METADATA_PATH,
  flowyteamAuthorizeUrl,
  flowyteamClientId,
  flowyteamClientMetadata,
  flowyteamRedirectUri,
} from "../src/imports/flowyteam/connection.ts";

/**
 * The addresses the connect step builds from an origin or a base URL
 * (docs/design/flowyteam-connect.md §4.1), and how long they take on a
 * hostile one (CodeQL `js/polynomial-redos`, alerts 111 and 112).
 *
 * Many slashes followed by one more character is the input an anchored
 * `\/+$` replace retries from every slash, so its work grows with the square
 * of the length: about a second at 50,000 slashes.
 */

const ORIGIN = "https://okr.example.test";
const SOURCE = "https://okri.example.test";
const HOSTILE = `${ORIGIN}${"/".repeat(50_000)}x`;

const settings = {
  baseUrl: SOURCE,
  registeredClientId: "",
  sourceName: "OKRI.io",
} as const;

function quickly<T>(work: () => T): T {
  const started = performance.now();
  const value = work();
  expect(performance.now() - started).toBeLessThan(100);
  return value;
}

describe("trailing slashes on the origin", () => {
  it("are dropped from the redirect address", () => {
    expect(flowyteamRedirectUri(`${ORIGIN}///`)).toBe(
      `${ORIGIN}${FLOWYTEAM_CALLBACK_PATH}`,
    );
  });

  it("are dropped from the metadata client id", () => {
    expect(flowyteamClientId(settings, `${ORIGIN}/`)).toBe(
      `${ORIGIN}${FLOWYTEAM_CLIENT_METADATA_PATH}`,
    );
  });

  it("are dropped from the metadata document", () => {
    const metadata = flowyteamClientMetadata(`${ORIGIN}//`);
    expect(metadata.client_uri).toBe(ORIGIN);
    expect(metadata.client_id).toBe(
      `${ORIGIN}${FLOWYTEAM_CLIENT_METADATA_PATH}`,
    );
  });

  it("are dropped from the source's authorise address", () => {
    const url = flowyteamAuthorizeUrl({
      baseUrl: `${SOURCE}///`,
      clientId: "client",
      redirectUri: `${ORIGIN}${FLOWYTEAM_CALLBACK_PATH}`,
      state: "state",
      challenge: "challenge",
    });
    expect(url.startsWith(`${SOURCE}/oauth/authorize?`)).toBe(true);
  });
});

describe("an origin made mostly of slashes", () => {
  it("builds every address in linear time", () => {
    quickly(() => flowyteamRedirectUri(HOSTILE));
    quickly(() => flowyteamClientId(settings, HOSTILE));
    quickly(() => flowyteamClientMetadata(HOSTILE));
    quickly(() =>
      flowyteamAuthorizeUrl({
        baseUrl: HOSTILE,
        clientId: "client",
        redirectUri: `${ORIGIN}${FLOWYTEAM_CALLBACK_PATH}`,
        state: "state",
        challenge: "challenge",
      }),
    );
  });
});
