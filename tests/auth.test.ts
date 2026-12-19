import { afterEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth";

const user = { id: "u1", email: "a@example.com", name: "A" };

describe("session tokens", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips a user", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-test-secret-test-secret");
    expect(await verifySessionToken(await createSessionToken(user))).toEqual(user);
  });

  it("refuses to sign without a secret in production", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(createSessionToken(user)).rejects.toThrow("SESSION_SECRET");
  });
});
