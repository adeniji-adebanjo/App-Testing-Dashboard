import { NextRequest, NextResponse } from "next/server";
import {
  writeProjectData,
  isServerStoreEnabled,
  projectExists,
} from "@/lib/serverStore";
import { requireApiToken } from "@/lib/apiAuth";
import {
  AUTOMATION_BUILDS_KEY,
  BuildInfo,
  BuildInventory,
  SAFE_APK,
} from "@/lib/automation";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

const MAX_BUILDS = 40;

// POST /api/projects/:projectId/automation/builds
// Called by the runner (scripts/hub-run.js builds) with `x-ingest-token`:
// { builds: [{ file, label, sizeMb, modified, isDefault }] }. Replaces the
// project's list of APKs the Build choice offers.
export async function POST(req: NextRequest, ctx: RouteContext) {
  const denied = requireApiToken(req, process.env.INGEST_TOKEN, "x-ingest-token");
  if (denied) return denied;
  const { projectId } = await ctx.params;
  if (!isServerStoreEnabled() || !(await projectExists(projectId))) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const raw = (body as { builds?: unknown })?.builds;
  if (!Array.isArray(raw) || raw.length > MAX_BUILDS) {
    return NextResponse.json(
      { error: `builds must be an array of at most ${MAX_BUILDS}.` },
      { status: 400 },
    );
  }

  const builds: BuildInfo[] = [];
  for (const item of raw) {
    const b = item as Record<string, unknown>;
    if (typeof b.file !== "string" || !SAFE_APK.test(b.file)) {
      return NextResponse.json({ error: "Invalid build file name." }, { status: 400 });
    }
    builds.push({
      file: b.file,
      label: typeof b.label === "string" ? b.label.slice(0, 80) : b.file,
      sizeMb: Number.isFinite(b.sizeMb) ? Number(b.sizeMb) : 0,
      modified:
        typeof b.modified === "string" && !isNaN(Date.parse(b.modified))
          ? b.modified
          : new Date().toISOString(),
      isDefault: b.isDefault === true,
    });
  }

  const inventory: BuildInventory = { updatedAt: new Date().toISOString(), builds };
  const saved = await writeProjectData(projectId, AUTOMATION_BUILDS_KEY, inventory);
  if (!saved.ok) return NextResponse.json({ error: "Could not save." }, { status: 502 });
  return NextResponse.json({ count: builds.length });
}
