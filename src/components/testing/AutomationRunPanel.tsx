"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { getAuthHeaders } from "@/lib/auth";
import { useAutomationRealtime } from "@/hooks/useAutomationRealtime";
import type {
  RunRequest,
  LayerDef,
  BuildInventory,
  LiveResult,
  RunProgress,
} from "@/lib/automation";
import type { EnvironmentType } from "@/types/test-case";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  Play,
  Loader2,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  Server,
  RefreshCw,
  ChevronDown,
} from "lucide-react";

interface RunsResponse {
  configured: boolean;
  suite?: { id: string; label: string; layers: LayerDef[] };
  requests: RunRequest[];
  builds?: BuildInventory | null;
}

// Requests with this layer list the runner's APKs; they aren't test runs.
const BUILDS_LAYER = "builds";

const ENV_LABEL: Record<EnvironmentType, string> = {
  dev: "Development",
  staging: "Staging",
  production: "Production",
};

const ALL_ENVS: EnvironmentType[] = ["dev", "staging", "production"];

const selectClass =
  "h-9 w-full rounded-md border border-gray-200 bg-white px-3 text-sm ";

// "14:05" today, "17 Dec 14:05" otherwise: for runs, the time matters more than the date.
function formatWhen(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString()
    ? `Today ${time}`
    : `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
}

async function fetchRuns(projectId: string): Promise<RunsResponse> {
  const res = await fetch(`/api/projects/${projectId}/automation/runs`, {
    headers: await getAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load runs (${res.status})`);
  return res.json();
}

function StatusBadge({ r }: { r: RunRequest }) {
  if (r.status === "queued")
    return (
      <Badge className="gap-1 bg-gray-100 text-gray-700">
        <Clock className="h-3 w-3" /> Queued
      </Badge>
    );
  if (r.status === "running")
    return (
      <Badge className="gap-1 bg-blue-50 text-blue-700">
        <Loader2 className="h-3 w-3 animate-spin" /> Running
      </Badge>
    );
  if (r.status === "completed") {
    const failed = r.summary?.failed ?? 0;
    return (
      <Badge
        className={cn(
          "gap-1",
          failed ? "bg-pending/10 text-pending" : "bg-pass/10 text-pass",
        )}
      >
        <CheckCircle2 className="h-3 w-3" />
        {r.summary
          ? `${r.summary.passed}/${r.summary.total} passed`
          : "Completed"}
      </Badge>
    );
  }
  return (
    <Badge className="gap-1 bg-fail/10 text-fail">
      <XCircle className="h-3 w-3" /> Failed to run
    </Badge>
  );
}

// Passed / failed / other as one bar, against the expected total when it's known.
function ProgressBar({ p }: { p: RunProgress }) {
  const of = Math.max(p.total ?? p.done, p.done, 1);
  const pct = (n: number) => `${(n / of) * 100}%`;
  const other = p.done - p.passed - p.failed;
  return (
    <div className="flex items-center gap-2">
      <div
        className="flex h-1.5 w-40 overflow-hidden rounded-full bg-gray-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={of}
        aria-valuenow={p.done}
        aria-label="Tests finished"
      >
        <div
          className="bg-pass transition-[width] duration-500"
          style={{ width: pct(p.passed) }}
        />
        <div
          className="bg-fail transition-[width] duration-500"
          style={{ width: pct(p.failed) }}
        />
        <div
          className="bg-gray-300 transition-[width] duration-500"
          style={{ width: pct(other) }}
        />
      </div>
      <span className="data text-xs text-gray-600">
        {p.total ? `${p.done}/${p.total}` : `${p.done} done`}
        {p.failed > 0 && (
          <span className="text-fail"> · {p.failed} failed</span>
        )}
      </span>
    </div>
  );
}

const LIVE_STATUS: Record<
  LiveResult["status"],
  { label: string; className: string }
> = {
  pass: { label: "Passed", className: "text-pass" },
  fail: { label: "Failed", className: "text-fail" },
  pending: { label: "Skipped", className: "text-gray-500" },
  blocked: { label: "Blocked", className: "text-pending" },
};

