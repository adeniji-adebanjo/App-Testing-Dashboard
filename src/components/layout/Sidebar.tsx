"use client";

import Link from "next/link";
import { usePathname, useParams, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Home,
  ClipboardList,
  Activity,
  Bug,
  BarChart3,
  FileText,
  FlaskConical,
  ListChecks,
  Rocket,
  X,
  LayoutGrid,
  Settings,
  Shield,
  LogOut,
  LogIn,
  type LucideIcon,
} from "lucide-react";
import ProjectSwitcher from "@/components/project/ProjectSwitcher";
import { useAuth } from "@/context/AuthContext";
import { useRole } from "@/context/RoleContext";
import { ALL_ROLES, ROLE_META, Role } from "@/types/role";
import { useCloudSyncStatus } from "@/hooks/useCloudSyncStatus";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { projectId } = useParams();
  const { user, isAuthenticated, signOut } = useAuth();
  const { role, setRole } = useRole();
  const router = useRouter();

  const getNavGroups = (): NavGroup[] => {
    if (!projectId) {
      const items: NavItem[] = [
        { name: "All projects", href: "/dashboard", icon: LayoutGrid },
      ];
      if (isAuthenticated) {
        items.push({ name: "Executive overview", href: "/executive", icon: Shield });
      }
      return [{ label: "Hub", items }];
    }

    const base = `/projects/${projectId}`;
    // Grouped by stage of the QA cycle: what to test, testing it, deciding to ship.
    return [
      { label: "Project", items: [{ name: "Overview", href: base, icon: Home }] },
      {
        label: "Plan",
        items: [
          { name: "Requirements", href: `${base}/requirements`, icon: ListChecks },
          { name: "Functional tests", href: `${base}/functional-testing`, icon: ClipboardList },
          { name: "Non-functional tests", href: `${base}/non-functional-testing`, icon: Activity },
        ],
      },
      {
        label: "Execute",
        items: [
          { name: "Test runs", href: `${base}/test-runs`, icon: FlaskConical },
          { name: "Defects", href: `${base}/defects`, icon: Bug },
        ],
      },
      {
        label: "Decide",
        items: [
          { name: "Metrics", href: `${base}/metrics`, icon: BarChart3 },
          { name: "Release readiness", href: `${base}/releases`, icon: Rocket },
          { name: "Reports", href: `${base}/reports`, icon: FileText },
        ],
      },
      { label: "", items: [{ name: "Settings", href: `${base}/settings`, icon: Settings }] },
    ];
  };

  const groups = getNavGroups();

  const handleSignOut = async () => {
    await signOut();
    router.push("/");
  };

  const { getStatusText, getStatusColor, getDotColor } = useCloudSyncStatus();

  return (
    <div className="flex h-screen w-64 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center justify-between px-5">
        <Link
          href="/"
          className="flex items-baseline gap-2 rounded-sm text-white"
        >
          <span className="text-lg font-bold tracking-tight">QA Hub</span>
          <span className="data text-[10px] text-gray-400">dev · staging · prod</span>
        </Link>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-md p-1 text-gray-400 hover:bg-sidebar-accent lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="px-4 pb-4">
        <ProjectSwitcher />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
        {groups.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && "mt-5")}>
            {group.label && (
              <p className="eyebrow px-3 pb-1.5 text-gray-500!">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                        isActive
                          ? "bg-sidebar-accent font-medium text-white before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-blue-500"
                          : "text-gray-400 hover:bg-sidebar-accent/60 hover:text-white",
                      )}
                    >
                      <item.icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "text-blue-200" : "text-gray-500",
                        )}
                      />
                      <span className="truncate">{item.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-4">
        {isAuthenticated ? (
          <>
            <div className="flex items-center gap-3">
              <div className="data flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar-accent text-[11px] font-medium text-white">
                {user?.email?.slice(0, 2).toUpperCase() || "QA"}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-xs font-medium text-white">
                  {user?.email || "Signed in"}
                </span>
                <span className="truncate text-[11px] text-gray-400">
                  {ROLE_META[role].label}
                </span>
              </div>
              <button
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-sidebar-accent hover:text-white"
              >
                <LogOut size={15} />
              </button>
            </div>
            {/* Governance role (§8) */}
            <label className="mt-3 block">
              <span className="eyebrow text-gray-500!">Acting as</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="mt-1 w-full rounded-md border border-gray-700 bg-sidebar-accent px-2 py-1.5 text-xs text-gray-100"
                title={ROLE_META[role].description}
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_META[r].label}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <Link
            href="/login"
            className="flex items-center justify-center gap-2 rounded-md bg-primary py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <LogIn size={16} />
            Sign in
          </Link>
        )}
        <div className="data mt-4 flex items-center justify-between text-[10px] text-gray-500">
          <span>v2.0.0</span>
          <span className={cn("flex items-center gap-1.5", getStatusColor())}>
            <span className={cn("h-1.5 w-1.5 rounded-full", getDotColor())} />
            {getStatusText()}
          </span>
        </div>
      </div>
    </div>
  );
}
