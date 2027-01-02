import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Users, Eye } from 'lucide-react';
import {
  CalendarEmployeeBreakdownNode,
  CalendarStatusFilter,
  CalendarSummaryTotals,
} from '../../../types/calendar.types.js';
import { getRoleLabel } from '../calendarUtils.js';

export interface CalendarEmployeeBreakdownViewProps {
  employees: CalendarEmployeeBreakdownNode[];
  scope: 'team' | 'my';
  onDrillDown: (employeeId: string, status: CalendarStatusFilter) => void;
}

const ROLE_BADGE_CLS: Record<string, string> = {
  ADMIN: 'bg-slate-900 text-white',
  MANAGER: 'bg-indigo-50 text-[#4F46E5] border border-[#C7D2FE]',
  TEAM_LEADER: 'bg-blue-50 text-[#2563EB] border border-[#BFDBFE]',
  SALES: 'bg-slate-100 text-[#475569] border border-[#E2E8F0]',
  MARKETING_MANAGER: 'bg-teal-50 text-[#0D9488] border border-[#99F6E4]',
};

interface FlattenedRow {
  node: CalendarEmployeeBreakdownNode;
  depth: number;
}

export const CalendarEmployeeBreakdownView: React.FC<CalendarEmployeeBreakdownViewProps> = ({
  employees,
  scope,
  onDrillDown,
}) => {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const init = new Set<string>();
    for (const root of employees) {
      init.add(root.employeeId);
      for (const ch of root.children) {
        if (ch.hasChildren) init.add(ch.employeeId);
      }
    }
    return init;
  });

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (employees.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <Users className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          {scope === 'my'
            ? 'No personal follow-ups in this period'
            : 'No reporting employees found in this team scope'}
        </p>
        <p className="text-xs text-[#475569] mt-1">
          {scope === 'my'
            ? 'Leads directly assigned to you will appear here.'
            : 'Employees reporting under your hierarchy will appear here.'}
        </p>
      </div>
    );
  }

  const flattened: FlattenedRow[] = [];
  const walk = (nodes: CalendarEmployeeBreakdownNode[], depth: number) => {
    for (const node of nodes) {
      flattened.push({ node, depth });
      if (node.hasChildren && expandedIds.has(node.employeeId)) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(employees, 0);

  const renderCountCell = (
    employeeId: string,
    status: CalendarStatusFilter,
    value: number,
    colorCls: string,
    personalValue?: number,
    hasChildren?: boolean,
  ) => (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => onDrillDown(employeeId, status)}
        disabled={value === 0}
        className={`min-w-[30px] px-1.5 py-0.5 rounded text-xs font-bold tabular-nums transition-colors ${
          value > 0 ? `${colorCls} hover:underline cursor-pointer` : 'text-slate-300 cursor-default'
        }`}
      >
        {value}
      </button>
      {hasChildren && typeof personalValue === 'number' && (
        <span className="text-[9px] text-[#475569] tabular-nums">Self: {personalValue}</span>
      )}
    </div>
  );

  const renderMobileMetrics = (node: CalendarEmployeeBreakdownNode, counts: CalendarSummaryTotals) => (
    <div className="grid grid-cols-3 gap-1.5 text-center">
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'OUTSTANDING')}
        className="rounded-lg bg-slate-100 border border-[#E2E8F0] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#0F172A] tabular-nums">{counts.totalOutstanding}</p>
        <p className="text-[9px] font-semibold text-[#475569]">Total</p>
      </button>
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'NEW_LEAD')}
        className="rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#7C3AED] tabular-nums">{counts.newLeads}</p>
        <p className="text-[9px] font-semibold text-[#7C3AED]">New</p>
      </button>
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'PENDING')}
        className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#DC2626] tabular-nums">{counts.pending}</p>
        <p className="text-[9px] font-semibold text-[#DC2626]">Pending</p>
      </button>
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'TODAY')}
        className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#2563EB] tabular-nums">{counts.today}</p>
        <p className="text-[9px] font-semibold text-[#2563EB]">Today&apos;s</p>
      </button>
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'FUTURE')}
        className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#15803D] tabular-nums">{counts.future}</p>
        <p className="text-[9px] font-semibold text-[#15803D]">Future</p>
      </button>
      <button
        type="button"
        onClick={() => onDrillDown(node.employeeId, 'COMPLETED')}
        className="rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] p-1.5 cursor-pointer"
      >
        <p className="text-xs font-bold text-[#475569] tabular-nums">{counts.completed}</p>
        <p className="text-[9px] font-semibold text-[#475569]">Completed</p>
      </button>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="hidden md:block bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-2 text-center">Total</th>
                <th className="py-3 px-2 text-center text-[#7C3AED]">New Leads</th>
                <th className="py-3 px-2 text-center text-[#DC2626]">Pending</th>
                <th className="py-3 px-2 text-center text-[#2563EB]">Today&apos;s</th>
                <th className="py-3 px-2 text-center text-[#15803D]">Future</th>
                <th className="py-3 px-2 text-center text-[#475569]">Completed</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {flattened.map(({ node, depth }) => {
                const isExpanded = expandedIds.has(node.employeeId);
                const counts = node.hasChildren ? node.teamCounts : node.personalCounts;
                return (
                  <tr
                    key={`${node.employeeId}-${depth}`}
                    className={`hover:bg-[#F8FAFC] transition-colors ${
                      depth === 0 && node.hasChildren ? 'bg-slate-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2" style={{ paddingLeft: `${depth * 22}px` }}>
                        {node.hasChildren ? (
                          <button
                            type="button"
                            onClick={() => toggleExpand(node.employeeId)}
                            className="p-0.5 rounded hover:bg-slate-200 text-[#475569] cursor-pointer"
                            aria-label={isExpanded ? 'Collapse team' : 'Expand team'}
                          >
                            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                        ) : (
                          <span className="w-5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] truncate">
                            {node.employeeName}
                            {node.isDirectAgent && depth > 0 && (
                              <span className="ml-1.5 text-[10px] font-medium text-[#475569]">(Direct)</span>
                            )}
                          </p>
                          {node.hasChildren && (
                            <p className="text-[10px] text-[#475569]">
                              Team Total ({node.children.length} direct) • Self: {node.personalCounts.totalOutstanding}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ROLE_BADGE_CLS[node.role] || ROLE_BADGE_CLS.SALES
                        }`}
                      >
                        {getRoleLabel(node.role)}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'OUTSTANDING', counts.totalOutstanding, 'text-[#0F172A]', node.personalCounts.totalOutstanding, node.hasChildren)}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'NEW_LEAD', counts.newLeads, 'text-[#7C3AED]', node.personalCounts.newLeads, node.hasChildren)}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'PENDING', counts.pending, 'text-[#DC2626]', node.personalCounts.pending, node.hasChildren)}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'TODAY', counts.today, 'text-[#2563EB]', node.personalCounts.today, node.hasChildren)}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'FUTURE', counts.future, 'text-[#15803D]', node.personalCounts.future, node.hasChildren)}
                    </td>
                    <td className="py-3 px-2 text-center">
                      {renderCountCell(node.employeeId, 'COMPLETED', counts.completed, 'text-[#475569]', node.personalCounts.completed, node.hasChildren)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDrillDown(node.employeeId, 'ALL_RECORDS')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />
                        <span>View Leads</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] text-[11px] text-[#475569]">
          Total Outstanding = Pending + Today&apos;s + Future. New Leads and Completed History are tracked separately and never added into Total Outstanding.
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2.5">
        {flattened.map(({ node, depth }) => {
          const isExpanded = expandedIds.has(node.employeeId);
          const counts = node.hasChildren ? node.teamCounts : node.personalCounts;
          return (
            <div
              key={`${node.employeeId}-m-${depth}`}
              className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-xs space-y-2.5"
              style={{ marginLeft: `${Math.min(depth * 14, 28)}px` }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {node.hasChildren && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(node.employeeId)}
                      className="p-1 rounded bg-slate-100 text-[#475569] shrink-0 cursor-pointer"
                      aria-label={isExpanded ? 'Collapse team' : 'Expand team'}
                    >
                      {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate">{node.employeeName}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold ${ROLE_BADGE_CLS[node.role] || ROLE_BADGE_CLS.SALES}`}>
                        {getRoleLabel(node.role)}
                      </span>
                      {node.hasChildren && (
                        <span className="text-[10px] text-[#475569]">Self: {node.personalCounts.totalOutstanding}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillDown(node.employeeId, 'ALL_RECORDS')}
                  className="text-[11px] font-semibold text-[#2563EB] shrink-0 cursor-pointer"
                >
                  View Leads
                </button>
              </div>
              {renderMobileMetrics(node, counts)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
