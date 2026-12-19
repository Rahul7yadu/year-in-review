import { GoogleGenAI } from "@google/genai";

export const SUPPORTED_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite (Default)" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
  { id: "gemini-3.5-pro", label: "Gemini 3.5 Pro" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Legacy)" },
] as const;

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const SUPPORTED_MODEL_IDS = new Set<string>(SUPPORTED_MODELS.map((m) => m.id));

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function resolveGeminiModel(requested?: string | null): string {
  if (requested && SUPPORTED_MODEL_IDS.has(requested)) {
    return requested;
  }
  const envModel = process.env.GEMINI_MODEL;
  if (envModel && SUPPORTED_MODEL_IDS.has(envModel)) {
    return envModel;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function getGeminiModel(): string {
  return resolveGeminiModel();
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Add it to .env.local.");
  }
  return new GoogleGenAI({ apiKey });
}

export async function generateStructuredJson<T>(
  systemInstruction: string,
  userPrompt: string,
  model?: string
): Promise<T> {
  const ai = getGeminiClient();
  const chosenModel = resolveGeminiModel(model);
  const response = await ai.models.generateContent({
    model: chosenModel,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      temperature: 0.3,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    // Strip markdown code fences if the model included them
    const cleaned = text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    return JSON.parse(cleaned) as T;
  }
}
