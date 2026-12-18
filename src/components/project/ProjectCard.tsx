"use client";

import { ProjectWithStats } from "@/types/project";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  Monitor,
  Smartphone,
  CreditCard,
  Wallet,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import ShareLinkDialog from "@/components/project/ShareLinkDialog";

const iconMap = {
  "credit-card": CreditCard,
  wallet: Wallet,
  monitor: Monitor,
  smartphone: Smartphone,
  settings: Settings,
};

interface ProjectCardProps {
  project: ProjectWithStats;
}

export default function ProjectCard({ project }: ProjectCardProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const Icon = iconMap[project.icon as keyof typeof iconMap] || Monitor;

  const statusColors = {
    active: "bg-pass/10 text-pass border-pass/20",
    completed: "bg-blue-50 text-blue-700 border-blue-200",
    "on-hold": "bg-pending/10 text-pending border-pending/20",
    archived: "bg-gray-100 text-gray-500 border-gray-200",
  };

  const phaseLabels = {
    planning: "Planning",
    development: "Development",
    testing: "Testing",
    uat: "UAT",
    completed: "Completed",
  };

  return (
    <>
      <Link href={`/projects/${project.id}`} className="block group">
        <Card className="flex h-full flex-col overflow-hidden border-gray-200 shadow-none transition-colors duration-200 group-hover:border-gray-400 group-focus-visible:border-primary">
          <div
            className="h-1 w-full"
            style={{ backgroundColor: project.color }}
          />
          <CardHeader className="pb-4">
            <div className="flex justify-between items-start mb-2">
              <div className="flex gap-2">
                <div
                  className="p-2 rounded-lg"
                  style={{
                    backgroundColor: `${project.color}15`,
                    color: project.color,
                  }}
                >
                  <Icon size={20} />
                </div>
                <Badge
                  variant="outline"
                  className="flex h-5 items-center gap-1 self-center border-none bg-gray-100 px-1.5 py-0 text-[10px] font-medium text-gray-600"
                >
                  {project.projectType === "mobile" ? (
                    <Smartphone size={10} strokeWidth={3} />
                  ) : (
                    <Monitor size={10} strokeWidth={3} />
                  )}
                  {project.projectType === "mobile" ? "Mobile" : "Web"}
                </Badge>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "px-2 py-0 text-[11px] font-medium capitalize",
                  statusColors[project.status],
                )}
              >
                {project.status}
              </Badge>
            </div>
            <CardTitle className="flex items-center justify-between gap-2 text-xl font-bold transition-colors group-hover:text-primary">
              <span className="min-w-0 flex-1 truncate">{project.name}</span>
              <ArrowRight className="h-4 w-4 shrink-0 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </CardTitle>
            <CardDescription
              className="line-clamp-2 h-10 leading-5 break-words"
              title={project.description}
            >
              {project.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Progress Section */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-gray-500">Pass rate</span>
                <span className="data text-gray-900">{project.stats.passRate}%</span>
              </div>
              <Progress
                value={project.stats.passRate}
                className="h-1.5"
                style={
                  {
                    "--progress-foreground": project.color,
                  } as React.CSSProperties
                }
              />
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2 rounded-md bg-gray-50 px-3 py-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-pass" />
                <div className="flex flex-col">
                  <span className="text-xs text-gray-500 leading-none">
                    Passed
                  </span>
                  <span className="data text-sm font-medium">
                    {project.stats.passed}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-md bg-gray-50 px-3 py-2">
                <AlertCircle className="h-3.5 w-3.5 text-fail" />
                <div className="flex flex-col">
                  <span className="text-xs text-gray-500 leading-none">
                    Failed
                  </span>
                  <span className="data text-sm font-medium">
                    {project.stats.failed}
                  </span>
                </div>
              </div>
            </div>

            {/* Tech Stack Previews */}
            <div className="flex flex-wrap gap-1 mt-2">
              {project.techStack.slice(0, 3).map((tech) => (
                <Badge
                  key={tech}
                  variant="secondary"
                  className="text-[10px] font-normal py-0 px-1.5 bg-gray-100 text-gray-600 border-none"
                >
                  {tech}
                </Badge>
              ))}
              {project.techStack.length > 3 && (
                <span className="text-[10px] text-gray-400">
                  +{project.techStack.length - 3}
                </span>
              )}
            </div>
          </CardContent>
          <CardFooter className="mt-auto flex flex-col gap-2 border-t border-gray-100 pb-4 pt-4">
            <div className="flex w-full items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <Clock size={12} />
                <span>Phase: {phaseLabels[project.phase]}</span>
              </div>
              <span className="data">{project.shortCode}</span>
            </div>
            <div className="data w-full text-[10px] text-gray-400">
              Updated {new Date(
                project.updatedAt,
              ).toLocaleDateString()} at{" "}
              {new Date(project.updatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setShareOpen(true);
              }}
              className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900"
            >
              <ArrowRight size={12} className="-rotate-45" />
              Share private link
            </button>
          </CardFooter>
        </Card>
      </Link>

      <ShareLinkDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        projectId={project.id}
        projectName={project.name}
        shortCode={project.shortCode}
        color={project.color}
      />
    </>
  );
}
