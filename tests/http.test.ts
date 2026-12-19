import { describe, expect, it, vi } from "vitest";
import { readJson, requestedModel, serverError } from "@/lib/http";
import { toRecord } from "@/lib/serialize";

const req = (body: string) => new Request("http://x", { method: "POST", body });

describe("http helpers", () => {
  it("readJson turns a malformed or non-object body into {}", async () => {
    expect(await readJson(req("{bad"))).toEqual({});
    expect(await readJson(req("42"))).toEqual({});
    expect(await readJson(req('{"model":"m"}'))).toEqual({ model: "m" });
  });

  it("requestedModel accepts only strings", () => {
    expect(requestedModel({ model: "m" })).toBe("m");
    expect(requestedModel({ model: 1 })).toBeUndefined();
  });

  it("serverError hides the error message unless exposed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error("db password in here");
    expect(await serverError("x", err, "Failed.").json()).toEqual({ error: "Failed." });
    expect(await serverError("x", err, "Failed.", true).json()).toEqual({ error: "db password in here" });
  });
});

describe("serializers", () => {
  it("never send userId to the client", () => {
    const row = {
      id: "r",
      userId: "secret-user",
      date: "2026-01-01",
      source: "s",
      text: "t",
      tags: [],
      isPrivate: false,
      energy: null,
      createdAt: new Date(0),
    };
    expect(toRecord(row)).not.toHaveProperty("userId");
    expect(toRecord(row).createdAt).toBe("1970-01-01T00:00:00.000Z");
  });
});
