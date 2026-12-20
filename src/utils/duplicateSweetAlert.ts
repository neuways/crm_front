import type { SweetAlertOptions, SweetAlertResult } from "sweetalert2";
import type {
  DuplicateLeadSummary,
  PendingDuplicateSummary,
} from "../types/enquiry.types.js";

const fireSwal = async (
  options: SweetAlertOptions,
): Promise<SweetAlertResult<unknown>> => {
  const { default: Swal } = await import("sweetalert2");
  return Swal.fire(options);
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateValue(value?: string | Date): string {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTimeValue(dateStr?: string, timeStr?: string): string {
  if (!dateStr && !timeStr) return "—";
  const formattedDate = dateStr ? formatDateValue(dateStr) : "";
  if (formattedDate !== "—" && timeStr) {
    return `${formattedDate}, ${timeStr}`;
  }
  return formattedDate !== "—" ? formattedDate : timeStr || "—";
}

function formatMatchTypeLabel(matchType?: string): string {
  if (matchType === "BOTH") return "Mobile & Email";
  if (matchType === "EMAIL") return "Email";
  return "Mobile";
}

function renderGridItem(
  label: string,
  value: unknown,
  fullSpan = false,
): string {
  const safeLabel = escapeHtml(label);
  const rawStr =
    value === null || value === undefined || String(value).trim() === ""
      ? "—"
      : String(value);
  const safeValue = escapeHtml(rawStr);
  return `
    <div style="
      padding: 8px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      text-align: left;
      ${fullSpan ? "grid-column: 1 / -1;" : ""}
    ">
      <div style="font-size: 10px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #64748b; margin-bottom: 2px;">
        ${safeLabel}
      </div>
      <div style="font-size: 12.5px; font-weight: 600; color: #0f172a; word-break: break-word;">
        ${safeValue}
      </div>
    </div>
  `;
}

function buildResponsiveGridHtml(items: string[]): string {
  return `
    <style>
      .nw-dup-swal-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      @media (max-width: 640px) {
        .nw-dup-swal-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    </style>
    <div style="max-height: 55vh; overflow-y: auto; padding-right: 2px;">
      <div class="nw-dup-swal-grid">
        ${items.join("")}
      </div>
    </div>
  `;
}

export interface DuplicatePopupActionResult {
  action: "close" | "cancel" | "confirm_add" | "view_lead" | "view_duplicate";
  destination?: string;
}

/**
 * Displays Active Lead Blocked summary popup ("Lead Already Exists").
 */
export async function showActiveLeadSweetAlert(params: {
  summary: DuplicateLeadSummary;
  message?: string;
}): Promise<DuplicatePopupActionResult> {
  const { summary } = params;
  const items: string[] = summary.isRestrictedCrossTeam
    ? [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem("Masked Mobile Number", summary.maskedMobile),
        renderGridItem(
          "Assigned Agent Name",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Lead Status", "Active"),
        renderGridItem("Current Stage", summary.currentStage),
        renderGridItem("Match Type", formatMatchTypeLabel(summary.matchType)),
      ]
    : [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem(
          "Lead Reference ID",
          summary.leadReferenceId
            ? `#${summary.leadReferenceId.slice(-6).toUpperCase()} (${summary.leadReferenceId})`
            : "—",
        ),
        renderGridItem("Masked Mobile Number", summary.maskedMobile),
        renderGridItem("Created By", summary.createdByName || "CRM System"),
        renderGridItem(
          "Assigned Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem(
          "Reporting Team Leader",
          summary.reportingTeamLeader || "—",
        ),
        renderGridItem("Reporting Manager", summary.reportingManager || "—"),
        renderGridItem("Lead Status", "Active"),
        renderGridItem("Current Stage", summary.currentStage),
        renderGridItem("Interested Project", summary.interestedProject || "—"),
        renderGridItem(
          "Lead Creation Date",
          formatDateValue(summary.leadCreationDate),
        ),
        renderGridItem(
          "Last Follow-up Date",
          formatDateValue(summary.lastFollowUpDate),
        ),
        renderGridItem(
          "Last Follow-up Outcome",
          summary.lastFollowUpOutcome || "—",
        ),
        renderGridItem(
          "Next Follow-up Date and Time",
          formatDateTimeValue(
            summary.nextFollowUpDate,
            summary.nextFollowUpTime,
          ),
        ),
        renderGridItem(
          "Match Type",
          formatMatchTypeLabel(summary.matchType),
          true,
        ),
      ];

  const canView =
    summary.canViewExistingLead === true &&
    !summary.isRestrictedCrossTeam &&
    Boolean(summary.authorizedDestination);

  const html = `
    <div style="text-align: left;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <span style="display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:9999px; background:#dcfce7; color:#15803d; border:1px solid #86efac; font-size:11px; font-weight:800; letter-spacing:0.04em;">
          ACTIVE
        </span>
        <span style="font-size:11px; font-weight:600; color:#475569;">
          Match: ${escapeHtml(formatMatchTypeLabel(summary.matchType))}
        </span>
      </div>
      <p style="font-size:13px; color:#334155; margin:0 0 12px 0; line-height:1.45;">
        ${escapeHtml(
          params.message ||
            "This customer is already registered and currently being handled by a sales agent.",
        )}
      </p>
      ${buildResponsiveGridHtml(items)}
    </div>
  `;

  const res = await fireSwal({
    title: '<span style="color:#0f172a; font-weight:800; font-size:19px;">Lead Already Exists</span>',
    html,
    background: "#ffffff",
    width: 660,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showCancelButton: canView,
    confirmButtonText: canView ? "View Existing Lead" : "Close",
    cancelButtonText: "Close",
    confirmButtonColor: canView ? "#1d4ed8" : "#475569",
    cancelButtonColor: "#64748b",
  });

  if (canView && res.isConfirmed && summary.authorizedDestination) {
    return { action: "view_lead", destination: summary.authorizedDestination };
  }
  return { action: "close" };
}

/**
 * Displays Inactive Lead summary & "Add to Duplicate Data" confirmation ("Previous Lead Found").
 */
export async function showInactiveLeadSweetAlert(params: {
  summary: DuplicateLeadSummary;
  message?: string;
}): Promise<DuplicatePopupActionResult> {
  const { summary } = params;
  const items: string[] = summary.isRestrictedCrossTeam
    ? [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem(
          "Previous Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Previous Lead Status", "Inactive"),
        renderGridItem("Last Workflow Stage", summary.currentStage),
        renderGridItem("Match Type", formatMatchTypeLabel(summary.matchType)),
      ]
    : [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem(
          "Previous Lead Reference ID",
          summary.leadReferenceId
            ? `#${summary.leadReferenceId.slice(-6).toUpperCase()} (${summary.leadReferenceId})`
            : "—",
        ),
        renderGridItem(
          "Previous Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Created By", summary.createdByName || "CRM System"),
        renderGridItem(
          "Previous Reporting Manager",
          summary.reportingManager || "—",
        ),
        renderGridItem("Previous Project", summary.interestedProject || "—"),
        renderGridItem(
          "Previous Lead Status",
          summary.rejectionReason ? "Rejected / Closed" : "Inactive",
        ),
        renderGridItem("Last Workflow Stage", summary.currentStage),
        renderGridItem(
          "Last Follow-up Date",
          formatDateValue(summary.lastFollowUpDate),
        ),
        renderGridItem(
          "Last Follow-up Outcome",
          summary.lastFollowUpOutcome || "—",
        ),
        renderGridItem(
          "Closure Date",
          formatDateValue(summary.closureDate),
        ),
        renderGridItem(
          "Rejection / Lost Reason",
          summary.rejectionReason || "—",
        ),
        renderGridItem(
          "Last Authorized Remark",
          summary.lastFollowUpRemark || "—",
          true,
        ),
        renderGridItem(
          "Match Type",
          formatMatchTypeLabel(summary.matchType),
          true,
        ),
      ];

  const html = `
    <div style="text-align: left;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <span style="display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:9999px; background:#ffedd5; color:#c2410c; border:1px solid #fdba74; font-size:11px; font-weight:800; letter-spacing:0.04em;">
          INACTIVE
        </span>
        <span style="font-size:11px; font-weight:600; color:#475569;">
          Match: ${escapeHtml(formatMatchTypeLabel(summary.matchType))}
        </span>
      </div>
      <p style="font-size:13px; color:#334155; margin:0 0 12px 0; line-height:1.45;">
        ${escapeHtml(
          params.message ||
            "This customer was previously registered in the CRM. Please review the previous enquiry before proceeding.",
        )}
      </p>
      ${buildResponsiveGridHtml(items)}
    </div>
  `;

  const res = await fireSwal({
    title: '<span style="color:#0f172a; font-weight:800; font-size:19px;">Previous Lead Found</span>',
    html,
    background: "#ffffff",
    width: 660,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showCancelButton: true,
    confirmButtonText: "Add to Duplicate Data",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#ea580c",
    cancelButtonColor: "#64748b",
  });

  if (res.isConfirmed) {
    return { action: "confirm_add" };
  }
  return { action: "cancel" };
}

/**
 * Displays Deal Done returning customer summary ("Returning Customer — Previous Deal Completed").
 */
export async function showDealDoneSweetAlert(params: {
  summary: DuplicateLeadSummary;
}): Promise<DuplicatePopupActionResult> {
  const { summary } = params;
  const items: string[] = summary.isRestrictedCrossTeam
    ? [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem(
          "Previous Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Previous Deal Status", "Deal Done (Restricted)"),
        renderGridItem("Match Type", formatMatchTypeLabel(summary.matchType)),
      ]
    : [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem(
          "Previous Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Previous Project", summary.interestedProject || "—"),
        renderGridItem(
          "Previous Deal Completion Date",
          formatDateValue(summary.dealCompletionDate || summary.closureDate),
        ),
        renderGridItem(
          "Previous Lead Reference",
          summary.leadReferenceId
            ? `#${summary.leadReferenceId.slice(-6).toUpperCase()}`
            : "—",
        ),
        renderGridItem(
          "Previous Deal Status",
          summary.previousDealStatus || "Deal Done",
        ),
        renderGridItem(
          "Match Type",
          formatMatchTypeLabel(summary.matchType),
          true,
        ),
      ];

  const html = `
    <div style="text-align: left;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <span style="display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:9999px; background:#fef3c7; color:#b45309; border:1px solid #fcd34d; font-size:11px; font-weight:800; letter-spacing:0.04em;">
          DEAL COMPLETED
        </span>
      </div>
      <p style="font-size:13px; color:#334155; margin:0 0 12px 0; line-height:1.45;">
        This customer previously completed a deal. The existing completed deal record remains intact. You can add this submission to Duplicate Data for controlled review.
      </p>
      ${buildResponsiveGridHtml(items)}
    </div>
  `;

  const res = await fireSwal({
    title:
      '<span style="color:#0f172a; font-weight:800; font-size:18px;">Returning Customer — Previous Deal Completed</span>',
    html,
    background: "#ffffff",
    width: 660,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showCancelButton: true,
    confirmButtonText: "Add to Duplicate Data",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#d97706",
    cancelButtonColor: "#64748b",
  });

  if (res.isConfirmed) {
    return { action: "confirm_add" };
  }
  return { action: "cancel" };
}

/**
 * Displays Do Not Contact warning & confirmation for DNC review queueing.
 */
export async function showDncSweetAlert(params: {
  summary?: DuplicateLeadSummary;
  requiresConfirmation: boolean;
  message?: string;
}): Promise<DuplicatePopupActionResult> {
  const { summary, requiresConfirmation } = params;
  const items: string[] = summary
    ? [
        renderGridItem("Customer Name", summary.customerName),
        renderGridItem("Masked Mobile", summary.maskedMobile),
        renderGridItem(
          "Assigned Sales Agent",
          summary.assignedAgentName || "Unassigned",
        ),
        renderGridItem("Lead Status", summary.leadStatus),
        renderGridItem("Current Stage", summary.currentStage),
        renderGridItem("Match Type", formatMatchTypeLabel(summary.matchType)),
      ]
    : [];

  const html = `
    <div style="text-align: left;">
      <div style="padding:10px 12px; border-radius:10px; background:#fef2f2; border:1px solid #fca5a5; color:#991b1b; margin-bottom:12px;">
        <div style="font-size:12px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; margin-bottom:3px;">
          DO NOT CONTACT
        </div>
        <div style="font-size:12.5px; line-height:1.45;">
          ${escapeHtml(
            params.message ||
              "This customer is marked as Do Not Contact. Contact restrictions must be respected.",
          )}
        </div>
      </div>
      ${items.length > 0 ? buildResponsiveGridHtml(items) : ""}
    </div>
  `;

  const res = await fireSwal({
    title: '<span style="color:#b91c1c; font-weight:800; font-size:19px;">DO NOT CONTACT</span>',
    html,
    background: "#ffffff",
    width: 640,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showCancelButton: true,
    showConfirmButton: requiresConfirmation,
    confirmButtonText: "Add to Duplicate Data",
    cancelButtonText: requiresConfirmation ? "Cancel" : "Close",
    confirmButtonColor: "#dc2626",
    cancelButtonColor: "#64748b",
  });

  if (requiresConfirmation && res.isConfirmed) {
    return { action: "confirm_add" };
  }
  return { action: "cancel" };
}

export function buildPendingDuplicateSwalOptions(
  pendingDuplicate: PendingDuplicateSummary,
): { options: SweetAlertOptions; canView: boolean } {
  const canView =
    pendingDuplicate.canViewDuplicateRecord === true &&
    Boolean(pendingDuplicate.authorizedDestination);

  const items: string[] = [
    renderGridItem(
      "Previous Customer Name",
      pendingDuplicate.previousCustomerName,
    ),
    renderGridItem("Masked Mobile", pendingDuplicate.maskedMobile),
    renderGridItem(
      "Existing Duplicate Status",
      pendingDuplicate.existingDuplicateStatus,
    ),
    renderGridItem(
      "First Detection Date",
      formatDateValue(pendingDuplicate.firstDetectionDate),
    ),
    renderGridItem(
      "Previous Lead Status",
      pendingDuplicate.previousLeadStatus,
    ),
    renderGridItem(
      "Previous Assigned Agent",
      pendingDuplicate.previousAssignedAgent || "Unassigned",
    ),
  ];

  const permissionNoticeHtml = !canView
    ? `
      <p
        data-permission-notice="duplicate-record-restricted"
        style="margin:10px 0 0 0; padding:8px 10px; border-radius:8px; background:#f1f5f9; border:1px solid #cbd5e1; color:#475569; font-size:12px; line-height:1.45;"
      >
        This lead is assigned to another sales agent. You do not have permission to view this record.
      </p>
    `
    : "";

  const html = `
    <div style="text-align: left;">
      <p style="font-size:13px; color:#334155; margin:0 0 12px 0; line-height:1.45;">
        This customer already has a pending duplicate enquiry awaiting review.
      </p>
      ${buildResponsiveGridHtml(items)}
      ${permissionNoticeHtml}
    </div>
  `;

  const options: SweetAlertOptions = {
    title: '<span style="color:#0f172a; font-weight:800; font-size:19px;">Already in Duplicate Data</span>',
    html,
    background: "#ffffff",
    width: 620,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showConfirmButton: true,
    showCancelButton: true,
    confirmButtonText: "View Duplicate Record",
    cancelButtonText: "Close",
    focusCancel: !canView,
    confirmButtonColor: canView ? "#1d4ed8" : "#cbd5e1",
    cancelButtonColor: "#64748b",
    preConfirm: () => (canView ? true : false),
    didOpen: (popup) => {
      if (canView) return;
      const confirmBtn = popup.querySelector(
        ".swal2-confirm",
      ) as HTMLButtonElement | null;
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.setAttribute("disabled", "disabled");
        confirmBtn.setAttribute("aria-disabled", "true");
        confirmBtn.setAttribute("tabindex", "-1");
        confirmBtn.style.backgroundColor = "#cbd5e1";
        confirmBtn.style.color = "#64748b";
        confirmBtn.style.border = "1px solid #94a3b8";
        confirmBtn.style.cursor = "not-allowed";
        confirmBtn.style.opacity = "0.75";
        confirmBtn.style.boxShadow = "none";
      }
      popup.addEventListener("keydown", (event: KeyboardEvent) => {
        if (
          (event.key === "Enter" || event.key === " ") &&
          confirmBtn &&
          (event.target === confirmBtn || popup.ownerDocument?.activeElement === confirmBtn)
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      });
    },
  };

  return { options, canView };
}

/**
 * Displays "Already in Duplicate Data" when an unresolved pending duplicate already exists.
 */
export async function showPendingDuplicateExistsSweetAlert(params: {
  pendingDuplicate: PendingDuplicateSummary;
}): Promise<DuplicatePopupActionResult> {
  const { pendingDuplicate } = params;
  const { options, canView } =
    buildPendingDuplicateSwalOptions(pendingDuplicate);
  const res = await fireSwal(options);

  if (canView && res.isConfirmed && pendingDuplicate.authorizedDestination) {
    return {
      action: "view_duplicate",
      destination: pendingDuplicate.authorizedDestination,
    };
  }
  return { action: "close" };
}

/**
 * Displays controlled Identity Conflict summary (e.g. mobile & email matching different records or CRM employee).
 */
export async function showIdentityConflictSweetAlert(params: {
  message: string;
  mobileSummary?: DuplicateLeadSummary;
  emailSummary?: DuplicateLeadSummary;
}): Promise<DuplicatePopupActionResult> {
  const items: string[] = [];
  if (params.mobileSummary) {
    items.push(
      renderGridItem(
        "Mobile Match Customer",
        `${params.mobileSummary.customerName} (${params.mobileSummary.maskedMobile}) — ${params.mobileSummary.leadStatus} (${params.mobileSummary.assignedAgentName || "Unassigned"})`,
        true,
      ),
    );
  }
  if (params.emailSummary) {
    items.push(
      renderGridItem(
        "Email Match Customer",
        `${params.emailSummary.customerName} (${params.emailSummary.maskedMobile}) — ${params.emailSummary.leadStatus} (${params.emailSummary.assignedAgentName || "Unassigned"})`,
        true,
      ),
    );
  }

  const html = `
    <div style="text-align: left;">
      <p style="font-size:13px; color:#334155; margin:0 0 12px 0; line-height:1.45;">
        ${escapeHtml(params.message)}
      </p>
      ${items.length > 0 ? buildResponsiveGridHtml(items) : ""}
    </div>
  `;

  await fireSwal({
    title: '<span style="color:#b91c1c; font-weight:800; font-size:18px;">Identity Conflict Detected</span>',
    html,
    background: "#ffffff",
    width: 620,
    allowOutsideClick: false,
    allowEscapeKey: true,
    confirmButtonText: "Close",
    confirmButtonColor: "#475569",
  });

  return { action: "close" };
}

export async function showDuplicateAddedSuccessToast(): Promise<void> {
  await fireSwal({
    icon: "success",
    title: "Enquiry added to Duplicate Data successfully.",
    confirmButtonColor: "#1d4ed8",
    confirmButtonText: "OK",
  });
}
