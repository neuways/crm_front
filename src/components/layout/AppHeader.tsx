import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Menu, Search, Calendar as CalendarIcon, X } from "lucide-react";
import { UserProfile } from "../../types/auth.types.js";
import { GlobalSearchBar } from "./GlobalSearchBar.js";
import { NotificationBellDropdown } from "./NotificationBellDropdown.js";

export interface AppHeaderProps {
  currentUser: UserProfile;
  onOpenMobileMenu: () => void;
  onShowPlaceholderNotice?: (featureName: string) => void;
}

const ROLE_ROOT_PREFIXES = new Set(["manager", "team-leader", "sales", "admin", "marketing-manager"]);

const EXPLICIT_SUBPATH_BREADCRUMBS: Record<string, readonly string[]> = {
  dashboard: ["Dashboard"],
  "dashboard/breakdown": ["Dashboard", "Employee Breakdown"],
  "dashboard/leads": ["Dashboard", "Filtered Leads"],
  overview: ["Dashboard"],
  leads: ["Leads"],
  activities: ["Activities"],
  "team-performance": ["Team Performance"],
  "my-performance": ["My Performance"],
  "daily-work-report": ["Daily Work Report"],
  calendar: ["Calendar"],
  "assign-leads": ["Assign Leads"],
  "team-performance/stage": ["Team Performance", "Stage Details"],
  "unassigned-leads": ["Unassigned Leads"],
  "new-lead": ["Add New Lead"],
  "bulk-upload": ["Bulk Upload"],
  "follow-ups/pending": ["Pending Follow-ups"],
  "follow-ups/future": ["Future Follow-ups"],
  "completed-deals": ["Completed Deals"],
  "rejected-deals": ["Rejected Deals"],
  "duplicate-data": ["Duplicate Data"],
  duplicates: ["Duplicate Data"],
  notifications: ["Notifications"],
  reminders: ["Personal Reminders"],
  employees: ["Employee Management"],
  "employees/new": ["Employee Management", "Add Employee"],
};

