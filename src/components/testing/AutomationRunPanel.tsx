"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { getAuthHeaders } from "@/lib/auth";
import type { RunRequest, LayerDef, BuildInventory } from "@/lib/automation";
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

export default function AutomationRunPanel({
  projectId,
  onOpenRun,
}: {
  projectId: string;
  onOpenRun: (testRunId: string) => void;
}) {
  const { isExecutive } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["automationRuns", projectId],
    queryFn: () => fetchRuns(projectId),
    // Poll quickly only while something is queued or running.
    refetchInterval: (q) =>
      q.state.data?.requests.some(
        (r) => r.status === "queued" || r.status === "running",
      )
        ? 10_000
        : 60_000,
  });

  const layers = useMemo(() => data?.suite?.layers ?? [], [data]);
  const [layerId, setLayerId] = useState("");
  const [envChoice, setEnvironment] = useState<EnvironmentType>("dev");
  const [moduleChoice, setModule] = useState("");
  const [grep, setGrep] = useState("");
  const [buildChoice, setBuild] = useState("");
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
    layer?.usesBuilds && builds.some((b) => b.file === buildChoice) ? buildChoice : "";
  const defaultBuild = builds.find((b) => b.isDefault);

  // When a run finishes, refresh the Test Runs list so its results appear.
  const finished = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const done = new Set(
      data.requests.filter((r) => r.status === "completed").map((r) => r.id),
    );
    if (finished.current && [...done].some((id) => !finished.current!.has(id))) {
      queryClient.invalidateQueries({ queryKey: ["testRuns", projectId] });
    }
    finished.current = done;
  }, [data, projectId, queryClient]);

  if (isLoading || !data?.configured || !layer) return null;

  const runs = data.requests.filter((r) => r.layer !== BUILDS_LAYER);
  const lastBuildsCheck = data.requests.find((r) => r.layer === BUILDS_LAYER);
  const checkingBuilds =
    lastBuildsCheck?.status === "queued" || lastBuildsCheck?.status === "running";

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
      if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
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
                      title={allowed ? undefined : `${layer.label} doesn't run on ${ENV_LABEL[env]}`}
                      onClick={() => setEnvironment(env)}
                      className={cn(
                        "data flex-1 rounded px-2 py-1.5 text-xs transition-colors",
                        environment === env
                          ? "bg-gray-900 text-white"
                          : "text-gray-600 hover:bg-gray-100",
                        !allowed && "cursor-not-allowed text-gray-300 hover:bg-transparent",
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
                        {b.file} · {b.label} · {formatWhen(b.modified)} · {b.sizeMb} MB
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
                  <RefreshCw className={cn("h-4 w-4", checkingBuilds && "animate-spin")} />
                  {checkingBuilds ? "Checking…" : "Check for builds"}
                </Button>
                <p className="text-xs text-gray-500 md:col-span-2">
                  {data.builds
                    ? <>Builds in <code className="data">apps\</code> on the runner, newest first. Last checked <span className="data">{formatWhen(data.builds.updatedAt)}</span>.</>
                    : <>Save a new APK in <code className="data">apps\</code> on the runner machine, then check for builds.</>}
                  {lastBuildsCheck?.status === "failed" && lastBuildsCheck.error && ` Last check failed: ${lastBuildsCheck.error}`}
                  {" "}Use a dev build: the mobile tests sign in with dev accounts.
                </p>
              </div>
            )}

            <p className="text-xs text-gray-500 md:col-span-4">
              {layer.description} Usually takes about {layer.typicalMinutes} min.
              {activeClash && " A run for this choice is already in progress."}
            </p>
            {error && (
              <p className="text-sm text-red-600 md:col-span-4">{error}</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500">
            Only executives can start runs. Each run&apos;s results appear here and in
            the list below when it finishes.
          </p>
        )}

        {runs.length > 0 && (
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {runs.slice(0, 8).map((r) => {
              const waiting =
                r.status === "queued" &&
                Date.now() - Date.parse(r.requestedAt) > 2 * 60 * 1000;
              return (
                <li
                  key={r.id}
                  className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <StatusBadge r={r} />
                      <span className="font-medium text-gray-900">
                        {layerLabel(r.layer)}
                        {r.module && ` · ${moduleLabel(r)}`}
                      </span>
                      <span className="data rounded bg-gray-100 px-1.5 text-xs text-gray-600">{r.environment}</span>
                      {(r.buildLabel || r.build) && (
                        <span
                          className="data rounded bg-gray-100 px-1.5 text-xs text-gray-600"
                          title={r.build}
                        >
                          build {r.buildLabel ?? r.build}
                        </span>
                      )}
                      {r.grep && (
                        <code className="data rounded bg-gray-100 px-1.5 text-xs">{r.grep}</code>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      {r.requestedBy} · <span className="data">{formatWhen(r.requestedAt)}</span>
                      {waiting &&
                        " · Still waiting for the runner. Check that the runner machine is on."}
                      {r.status === "failed" && r.error && ` · ${r.error}`}
                    </p>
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
                    {r.githubRunUrl && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={r.githubRunUrl} target="_blank" rel="noopener noreferrer">
                          Log <ExternalLink className="ml-1 h-3 w-3" />
                        </a>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
