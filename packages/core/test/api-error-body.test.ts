import { APIError } from "better-auth/api";
import { describe, expect, it } from "vitest";
import { apiErrorBody } from "../src/auth/api-error-body.ts";

describe("apiErrorBody", () => {
  it("reads the body of an APIError", () => {
    const error = new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD" });
    expect(apiErrorBody(error)?.code).toBe("INVALID_PASSWORD");
  });

  it("reads it from a second copy of the class, as a split bundle throws", () => {
    // A class that is not this module's APIError, minified to another name,
    // carrying the same name property and body.
    class a extends Error {
      readonly body = { code: "INVALID_PASSWORD" };
      constructor() {
        super("Invalid password");
        this.name = "APIError";
      }
    }
    const error = new a();
    expect(error instanceof APIError).toBe(false);
    expect(apiErrorBody(error)?.code).toBe("INVALID_PASSWORD");
  });

  it("is undefined for anything else", () => {
    expect(apiErrorBody(new Error("Invalid password"))).toBeUndefined();
    expect(apiErrorBody("INVALID_PASSWORD")).toBeUndefined();
    expect(apiErrorBody(null)).toBeUndefined();
  });
});
