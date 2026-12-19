"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp } from "lucide-react";
import type { ChatMessageItem, InsightItem, YearRecord } from "@/lib/types";
import { Button, Card, cn, Field, Input, PageHeader, SectionTitle, Select } from "@/components/ui";
import type { Notify } from "./shared";
import { Citation } from "./Citation";

const STARTER_CHIPS = [
  "Which months drained me most, and why?",
  "Where did I spend time vs. what mattered?",
  "What am I overlooking?",
];

const ENTER = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] as const },
};

interface ChatTabProps extends Notify {
  messages: ChatMessageItem[];
  setMessages: Dispatch<SetStateAction<ChatMessageItem[]>>;
  selectedModel: string;
  insights: InsightItem[];
  records: YearRecord[];
  setInsights: Dispatch<SetStateAction<InsightItem[]>>;
}

/** Step 3: grounded Q&A over the user's records. */
export function ChatTab({
  messages,
  setMessages,
  selectedModel,
  insights,
  records,
  setInsights,
  showError,
  showInfo,
  clearBanner,
}: ChatTabProps) {
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  // Shown immediately while the request runs; replaced by the saved pair from the server.
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [challengeId, setChallengeId] = useState("");
  const [challengeText, setChallengeText] = useState("");
  const [challengeBusy, setChallengeBusy] = useState(false);

  async function handleChallenge() {
    const id = challengeId || insights[0]?.id;
    const feedback = challengeText.trim();
    if (!id || feedback.length < 2) return;
    setChallengeBusy(true);
    clearBanner();
    try {
      const res = await fetch(`/api/insights/${id}/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback, model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Challenge failed.");
      setInsights((prev) => prev.map((i) => (i.id === id ? data.insight : i)));
      setChallengeText("");
      showInfo(data.insight.revisionNote || "Insight revised.");
    } catch {
      showError("Network error while revising the insight.");
    } finally {
      setChallengeBusy(false);
    }
  }

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, pendingQuestion]);

  async function handleSendChat(question: string) {
    const q = question.trim();
    if (!q) return;
    setChatBusy(true);
    setPendingQuestion(q);
    clearBanner();
    setChatInput("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatInput(q);
        return showError(data.error || "Chat request failed.");
      }
      setMessages((prev) => [...prev, ...data.messages]);
    } catch {
      setChatInput(q);
      showError("Network error during chat.");
    } finally {
      setPendingQuestion(null);
      setChatBusy(false);
    }
  }

  const empty = messages.length === 0 && !pendingQuestion;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Step 3"
        title="Ask and challenge"
        description="Answers come only from your records and current insights, with citations."
      />

      <div className="flex h-[min(640px,calc(100vh-15rem))] min-h-[420px] flex-col overflow-hidden rounded-lg border border-line bg-surface">
        <div
          ref={logRef}
          role="log"
          aria-label="Conversation"
          aria-busy={chatBusy}
          tabIndex={0}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-6"
        >
          {empty ? (
            <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
              <p className="font-display text-lg text-ink">Start with a question</p>
              <div className="flex max-w-lg flex-wrap justify-center gap-2">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleSendChat(chip)}
                    disabled={chatBusy}
                    className="rounded-full border border-line-strong px-3.5 py-1.5 text-sm text-ink-2 transition-colors duration-fast hover:border-accent/50 hover:bg-accent-soft/50 hover:text-ink disabled:opacity-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) => (
                <motion.div key={m.id} {...ENTER} className={cn("flex", m.role === "user" && "justify-end")}>
                  {m.role === "user" ? (
                    <UserBubble text={m.content} />
                  ) : (
                    <div className="max-w-[88%] space-y-3">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{m.content}</p>
                      {m.citations?.length > 0 && (
                        <ul className="space-y-1.5">
                          {m.citations.map((c, idx) => (
                            <li key={idx}>
                              <Citation citation={c} records={records} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {m.evidenceNote && <p className="text-xs text-muted">Note: {m.evidenceNote}</p>}
                    </div>
                  )}
                </motion.div>
              ))}

              <AnimatePresence>
                {pendingQuestion && (
                  <motion.div key="pending" {...ENTER} exit={{ opacity: 0 }} className="space-y-5">
                    <div className="flex justify-end">
                      <UserBubble text={pendingQuestion} />
                    </div>
                    <TypingIndicator />
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendChat(chatInput);
          }}
          className="flex items-center gap-2 border-t border-line bg-bg/40 p-3"
        >
          <Input
            type="text"
            aria-label="Question about your year"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask about your year…"
            className="h-10 border-transparent bg-transparent hover:border-transparent focus:border-transparent focus:ring-0"
          />
          <Button
            type="submit"
            variant="primary"
            size="icon"
            aria-label="Send"
            loading={chatBusy}
            disabled={!chatInput.trim()}
            className="h-9 w-9 rounded-full"
          >
            <ArrowUp />
          </Button>
        </form>
      </div>

      {insights.length > 0 && (
        <Card className="space-y-4 p-5">
          <SectionTitle>Challenge an insight</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="chat-challenge-insight" label="Insight">
              <Select
                id="chat-challenge-insight"
                value={challengeId || insights[0].id}
                onChange={(e) => setChallengeId(e.target.value)}
              >
                {insights.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="chat-challenge-text" label="Your pushback" hint="Example: July was a vacation, not burnout.">
              <Input
                id="chat-challenge-text"
                value={challengeText}
                onChange={(e) => setChallengeText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleChallenge()}
              />
            </Field>
          </div>
          {(() => {
            const current = insights.find((i) => i.id === challengeId) ?? insights[0];
            return (
              <div aria-live="polite" className="border-l-2 border-line-strong pl-3 text-sm">
                <p className="text-ink">{current.summary}</p>
                <p className="mt-1 text-xs text-muted">
                  {current.confidence} confidence · {current.evidenceNote}
                </p>
                {current.revisionNote && <p className="mt-1 text-xs text-ink-2">{current.revisionNote}</p>}
              </div>
            );
          })()}
          <Button
            variant="secondary"
            loading={challengeBusy}
            disabled={challengeText.trim().length < 2}
            onClick={handleChallenge}
          >
            {challengeBusy ? "Re-evaluating" : "Revise insight"}
          </Button>
        </Card>
      )}
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <p className="max-w-[78%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-ink px-3.5 py-2.5 text-sm leading-relaxed text-bg">
      {text}
    </p>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 py-1" role="status" aria-label="Answering">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 animate-dot-pulse rounded-full bg-muted"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </div>
  );
}
