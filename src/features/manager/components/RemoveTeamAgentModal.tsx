import React, { useState, useEffect, useMemo } from 'react';
import Swal from 'sweetalert2';
import {
  X,
  UserX,
  AlertTriangle,
  ShieldCheck,
  ArrowRightLeft
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import type { TeamMemberPerformance } from '../../../types/enquiry.types.js';

export interface RemoveTeamAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetAgent: TeamMemberPerformance | null;
  teamMembers: TeamMemberPerformance[];
  viewerRole?: 'MANAGER' | 'TEAM_LEADER';
  onRemoved: (removedAgentId: string, message: string) => void;
}

export const RemoveTeamAgentModal: React.FC<RemoveTeamAgentModalProps> = ({
  isOpen,
  onClose,
  targetAgent,
  teamMembers,
  viewerRole = 'MANAGER',
  onRemoved
}) => {
  const isTeamLeader = viewerRole === 'TEAM_LEADER';
  const [reassignTarget, setReassignTarget] = useState<string>('MANAGER_POOL');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const eligibleTeammates = useMemo(() => {
    if (isTeamLeader) return [];
    return teamMembers.filter(
      (m) =>
        m.isActive &&
        m.isTeamActive !== false &&
        m.role !== 'TEAM_LEADER' &&
        (!targetAgent || m.id !== targetAgent.id)
    );
  }, [teamMembers, targetAgent, isTeamLeader]);

  useEffect(() => {
    if (!isOpen || !targetAgent) return;
    setError(null);
    setReason('');
    setReassignTarget(eligibleTeammates[0]?.id || 'MANAGER_POOL');
  }, [isOpen, targetAgent, eligibleTeammates]);

  if (!isOpen || !targetAgent) return null;

  const activeLeadsCount = targetAgent.activeLeadsCount || 0;

  const handleConfirmRemove = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await enquiryService.removeTeamMember(targetAgent.id, {
        reassignToAgentId: reassignTarget,
        reason: reason.trim() || undefined
      });

      if (res.success) {
        const msg =
          res.message ||
          `${targetAgent.name} has been removed from your team with full history preserved.`;
        onRemoved(targetAgent.id, msg);
        onClose();
        void Swal.fire({
          icon: 'success',
          title: 'Agent Removed From Team',
          text: msg,
          timer: 2600,
          showConfirmButton: false
        });
      } else {
        setError(res.message || 'Unable to remove sales agent from team.');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unexpected error removing agent from team.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-team-agent-title"
    >
      <div className="bg-surface-card border border-edge rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-4 sm:px-6 py-4 border-b border-edge flex items-start sm:items-center justify-between gap-2.5 bg-red-50/60 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-lg bg-red-100 text-red-700 shrink-0">
              <UserX className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="remove-team-agent-title"
                className="text-base font-bold text-content-primary truncate"
              >
                Confirm Team Removal — {targetAgent.name}
              </h2>
              <p className="text-xs text-content-muted">
                Removes this sales agent from your team roster without deleting their employee account or historical records.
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

        <form onSubmit={handleConfirmRemove} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {activeLeadsCount > 0
                  ? `${targetAgent.name} currently holds ${activeLeadsCount} active pipeline lead${activeLeadsCount === 1 ? '' : 's'}.`
                  : `${targetAgent.name} currently has 0 active pipeline leads.`}
              </span>
            </div>
            <p className="leading-relaxed text-amber-800">
              {activeLeadsCount > 0
                ? 'Choose where to transfer their active pipeline leads and pending tasks before removal.'
                : 'Completed deals, rejected/lost leads, and timeline history will stay preserved intact.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="removeReassignSelect"
              className="flex items-center gap-1.5 text-xs font-bold text-content-primary uppercase tracking-wider"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-brand-primary" />
              <span>Active Leads Reassignment Handling</span>
            </label>
            <select
              id="removeReassignSelect"
              value={reassignTarget}
              onChange={(e) => setReassignTarget(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-edge bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            >
              {eligibleTeammates.map((teammate) => (
                <option key={teammate.id} value={teammate.id}>
                  Transfer active leads to {teammate.name} ({teammate.activeLeadsCount} current active)
                </option>
              ))}
              <option value="MANAGER_POOL">
                {isTeamLeader
                  ? 'Return active leads to Team Leader pool (for later assignment)'
                  : 'Return active leads to Manager pool (for later assignment)'}
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-content-secondary">
              Removal Note / Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Team restructuring, territory reallocation..."
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-surface-card border border-edge rounded-lg text-xs text-content-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
            <div className="leading-relaxed">
              Safe removal: employee login/account is <strong>not deleted</strong>, finalized deals remain preserved, and all transferred leads record an <strong>ASSIGNMENT_CHANGED</strong> history entry.
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-edge">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto min-h-[40px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={isSubmitting}
              icon={<UserX className="w-4 h-4" />}
              className="w-full sm:w-auto min-h-[40px]"
            >
              Confirm Remove from Team
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
