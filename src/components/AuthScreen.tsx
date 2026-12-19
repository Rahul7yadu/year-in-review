"use client";

import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertCircle, AlertTriangle, Lock } from "lucide-react";
import { Button, cn, Field, Input } from "./ui";
import type { AuthUser } from "@/lib/types";

interface AuthScreenProps {
  hasDatabase: boolean;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({ hasDatabase, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = mode === "login" ? { email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onAuthenticated(data.user);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid min-h-screen bg-bg lg:grid-cols-[1.1fr_1fr]">
        {/* Editorial side */}
        <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-sunken/60 p-12 lg:flex">
          <p className="font-display text-lg font-medium text-ink">Year in Review</p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
            className="max-w-md space-y-8"
          >
            <h1 className="font-display text-2xl font-medium text-ink [text-wrap:balance]">
              Look back on your year with receipts.
            </h1>
            <p className="text-base text-ink-2">
              Bring in journals, calendars, and logs. Get insights that cite their sources, argue with the ones that
              are wrong, and leave with a plan and a story you can share safely.
            </p>

            <figure className="rounded-lg border border-line bg-surface p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-turning" aria-hidden="true" />
                <span className="eyebrow">Turning point · sample</span>
              </div>
              <blockquote className="font-display text-lg leading-snug text-ink">
                Shipping v2 early in March changed how you planned the rest of the spring.
              </blockquote>
              <figcaption className="figure mt-3 border-l-2 border-line-strong pl-3 text-xs text-muted">
                “Shipped v2 early! Felt energized.” — Journal · 2026-03-14
              </figcaption>
            </figure>
          </motion.div>

          <p className="flex items-center gap-2 text-xs text-muted">
            <Lock className="h-3.5 w-3.5" />
            Entries marked private never reach the shareable story.
          </p>
        </aside>

        {/* Form side */}
        <main className="flex items-center justify-center px-6 py-12">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1, ease: [0.2, 0.8, 0.2, 1] }}
            className="w-full max-w-sm"
          >
            <p className="mb-10 font-display text-lg font-medium text-ink lg:hidden">Year in Review</p>

            <h2 className="font-display text-xl font-medium text-ink">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {mode === "login" ? "Sign in to pick up where you left off." : "Your records stay in your own workspace."}
            </p>

            {!hasDatabase && (
              <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-warn/30 bg-warn/5 p-3 text-xs text-ink-2">
                <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-warn" />
                <span>
                  <code>DATABASE_URL</code> is not set. Add your NeonDB connection string to <code>.env.local</code> and
                  run <code>npm run db:push</code> before signing in.
                </span>
              </div>
            )}

            <div className="relative mt-8 grid grid-cols-2 rounded bg-sunken p-0.5">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={cn(
                    "relative z-10 h-8 text-sm font-medium transition-colors duration-fast",
                    mode === m ? "text-ink" : "text-muted hover:text-ink"
                  )}
                >
                  {mode === m && (
                    <motion.span
                      layoutId="auth-mode"
                      className="absolute inset-0 -z-10 rounded-sm bg-surface shadow-sm"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  )}
                  {m === "login" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <AnimatePresence initial={false}>
                {mode === "register" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                    className="overflow-hidden"
                  >
                    <Field id="auth-text" label="Name">
                      <Input
                        id="auth-text"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                      />
                    </Field>
                  </motion.div>
                )}
              </AnimatePresence>

              <Field id="auth-email" label="Email">
                <Input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </Field>

              <Field id="auth-password" label="Password" hint={mode === "register" ? "At least 6 characters." : undefined}>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>

              <AnimatePresence>
                {error && (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-2 text-sm text-danger"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <Button type="submit" variant="primary" loading={loading} className="w-full justify-center">
                {loading
                  ? mode === "login"
                    ? "Signing in"
                    : "Creating account"
                  : mode === "login"
                  ? "Sign in"
                  : "Create account"}
              </Button>
            </form>
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
