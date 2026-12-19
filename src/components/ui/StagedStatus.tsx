"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Spinner } from "./Spinner";

const STEP_MS = 1800;

/**
 * Names what a long request is doing. Advances through `steps` on a timer and holds on the last one,
 * so it never claims to be done before the response arrives.
 */
export function StagedStatus({ steps }: { steps: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setIndex((i) => Math.min(i + 1, steps.length - 1));
    }, STEP_MS);
    return () => window.clearInterval(t);
  }, [steps.length]);

  return (
    <div role="status" className="flex items-center gap-2.5 text-sm text-ink-2">
      <Spinner className="text-accent" />
      <span className="relative h-5 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={index}
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className="block"
          >
            {steps[index]}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="figure text-xs text-muted">
        {index + 1}/{steps.length}
      </span>
    </div>
  );
}
