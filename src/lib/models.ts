/** Gemini models selectable in the UI. Shared by client and server. */
export const SUPPORTED_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
  { id: "gemini-3.5-pro", label: "Gemini 3.5 Pro" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Legacy)" },
] as const;

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
