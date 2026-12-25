import React, { useEffect, useMemo, useState } from "react";
import { Users, RotateCcw } from "lucide-react";
import { enquiryService } from "../../services/enquiry.service.js";
import type { UserRole } from "../../types/auth.types.js";

export interface HierarchyFilterValue {
  managerId: string;
  teamLeaderId: string;
  salesAgentId: string;
}

export interface HierarchyDirectoryOptions {
  rootRole: "ADMIN" | "MANAGER" | "TEAM_LEADER";
  rootId: string;
  managers: Array<{ id: string; name: string; role: "MANAGER" }>;
  teamLeaders: Array<{
    id: string;
    name: string;
    role: "TEAM_LEADER";
    managerId: string | null;
  }>;
  salesAgents: Array<{
    id: string;
    name: string;
    role: "SALES";
    managerId: string | null;
    teamLeaderId: string | null;
    topManagerId: string | null;
  }>;
}

export interface HierarchyLeadFilterProps {
  role: UserRole;
  value: HierarchyFilterValue;
  onChange: (next: HierarchyFilterValue) => void;
  className?: string;
  testIdPrefix?: string;
}

const EMPTY_OPTIONS: HierarchyDirectoryOptions = {
  rootRole: "TEAM_LEADER",
  rootId: "",
  managers: [],
  teamLeaders: [],
  salesAgents: [],
};

/**
 * Shared role-scoped hierarchy filter for assigned lead tables on:
 * - Admin Dashboard (Managers -> Team Leaders -> Sales Agents)
 * - Manager Dashboard (Team Leaders -> Sales Agents)
 * - Team Leader Dashboard (Sales Agents only)
 *
 * Options are ALWAYS fetched from the authoritative backend employee directory
 * (never derived from paginated leads), so employees with zero leads are included.
 */
export const HierarchyLeadFilter: React.FC<HierarchyLeadFilterProps> = ({
  role,
  value,
  onChange,
  className = "",
  testIdPrefix = "hierarchy-filter",
}) => {
  const [options, setOptions] = useState<HierarchyDirectoryOptions>(EMPTY_OPTIONS);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (role !== "ADMIN" && role !== "MANAGER" && role !== "TEAM_LEADER") {
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    enquiryService
      .getHierarchyFilterOptions()
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setOptions(res.data);
        } else {
          setLoadError(res.message || "Unable to load team filters.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Unable to load team filters.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [role]);

  // Filtered Team Leaders based on selected Manager (Admin only)
  const visibleTeamLeaders = useMemo(() => {
    if (role === "MANAGER") return options.teamLeaders;
    if (role !== "ADMIN") return [];
    if (!value.managerId || value.managerId === "ALL") {
      return options.teamLeaders;
    }
    return options.teamLeaders.filter(
      (tl) => tl.managerId === value.managerId,
    );
  }, [role, options.teamLeaders, value.managerId]);

  // Filtered Sales Agents based on selected Team Leader / Manager
  const visibleSalesAgents = useMemo(() => {
    let list = options.salesAgents;
    if (role === "ADMIN" && value.managerId && value.managerId !== "ALL") {
      list = list.filter(
        (s) =>
          s.topManagerId === value.managerId ||
          s.managerId === value.managerId,
      );
    }
    if (
      (role === "ADMIN" || role === "MANAGER") &&
      value.teamLeaderId &&
      value.teamLeaderId !== "ALL"
    ) {
      list = list.filter(
        (s) =>
          s.teamLeaderId === value.teamLeaderId ||
          s.managerId === value.teamLeaderId,
      );
    }
    return list;
  }, [role, options.salesAgents, value.managerId, value.teamLeaderId]);

  if (role === "SALES") {
    return null;
  }

  const hasActiveFilter =
    (role === "ADMIN" && value.managerId !== "ALL") ||
    ((role === "ADMIN" || role === "MANAGER") &&
      value.teamLeaderId !== "ALL") ||
    value.salesAgentId !== "ALL";

  const handleManagerChange = (nextManagerId: string) => {
    // Reset dependent selections whenever parent changes
    onChange({
      managerId: nextManagerId,
      teamLeaderId: "ALL",
      salesAgentId: "ALL",
    });
  };

  const handleTeamLeaderChange = (nextTeamLeaderId: string) => {
    onChange({
      managerId: value.managerId,
      teamLeaderId: nextTeamLeaderId,
      salesAgentId: "ALL",
    });
  };

  const handleSalesAgentChange = (nextSalesAgentId: string) => {
    onChange({
      managerId: value.managerId,
      teamLeaderId: value.teamLeaderId,
      salesAgentId: nextSalesAgentId,
    });
  };

  const handleReset = () => {
    onChange({
      managerId: "ALL",
      teamLeaderId: "ALL",
      salesAgentId: "ALL",
    });
  };

  return (
    <div
      data-testid={testIdPrefix}
      className={`rounded-xl border border-edge bg-surface-card p-3 sm:p-3.5 shadow-xs ${className}`}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-content-secondary shrink-0">
          <Users className="w-4 h-4 text-brand-primary shrink-0" />
          <span>Hierarchy Filter</span>
        </div>

        <div
          className={`grid grid-cols-1 gap-2 flex-1 sm:max-w-3xl ${
            role === "ADMIN"
              ? "sm:grid-cols-3"
              : role === "MANAGER"
                ? "sm:grid-cols-2"
                : "sm:grid-cols-1 sm:max-w-xs"
          }`}
        >
          {role === "ADMIN" && (
            <select
              aria-label="Filter by Manager"
              data-testid={`${testIdPrefix}-manager`}
              value={value.managerId}
              disabled={isLoading}
              onChange={(e) => handleManagerChange(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-edge bg-white px-2.5 py-1.5 text-xs font-medium text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary disabled:opacity-60"
            >
              <option value="ALL">All Managers</option>
              {options.managers.map((mgr) => (
                <option key={mgr.id} value={mgr.id}>
                  {mgr.name}
                </option>
              ))}
            </select>
          )}

          {(role === "ADMIN" || role === "MANAGER") && (
            <select
              aria-label="Filter by Team Leader"
              data-testid={`${testIdPrefix}-team-leader`}
              value={value.teamLeaderId}
              disabled={isLoading}
              onChange={(e) => handleTeamLeaderChange(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-edge bg-white px-2.5 py-1.5 text-xs font-medium text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary disabled:opacity-60"
            >
              <option value="ALL">All Team Leaders</option>
              {visibleTeamLeaders.map((tl) => (
                <option key={tl.id} value={tl.id}>
                  {tl.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by Sales Agent"
            data-testid={`${testIdPrefix}-sales-agent`}
            value={value.salesAgentId}
            disabled={isLoading}
            onChange={(e) => handleSalesAgentChange(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-edge bg-white px-2.5 py-1.5 text-xs font-medium text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary disabled:opacity-60"
          >
            <option value="ALL">All Sales Agents</option>
            {visibleSalesAgents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-reset`}
            onClick={handleReset}
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-edge bg-surface-subtle text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-slate-100 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      {loadError && (
        <p className="mt-1.5 text-[11px] text-rose-600">{loadError}</p>
      )}
    </div>
  );
};
