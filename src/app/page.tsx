"use client";

import { useEffect, useState } from "react";
import { AuthScreen } from "@/components/AuthScreen";
import { YearAnalystApp } from "@/components/YearAnalystApp";
import { Skeleton, SkeletonText } from "@/components/ui";
import type { AuthUser, WorkspaceState } from "@/lib/types";

export default function HomePage() {
  const [loading, setLoading] = useState(true);
  const [hasDatabase, setHasDatabase] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);

  async function loadWorkspace() {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      setHasDatabase(Boolean(meData.envStatus?.hasDatabase));

      if (!meData.user) {
        setUser(null);
        setWorkspace(null);
        return;
      }

      setUser(meData.user);
      const wsRes = await fetch("/api/workspace");
      if (wsRes.ok) {
        const wsData = (await wsRes.json()) as WorkspaceState;
        setWorkspace(wsData);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkspace();
  }, []);

  if (loading) return <WorkspaceSkeleton />;

  if (!user || !workspace) {
    return (
      <AuthScreen
        hasDatabase={hasDatabase}
        onAuthenticated={() => {
          loadWorkspace();
        }}
      />
    );
  }

  return (
    <YearAnalystApp
      initialState={workspace}
      onLogout={() => {
        setUser(null);
        setWorkspace(null);
      }}
    />
  );
}

/** Same shape as the app shell, so nothing jumps when the workspace arrives. */
function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-bg" role="status" aria-label="Loading workspace">
      <div className="border-b border-line">
        <div className="mx-auto flex max-w-content items-center justify-between px-4 pt-4 sm:px-6">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-6 w-14" />
        </div>
        <div className="mx-auto flex max-w-content gap-6 px-4 py-4 sm:px-6">
          {[72, 64, 104, 96, 48].map((w, i) => (
            <Skeleton key={i} className="h-4" style={{ width: w }} />
          ))}
        </div>
      </div>
      <div className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-3 border-b border-line pb-5">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-3.5 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <SkeletonText lines={4} />
          </div>
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <SkeletonText lines={4} />
          </div>
        </div>
      </div>
    </div>
  );
}
