import { NextRequest, NextResponse } from "next/server";
import {
  readProjectData,
  writeProjectData,
  isServerStoreEnabled,
  projectExists,
} from "@/lib/serverStore";
import { requireUser, requireExecutive, isRateLimited } from "@/lib/apiAuth";
import {
  AUTOMATION_REQUESTS_KEY,
  AUTOMATION_BUILDS_KEY,
  BUILDS_LAYER,
  BuildInventory,
  MAX_STORED_REQUESTS,
  RunRequest,
  getProjectTarget,
  validateRunInput,
  dispatchWorkflow,
  isActive,
  expireStale,
} from "@/lib/automation";
import { broadcastRun } from "@/lib/realtime";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

// GET /api/projects/:projectId/automation/runs
// Any signed-in user: what this project can run, and the recent run requests.
export async function GET(req: NextRequest, ctx: RouteContext) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { projectId } = await ctx.params;

  const target = getProjectTarget(projectId);
  if (!target || !isServerStoreEnabled()) {
    return NextResponse.json({ configured: false, requests: [] });
  }
  const [requests, inventory] = await Promise.all([
    readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []),
    readProjectData<BuildInventory | null>(projectId, AUTOMATION_BUILDS_KEY, null),
  ]);
  return NextResponse.json({
    configured: true,
    suite: { id: target.suite.id, label: target.suite.label, layers: target.suite.layers },
    requests: expireStale(requests),
    builds: inventory,
  });
}

// POST /api/projects/:projectId/automation/runs
// Executives only: { layer, environment, module?, grep?, build? } → starts the run.
// { layer: "builds" } asks the runner to list its APKs instead (no tests run).
export async function POST(req: NextRequest, ctx: RouteContext) {
  const auth = await requireExecutive(req);
  if ("response" in auth) return auth.response;
  const { projectId } = await ctx.params;

  const target = getProjectTarget(projectId);
  if (!target) {
    return NextResponse.json(
      { error: "This project isn't linked to a test repository." },
      { status: 404 },
    );
  }
  if (!isServerStoreEnabled() || !(await projectExists(projectId))) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  if (isRateLimited(`hub-run:${auth.userId}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many runs started in the last hour. Try again later." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const isBuildsCheck =
    typeof body === "object" && body !== null &&
    (body as Record<string, unknown>).layer === BUILDS_LAYER;
  const inventory = await readProjectData<BuildInventory | null>(
    projectId,
    AUTOMATION_BUILDS_KEY,
    null,
  );
  const input = isBuildsCheck
    ? ({ ok: true, value: { layer: BUILDS_LAYER, environment: "dev" } } as const)
    : validateRunInput(target.suite, body, inventory?.builds ?? []);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

  const requests = expireStale(
    await readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []),
  );
  const clash = requests.find(
    (r) =>
      isActive(r) &&
      r.layer === input.value.layer &&
      r.environment === input.value.environment,
  );
  if (clash) {
    return NextResponse.json(
      {
        error: isBuildsCheck
          ? "Already checking for builds."
          : "A run for this layer and environment is already queued or running.",
      },
      { status: 409 },
    );
  }

  const request: RunRequest = {
    id: crypto.randomUUID(),
    projectId,
    suite: target.suite.id,
    ...input.value,
    status: "queued",
    requestedBy: auth.email,
    requestedAt: new Date().toISOString(),
  };

  // Saved before dispatching, so the runner's first status update always finds it.
  const saved = await writeProjectData(
    projectId,
    AUTOMATION_REQUESTS_KEY,
    [request, ...requests].slice(0, MAX_STORED_REQUESTS),
  );
  if (!saved.ok) {
    return NextResponse.json({ error: "Could not save the run." }, { status: 502 });
  }

  await broadcastRun(request);

  const dispatched = await dispatchWorkflow(target, request);
  if (!dispatched.ok) {
    const failed: RunRequest = {
      ...request,
      status: "failed",
      finishedAt: new Date().toISOString(),
      error: dispatched.error,
    };
    const latest = await readProjectData<RunRequest[]>(projectId, AUTOMATION_REQUESTS_KEY, []);
    await writeProjectData(
      projectId,
      AUTOMATION_REQUESTS_KEY,
      latest.map((r) => (r.id === request.id ? failed : r)),
    );
    await broadcastRun(failed);
    return NextResponse.json({ error: dispatched.error }, { status: 502 });
  }

  return NextResponse.json({ request }, { status: 201 });
}
