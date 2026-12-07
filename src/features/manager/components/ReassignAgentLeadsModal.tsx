import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  UserCheck,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Search,
  CheckSquare
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import type {
  AgentWorkloadRecordItem,
  TeamMemberPerformance
} from '../../../types/enquiry.types.js';
import { maskPhoneNumber } from '../../../utils/phone.js';
import { ASSIGNMENT_LOCKED_MESSAGE } from '../../../utils/leadAssignment.js';

export interface ReassignAgentLeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceAgent: TeamMemberPerformance | null;
  teamMembers: TeamMemberPerformance[];
  onSuccess: () => void;
}

export const ReassignAgentLeadsModal: React.FC<ReassignAgentLeadsModalProps> = ({
  isOpen,
  onClose,
  sourceAgent,
  teamMembers,
  onSuccess: _onSuccess
}) => {
  const [agentLeads, setAgentLeads] = useState<AgentWorkloadRecordItem[]>([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [targetAgentId, setTargetAgentId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const isSubmitting = false;
  const [error, setError] = useState<string | null>(null);

  const eligibleTeammates = useMemo(() => {
    return teamMembers.filter(
      (m) =>
        m.isActive &&
        m.isTeamActive !== false &&
        (!sourceAgent || m.id !== sourceAgent.id)
    );
  }, [teamMembers, sourceAgent]);

  useEffect(() => {
    if (!isOpen || !sourceAgent?.id) return;

    setError(null);
    setSearchQuery('');
    setReason('');
    setSelectedLeadIds([]);
    setTargetAgentId(eligibleTeammates[0]?.id || '');

    let cancelled = false;
    const fetchAgentLeads = async () => {
      setIsLoading(true);
      try {
        const res = await enquiryService.getTeamMemberWorkloadRecords(sourceAgent.id, {
          category: 'ACTIVE_LEADS',
          limit: 100
        });
        if (cancelled) return;
        if (res.success && res.data) {
          setAgentLeads(res.data.items || []);
        } else {
          setAgentLeads([]);
          setError(res.message || `Failed to load active leads for ${sourceAgent.name}.`);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setAgentLeads([]);
          setError(err instanceof Error ? err.message : 'Unable to fetch agent leads.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void fetchAgentLeads();
    return () => {
      cancelled = true;
    };
  }, [isOpen, sourceAgent, eligibleTeammates]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return agentLeads;
    return agentLeads.filter((lead) =>
      [lead.customerName, lead.mobile, lead.projectName, lead.currentStageLabel, lead.remark]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [agentLeads, searchQuery]);

  if (!isOpen || !sourceAgent) return null;

  const toggleLead = (enquiryId: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(enquiryId) ? prev.filter((id) => id !== enquiryId) : [...prev, enquiryId]
    );
    setError(null);
  };

  const handleToggleAllFiltered = () => {
    const visibleIds = filteredLeads.map((l) => l.enquiryId);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedLeadIds.includes(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedLeadIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedLeadIds(Array.from(new Set([...selectedLeadIds, ...visibleIds])));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(ASSIGNMENT_LOCKED_MESSAGE);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reassign-from-agent-title"
    >
      <div className="bg-surface-card border border-edge rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-4 sm:px-6 py-4 border-b border-edge flex items-start sm:items-center justify-between gap-2.5 bg-surface-subtle/50 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-lg bg-blue-50 text-brand-primary shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="reassign-from-agent-title"
                className="text-base font-bold text-content-primary truncate"
              >
                Reassign Leads From {sourceAgent.name}
              </h2>
              <p className="text-xs text-content-muted">
                Transfer active leads held by {sourceAgent.name} to another active teammate while preserving full assignment history.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-muted hover:text-content-primary hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
          {/* Target Teammate Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="targetTeammateSelect"
              className="block text-xs font-bold text-content-primary uppercase tracking-wider"
            >
              Transfer Leads To Active Teammate <span className="text-red-500">*</span>
            </label>
            {eligibleTeammates.length === 0 ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                No other active sales agent is currently assigned to your team. Add or activate another sales agent via <strong>Assign Sales Agent</strong> before reassigning.
              </div>
            ) : (
              <select
                id="targetTeammateSelect"
                value={targetAgentId}
                onChange={(e) => {
                  setTargetAgentId(e.target.value);
                  setError(null);
                }}
                disabled={isSubmitting}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-edge bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
              >
                <option value="">-- Choose Target Sales Agent --</option>
                {eligibleTeammates.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} ({agent.email}) — {agent.activeLeadsCount} active lead
                    {agent.activeLeadsCount === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Search & Select Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-content-primary uppercase tracking-wider">
                {sourceAgent.name}&apos;s Active Leads ({filteredLeads.length})
              </span>
              {selectedLeadIds.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-brand-primary">
                  <CheckSquare className="w-3 h-3" />
                  {selectedLeadIds.length} Selected
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {filteredLeads.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllFiltered}
                  className="text-[11px] font-semibold text-brand-primary hover:underline cursor-pointer"
                >
                  {filteredLeads.every((l) => selectedLeadIds.includes(l.enquiryId))
                    ? 'Clear Filtered'
                    : 'Select All Filtered'}
                </button>
              )}
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-content-subtle" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lead, phone, project..."
                  className="min-h-[40px] sm:min-h-[32px] w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-edge bg-surface-subtle focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
              </div>
            </div>
          </div>

          {/* Leads Checklist */}
          {isLoading ? (
            <LoadingState message={`Loading active leads for ${sourceAgent.name}...`} rows={3} />
          ) : filteredLeads.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-edge bg-surface-subtle/50 text-center">
              <EmptyState
                title={
                  agentLeads.length === 0
                    ? `No Active Leads Held by ${sourceAgent.name}`
                    : 'No Matching Leads Found'
                }
                description={
                  agentLeads.length === 0
                    ? `${sourceAgent.name} currently has 0 active pipeline leads available to reassign.`
                    : 'Try clearing your search term to see all active leads.'
                }
              />
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
              {filteredLeads.map((item) => {
                const isSelected = selectedLeadIds.includes(item.enquiryId);
                return (
                  <label
                    key={item.enquiryId}
                    className={`block p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'border-brand-primary bg-blue-50/50 shadow-xs ring-1 ring-brand-primary/20'
                        : 'border-edge hover:bg-surface-subtle'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleLead(item.enquiryId)}
                        className="mt-1 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-content-primary truncate">
                            {item.customerName}
                          </span>
                          {item.projectName && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-brand-primary font-medium text-[11px] shrink-0">
                              {item.projectName}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-content-muted">
                          <span className="font-mono">{maskPhoneNumber(item.mobile)}</span>
                          <span>•</span>
                          <span>
                            Stage: <strong className="text-content-secondary">{item.currentStageLabel}</strong>
                          </span>
                          {item.lastFollowUpOutcomeLabel && (
                            <>
                              <span>•</span>
                              <span>{item.lastFollowUpOutcomeLabel}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {selectedLeadIds.length === 1 && (
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-content-secondary">
                Reassignment Reason (Optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Workload balancing, specialist handoff..."
                className="w-full px-3 py-2 bg-surface-card border border-edge rounded-lg text-xs text-content-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>
          )}

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <ShieldCheck className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
            <div className="leading-relaxed">
              {ASSIGNMENT_LOCKED_MESSAGE}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-edge">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting} className="w-full sm:w-auto min-h-[40px]">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={true}
              title={ASSIGNMENT_LOCKED_MESSAGE}
              icon={<ArrowRight className="w-4 h-4" />}
              className="w-full sm:w-auto min-h-[40px]"
            >
              {isSubmitting
                ? 'Reassigning...'
                : `Reassign ${selectedLeadIds.length || ''} Selected Lead${selectedLeadIds.length === 1 ? '' : 's'}`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
