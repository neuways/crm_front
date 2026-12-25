import React from "react";
import {
  X,
  Building2,
  Globe,
  MapPin,
  ExternalLink,
  ShieldCheck,
  Bot,
  Phone,
  Mail,
  Star,
  Calendar,
} from "lucide-react";
import {
  IEnquiry,
  formatAutomationProviderLabel,
  resolveAutomationLocationDisplay,
} from "../../../types/enquiry.types.js";
import { LeadMobileContactActions } from "../../../components/ui/LeadMobileContactActions.js";

function formatIstFull(value?: string | null): string {
  if (!value) return "Not Available";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Not Available";
  return (
    d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " IST"
  );
}

function isSafeHttpUrl(url?: string | null): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

function displayOrNA(value?: string | number | null): string {
  if (value === undefined || value === null) return "Not Available";
  const str = String(value).trim();
  return str.length > 0 ? str : "Not Available";
}

function formatProspectTypeLabel(raw?: string): string {
  if (!raw) return "Not Available";
  if (raw === "RAW_BUSINESS_CONTACT") return "Raw Business Contact";
  if (raw === "BUYER_REQUIREMENT") return "Buyer Requirement";
  if (raw === "EXPANSION_PROSPECT") return "Expansion Prospect";
  return raw.replace(/_/g, " ");
}

export interface AutomationBusinessDetailsModalProps {
  lead: IEnquiry | null;
  isAdmin: boolean;
  onClose: () => void;
  onAssignClick?: (lead: IEnquiry) => void;
  onFollowUpClick?: (lead: IEnquiry) => void;
}

export const AutomationBusinessDetailsModal: React.FC<
  AutomationBusinessDetailsModalProps
