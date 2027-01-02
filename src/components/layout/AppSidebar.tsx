import React, { useState, useEffect, useCallback } from "react";
import { NavLink, Link } from "react-router-dom";
import { useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Filter,
  Clock,
  Calendar,
  CalendarDays,
  History,
  Bell,
  LogOut,
  X,
  Users,
  CheckCircle2,
  XCircle,
  Copy,
  UploadCloud,
  BarChart3,
  AlarmClock,
  ClipboardList,
  Bot,
  UserPlus,
  Inbox,
} from "lucide-react";
import { UserProfile } from "../../types/auth.types.js";
import { enquiryService } from "../../services/enquiry.service.js";

export interface AppSidebarProps {
  currentUser: UserProfile;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onShowPlaceholderNotice: (featureName: string) => void;
  onRequestLogout: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentUser,
  isOpenMobile,
  onCloseMobile,
  onShowPlaceholderNotice,
  onRequestLogout,
}) => {
  const [duplicateBadgeCount, setDuplicateBadgeCount] = useState<number>(0);

  const isMarketingManager = currentUser.role === "MARKETING_MANAGER";

  const refreshDuplicateBadge = useCallback(async () => {
    if (isMarketingManager) return;
    try {
      const count = await enquiryService.getDuplicateCount({
        category: "PENDING",
      });
      setDuplicateBadgeCount(count);
    } catch {
      // Non-fatal sidebar badge refresh failure
    }
  }, [isMarketingManager]);

  useEffect(() => {
    if (isMarketingManager) return;
    void refreshDuplicateBadge();
    const handleSync = () => {
      void refreshDuplicateBadge();
    };
    window.addEventListener("nueways:duplicate-updated", handleSync);
    window.addEventListener("nueways:duplicate-reopened", handleSync);
    window.addEventListener("crm:notification-refresh", handleSync);
    window.addEventListener("nueways:reconnected", handleSync);
    return () => {
      window.removeEventListener("nueways:duplicate-updated", handleSync);
      window.removeEventListener("nueways:duplicate-reopened", handleSync);
      window.removeEventListener("crm:notification-refresh", handleSync);
      window.removeEventListener("nueways:reconnected", handleSync);
    };
  }, [isMarketingManager, refreshDuplicateBadge]);
  const salesNavItems = [
    {
      name: "Sales Dashboard",
      path: "/sales/dashboard",
      icon: LayoutDashboard,
      implemented: true,
    },
    {
      name: "My Performance",
      path: "/sales/my-performance",
      icon: BarChart3,
      implemented: true,
    },
    {
      name: "Daily Work Report",
      path: "/sales/daily-work-report",
      icon: ClipboardList,
      implemented: true,
    },
    {
      name: "Calendar",
      path: "/sales/calendar",
      icon: CalendarDays,
      implemented: true,
    },
    {
      name: "Completed Deals",
      path: "/sales/completed-deals",
      icon: CheckCircle2,
      implemented: true,
    },
    {
      name: "Leads / Enquiries",
      path: "/leads",
      icon: Filter,
      implemented: true,
    },
    {
      name: "Pending Follow-ups",
      path: "/follow-ups/pending",
      icon: Clock,
      implemented: true,
    },
    {
      name: "Future Follow-ups",
      path: "/follow-ups/future",
      icon: Calendar,
      implemented: true,
    },
    {
      name: "Activities / Timeline",
      path: "/activities",
      icon: History,
      implemented: true,
    },
    {
      name: "Duplicate Data",
      path: "/duplicate-data",
      icon: Copy,
      implemented: true,
    },
    {
      name: "Bulk Data Upload",
      path: "/bulk-upload",
      icon: UploadCloud,
      implemented: true,
    },
    {
      name: "Personal Reminders",
      path: "/reminders",
      icon: AlarmClock,
      implemented: true,
    },
    {
      name: "Notifications",
      path: "/notifications",
      icon: Bell,
      implemented: true,
    },
  ];

  const adminNavItems = [
    {
      name: "Overview",
      path: "/admin/dashboard",
      icon: LayoutDashboard,
      implemented: true,
    },
    {
      name: "Employee Management",
      path: "/admin/employees",
      icon: Users,
      implemented: true,
    },
    {
      name: "Team Performance",
      path: "/admin/team-performance",
      icon: BarChart3,
      implemented: true,
    },
    {
      name: "Daily Work Report",
      path: "/admin/daily-work-report",
      icon: ClipboardList,
      implemented: true,
    },
    {
      name: "Calendar",
      path: "/admin/calendar",
      icon: CalendarDays,
      implemented: true,
    },
    {
      name: "Leads / Enquiries",
      path: "/leads",
      icon: Filter,
      implemented: true,
    },
    {
      name: "Pending Follow-ups",
      path: "/admin/follow-ups/pending",
      icon: Clock,
      implemented: true,
    },
    {
      name: "Future Follow-ups",
      path: "/admin/follow-ups/future",
      icon: Calendar,
      implemented: true,
    },
    {
      name: "Completed Deals",
      path: "/sales/completed-deals",
      icon: CheckCircle2,
      implemented: true,
    },
    {
      name: "Duplicate Data",
      path: "/duplicate-data",
      icon: Copy,
      implemented: true,
    },
    {
      name: "Activities / Timeline",
      path: "/activities",
      icon: History,
      implemented: true,
    },
    {
      name: "Bulk Data Upload",
      path: "/bulk-upload",
      icon: UploadCloud,
      implemented: true,
    },
    {
      name: "Personal Reminders",
      path: "/reminders",
      icon: AlarmClock,
      implemented: true,
    },
    {
      name: "Notifications",
      path: "/notifications",
      icon: Bell,
      implemented: true,
    },
    {
      name: "Lead Automation",
      path: "/admin/lead-automation",
      icon: Bot,
      implemented: true,
    },
  ];

  const managerNavItems = [
    {
      name: "Overview",
      path: "/manager/dashboard",
      icon: LayoutDashboard,
      implemented: true,
    },
    {
      name: "Team Performance",
      path: "/manager/team-performance",
      icon: BarChart3,
      implemented: true,
    },
    {
      name: "Daily Work Report",
      path: "/manager/daily-work-report",
      icon: ClipboardList,
      implemented: true,
    },
    {
      name: "Calendar",
      path: "/manager/calendar",
      icon: CalendarDays,
      implemented: true,
    },
    {
      name: "Leads / Enquiries",
      path: "/manager/leads",
      icon: Filter,
      implemented: true,
    },
    {
      name: "Pending Follow-ups",
      path: "/manager/follow-ups/pending",
      icon: Clock,
      implemented: true,
    },
    {
      name: "Future Follow-ups",
      path: "/manager/follow-ups/future",
      icon: Calendar,
      implemented: true,
    },
    {
      name: "Completed Deals",
      path: "/manager/completed-deals",
      icon: CheckCircle2,
      implemented: true,
    },
    {
      name: "Rejected / Lost",
      path: "/manager/rejected-deals",
      icon: XCircle,
      implemented: true,
    },
    {
      name: "Duplicate Data",
      path: "/duplicate-data",
      icon: Copy,
      implemented: true,
    },
    {
      name: "Activities / Timeline",
      path: "/manager/activities",
      icon: History,
      implemented: true,
    },
    {
      name: "Bulk Data Upload",
      path: "/bulk-upload",
      icon: UploadCloud,
      implemented: true,
    },
    {
      name: "Personal Reminders",
      path: "/reminders",
      icon: AlarmClock,
      implemented: true,
    },
    {
      name: "Notifications",
      path: "/notifications",
      icon: Bell,
      implemented: true,
    },
  ];

  const teamLeaderNavItems = [
    {
      name: "Overview",
      path: "/team-leader/dashboard",
      icon: LayoutDashboard,
      implemented: true,
    },
    {
      name: "Team Performance",
      path: "/team-leader/team-performance",
      icon: BarChart3,
      implemented: true,
    },
    {
      name: "Daily Work Report",
      path: "/team-leader/daily-work-report",
      icon: ClipboardList,
      implemented: true,
    },
    {
      name: "Calendar",
      path: "/team-leader/calendar",
      icon: CalendarDays,
      implemented: true,
    },
    {
      name: "Leads / Enquiries",
      path: "/team-leader/leads",
      icon: Filter,
      implemented: true,
    },
    {
      name: "Pending Follow-ups",
      path: "/team-leader/follow-ups/pending",
      icon: Clock,
      implemented: true,
    },
    {
      name: "Future Follow-ups",
      path: "/team-leader/follow-ups/future",
      icon: Calendar,
      implemented: true,
    },
    {
      name: "Completed Deals",
      path: "/team-leader/completed-deals",
      icon: CheckCircle2,
      implemented: true,
    },
    {
      name: "Rejected / Lost",
      path: "/team-leader/rejected-deals",
      icon: XCircle,
      implemented: true,
    },
    {
      name: "Duplicate Data",
      path: "/duplicate-data",
      icon: Copy,
      implemented: true,
    },
    {
      name: "Activities / Timeline",
      path: "/team-leader/activities",
      icon: History,
      implemented: true,
    },
    {
      name: "Bulk Data Upload",
      path: "/bulk-upload",
      icon: UploadCloud,
      implemented: true,
    },
    {
      name: "Personal Reminders",
      path: "/reminders",
      icon: AlarmClock,
      implemented: true,
    },
    {
      name: "Notifications",
      path: "/notifications",
      icon: Bell,
      implemented: true,
    },
  ];

  const marketingManagerNavItems = [
    {
      name: "Dashboard",
      path: "/marketing-manager/dashboard",
      icon: LayoutDashboard,
      implemented: true,
    },
    {
      name: "Team Performance",
      path: "/marketing-manager/team-performance",
      icon: BarChart3,
      implemented: true,
    },
    {
      name: "Calendar",
      path: "/marketing-manager/calendar",
      icon: CalendarDays,
      implemented: true,
    },
    {
      name: "Unassigned Leads",
      path: "/marketing-manager/unassigned-leads",
      icon: Inbox,
      implemented: true,
    },
    {
      name: "Add New Lead",
      path: "/marketing-manager/new-lead",
      icon: UserPlus,
      implemented: true,
    },
    {
      name: "Bulk Data Upload",
      path: "/marketing-manager/bulk-upload",
      icon: UploadCloud,
      implemented: true,
    },
  ];

  const navItems =
    currentUser.role === "MARKETING_MANAGER"
      ? marketingManagerNavItems
      : currentUser.role === "MANAGER"
      ? managerNavItems
      : currentUser.role === "TEAM_LEADER"
      ? teamLeaderNavItems
      : currentUser.role === "ADMIN" ? adminNavItems : salesNavItems;

  const getHomeRoute = () => {
    if (currentUser.role === "MARKETING_MANAGER") {
      return "/marketing-manager/dashboard";
    }
    if (currentUser.role === "ADMIN") {
      return "/admin/dashboard";
    }
    if (currentUser.role === "MANAGER") {
      return "/manager/dashboard";
    }
    if (currentUser.role === "TEAM_LEADER") {
      return "/team-leader/dashboard";
    }
    return "/sales/dashboard";
  };

  const location = useLocation();
  const homeRoute = getHomeRoute();
  const isOnHomeRoute =
    location.pathname.replace(/\/+$/, "") === homeRoute.replace(/\/+$/, "");

  const roleSubtitle =
    currentUser.role === "MARKETING_MANAGER"
      ? "Marketing Operations"
      : currentUser.role === "ADMIN"
      ? "Administration"
      : currentUser.role === "MANAGER" || currentUser.role === "TEAM_LEADER"
      ? "Team Management"
      : "Enterprise Sales";

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm md:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 max-w-[85vw] bg-surface-sidebar border-r border-edge flex flex-col justify-between transition-transform duration-200 ease-in-out md:transition-none md:translate-x-0 ${
          isOpenMobile ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        {/* Top: Logo & Nav items */}
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Brand Header */}
          <div className="h-16 px-3.5 border-b border-edge flex items-center justify-between">
            <Link
              to={getHomeRoute()}
              replace={isOnHomeRoute}
              onClick={onCloseMobile}
              className="flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-surface-subtle/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary flex-1 min-w-0 select-none group cursor-pointer"
              aria-label={`Neuways CRM - ${roleSubtitle} Home`}
            >
              <img
                src="/neuways-logo.png"
                alt="Neuways CRM Logo"
                className="h-10 w-10 object-contain rounded-xl shadow-xs shrink-0 group-hover:opacity-95 transition-opacity"
              />
              <div className="flex flex-col min-w-0 justify-center">
                <span className="font-bold text-sm tracking-tight text-content-primary leading-tight truncate">
                  Neuways CRM
                </span>
                <span className="text-[10px] font-semibold tracking-wider text-content-muted uppercase leading-normal mt-0.5 truncate">
                  {currentUser.role === 'MARKETING_MANAGER'
                    ? 'Marketing Operations'
                    : currentUser.role === 'ADMIN'
                    ? 'Administration'
                    : currentUser.role === 'MANAGER' || currentUser.role === 'TEAM_LEADER'
                    ? 'Team Management'
                    : 'Enterprise Sales'}
                </span>
              </div>
            </Link>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onCloseMobile}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-1.5 rounded-lg text-content-subtle hover:text-content-primary hover:bg-surface-subtle md:hidden shrink-0 ml-1 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-primary cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Section */}
          <div className="p-4 flex-1">
            <div className="text-[11px] font-bold tracking-wider text-content-subtle uppercase px-3 mb-2.5">
              {currentUser.role === 'ADMIN'
                ? 'Admin Navigation'
                : currentUser.role === 'MANAGER'
                ? 'Manager Navigation'
                : currentUser.role === 'TEAM_LEADER'
                ? 'Team Leader Navigation'
                : currentUser.role === 'MARKETING_MANAGER'
                ? 'Marketing Navigation'
                : 'Pipeline Navigation'}
            </div>

            <nav className="space-y-1" aria-label="Main Navigation">
              {navItems.map((item) => {
                const Icon = item.icon;

                if (item.implemented) {
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      onClick={onCloseMobile}
                      className={({ isActive }) =>
                        `min-h-[40px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? "bg-blue-50 text-brand-primary font-semibold"
                            : "text-content-secondary hover:bg-surface-subtle hover:text-content-primary"
                        }`
                      }
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </div>
                      {item.path === "/duplicate-data" && duplicateBadgeCount > 0 && (
                        <span
                          className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0"
                          aria-label={`${duplicateBadgeCount} pending duplicate records`}
                        >
                          {duplicateBadgeCount}
                        </span>
                      )}
                    </NavLink>
                  );
                }

                // Placeholder / Unimplemented nav items
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => onShowPlaceholderNotice(item.name)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-content-muted hover:bg-surface-subtle hover:text-content-primary transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-content-subtle group-hover:text-content-secondary" />
                      <span>{item.name}</span>
                    </div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                      Planned
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom User Area */}
        <div className="p-4 border-t border-edge bg-surface-subtle/50">
          <div className="p-3 bg-surface-card border border-edge rounded-xl shadow-xs flex items-center gap-3 mb-3">
            <div className="h-9 w-9 rounded-full bg-blue-100 text-brand-primary font-semibold text-xs flex items-center justify-center shrink-0 border border-blue-200">
              {currentUser.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .substring(0, 2)
                .toUpperCase()}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-xs font-bold text-content-primary truncate">
                {currentUser.name}
              </span>
              <span className="text-[11px] text-content-muted truncate">
                {currentUser.role === "SALES"
                  ? "Sales Agent"
                  : currentUser.role === "TEAM_LEADER"
                  ? "Team Leader"
                  : currentUser.role === "MANAGER"
                  ? "Sales Manager"
                  : currentUser.role === "MARKETING_MANAGER"
                  ? "Marketing Manager"
                  : "Administrator"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRequestLogout}
            className="min-h-[40px] w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-status-danger hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};
