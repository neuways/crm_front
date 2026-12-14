import React from 'react';
import {
  UserCheck,
  Shield,
  ArrowRight,
  GitBranch,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import type {
  AssignmentBreakdownRow,
  LeadAttributionMetrics,
} from '../../../types/team-performance.types.js';

export interface AssignmentBreakdownSectionProps {
  employeeName: string;
  isTeamScope: boolean;
  breakdownRows: AssignmentBreakdownRow[];
  metrics: LeadAttributionMetrics;
  activeMetricType?: string;
  activeFilterValue?: string | null;
  onDrilldown: (metricType: string, label: string, filterValue?: string | null) => void;
}

const SOURCE_BADGE_MAP: Record<string, string> = {
  ADMIN: 'bg-purple-50 text-purple-800 border-purple-200',
  MANAGER: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  TEAM_LEADER: 'bg-amber-50 text-amber-800 border-amber-200',
  SELF: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  AUTOMATIC: 'bg-sky-50 text-sky-800 border-sky-200',
  OTHER_USER: 'bg-slate-100 text-slate-700 border-slate-200',
  UNKNOWN_LEGACY: 'bg-orange-50 text-orange-800 border-orange-200',
};

export const AssignmentBreakdownSection: React.FC<AssignmentBreakdownSectionProps> = ({
  employeeName,
  isTeamScope,
  breakdownRows,
  metrics,
  activeMetricType,
  activeFilterValue,
  onDrilldown,
}) => {
  const breakdownSum = breakdownRows.reduce((sum, r) => sum + r.leadCount, 0);
  const totalsReconciled = breakdownSum === metrics.totalCurrentlyAssignedLeads;

  const attributionTiles: Array<{
    label: string;
    value: number;
    metricType: string;
    scopeNote: string;
    tone: string;
  }> = [
    {
      label: 'Total Currently Assigned',
      value: metrics.totalCurrentlyAssignedLeads,
      metricType: 'TOTAL_CURRENTLY_ASSIGNED',
      scopeNote: 'Current Inventory',
      tone: 'border-blue-200 bg-blue-50/40 text-brand-primary',
    },
    {
      label: 'Self-Created Leads',
      value: metrics.totalLeadsCreatedByEmployee,
      metricType: 'SELF_CREATED',
      scopeNote: 'Period Created (createdBy)',
      tone: 'border-emerald-200 bg-emerald-50/40 text-emerald-700',
    },
    {
      label: 'Created & Self-Assigned',
      value: metrics.leadsCreatedAndAssignedToSelf,
      metricType: 'SELF_ASSIGNED',
      scopeNote: 'Current Ownership',
      tone: 'border-teal-200 bg-teal-50/40 text-teal-700',
    },
    {
      label: 'Assigned by Admin',
      value: metrics.leadsAssignedByAdmin,
      metricType: 'ASSIGNED_BY_ADMIN',
      scopeNote: 'Current Ownership',
      tone: 'border-purple-200 bg-purple-50/40 text-purple-700',
    },
    {
      label: 'Assigned by Manager',
      value: metrics.leadsAssignedByManager,
      metricType: 'ASSIGNED_BY_MANAGER',
      scopeNote: 'Current Ownership',
      tone: 'border-indigo-200 bg-indigo-50/40 text-indigo-700',
    },
    {
      label: 'Assigned by Team Leader',
      value: metrics.leadsAssignedByTeamLeader,
      metricType: 'ASSIGNED_BY_TEAM_LEADER',
      scopeNote: 'Current Ownership',
      tone: 'border-amber-200 bg-amber-50/40 text-amber-800',
    },
    {
      label: 'Assigned by Other Users',
      value: metrics.leadsAssignedByOtherUsers,
      metricType: 'ASSIGNED_BY_OTHER',
      scopeNote: 'Current Ownership',
      tone: 'border-edge bg-surface-subtle text-content-primary',
    },
    {
      label: 'Assigned Automatically',
      value: metrics.leadsAssignedAutomatically,
      metricType: 'ASSIGNED_AUTOMATICALLY',
      scopeNote: 'Round Robin / Auto',
      tone: 'border-sky-200 bg-sky-50/40 text-sky-700',
    },
    {
      label: 'Received via Reassignment',
      value: metrics.leadsReceivedThroughReassignment,
      metricType: 'REASSIGNED_RECEIVED',
      scopeNote: 'Period Event',
      tone: 'border-cyan-200 bg-cyan-50/40 text-cyan-800',
    },
    {
      label: 'Transferred to Others',
      value: metrics.leadsTransferredToOtherEmployees,
      metricType: 'TRANSFERRED_OUT',
      scopeNote: 'Period Transfer Out',
      tone: 'border-rose-200 bg-rose-50/40 text-rose-700',
    },
    {
      label: 'Currently Active Leads',
      value: metrics.currentlyActiveLeads,
      metricType: 'ACTIVE_LEADS',
      scopeNote: 'Current Inventory',
      tone: 'border-blue-200 bg-surface-card text-brand-primary',
    },
    {
      label: 'Closed Leads',
      value: metrics.closedLeads,
      metricType: 'CLOSED_LEADS',
      scopeNote: 'Current Inventory',
      tone: 'border-edge bg-surface-card text-content-secondary',
    },
    {
      label: 'Historical Assignment Events',
      value: metrics.historicalAssignmentEvents,
      metricType: 'PERIOD_ASSIGNED_RECEIVED',
      scopeNote: 'Audit Log Events',
      tone: 'border-edge bg-surface-subtle/60 text-content-primary',
    },
    {
      label: 'Unknown / Legacy Sources',
      value: metrics.unknownLegacyAssignmentSources,
      metricType: 'UNKNOWN_LEGACY',
      scopeNote: 'Current Inventory',
      tone: 'border-orange-200 bg-orange-50/40 text-orange-800',
    },
  ];

  return (
    <Card className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
              B
            </span>
            <h2 className="text-base sm:text-lg font-bold text-content-primary">
              Lead Assignment Breakdown {isTeamScope ? '(Subordinate Team)' : '(Individual)'}
            </h2>
            {totalsReconciled ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                Sum Verified: {breakdownSum} / {metrics.totalCurrentlyAssignedLeads}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <AlertCircle className="w-3 h-3" />
                {breakdownSum} / {metrics.totalCurrentlyAssignedLeads}
              </span>
            )}
          </div>
          <p className="text-xs text-content-muted">
            Exact attribution of all {metrics.totalCurrentlyAssignedLeads} leads currently owned by{' '}
            <span className="font-semibold text-content-primary">{employeeName}</span>{' '}
            {isTeamScope ? 'and reporting team members' : ''}. Assigner identity (`assignedBy`) is
            tracked strictly separately from lead creator (`createdBy`).
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-edge text-content-secondary shrink-0">
          <GitBranch className="w-3.5 h-3.5 text-brand-primary shrink-0" />
          <span>Period Assigned Events: {metrics.periodAssignedLeadsReceived}</span>
        </div>
      </div>

      {/* Primary Assigned By | Role | Lead Count | Percentage | View Leads Table */}
      <div className="border border-edge rounded-xl overflow-hidden bg-surface-card">
        {breakdownRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-content-muted">
            No currently assigned leads found for this employee scope.
          </div>
        ) : (
          <>
            {/* Desktop Breakdown Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Assigned By</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Lead Count</th>
                    <th className="py-3 px-4 text-right">Percentage</th>
                    <th className="py-3 px-4 text-right">View Leads</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {breakdownRows.map((row) => {
                    const isSelected =
                      activeMetricType === 'ASSIGNMENT_SOURCE' &&
                      activeFilterValue === row.filterValue;
                    const badgeCls =
                      SOURCE_BADGE_MAP[row.assignmentSource] || SOURCE_BADGE_MAP.OTHER_USER;

                    return (
                      <tr
                        key={row.key}
                        className={`transition-colors ${
                          isSelected ? 'bg-brand-primary/5' : 'hover:bg-surface-table-hover'
                        }`}
                      >
                        <td className="py-3 px-4 font-semibold text-content-primary">
                          <div className="flex items-center gap-2">
                            {row.assignmentSource === 'SELF' ? (
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Shield className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            )}
                            <span>{row.assignedByName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}`}
                          >
                            {row.assignedByRole}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onDrilldown(
                                'ASSIGNMENT_SOURCE',
                                `Assigned by ${row.assignedByName} (${row.assignedByRole})`,
                                row.filterValue
                              )
                            }
                            className="inline-flex items-center justify-center min-w-[2.5rem] px-2.5 py-1 rounded-md font-extrabold text-brand-primary bg-blue-50 border border-blue-100 hover:bg-blue-100 hover:underline cursor-pointer"
                          >
                            {row.leadCount}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-content-secondary">
                          {row.percentage}%
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onDrilldown(
                                'ASSIGNMENT_SOURCE',
                                `Assigned by ${row.assignedByName} (${row.assignedByRole})`,
                                row.filterValue
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-brand-primary border border-edge hover:bg-surface-subtle cursor-pointer"
                          >
                            View
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-surface-subtle/80 border-t border-edge font-bold text-xs text-content-primary">
                    <td className="py-2.5 px-4" colSpan={2}>
                      Total Currently Assigned Leads
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown('TOTAL_CURRENTLY_ASSIGNED', 'Total Currently Assigned Leads')
                        }
                        className="font-extrabold text-brand-primary hover:underline cursor-pointer"
                      >
                        {metrics.totalCurrentlyAssignedLeads}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {metrics.totalCurrentlyAssignedLeads > 0 ? '100%' : '0%'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown('TOTAL_CURRENTLY_ASSIGNED', 'Total Currently Assigned Leads')
                        }
                        className="text-brand-primary hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Breakdown Cards */}
            <div className="md:hidden divide-y divide-edge-subtle">
              {breakdownRows.map((row) => {
                const badgeCls =
                  SOURCE_BADGE_MAP[row.assignmentSource] || SOURCE_BADGE_MAP.OTHER_USER;
                return (
                  <div key={`mob-${row.key}`} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-content-primary truncate">
                        {row.assignedByName}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badgeCls}`}
                      >
                        {row.assignedByRole}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-content-secondary">
                        Share: <strong className="text-content-primary">{row.percentage}%</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onDrilldown(
                            'ASSIGNMENT_SOURCE',
                            `Assigned by ${row.assignedByName} (${row.assignedByRole})`,
                            row.filterValue
                          )
                        }
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-blue-50 text-brand-primary border border-blue-200 cursor-pointer"
                      >
                        <span>{row.leadCount} Leads</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 14 Attribution & Ownership Separation Metrics */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-2.5">
          Complete Attribution & Ownership Counters (Click Any Count to Inspect Leads)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
          {attributionTiles.map((tile) => {
            const selected = activeMetricType === tile.metricType;
            return (
              <button
                key={tile.metricType + tile.label}
                type="button"
                onClick={() => onDrilldown(tile.metricType, tile.label)}
                className={`min-h-[68px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  selected
                    ? 'ring-2 ring-brand-primary border-brand-primary bg-brand-primary/5'
                    : `${tile.tone} hover:shadow-xs`
                }`}
              >
                <span className="block text-[10px] font-bold uppercase tracking-wide text-content-muted leading-tight">
                  {tile.label}
                </span>
                <span className="block text-lg font-extrabold mt-1 leading-none">
                  {tile.value}
                </span>
                <span className="block text-[10px] text-content-subtle mt-1 truncate">
                  {tile.scopeNote}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
};
