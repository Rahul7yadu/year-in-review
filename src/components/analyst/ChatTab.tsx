"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Send } from "lucide-react";
import type { ChatMessageItem } from "@/lib/types";
import type { Notify } from "./shared";

const STARTER_CHIPS = [
  "Which months drained me most, and why?",
  "Where did I spend time vs. what mattered?",
  "What am I overlooking?",
];

interface ChatTabProps extends Notify {
  messages: ChatMessageItem[];
  setMessages: Dispatch<SetStateAction<ChatMessageItem[]>>;
  selectedModel: string;
}

/** Step 3: grounded Q&A over the user's records. */
export function ChatTab({ messages, setMessages, selectedModel, showError, clearBanner }: ChatTabProps) {
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  async function handleSendChat(question: string) {
    const q = question.trim();
    if (!q) return;
    setChatBusy(true);
    clearBanner();
    setChatInput("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Chat request failed.");
      setMessages((prev) => [...prev, ...data.messages]);
    } catch {
      showError("Network error during chat.");
    } finally {
      setChatBusy(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Ask &amp; Challenge</h2>
        <p className="text-xs text-slate-500">
          Answers are grounded strictly in your year&rsquo;s records and current insights.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {STARTER_CHIPS.map((chip) => (
          <button
            key={chip}
            onClick={() => handleSendChat(chip)}
            disabled={chatBusy}
            className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      <div
      role="log"
      aria-label="Conversation"
      aria-busy={chatBusy}
      tabIndex={0}
      className="border border-slate-200 rounded-xl p-4 min-h-[260px] max-h-[460px] overflow-y-auto space-y-4 bg-slate-50">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-12">
            Click a starter prompt above or ask your own question below.
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-3.5 text-xs space-y-2 ${
                m.role === "user"
                  ? "bg-indigo-600 text-white ml-auto max-w-[80%]"
                  : "bg-white border border-slate-200 text-slate-800 max-w-[90%]"
              }`}
            >
              <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
              {m.citations?.length > 0 && (
                <div className="space-y-1 pt-1">
                  {m.citations.map((c, idx) => (
                    <div key={idx} className="text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-600">
                      &ldquo;{c.quote}&rdquo; — {c.source} ({c.date})
                    </div>
                  ))}
                </div>
              )}
              {m.evidenceNote && (
                <p className="text-[11px] italic text-slate-500">
                  Note: {m.evidenceNote}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendChat(chatInput);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          aria-label="Question about your year"
        value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="Ask a question about your year..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={chatBusy || !chatInput.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {chatBusy ? "Thinking..." : "Ask"}
        </button>
      </form>
    </div>
  );
}
