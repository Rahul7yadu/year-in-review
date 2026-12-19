import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateStructuredJson } from "@/lib/gemini";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

describe("generateStructuredJson", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.useFakeTimers();
    generateContent.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  async function run() {
    const result = generateStructuredJson("s", "p").then(
      (value) => ({ value }),
      (error) => ({ error })
    );
    await vi.runAllTimersAsync();
    return result;
  }

  it("retries a rate limit and bad JSON, then strips fences", async () => {
    generateContent
      .mockRejectedValueOnce(Object.assign(new Error("429"), { status: 429 }))
      .mockResolvedValueOnce({ text: "{oops" })
      .mockResolvedValueOnce({ text: '```json\n{"ok":1}\n```' });
    expect(await run()).toEqual({ value: { ok: 1 } });
  });

  it("does not retry a 400", async () => {
    generateContent.mockRejectedValue(Object.assign(new Error("bad"), { status: 400 }));
    expect(await run()).toHaveProperty("error");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});
