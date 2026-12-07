import React from 'react';
import { X } from 'lucide-react';
import { NewLeadItem } from '../types/dashboard.types.js';
import { FollowUpUpdateForm } from './FollowUpUpdateForm.js';

export interface QuickCallLogModalProps {
  lead: NewLeadItem | null;
  taskId?: string;
  isOpen: boolean;
  onClose: () => void;
  onLogged: () => void;
}

export const QuickCallLogModal: React.FC<QuickCallLogModalProps> = ({
  lead,
  taskId,
  isOpen,
  onClose,
  onLogged,
}) => {
  if (!isOpen || !lead) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Log Call / Quick Update"
    >
      <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header: Customer Name & Mobile Number */}
        <div className="p-3.5 px-4 sm:p-4 sm:px-5 border-b border-edge flex items-center justify-between gap-2 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border border-blue-200/70 ${
                lead.avatarColor || 'bg-blue-100 text-brand-primary'
              }`}
              title={lead.name}
            >
              {lead.initials ||
                (lead.name || 'Customer')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase() || '')
                  .join('') ||
                'CU'}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-content-primary truncate">
                Log Call / Quick Update
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-content-muted mt-0.5">
                <span>
                  Customer: <strong className="text-content-primary">{lead.name}</strong>
                </span>
                <span>
                  Mobile: <strong className="text-content-secondary font-mono">{lead.mobile}</strong>
                </span>
                {lead.projectName && (
                  <span className="text-[11px] bg-blue-50 text-brand-primary px-1.5 py-0.5 rounded font-semibold">
                    {lead.projectName}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-content-subtle hover:text-content-primary hover:bg-slate-200/60 rounded-md shrink-0 cursor-pointer"
            aria-label="Close quick log modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <FollowUpUpdateForm
          lead={lead}
          taskId={taskId}
          resetKey={isOpen}
          inlineMode={false}
          submitLabel="Save / Update"
          onCancel={onClose}
          onLogged={() => {
            onLogged();
            onClose();
          }}
        />
      </div>
    </div>
  );
};
