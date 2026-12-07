import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Search,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import type {
  AgentWorkloadCategory,
  EligibleAgentSummary,
  TeamMemberPerformance
} from '../../../types/enquiry.types.js';

export interface TeamStrengthPanelProps {
  team: TeamMemberPerformance[];
  rosterAgents?: EligibleAgentSummary[];
  viewerRole?: 'MANAGER' | 'TEAM_LEADER';
  onBack: () => void;
  onSelectAgentCategory: (agent: TeamMemberPerformance, category: AgentWorkloadCategory) => void;
  onOpenReassign: (agent: TeamMemberPerformance) => void;
  onOpenRemove: (agent: TeamMemberPerformance) => void;
}

export const TeamStrengthPanel: React.FC<TeamStrengthPanelProps> = ({
  team,
  rosterAgents = [],
  viewerRole = 'MANAGER',
  onBack,
  onSelectAgentCategory,
  onOpenReassign,
  onOpenRemove
}) => {
  const isTeamLeader = viewerRole === 'TEAM_LEADER';
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const combinedRows = useMemo(() => {
    const byId = new Map<string, TeamMemberPerformance & { statusLabel: string }>();
    for (const member of team) {
      byId.set(member.id, {
        ...member,
        statusLabel:
          member.isActive && member.isTeamActive !== false
            ? 'Active in Team'
            : member.isActive
              ? 'Deactivated in Team'
              : 'Account Inactive'
      });
    }

    for (const r of rosterAgents) {
      if (!r.isAssignedToCurrentManager || byId.has(r.id)) continue;
      byId.set(r.id, {
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role || 'SALES',
        managerId: r.managerId,
        managerName: r.managerName,
        managerRole: r.managerRole,
        isActive: r.isActive,
        isTeamActive: r.isTeamActive,
        activeLeadsCount: r.activeLeadsCount || 0,
        stageWorkload: { followUp: 0, meetingPlan: 0, siteVisitPlan: 0 },
        pendingFollowUpsCount: 0,
        futureFollowUpsCount: 0,
        completedDealsCount: 0,
        rejectedCount: 0,
        dealLostCount: 0,
        statusLabel: r.statusLabel || 'Deactivated in Team'
      });
    }

    return Array.from(byId.values());
  }, [team, rosterAgents]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return combinedRows.filter((row) => {
      if (statusFilter === 'ACTIVE' && !(row.isActive && row.isTeamActive !== false)) return false;
      if (statusFilter === 'INACTIVE' && row.isActive && row.isTeamActive !== false) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.statusLabel.toLowerCase().includes(q)
      );
    });
  }, [combinedRows, searchTerm, statusFilter]);

  return (
    <div data-testid="team-strength-panel">
      {/* Header */}
      <div className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-edge bg-surface-card">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={onBack}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
              className="min-h-[40px]"
            >
              Back to Sales Team Performance
            </Button>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-brand-primary border border-blue-200">
              Team Strength
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-surface-subtle text-content-primary border border-edge">
              {combinedRows.length} Sales Agent{combinedRows.length === 1 ? '' : 's'}
            </span>
          </div>
          <div>
            <h3 className="text-base font-bold text-content-primary">
              Team Strength — Sales Agents Directory
            </h3>
            <p className="text-xs text-content-muted mt-0.5">
              All Sales Agents on your managerial team with status, workload breakdown, and team controls
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="px-4 sm:px-6 py-3 bg-surface-subtle/50 border-b border-edge flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 w-full max-w-md min-w-0">
          <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search sales agent by name, email, or status..."
            className="min-h-[40px] w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          aria-label="Filter team members by status"
          className="min-h-[40px] w-full sm:w-auto px-2.5 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active in Team</option>
          <option value="INACTIVE">Deactivated / Inactive</option>
        </select>
      </div>

      {/* Content */}
      {filteredRows.length === 0 ? (
        <div className="p-10 text-center flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface-subtle border border-edge flex items-center justify-center text-content-muted">
            <Users className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-content-primary">No matching sales agents found</p>
          <Button size="sm" variant="outline" onClick={onBack}>
            Back to Sales Team Performance
          </Button>
        </div>
      ) : (
        <>
          {/* Mobile Team Strength Cards (< 768px) */}
          <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
            {filteredRows.map((agent) => {
              const lostTotal = (agent.rejectedCount || 0) + (agent.dealLostCount || 0);
              const isActiveInTeam = agent.isActive && agent.isTeamActive !== false;
              return (
                <div
                  key={`mobile-strength-${agent.id}`}
                  className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-content-primary truncate">{agent.name}</span>
                        {agent.role === 'TEAM_LEADER' && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                            TL
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-content-muted font-mono flex items-center gap-1 mt-0.5 truncate">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{agent.email}</span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full border whitespace-nowrap shrink-0 ${
                        isActiveInTeam
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {agent.statusLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-xs pt-2 border-t border-edge-subtle">
                    <button
                      type="button"
                      onClick={() => onSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                      className="min-h-[40px] p-1.5 rounded-lg bg-blue-50 text-center cursor-pointer"
                    >
                      <span className="block text-[9px] font-semibold text-content-muted">Active</span>
                      <span className="font-bold text-brand-primary">{agent.activeLeadsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAgentCategory(agent, 'PENDING_TASKS')}
                      className="min-h-[40px] p-1.5 rounded-lg bg-amber-50 text-center cursor-pointer"
                    >
                      <span className="block text-[9px] font-semibold text-content-muted">Pending</span>
                      <span className="font-bold text-amber-800">{agent.pendingFollowUpsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAgentCategory(agent, 'COMPLETED_DEALS')}
                      className="min-h-[40px] p-1.5 rounded-lg bg-emerald-50 text-center cursor-pointer"
                    >
                      <span className="block text-[9px] font-semibold text-content-muted">Won</span>
                      <span className="font-bold text-emerald-700">{agent.completedDealsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAgentCategory(agent, 'REJECTED_LOST')}
                      className="min-h-[40px] p-1.5 rounded-lg bg-red-50 text-center cursor-pointer"
                    >
                      <span className="block text-[9px] font-semibold text-content-muted">Lost</span>
                      <span className="font-bold text-red-700">{lostTotal}</span>
                    </button>
                  </div>

                  {((!isTeamLeader && viewerRole !== 'MANAGER' && agent.role !== 'TEAM_LEADER') || isActiveInTeam) && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {!isTeamLeader && viewerRole !== 'MANAGER' && agent.role !== 'TEAM_LEADER' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenReassign(agent)}
                          className="min-h-[36px] flex-1 justify-center text-xs text-brand-primary border-blue-200 hover:bg-blue-50"
                        >
                          <UserCheck className="w-3 h-3 mr-1" />
                          Reassign
                        </Button>
                      )}
                      {isActiveInTeam && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenRemove(agent)}
                          className="min-h-[36px] flex-1 justify-center text-xs text-red-700 border-red-200 hover:bg-red-50"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                <th className="py-3 px-6">Sales Agent</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-center">Active Leads</th>
                <th className="py-3 px-3 text-center">Pending Tasks</th>
                <th className="py-3 px-3 text-center">Completed Deals</th>
                <th className="py-3 px-3 text-center">Rejected / Lost</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge-subtle">
              {filteredRows.map((agent) => {
                const lostTotal = (agent.rejectedCount || 0) + (agent.dealLostCount || 0);
                const isActiveInTeam = agent.isActive && agent.isTeamActive !== false;
                return (
                  <tr key={agent.id} className="hover:bg-surface-table-hover transition-colors">
                    <td className="py-3 px-6">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-content-primary">{agent.name}</span>
                        {agent.role === 'TEAM_LEADER' && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200">
                            TL
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-content-muted font-mono flex items-center gap-1">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>{agent.email}</span>
                      </div>
                      {!isTeamLeader && agent.managerName && agent.role !== 'TEAM_LEADER' && (
                        <div className="text-[10px] text-content-muted mt-0.5">
                          Reports to {agent.managerName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                          isActiveInTeam
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {agent.statusLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                        className="px-2.5 py-1 rounded-md font-bold text-brand-primary bg-blue-50 hover:bg-blue-100 hover:underline cursor-pointer transition-colors"
                      >
                        {agent.activeLeadsCount}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectAgentCategory(agent, 'PENDING_TASKS')}
                        className="px-2.5 py-1 rounded-md font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 hover:underline cursor-pointer transition-colors"
                      >
                        {agent.pendingFollowUpsCount}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectAgentCategory(agent, 'COMPLETED_DEALS')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:underline cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {agent.completedDealsCount}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectAgentCategory(agent, 'REJECTED_LOST')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-red-700 bg-red-50 hover:bg-red-100 hover:underline cursor-pointer transition-colors"
                      >
                        <XCircle className="w-3 h-3" />
                        {lostTotal}
                      </button>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isTeamLeader &&
                          viewerRole !== 'MANAGER' &&
                          agent.role !== 'TEAM_LEADER' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenReassign(agent)}
                            className="py-1 px-2 text-xs text-brand-primary border-blue-200 hover:bg-blue-50"
                          >
                            <UserCheck className="w-3 h-3 mr-1" />
                            Reassign
                          </Button>
                        )}
                        {isActiveInTeam && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenRemove(agent)}
                            className="py-1 px-2 text-xs text-red-700 border-red-200 hover:bg-red-50"
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
};
