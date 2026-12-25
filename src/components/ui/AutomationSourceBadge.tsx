import React from "react";
import { Bot } from "lucide-react";
import {
  EnquiryAutomationMetadata,
  LeadOrigin,
  formatLeadSourceBadgeText,
  isAutomationEnquiry,
} from "../../types/enquiry.types.js";

export interface AutomationSourceBadgeProps {
  lead: {
    leadOrigin?: LeadOrigin | string;
    source?: string;
    automationMetadata?: EnquiryAutomationMetadata;
  };
  className?: string;
}

/**
 * Compact source badge displayed across CRM views for automation-imported leads:
 * e.g. "SerpApi · Google Maps" or "SerpApi · Google Search".
 */
export const AutomationSourceBadge: React.FC<AutomationSourceBadgeProps> = ({
  lead,
  className = "",
}) => {
  if (!isAutomationEnquiry(lead as any)) return null;
  const label = formatLeadSourceBadgeText(lead as any);
  if (!label) return null;

  return (
    <span
      data-testid="automation-source-badge"
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap ${className}`}
      title={`Automation Lead Source: ${label}`}
    >
      <Bot className="w-2.5 h-2.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};
