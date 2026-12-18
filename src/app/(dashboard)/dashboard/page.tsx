"use client";

import { useProject } from "@/context/ProjectContext";
import ProjectCard from "@/components/project/ProjectCard";
import ProjectListItem from "@/components/project/ProjectListItem";
import { Button } from "@/components/ui/button";
import { Plus, Search, LayoutGrid, List } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectWithStats } from "@/types/project";
import Link from "next/link";
import { cn } from "@/lib/utils";

export default function ProjectHubPage() {
  const { projects, isLoading, getProjectWithStats } = useProject();
  const [searchQuery, setSearchQuery] = useState("");
  const [projectWithStats, setProjectWithStats] = useState<ProjectWithStats[]>(
    [],
  );
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Load stats for all projects
  useMemo(() => {
    const loadAllStats = async () => {
      setIsStatsLoading(true);
      try {
        const results = await Promise.all(
          projects.map((p) => getProjectWithStats(p.id)),
        );
        setProjectWithStats(
          results.filter((r): r is ProjectWithStats => r !== null),
        );
      } catch (err) {
        console.error("Error loading project stats:", err);
      } finally {
        setIsStatsLoading(false);
      }
    };

    if (projects.length > 0) {
      loadAllStats();
    } else if (!isLoading) {
      setIsStatsLoading(false);
    }
  }, [projects, getProjectWithStats, isLoading]);

  const filteredProjects = projectWithStats.filter(
    (project) =>
      project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      project.shortCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      project.description.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Section */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">QA Hub</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            All projects
          </h1>
          <p className="mt-2 max-w-2xl text-gray-500">
            Test progress, open defects and automated runs for every project.
            Open one to see its environments and start a run.
          </p>
        </div>
        <Button asChild className="w-full gap-2 md:w-auto">
          <Link href="/new-project">
            <Plus size={16} />
            New project
          </Link>
        </Button>
      </div>

      {/* Filters & Actions */}
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
          <Input
            placeholder="Search by name, code or description"
            aria-label="Search projects"
            className="bg-card pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex rounded-md border bg-card p-0.5" role="group" aria-label="Layout">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={cn(
                "h-7 w-7 p-0 transition-all",
                viewMode === "grid"
                  ? "bg-gray-100 text-gray-900"
                  : "text-gray-400 hover:text-gray-600",
              )}
            >
              <LayoutGrid size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={cn(
                "h-7 w-7 p-0 transition-all",
                viewMode === "list"
                  ? "bg-gray-100 text-gray-900"
                  : "text-gray-400 hover:text-gray-600",
              )}
            >
              <List size={14} />
            </Button>
          </div>
        </div>
      </div>

      {/* Projects Container */}
      <div
        className={cn(
          viewMode === "grid"
            ? "grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            : "flex flex-col gap-4",
        )}
      >
        {isLoading || isStatsLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "rounded-xl overflow-hidden border border-gray-100 bg-white p-6 space-y-4",
                viewMode === "grid"
                  ? "h-[380px]"
                  : "h-[100px] flex items-center justify-between gap-6 space-y-0 py-0",
              )}
            >
              <div className="flex items-center gap-4 flex-1">
                <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                </div>
              </div>
              {viewMode === "grid" && (
                <div className="space-y-2 pt-4">
                  <Skeleton className="h-1.5 w-full" />
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                </div>
              )}
              <div className={viewMode === "grid" ? "pt-6" : "shrink-0"}>
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
          ))
        ) : filteredProjects.length > 0 ? (
          filteredProjects.map((project) =>
            viewMode === "grid" ? (
              <ProjectCard key={project.id} project={project} />
            ) : (
              <ProjectListItem key={project.id} project={project} />
            ),
          )
        ) : (
          <div className="col-span-full rounded-lg border border-dashed border-gray-300 py-16 text-center">
            {searchQuery ? (
              <>
                <h3 className="text-lg font-semibold text-gray-900">
                  No project matches “{searchQuery}”
                </h3>
                <p className="mx-auto mt-1 max-w-xs text-gray-500">
                  Search looks at project names, codes and descriptions.
                </p>
                <Button
                  variant="outline"
                  className="mt-6"
                  onClick={() => setSearchQuery("")}
                >
                  Clear search
                </Button>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold text-gray-900">
                  No projects yet
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-gray-500">
                  Create a project for each product you test, then link its
                  automation to run tests from here.
                </p>
                <Button asChild className="mt-6 gap-2">
                  <Link href="/new-project">
                    <Plus size={16} />
                    New project
                  </Link>
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
