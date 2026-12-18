// QA Hub: start automated test runs from the dashboard.
//
// A project is linked to a test repository through the AUTOMATION_TARGETS
// server variable, e.g.
//
//   AUTOMATION_TARGETS={"<projectId>":{"suite":"wma-unified","repo":"official-adebanjo/wma"}}
//
// Clicking "Run" records a run request here, then starts the repository's
// `hub-run.yml` workflow (workflow_dispatch) on its self-hosted runner. The
// runner reports progress to .../automation/runs/:id/status and its results to
// the existing ingest route, using the request id as the TestRun id.
//
// Server-only: uses GITHUB_DISPATCH_TOKEN.

import { EnvironmentType } from "@/types/test-case";

export const AUTOMATION_REQUESTS_KEY = "credit_bureau_automation_requests";
export const MAX_STORED_REQUESTS = 100;
export const AUTOMATION_BUILDS_KEY = "credit_bureau_automation_builds";

// Not a test layer: asks the runner to list the APKs it has (apps/ folder) for the Build choice.
export const BUILDS_LAYER = "builds";

export interface BuildInfo {
  file: string; // file name in the runner's apps/ folder
  label: string; // version from the APK, e.g. "1.1.55 (98)"
  sizeMb: number;
  modified: string; // ISO
  isDefault: boolean; // the one ANDROID_APP_PATH in .env names
}

export interface BuildInventory {
  updatedAt: string;
  builds: BuildInfo[];
}

// Live per-test progress of one run, kept while it runs (and after, if it failed:
// then it's the only record of what ran). Removed when the run completes, because
// its full results are then in the Test runs list.
export const automationProgressKey = (requestId: string) =>
  `automation_progress_${requestId}`;

export interface LiveResult {
  testCaseId: string;
  status: "pass" | "fail" | "pending" | "blocked";
  module: string;
  scenario: string;
  notes?: string;
  at: string; // when the hub received it
}

export interface RunProgress {
  total?: number; // known up front for web layers; mobile counts as it goes
  done: number;
  passed: number;
  failed: number;
  updatedAt: string;
}

export const SAFE_APK = /^[A-Za-z0-9._-]{1,120}\.apk$/i;

export type RunRequestStatus = "queued" | "running" | "completed" | "failed";

export interface RunRequest {
  id: string;
  projectId: string;
  suite: string;
  layer: string;
  module?: string;
  grep?: string;
  build?: string; // APK file name chosen in the hub (mobile)
  buildLabel?: string; // version of the APK the runner actually installed
  environment: EnvironmentType;
  status: RunRequestStatus;
  requestedBy: string;
  requestedAt: string;
  startedAt?: string;
  finishedAt?: string;
  githubRunUrl?: string;
  testRunId?: string;
  summary?: { total: number; passed: number; failed: number };
  progress?: RunProgress; // live counts while the run is going
  error?: string;
}

export interface LayerDef {
  id: string;
  label: string;
  description: string;
  environments: EnvironmentType[];
  modules?: { value: string; label: string }[];
  usesBuilds?: boolean; // runs an app build chosen from the runner's APKs
  typicalMinutes: string;
}

export interface SuiteDef {
  id: string;
  label: string;
  workflow: string;
  ref: string;
  layers: LayerDef[];
}

// What each linked test repository can run, and where. Production is never a
// target for the WMA suite: its checks create and change records.
export const SUITES: Record<string, SuiteDef> = {
  "wma-unified": {
    id: "wma-unified",
    label: "Rosabon Unified (WMA automation)",
    workflow: "hub-run.yml",
    ref: "main",
    layers: [
      {
        id: "unit",
        label: "Calculation checks",
        description: "The independent calculator's own checks. No app needed.",
        environments: ["dev", "staging"],
        typicalMinutes: "1",
      },
      {
        id: "api",
        label: "API",
        description: "Read-only checks of every API endpoint.",
        environments: ["dev", "staging"],
        typicalMinutes: "3–5",
      },
      {
        id: "admin",
        label: "Admin Portal",
        description:
          "Admin Portal pages. Checks that create or delete records are left out.",
        environments: ["dev", "staging"],
        typicalMinutes: "5–15",
      },
      {
        id: "mobile",
        label: "Mobile app (Android)",
        description:
          "Runs on the emulator of the runner machine. Dev only, because customer journeys change records.",
        environments: ["dev"],
        typicalMinutes: "15–40",
        usesBuilds: true,
        modules: [
          { value: "auth", label: "Sign-in" },
          { value: "navigation", label: "Navigation" },
          { value: "journeys", label: "Customer journeys" },
          { value: "kyc", label: "KYC" },
          { value: "wallet", label: "Wallet" },
          { value: "grow", label: "Grow" },
          { value: "reap", label: "REAP" },
          { value: "rwin", label: "RWIN" },
          { value: "rtn", label: "RTN" },
          { value: "borrow", label: "Borrow" },
          { value: "nano", label: "Nano loan" },
          { value: "payday", label: "Payday loan" },
          { value: "personal", label: "Personal loan" },
          { value: "publicSector", label: "Public sector loan" },
          { value: "resilience", label: "Resilience" },
        ],
      },
    ],
  },
};

