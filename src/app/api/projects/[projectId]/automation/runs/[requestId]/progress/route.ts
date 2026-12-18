import { NextRequest, NextResponse } from "next/server";
import {
  readProjectData,
  writeProjectData,
  isServerStoreEnabled,
} from "@/lib/serverStore";
import { requireApiToken, requireUser } from "@/lib/apiAuth";
import { isUuid, normalizeStatus, MAX_RESULTS } from "@/lib/ingest";
import {
  AUTOMATION_REQUESTS_KEY,
  automationProgressKey,
  LiveResult,
  RunRequest,
} from "@/lib/automation";
import { broadcastRun, broadcastProgress } from "@/lib/realtime";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ projectId: string; requestId: string }>;
}

const MAX_BATCH = 500;

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.slice(0, max) : "";

// POST /api/projects/:projectId/automation/runs/:requestId/progress
// Called by the runner every few seconds while tests run, with `x-ingest-token`:
// { total?, results: [{ testCaseId, status, module?, scenario?, notes? }] }.
// Results are merged by test ID (a retried test keeps its latest result).
export async function POST(req: NextRequest, ctx: RouteContext) {
  const denied = requireApiToken(req, process.env.INGEST_TOKEN, "x-ingest-token");
  if (denied) return denied;
  const { projectId, requestId } = await ctx.params;
  if (!isUuid(projectId) || !isUuid(requestId)) {
    return NextResponse.json({ error: "Invalid id." }, { status: 400 });
  }
  if (!isServerStoreEnabled()) {
    return NextResponse.json({ error: "Server store not configured" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const raw = body.results;
  if (!Array.isArray(raw) || raw.length > MAX_BATCH) {
    return NextResponse.json(
      { error: `results must be an array of at most ${MAX_BATCH}.` },
      { status: 400 },
    );
  }
  const total =
    Number.isInteger(body.total) && (body.total as number) >= 0
      ? (body.total as number)
      : undefined;

  const requests = await readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []);
  const current = requests.find((r) => r.id === requestId);
  if (!current) return NextResponse.json({ error: "Run not found." }, { status: 404 });
  if (current.status !== "queued" && current.status !== "running") {
    // Late batch after the run finished: its full results are already in.
    return NextResponse.json({ ignored: true });
  }

  const now = new Date().toISOString();
  const key = automationProgressKey(requestId);
  const existing = await readProjectData<LiveResult[]>(projectId, key, []);
  const byId = new Map(existing.map((r) => [r.testCaseId, r]));
  const added = new Map<string, LiveResult>(); // this batch, pushed to browsers
  for (const item of raw) {
    const r = item as Record<string, unknown>;
    const id = text(r.testCaseId, 200).trim();
    if (!id || typeof r.status !== "string") continue;
    const result: LiveResult = {
      testCaseId: id,
      status: normalizeStatus(r.status),
      module: text(r.module, 200),
      scenario: text(r.scenario, 500),
      notes: text(r.notes, 300) || undefined,
      at: now,
    };
    byId.delete(id); // re-insert so the latest result sorts last
    byId.set(id, result);
    added.delete(id);
    added.set(id, result);
  }
  const results = [...byId.values()].slice(-MAX_RESULTS);

  const saved = await writeProjectData(projectId, key, results);
  if (!saved.ok) return NextResponse.json({ error: "Could not save." }, { status: 502 });

  const progress = {
    total: total ?? current.progress?.total,
    done: results.length,
    passed: results.filter((r) => r.status === "pass").length,
    failed: results.filter((r) => r.status === "fail").length,
    updatedAt: now,
  };
  // Re-read just before writing: a status update may have landed meanwhile.
  const latest = await readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []);
  let updated: RunRequest | undefined;
  await writeProjectData(
    projectId,
    AUTOMATION_REQUESTS_KEY,
    latest.map((r) => {
      if (r.id !== requestId || (r.status !== "queued" && r.status !== "running")) return r;
      updated = { ...r, status: "running", startedAt: r.startedAt ?? now, progress };
      return updated;
    }),
  );
  await Promise.all([
    broadcastProgress(projectId, requestId, [...added.values()]),
    updated ? broadcastRun(updated) : Promise.resolve(),
  ]);
  return NextResponse.json({ progress });
}

// GET /api/projects/:projectId/automation/runs/:requestId/progress
// Any signed-in user: the run's live results so far, newest first.
export async function GET(req: NextRequest, ctx: RouteContext) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { projectId, requestId } = await ctx.params;
  if (!isUuid(projectId) || !isUuid(requestId) || !isServerStoreEnabled()) {
    return NextResponse.json({ results: [] });
  }
  const results = await readProjectData<LiveResult[]>(
    projectId,
    automationProgressKey(requestId),
    [],
  );
  return NextResponse.json({ results: [...results].reverse() });
}
