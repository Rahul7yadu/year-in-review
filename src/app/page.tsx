"use client";

import { useEffect, useState } from "react";
import { AuthScreen } from "@/components/AuthScreen";
import { YearAnalystApp } from "@/components/YearAnalystApp";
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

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
