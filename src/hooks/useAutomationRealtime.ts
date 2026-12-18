"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { LiveResult, RunRequest } from "@/lib/automation";

// Query data shapes the panel uses (see AutomationRunPanel).
interface RunsData {
  requests: RunRequest[];
  [key: string]: unknown;
}
interface ProgressData {
  results: LiveResult[]; // newest first
}

/**
 * Subscribes to the project's private Realtime channel (`automation:<projectId>`,
 * see src/lib/realtime.ts) and writes pushed run updates and test results straight
 * into the React Query cache. Returns whether the channel is connected, so callers
 * can poll less while pushes arrive.
 */
export function useAutomationRealtime(projectId: string, enabled: boolean): boolean {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled || !supabase || !projectId) return;
    const sb = supabase;
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    (async () => {
      // Private channels check the signed-in user's token against the Realtime policy.
      const { data } = await sb.auth.getSession();
      if (cancelled || !data.session) return;
      await sb.realtime.setAuth(data.session.access_token);

      channel = sb
        .channel(`automation:${projectId}`, { config: { private: true } })
        .on("broadcast", { event: "run" }, ({ payload }) => {
          const request = (payload as { request?: RunRequest }).request;
          if (!request?.id) return;
          queryClient.setQueryData<RunsData>(["automationRuns", projectId], (old) => {
            if (!old) return old;
            const exists = old.requests.some((r) => r.id === request.id);
            return {
              ...old,
              requests: exists
                ? old.requests.map((r) => (r.id === request.id ? request : r))
                : [request, ...old.requests],
            };
          });
        })
        .on("broadcast", { event: "progress" }, ({ payload }) => {
          const p = payload as { requestId?: string; results?: LiveResult[]; refetch?: boolean };
          if (!p.requestId) return;
          const key = ["automationProgress", projectId, p.requestId];
          if (p.refetch || !p.results) {
            queryClient.invalidateQueries({ queryKey: key });
            return;
          }
          // Only lists someone has open are cached; others load fresh when opened.
          queryClient.setQueryData<ProgressData>(key, (old) => {
            if (!old) return old;
            const incoming = [...p.results!].reverse(); // newest first
            const ids = new Set(incoming.map((r) => r.testCaseId));
            return { results: [...incoming, ...old.results.filter((r) => !ids.has(r.testCaseId))] };
          });
        })
        .subscribe((status) => {
          if (!cancelled) setConnected(status === "SUBSCRIBED");
        });
    })();

    return () => {
      cancelled = true;
      setConnected(false);
      if (channel) sb.removeChannel(channel);
    };
  }, [projectId, enabled, queryClient]);

  return connected;
}