// The tests a run has finished so far, newest first. Refreshes while the run is going.
function LiveResults({
  projectId,
  requestId,
  live,
  pushed,
}: {
  projectId: string;
  requestId: string;
  live: boolean;
  pushed: boolean;
}) {
  const [onlyFailed, setOnlyFailed] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["automationProgress", projectId, requestId],
    queryFn: async (): Promise<{ results: LiveResult[] }> => {
      const res = await fetch(
        `/api/projects/${projectId}/automation/runs/${requestId}/progress`,
        { headers: await getAuthHeaders() },
      );
      if (!res.ok) throw new Error(`Failed to load progress (${res.status})`);
      return res.json();
    },
    // Pushed results arrive by themselves; polling is only the fallback.
    refetchInterval: live ? (pushed ? 30_000 : 5_000) : false,
  });
  const results = (data?.results ?? []).filter(
    (r) => !onlyFailed || r.status === "fail",
  );

  if (isLoading)
    return <p className="py-2 text-xs text-gray-500">Loading tests…</p>;
  return (
    <div className="mt-2 rounded-md border border-gray-200">
      <div className="flex items-center justify-between border-b border-gray-100 px-3 py-1.5">
        <span className="eyebrow">
          {live ? "Finished so far" : "Tests that ran"}
        </span>
        <label className="flex items-center gap-1.5 text-xs text-gray-600">
          <input
            type="checkbox"
            checked={onlyFailed}
            onChange={(e) => setOnlyFailed(e.target.checked)}
          />
          Failed only
        </label>
      </div>
      {results.length === 0 ? (
        <p className="px-3 py-3 text-xs text-gray-500">
          {onlyFailed ? "No failures so far." : "No test has finished yet."}
        </p>
      ) : (
        <ul
          className="max-h-72 divide-y divide-gray-100 overflow-y-auto"
          aria-live="polite"
        >
          {results.map((t) => (
            <li
              key={t.testCaseId}
              className="grid grid-cols-[4.5rem_1fr] gap-x-3 px-3 py-1.5 text-xs"
            >
              <span
                className={cn("font-medium", LIVE_STATUS[t.status].className)}
              >
                {LIVE_STATUS[t.status].label}
              </span>
              <div className="min-w-0">
                <p className="truncate text-gray-900" title={t.scenario}>
                  {t.scenario}
                </p>
                <p className="truncate text-gray-500">
                  <span className="data">{t.testCaseId}</span> · {t.module}
                </p>
                {t.notes && <p className="mt-0.5 text-fail">{t.notes}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AutomationRunPanel({
  projectId,
  onOpenRun,
}: {
  projectId: string;
  onOpenRun: (testRunId: string) => void;
}) {
  const { isExecutive } = useAuth();
  const queryClient = useQueryClient();

  // Whether Realtime pushes are arriving; read by the polling interval below.
  const pushedRef = useRef(false);
  const { data, isLoading } = useQuery({
    queryKey: ["automationRuns", projectId],
    queryFn: () => fetchRuns(projectId),
    // With Realtime connected, updates are pushed and polling is a slow safety net.
    // Without it, poll quickly while something is queued or running (the runner reports every 5 s).
    refetchInterval: (q) => {
      const active = q.state.data?.requests.some(
        (r) => r.status === "queued" || r.status === "running",
      );
      if (pushedRef.current) return active ? 30_000 : 300_000;
      return active ? 5_000 : 60_000;
    },
  });
  const pushed = useAutomationRealtime(projectId, !!data?.configured);
  useEffect(() => {
    pushedRef.current = pushed;
  }, [pushed]);

  const layers = useMemo(() => data?.suite?.layers ?? [], [data]);
  const [layerId, setLayerId] = useState("");
  const [envChoice, setEnvironment] = useState<EnvironmentType>("dev");
  const [moduleChoice, setModule] = useState("");
  const [grep, setGrep] = useState("");
  const [buildChoice, setBuild] = useState("");
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const layer = layers.find((l) => l.id === layerId) ?? layers[0];
  // Fall back to what the chosen layer allows instead of syncing state in an effect.
  const environment: EnvironmentType =
    layer && !layer.environments.includes(envChoice)
      ? layer.environments[0]
      : envChoice;
  const moduleValue = layer?.modules ? moduleChoice : "";
  const builds = data?.builds?.builds ?? [];
  // A build that has since left the runner's list falls back to the default.
  const buildValue =
    layer?.usesBuilds && builds.some((b) => b.file === buildChoice)
      ? buildChoice
      : "";
  const defaultBuild = builds.find((b) => b.isDefault);

  // When a run finishes, refresh the Test Runs list so its results appear.
  const finished = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const done = new Set(
      data.requests.filter((r) => r.status === "completed").map((r) => r.id),
    );
    if (
      finished.current &&
      [...done].some((id) => !finished.current!.has(id))
    ) {
      queryClient.invalidateQueries({ queryKey: ["testRuns", projectId] });
    }
    finished.current = done;
  }, [data, projectId, queryClient]);

  if (isLoading || !data?.configured || !layer) return null;

  const runs = data.requests.filter((r) => r.layer !== BUILDS_LAYER);
  const lastBuildsCheck = data.requests.find((r) => r.layer === BUILDS_LAYER);
  const checkingBuilds =
    lastBuildsCheck?.status === "queued" ||
    lastBuildsCheck?.status === "running";

  const activeClash = data.requests.some(
    (r) =>
      (r.status === "queued" || r.status === "running") &&
      r.layer === layer.id &&
      r.environment === environment,
  );

  async function post(payload: Record<string, unknown>): Promise<boolean> {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/automation/runs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(body.error || `Request failed (${res.status})`);
      await queryClient.invalidateQueries({
        queryKey: ["automationRuns", projectId],
      });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the run.");
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function startRun() {
    const ok = await post({
      layer: layer.id,
      environment,
      module: moduleValue || undefined,
      grep: grep.trim() || undefined,
      build: buildValue || undefined,
    });
    if (ok) setGrep("");
  }

  const checkBuilds = () => post({ layer: BUILDS_LAYER });

  const layerLabel = (id: string) =>
    layers.find((l) => l.id === id)?.label ?? id;
  const moduleLabel = (r: RunRequest) =>
    layers
      .find((l) => l.id === r.layer)
      ?.modules?.find((m) => m.value === r.module)?.label ?? r.module;

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Server className="h-3 w-3" />
          {data.suite?.label}
          {pushed && (
            <span className="ml-auto flex items-center gap-1 normal-case tracking-normal text-pass">
              <span className="h-1.5 w-1.5 rounded-full bg-pass" aria-hidden />
              Live
            </span>
          )}
        </p>
        <CardTitle className="text-lg font-bold">Run automated tests</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {isExecutive ? (
          <div className="grid gap-4 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="run-layer">What to test</Label>
              <select
                id="run-layer"
                className={selectClass}
                value={layer.id}
                onChange={(e) => setLayerId(e.target.value)}
              >
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Environment</Label>
              <div className="flex rounded-md border border-gray-200 p-0.5">
                {ALL_ENVS.map((env) => {
                  const allowed = layer.environments.includes(env);
                  return (
                    <button
                      key={env}
                      type="button"
                      disabled={!allowed}
                      title={
                        allowed
                          ? undefined
                          : `${layer.label} doesn't run on ${ENV_LABEL[env]}`
                      }
                      onClick={() => setEnvironment(env)}
                      className={cn(
                        "data flex-1 rounded px-2 py-1.5 text-xs transition-colors",
                        environment === env
                          ? "bg-gray-900 text-white"
                          : "text-gray-600 hover:bg-gray-100",
                        !allowed &&
                          "cursor-not-allowed text-gray-300 hover:bg-transparent",
                      )}
                    >
                      {ENV_LABEL[env]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              {layer.modules ? (
                <>
                  <Label htmlFor="run-module">Module</Label>
                  <select
                    id="run-module"
                    className={selectClass}
                    value={moduleValue}
                    onChange={(e) => setModule(e.target.value)}
                  >
                    <option value="">Sign-in (default)</option>
                    {layer.modules
                      .filter((m) => m.value !== "auth")
                      .map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                  </select>
                </>
              ) : (
                <>
                  <Label htmlFor="run-grep">Test ID or title (optional)</Label>
                  <input
                    id="run-grep"
                    className={selectClass}
                    placeholder="e.g. @RTN-012 or withdrawal"
                    value={grep}
                    maxLength={100}
                    onChange={(e) => setGrep(e.target.value)}
                  />
                </>
              )}
            </div>

            <Button
              onClick={startRun}
              disabled={submitting || activeClash}
              className="gap-2"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Run
            </Button>

            {layer.usesBuilds && (
              <div className="grid gap-2 md:col-span-4 md:grid-cols-[1fr_auto] md:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="run-build">App build</Label>
                  <select
                    id="run-build"
                    className={cn(selectClass, "data text-xs")}
                    value={buildValue}
                    onChange={(e) => setBuild(e.target.value)}
                  >
                    <option value="">
                      {defaultBuild
                        ? `Default from .env: ${defaultBuild.file} · ${defaultBuild.label}`
                        : "Default: the APK ANDROID_APP_PATH names in .env"}
                    </option>
                    {builds.map((b) => (
                      <option key={b.file} value={b.file}>
                        {b.file} · {b.label} · {formatWhen(b.modified)} ·{" "}
                        {b.sizeMb} MB
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={checkBuilds}
                  disabled={submitting || checkingBuilds}
                  className="gap-2"
                >
                  <RefreshCw
                    className={cn("h-4 w-4", checkingBuilds && "animate-spin")}
                  />
                  {checkingBuilds ? "Checking…" : "Check for builds"}
                </Button>
                <p className="text-xs text-gray-500 md:col-span-2">
                  {data.builds ? (
                    <>
                      Builds in <code className="data">apps\</code> on the
                      runner, newest first. Last checked{" "}
                      <span className="data">
                        {formatWhen(data.builds.updatedAt)}
                      </span>
                      .
                    </>
                  ) : (
                    <>
                      Save a new APK in <code className="data">apps\</code> on
                      the runner machine, then check for builds.
                    </>
                  )}
                  {lastBuildsCheck?.status === "failed" &&
                    lastBuildsCheck.error &&
                    ` Last check failed: ${lastBuildsCheck.error}`}{" "}
                  Use a dev build: the mobile tests sign in with dev accounts.
                </p>
              </div>
            )}

            <p className="text-xs text-gray-500 md:col-span-4">
              {layer.description} Usually takes about {layer.typicalMinutes}{" "}
              min.
              {activeClash && " A run for this choice is already in progress."}
            </p>
            {error && (
              <p className="text-sm text-red-600 md:col-span-4">{error}</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500">
            Only executives can start runs. Each run&apos;s results appear here
            and in the list below when it finishes.
          </p>
        )}

        {runs.length > 0 && (
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {runs.slice(0, 8).map((r) => {
              const waiting =
                r.status === "queued" &&
                Date.now() - Date.parse(r.requestedAt) > 2 * 60 * 1000;
              return (
                <li key={r.id} className="py-2.5">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <StatusBadge r={r} />
                        <span className="font-medium text-gray-900">
                          {layerLabel(r.layer)}
                          {r.module && ` · ${moduleLabel(r)}`}
                        </span>
                        <span className="data rounded bg-gray-100 px-1.5 text-xs text-gray-600">
                          {r.environment}
                        </span>
                        {(r.buildLabel || r.build) && (
                          <span
                            className="data rounded bg-gray-100 px-1.5 text-xs text-gray-600"
                            title={r.build}
                          >
                            build {r.buildLabel ?? r.build}
                          </span>
                        )}
                        {r.grep && (
                          <code className="data rounded bg-gray-100 px-1.5 text-xs">
                            {r.grep}
                          </code>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">
                        {r.requestedBy} ·{" "}
                        <span className="data">
                          {formatWhen(r.requestedAt)}
                        </span>
                        {waiting &&
                          " · Still waiting for the runner. Check that the runner machine is on."}
                        {r.status === "failed" && r.error && ` · ${r.error}`}
                      </p>
                      {r.status === "running" && r.progress && (
                        <div className="mt-1.5">
                          <ProgressBar p={r.progress} />
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {r.testRunId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenRun(r.testRunId!)}
                        >
                          View results
                        </Button>
                      )}
                      {(r.status === "running" ||
                        (r.status === "failed" && r.progress)) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-expanded={openRun === r.id}
                          onClick={() =>
                            setOpenRun(openRun === r.id ? null : r.id)
                          }
                        >
                          {openRun === r.id ? "Hide tests" : "Show tests"}
                          <ChevronDown
                            className={cn(
                              "ml-1 h-3 w-3 transition-transform",
                              openRun === r.id && "rotate-180",
                            )}
                          />
                        </Button>
                      )}
                      {r.githubRunUrl && (
                        <Button size="sm" variant="ghost" asChild>
                          <a
                            href={r.githubRunUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Log <ExternalLink className="ml-1 h-3 w-3" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                  {openRun === r.id && (
                    <LiveResults
                      projectId={projectId}
                      requestId={r.id}
                      live={r.status === "running"}
                      pushed={pushed}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