function decodeSegmentSafely(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function formatSegmentLabel(segment: string): string {
  const cleaned = decodeSegmentSafely(segment)
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Dashboard";
  return cleaned.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function resolveHeaderBreadcrumb(pathname: string): string[] {
  const pathOnly = (pathname || "/").split(/[?#]/)[0];
  const rawSegments = pathOnly
    .split("/")
    .map((s) => decodeSegmentSafely(s).trim())
    .filter(Boolean);

  if (rawSegments.length === 0) {
    return ["Sales", "Dashboard"];
  }

  const firstLower = rawSegments[0].toLowerCase();
  const rootLabel =
    firstLower === "admin"
      ? "Admin"
      : firstLower === "marketing-manager"
      ? "Marketing Manager"
      : "Sales";
  const subSegments = ROLE_ROOT_PREFIXES.has(firstLower)
    ? rawSegments.slice(1)
    : rawSegments;

  if (subSegments.length === 0) {
    return [rootLabel, "Dashboard"];
  }

  const subPathLower = subSegments.map((s) => s.toLowerCase()).join("/");

  // Dynamic lead details / workflow routes
  if (
    subSegments[0].toLowerCase() === "leads" &&
    subSegments.length >= 2 &&
    (subSegments.length === 2 ||
      (subSegments.length === 3 && subSegments[2].toLowerCase() === "workflow"))
  ) {
    return [rootLabel, "Leads", "Lead Details"];
  }

  // Dynamic completed deal detail route
  if (subSegments[0].toLowerCase() === "completed-deals" && subSegments.length === 2) {
    return [rootLabel, "Completed Deals", "Deal Details"];
  }

  // Dynamic employee performance detail route
  if (subSegments[0].toLowerCase() === "team-performance" && subSegments.length >= 2) {
    return [rootLabel, "Team Performance", "Employee Details"];
  }

  // Dynamic activity feed for a specific lead
  if (subSegments[0].toLowerCase() === "activities" && subSegments.length >= 2) {
    return [rootLabel, "Activities"];
  }

  const explicit = EXPLICIT_SUBPATH_BREADCRUMBS[subPathLower];
  if (explicit) {
    return [rootLabel, ...explicit];
  }

  const lastSegment = subSegments[subSegments.length - 1];
  return [rootLabel, formatSegmentLabel(lastSegment)];
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentUser,
  onOpenMobileMenu,
  onShowPlaceholderNotice: _onShowPlaceholderNotice,
}) => {
  const location = useLocation();
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState<boolean>(false);
  const breadcrumbItems = resolveHeaderBreadcrumb(location.pathname);

  useEffect(() => {
    setIsMobileSearchOpen(false);
  }, [location.pathname]);

  const currentDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const isMarketingManager = currentUser.role === "MARKETING_MANAGER";

  return (
    <header className="sticky top-0 z-30 h-16 w-full max-w-full bg-surface-header border-b border-edge px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile hamburger & dynamic breadcrumb */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-secondary hover:bg-surface-subtle md:hidden shrink-0"
          aria-label="Open navigation sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav
          aria-label="Breadcrumb"
          data-testid="header-breadcrumb"
          className="flex items-center gap-1 sm:gap-2 text-xs font-medium text-content-muted min-w-0 overflow-hidden"
        >
          {breadcrumbItems.map((label, idx) => {
            const isLast = idx === breadcrumbItems.length - 1;
            return (
              <React.Fragment key={`${label}-${idx}`}>
                {idx > 0 && <span className="text-edge shrink-0">/</span>}
                <span
                  title={label}
                  className={
                    isLast
                      ? "font-semibold text-content-primary truncate min-w-0"
                      : idx === 0
                      ? "shrink-0"
                      : "truncate max-w-[110px] sm:max-w-[180px] lg:max-w-none"
                  }
                >
                  {label}
                </span>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Desktop Date badge (lg+ so 768px tablet header has full breathing room alongside 256px sidebar) */}
        <div className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-subtle border border-edge rounded-full text-xs font-medium text-content-secondary ml-2 shrink-0">
          <CalendarIcon className="h-3.5 w-3.5 text-content-muted" />
          <span>{currentDate}</span>
        </div>
      </div>

      {/* Center: Functional Global CRM Search (hidden for Marketing Manager) */}
      {!isMarketingManager && (
        <div className="flex-1 max-w-md hidden lg:block min-w-0">
          <GlobalSearchBar currentUser={currentUser} />
        </div>
      )}

      {/* Right: Mobile/Tablet Search Icon, Notifications & User profile */}
      <div className="flex items-center gap-1 sm:gap-3 shrink-0">
        {!isMarketingManager && (
          <>
            {/* Mobile & Tablet Search Toggle (<1024px) */}
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-secondary hover:bg-surface-subtle lg:hidden transition-colors shrink-0"
              aria-label="Toggle search"
              aria-expanded={isMobileSearchOpen}
            >
              {isMobileSearchOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </button>

            {/* Functional Notification Bell & Dropdown */}
            <NotificationBellDropdown />
          </>
        )}

        <div className="h-4 w-px bg-edge hidden lg:block" />

        {/* User profile capsule */}
        <div className="flex items-center gap-2.5 pl-1">
          <div className="h-8 w-8 rounded-full bg-blue-100 text-brand-primary font-semibold text-xs flex items-center justify-center shrink-0 border border-blue-200">
            {currentUser.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .substring(0, 2)
              .toUpperCase()}
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-bold text-content-primary leading-tight">
              {currentUser.name}
            </span>
            <span className="text-[10px] text-content-muted leading-tight">
              {currentUser.role === "SALES"
                ? "Sales Agent"
                : currentUser.role === "TEAM_LEADER"
                ? "Team Leader"
                : currentUser.role === "MARKETING_MANAGER"
                ? "Marketing Manager"
                : currentUser.role}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Slide-down Search Bar (<1024px) */}
      {!isMarketingManager && isMobileSearchOpen && (
        <div className="absolute top-16 left-0 right-0 bg-surface-header border-b border-edge p-3 lg:hidden z-30 shadow-dropdown">
          <GlobalSearchBar
            currentUser={currentUser}
            onClose={() => setIsMobileSearchOpen(false)}
            autoFocus
          />
        </div>
      )}
    </header>
  );
};