export interface ProjectTarget {
  suite: SuiteDef;
  repo: string;
}

export function getProjectTarget(projectId: string): ProjectTarget | null {
  let map: Record<string, { suite?: string; repo?: string }>;
  try {
    map = JSON.parse(process.env.AUTOMATION_TARGETS || "{}");
  } catch {
    console.error("AUTOMATION_TARGETS is not valid JSON");
    return null;
  }
  const entry = map[projectId];
  const suite = entry?.suite ? SUITES[entry.suite] : undefined;
  if (!suite || !entry?.repo || !/^[\w.-]+\/[\w.-]+$/.test(entry.repo)) {
    return null;
  }
  return { suite, repo: entry.repo };
}

// Test ID or title filter. Same character set the runner accepts.
const SAFE_GREP = /^[A-Za-z0-9 @_\-|.]{1,100}$/;

export interface RunInput {
  layer: string;
  environment: string;
  module?: string;
  grep?: string;
  build?: string;
}

export function validateRunInput(
  suite: SuiteDef,
  body: unknown,
  builds: BuildInfo[] = [],
): { ok: true; value: RunInput & { environment: EnvironmentType } } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "Body must be a JSON object." };
  }
  const b = body as Record<string, unknown>;
  const layer = suite.layers.find((l) => l.id === b.layer);
  if (!layer) return { ok: false, error: "Unknown layer." };
  if (!layer.environments.includes(b.environment as EnvironmentType)) {
    return {
      ok: false,
      error: `${layer.label} can run on ${layer.environments.join(" or ")} only.`,
    };
  }
  let moduleId: string | undefined;
  if (b.module !== undefined && b.module !== "") {
    if (!layer.modules?.some((m) => m.value === b.module)) {
      return { ok: false, error: "Unknown module for this layer." };
    }
    moduleId = b.module as string;
  }
  let grep: string | undefined;
  if (b.grep !== undefined && b.grep !== "") {
    if (typeof b.grep !== "string" || !SAFE_GREP.test(b.grep)) {
      return {
        ok: false,
        error:
          "The test filter may use letters, numbers, spaces and @ _ - | . (up to 100 characters).",
      };
    }
    grep = b.grep.trim();
  }
  let build: string | undefined;
  if (b.build !== undefined && b.build !== "") {
    if (
      !layer.usesBuilds ||
      typeof b.build !== "string" ||
      !SAFE_APK.test(b.build) ||
      !builds.some((x) => x.file === b.build)
    ) {
      return {
        ok: false,
        error: "That build isn't on the runner. Check for builds and choose again.",
      };
    }
    build = b.build;
  }
  return {
    ok: true,
    value: {
      layer: layer.id,
      environment: b.environment as EnvironmentType,
      module: moduleId,
      grep,
      build,
    },
  };
}

export function isActive(r: RunRequest): boolean {
  return r.status === "queued" || r.status === "running";
}

// A run the runner never picked up (machine off) or never finished (killed)
// would otherwise block its layer and environment forever.
const QUEUED_LIMIT_MS = 6 * 60 * 60 * 1000;
const RUNNING_LIMIT_MS = 2 * 60 * 60 * 1000;

export function expireStale(requests: RunRequest[], now = Date.now()): RunRequest[] {
  return requests.map((r) => {
    if (r.status === "queued" && now - Date.parse(r.requestedAt) > QUEUED_LIMIT_MS) {
      return {
        ...r,
        status: "failed",
        finishedAt: new Date(now).toISOString(),
        error: "The runner never picked this run up. Is the runner machine on?",
      };
    }
    if (
      r.status === "running" &&
      now - Date.parse(r.startedAt ?? r.requestedAt) > RUNNING_LIMIT_MS
    ) {
      return {
        ...r,
        status: "failed",
        finishedAt: new Date(now).toISOString(),
        error: "No result after 2 hours. Open the GitHub run for the log.",
      };
    }
    return r;
  });
}

// Start the repository's workflow. GitHub answers 204 with no run id, so the
// runner reports its own run URL in its first status update.
export async function dispatchWorkflow(
  target: ProjectTarget,
  request: RunRequest,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { ok: false, error: "GITHUB_DISPATCH_TOKEN is not set on the server." };

  const res = await fetch(
    `https://api.github.com/repos/${target.repo}/actions/workflows/${target.suite.workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref: target.suite.ref,
        inputs: {
          run_id: request.id,
          project_id: request.projectId,
          environment: request.environment,
          layer: request.layer,
          module: request.module ?? "",
          grep: request.grep ?? "",
          build: request.build ?? "",
        },
      }),
    },
  );
  if (res.status === 204 || res.ok) return { ok: true };
  const text = await res.text().catch(() => "");
  console.error("Workflow dispatch failed", res.status, text.slice(0, 500));
  return { ok: false, error: `GitHub refused to start the run (${res.status}).` };
}
