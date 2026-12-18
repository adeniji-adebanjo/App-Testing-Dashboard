// Server → browser push for automated runs, over Supabase Realtime Broadcast.
//
// Each project has a private channel `automation:<projectId>`. Only the server
// sends (service role, through the Realtime REST API, which suits serverless
// functions); signed-in users receive, as allowed by the policy in
// src/supabase/migrations/20261218_automation_realtime.sql.
//
// Events:
//   "run"       { request }                       a run was created or changed (status, progress counts)
//   "progress"  { requestId, results } | { requestId, refetch: true }
//               tests that just finished; refetch when the batch is too big to push
//
// Best effort: a failed or slow push never fails the request that caused it.
// Browsers still poll slowly as a fallback.

import type { RunRequest, LiveResult } from "@/lib/automation";

// Stay well under Realtime's message size limit; larger batches ask browsers to refetch.
const MAX_PAYLOAD_BYTES = 200_000;

export const automationTopic = (projectId: string) => `automation:${projectId}`;

async function send(projectId: string, event: string, payload: unknown): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ topic: automationTopic(projectId), event, payload, private: true }],
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.warn("Realtime broadcast failed", res.status);
  } catch (e) {
    console.warn("Realtime broadcast failed", e instanceof Error ? e.message : e);
  }
}

export function broadcastRun(request: RunRequest): Promise<void> {
  return send(request.projectId, "run", { request });
}

export function broadcastProgress(
  projectId: string,
  requestId: string,
  results: LiveResult[],
): Promise<void> {
  const payload = { requestId, results };
  const tooBig = JSON.stringify(payload).length > MAX_PAYLOAD_BYTES;
  return send(projectId, "progress", tooBig ? { requestId, refetch: true } : payload);
}