> = ({ lead, isAdmin, onClose, onAssignClick, onFollowUpClick }) => {
  if (!lead) return null;

  const meta = lead.automationMetadata;
  const loc = resolveAutomationLocationDisplay(meta);
  const businessName = meta?.businessName || lead.name;
  const providerLabel = meta?.provider
    ? formatAutomationProviderLabel(meta.provider)
    : lead.source || "Not Available";
  const platformLabel = meta?.searchEngine?.trim() || "Not Available";
  const prospectType = meta?.prospectType || meta?.leadType || "RAW_BUSINESS_CONTACT";
  const isUnverifiedBusiness = prospectType === "RAW_BUSINESS_CONTACT";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Automation Business Details"
      data-testid="automation-business-details-modal"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-edge bg-surface-card shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-edge bg-surface-card px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-content-primary break-words">
                {displayOrNA(businessName)}
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                <Bot className="w-3 h-3" />
                Automation
              </span>
            </div>
            <p className="text-xs text-content-muted mt-0.5">
              {isUnverifiedBusiness
                ? "Business Contact — Property Interest Unverified (do not assume owner or buyer)"
                : formatProspectTypeLabel(prospectType)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-1.5 rounded-lg hover:bg-surface-subtle text-content-muted cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {/* SECTION A — Business Information */}
          <section className="rounded-xl border border-edge bg-surface-subtle/30 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-content-secondary flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-primary" />
              Section A — Business Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-content-muted block">Business Name</span>
                <span className="font-semibold text-content-primary">{displayOrNA(businessName)}</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Contact Number</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3 h-3 text-content-muted shrink-0" />
                  <LeadMobileContactActions
                    displayMobile={lead.mobile}
                    rawMobile={lead.mobile}
                    normalizedMobile={lead.normalizedMobile}
                    leadName={businessName}
                    className="text-xs"
                  />
                </div>
                <span className="text-[10px] text-content-subtle block mt-0.5">
                  Business contact (owner identity unverified)
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Public Email</span>
                <span className="font-medium text-content-primary inline-flex items-center gap-1 break-all">
                  <Mail className="w-3 h-3 text-content-muted shrink-0" />
                  {displayOrNA(meta?.email || lead.email)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Business Category</span>
                <span className="font-semibold text-content-primary">
                  {displayOrNA(meta?.businessCategory)}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[11px] text-content-muted block">Full Business Address</span>
                <span className="font-medium text-content-primary inline-flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-content-muted shrink-0 mt-0.5" />
                  <span>{displayOrNA(meta?.businessAddress)}</span>
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">City</span>
                <span className="font-medium text-content-primary">{displayOrNA(loc.city || meta?.city)}</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Locality</span>
                <span className="font-medium text-content-primary">{displayOrNA(loc.locality || meta?.businessLocality)}</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Website</span>
                {isSafeHttpUrl(meta?.website) ? (
                  <a
                    href={meta!.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 break-all"
                  >
                    <Globe className="w-3 h-3 shrink-0" />
                    <span>{meta!.website}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <span className="text-content-muted">Not Available</span>
                )}
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Google Maps Link</span>
                {isSafeHttpUrl(meta?.googleMapsUrl) ? (
                  <a
                    href={meta!.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open in Google Maps</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <span className="text-content-muted">Not Available</span>
                )}
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Rating</span>
                <span className="font-medium text-content-primary inline-flex items-center gap-1">
                  {typeof meta?.rating === "number" ? (
                    <>
                      <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                      <span>{meta.rating}</span>
                    </>
                  ) : (
                    "Not Available"
                  )}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Total Reviews</span>
                <span className="font-medium text-content-primary">
                  {typeof meta?.reviewCount === "number"
                    ? meta.reviewCount.toLocaleString("en-IN")
                    : "Not Available"}
                </span>
              </div>
            </div>
          </section>

          {/* SECTION B — Source Information */}
          <section className="rounded-xl border border-edge bg-surface-subtle/30 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-content-secondary flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-indigo-600" />
              Section B — Source Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-content-muted block">Lead Origin</span>
                <span className="font-semibold text-indigo-700">Automation</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">API Provider</span>
                <span className="font-semibold text-content-primary">{providerLabel}</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Search Platform</span>
                <span className="font-semibold text-content-primary">{platformLabel}</span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Original Source URL</span>
                {isSafeHttpUrl(meta?.originalSourceUrl || meta?.googleMapsUrl) ? (
                  <a
                    href={meta?.originalSourceUrl || meta?.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                  >
                    <span>View Original Source</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <span className="text-content-muted">Not Available</span>
                )}
              </div>
              {isAdmin && (
                <>
                  <div>
                    <span className="text-[11px] text-content-muted block">Search Keyword</span>
                    <span className="font-medium text-content-primary">
                      {displayOrNA(meta?.searchKeyword)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-content-muted block">Requested Search Location</span>
                    <span className="font-medium text-content-primary">
                      {displayOrNA(meta?.requestedLocation || meta?.searchLocation)}
                    </span>
                  </div>
                </>
              )}
              <div>
                <span className="text-[11px] text-content-muted block">Actual Business Location</span>
                <span className="font-medium text-content-primary">
                  {displayOrNA(loc.combined)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Fetched Date &amp; Time</span>
                <span className="font-medium text-content-primary inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-content-muted shrink-0" />
                  {formatIstFull(meta?.fetchedAt)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">CRM Imported Date &amp; Time</span>
                <span className="font-medium text-content-primary inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-content-muted shrink-0" />
                  {formatIstFull(meta?.importedAt || lead.createdAt)}
                </span>
              </div>
            </div>
          </section>

          {/* SECTION C — Verification Information */}
          <section className="rounded-xl border border-edge bg-surface-subtle/30 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-content-secondary flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Section C — Verification Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-content-muted block">Business Contact Status</span>
                <span className="font-semibold text-content-primary">
                  Publicly Listed Business Contact
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Verification Status</span>
                <span className="font-semibold text-content-primary">
                  {displayOrNA(meta?.verificationStatus || "UNVERIFIED")}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Duplicate Check Status</span>
                <span className="font-semibold text-emerald-700">
                  Passed at Import
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Property Interest Status</span>
                <span className="font-semibold text-amber-700">
                  {isUnverifiedBusiness
                    ? "Unverified — Manual Outreach Required"
                    : "Pending Agent Qualification"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-content-muted block">Prospect Type</span>
                <span className="font-semibold text-content-primary">
                  {formatProspectTypeLabel(prospectType)}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-edge bg-surface-card px-5 py-3.5">
          {onFollowUpClick && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onFollowUpClick(lead);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-edge bg-surface-subtle text-xs font-semibold text-content-primary hover:bg-slate-200/70 cursor-pointer"
            >
              Follow-up
            </button>
          )}
          {onAssignClick && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAssignClick(lead);
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-brand-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              Assign Lead
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-edge bg-white text-xs font-semibold text-content-secondary hover:bg-surface-subtle cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
