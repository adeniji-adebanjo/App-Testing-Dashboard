import { NextRequest, NextResponse } from "next/server";
import {
  readProjectData,
  writeProjectData,
  deleteProjectData,
  isServerStoreEnabled,
} from "@/lib/serverStore";
import { requireApiToken } from "@/lib/apiAuth";
import { isUuid } from "@/lib/ingest";
import {
  AUTOMATION_REQUESTS_KEY,
  automationProgressKey,
  RunRequest,
  SAFE_APK,
} from "@/lib/automation";
import { broadcastRun } from "@/lib/realtime";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ projectId: string; requestId: string }>;
}

const NEXT: Record<string, RunRequest["status"][]> = {
  // from → allowed targets; a finished run never moves again.
  // running → running adds details (e.g. the app build) while the run is going.
  queued: ["running", "completed", "failed"],
  running: ["running", "completed", "failed"],
  completed: [],
  failed: [],
};

// POST /api/projects/:projectId/automation/runs/:requestId/status
// Called by the test runner (scripts/hub-run.js), with the same
// `x-ingest-token` as the results ingest route.
// Body: { status: running|completed|failed, githubRunUrl?, testRunId?, summary?, error?, build?, buildLabel? }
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
  const status = body.status as RunRequest["status"];
  if (!["running", "completed", "failed"].includes(status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const requests = await readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []);
  const current = requests.find((r) => r.id === requestId);
  if (!current) return NextResponse.json({ error: "Run not found." }, { status: 404 });
  if (!NEXT[current.status].includes(status)) {
    // Repeated or late update (e.g. "failed" after "completed"): ignore it.
    return NextResponse.json({ request: current });
  }

  const now = new Date().toISOString();
  const url =
    typeof body.githubRunUrl === "string" &&
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(body.githubRunUrl)
      ? body.githubRunUrl
      : current.githubRunUrl;
  const s = body.summary as Record<string, unknown> | undefined;
  const summary =
    s && [s.total, s.passed, s.failed].every((n) => Number.isInteger(n))
      ? { total: s.total as number, passed: s.passed as number, failed: s.failed as number }
      : current.summary;

  const updated: RunRequest = {
    ...current,
    status,
    githubRunUrl: url,
    // Set by the first update; a later "running" update only adds details.
    startedAt: current.startedAt ?? now,
    build:
      typeof body.build === "string" && SAFE_APK.test(body.build)
        ? body.build
        : current.build,
    buildLabel:
      typeof body.buildLabel === "string"
        ? body.buildLabel.slice(0, 80)
        : current.buildLabel,
    finishedAt: status === "running" ? undefined : now,
    testRunId:
      typeof body.testRunId === "string" && body.testRunId.length <= 200
        ? body.testRunId
        : current.testRunId,
    summary,
    error:
      status === "failed" && typeof body.error === "string"
        ? body.error.slice(0, 500)
        : undefined,
  };

  const saved = await writeProjectData(
    projectId,
    AUTOMATION_REQUESTS_KEY,
    requests.map((r) => (r.id === requestId ? updated : r)),
  );
  if (!saved.ok) return NextResponse.json({ error: "Could not save." }, { status: 502 });
  // A completed run's results are now in the Test runs list, so its live copy can go.
  // A failed run keeps it: it may be the only record of what ran.
  if (status === "completed") {
    await deleteProjectData(projectId, automationProgressKey(requestId));
  }
  await broadcastRun(updated);
  return NextResponse.json({ request: updated });
}
