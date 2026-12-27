import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Lead Rejection UI: RejectedLeadTable component exists and exports properly", () => {
  const tablePath = path.join(__dirname, "../src/features/leads/components/RejectedLeadTable.tsx");
  assert.ok(fs.existsSync(tablePath), "RejectedLeadTable.tsx must exist");

  const content = fs.readFileSync(tablePath, "utf-8");
  assert.ok(content.includes("export const RejectedLeadTable"), "Exports RejectedLeadTable component");
});

test("Lead Rejection UI: RejectedLeadTable displays all 7 required columns and actions", () => {
  const tablePath = path.join(__dirname, "../src/features/leads/components/RejectedLeadTable.tsx");
  const content = fs.readFileSync(tablePath, "utf-8");

  // 1. Customer / Lead Name
  assert.ok(content.includes("Customer / Lead Name"), "Column 1: Customer / Lead Name is present");

  // 2. Assigned Sales Agent
  assert.ok(content.includes("Assigned Sales Agent"), "Column 2: Assigned Sales Agent is present");

  // 3. Previous Workflow Stage
  assert.ok(content.includes("Previous Stage"), "Column 3: Previous Stage is present");

  // 4. Rejection Reason
  assert.ok(content.includes("Rejection Reason"), "Column 4: Rejection Reason is present");

  // 5. Remarks
  assert.ok(content.includes("Remarks"), "Column 5: Remarks is present");

  // 6. Rejection Date & Time
  assert.ok(content.includes("Rejection Date"), "Column 6: Rejection Date is present");

  // 7. Action with View Details
  assert.ok(content.includes("Action"), "Column 7: Action is present");
  assert.ok(content.includes("View Details"), "Action button label is View Details");
  assert.ok(content.includes("onViewDetails"), "Calls onViewDetails callback on click");
});

test("Lead Rejection UI: LeadsPage integrates Active and Rejected tabs and URL params", () => {
  const pagePath = path.join(__dirname, "../src/features/leads/LeadsPage.tsx");
  assert.ok(fs.existsSync(pagePath), "LeadsPage.tsx must exist");

  const content = fs.readFileSync(pagePath, "utf-8");
  assert.ok(content.includes("Active Pipeline"), "Active Pipeline tab is present");
  assert.ok(content.includes("Rejected / Lost Leads"), "Rejected / Lost Leads tab is present");
  assert.ok(content.includes("RejectedLeadTable"), "Mounts RejectedLeadTable component");
  assert.ok(content.includes("useSearchParams"), "Uses useSearchParams for tab query param");
  assert.ok(content.includes("rejected: true"), "Queries backend for rejected leads");
});

test("Lead Rejection UI: LeadWorkflowPage implements Mark Rejected / Lost action, modal, and guards", () => {
  const pagePath = path.join(__dirname, "../src/features/sales-dashboard/LeadWorkflowPage.tsx");
  const content = fs.readFileSync(pagePath, "utf-8");

  // Mark Rejected / Lost Button
  assert.ok(content.includes("Mark Rejected / Lost"), "Action button to trigger rejection is present");

  // Rejection Dialog Modal
  assert.ok(content.includes("isRejectDialogOpen"), "Modal dialog state is managed");
  assert.ok(content.includes("PREDEFINED_REJECTION_REASONS"), "Loads predefined rejection reasons");
  assert.ok(content.includes("Mandatory Rejection Reason"), "Displays mandatory reason selector");

  // Remarks requirement for 'Other'
  assert.ok(content.includes("Mandatory for 'Other'") || content.includes("Mandatory for &apos;Other&apos;"), "Enforces mandatory remarks when Other is chosen");

  // Confirmation before submission
  assert.ok(content.includes("isRejectionConfirmed"), "Requires explicit user confirmation checkbox");
  assert.ok(content.includes("Confirm Rejection"), "Confirm Rejection action button is present");

  // Calls rejectLead service
  assert.ok(content.includes("enquiryService.rejectLead"), "Calls enquiryService.rejectLead on submit");

  // Banner for rejected lead
  assert.ok(content.includes("Lead Marked as Rejected / Lost"), "Displays persistent alert banner when lead is rejected");
  assert.ok(content.includes("lead.rejection?.reason"), "Displays saved rejection reason");
  assert.ok(content.includes("lead.rejection?.previousStage"), "Displays saved previous workflow stage");

  // Closed/Rejected guard in inline Follow-up & Next Action section
  assert.ok(
    (content.includes("isRejectedLead || lead.status === 'CLOSED'") ||
      content.includes('isRejectedLead || lead.status === "CLOSED"')) &&
      content.includes("New follow-up updates are disabled."),
    "Disables new follow-up updates when lead is closed or rejected"
  );
});

test("Lead Rejection UI: AdminDashboardPage displays separate Rejected and Deal Lost pipeline metrics", () => {
  const adminPagePath = path.join(__dirname, "../src/features/admin/AdminDashboardPage.tsx");
  const content = fs.readFileSync(adminPagePath, "utf-8");

  // Extract pipelineStageItems section to verify independent metrics and routes precisely
  const pipelineStart = content.indexOf("const pipelineStageItems = [");
  const pipelineEnd = content.indexOf("];", pipelineStart);
  assert.ok(pipelineStart !== -1 && pipelineEnd !== -1, "pipelineStageItems definition exists");
  const pipelineSection = content.slice(pipelineStart, pipelineEnd);

  // Obsolete combined card must not be present
  assert.ok(
    !pipelineSection.includes('label: "Rejected / Lost"'),
    "Obsolete combined Rejected / Lost metric card is replaced by separate metrics"
  );

  // Independent Deal Lost metric
  const dealLostBlockStart = pipelineSection.indexOf('testId: "pipeline-stage-deal-lost"');
  const rejectedBlockStart = pipelineSection.indexOf('testId: "pipeline-stage-rejected"');
  assert.ok(dealLostBlockStart !== -1, "Deal Lost pipeline metric exists independently");
  assert.ok(rejectedBlockStart !== -1, "Rejected pipeline metric exists independently");

  const dealLostBlock = pipelineSection.slice(dealLostBlockStart, rejectedBlockStart);
  const rejectedBlock = pipelineSection.slice(
    rejectedBlockStart,
    pipelineSection.indexOf('testId: "pipeline-stage-overdue-followups"')
  );

  assert.ok(
    dealLostBlock.includes('label: "Deal Lost"') &&
      dealLostBlock.includes("count: dealLostCount") &&
      dealLostBlock.includes("/leads?tab=rejected&closureType=DEAL_LOST"),
    "Deal Lost displays dynamic dealLostCount and navigates with closureType=DEAL_LOST filter"
  );
  assert.ok(
    rejectedBlock.includes('label: "Rejected"') &&
      rejectedBlock.includes("count: explicitRejectedCount") &&
      rejectedBlock.includes("/admin/leads?tab=rejected&closureType=REJECTED"),
    "Rejected displays dynamic explicitRejectedCount (not double-counting Deal Lost) and navigates with closureType=REJECTED filter"
  );
  assert.ok(
    content.includes("rejectedLeadCount") &&
      content.includes("explicitRejectedCount") &&
      content.includes("dealLostCount"),
    "AdminDashboardPage computes separate explicitRejectedCount and dealLostCount from summary"
  );
});

test("Lead Rejection UI: enquiryService defines rejectLead API and rejected query param", () => {
  const servicePath = path.join(__dirname, "../src/services/enquiry.service.ts");
  const content = fs.readFileSync(servicePath, "utf-8");

  assert.ok(content.includes("rejectLead("), "enquiryService defines rejectLead method");
  assert.ok(content.includes("/reject"), "Calls /reject endpoint");
  assert.ok(content.includes("rejected?: boolean"), "getEnquiries accepts rejected query param");
});

test("Lead Rejection UI: LeadsPage persists Rejected / Lost tab count on initial load and refresh", () => {
  const pagePath = path.join(__dirname, "../src/features/leads/LeadsPage.tsx");
  const content = fs.readFileSync(pagePath, "utf-8");

  // 1. Dedicated rejectedTotalCount state
  assert.ok(
    content.includes("rejectedTotalCount, setRejectedTotalCount"),
    "LeadsPage manages rejectedTotalCount state"
  );

  // 2. Initial data-loading effect calls fetchRejectedLeads on mount (independent of activeTab)
  const mountEffectSection = content.substring(
    content.indexOf("// Load tab-specific or badge summary data on mount"),
    content.indexOf("// Synchronize on reconnection")
  );
  assert.ok(
    mountEffectSection.includes("fetchRejectedLeads("),
    "Mount useEffect immediately calls fetchRejectedLeads() on page load"
  );
  assert.ok(
    mountEffectSection.includes("fetchDuplicateSummary()"),
    "Mount useEffect calls fetchDuplicateSummary()"
  );

  // 3. fetchRejectedLeads updates both rejectedLeads and rejectedTotalCount from backend pagination.total
  const fetchFnSection = content.substring(
    content.indexOf("const fetchRejectedLeads = useCallback"),
    content.indexOf("const fetchUnassignedLeads = useCallback")
  );
  assert.ok(
    fetchFnSection.includes("setRejectedTotalCount(total)"),
    "fetchRejectedLeads sets rejectedTotalCount from pagination metadata"
  );
  assert.ok(
    fetchFnSection.includes("setRejectedLeads(res.data.enquiries || [])"),
    "fetchRejectedLeads populates rejectedLeads list"
  );
  assert.ok(
    fetchFnSection.includes("res.data.pagination?.total"),
    "Extracts total persisted count from backend response pagination"
  );

  // 4. Tab badge displays rejectedTotalCount, never resetting to zero on refresh
  const tabBadgeSection = content.substring(
    content.indexOf("{/* 4. Rejected / Lost Leads Tab (All Roles) */}"),
    content.indexOf("{/* Main Tab Views */}")
  );
  assert.ok(
    tabBadgeSection.includes("{rejectedTotalCount}"),
    "Rejected tab button badge displays {rejectedTotalCount}"
  );
  assert.ok(
    !tabBadgeSection.includes("{rejectedLeads.length}"),
    "Tab badge does not rely solely on in-memory rejectedLeads.length"
  );

  // 5. Global handleRefreshAll refreshes fetchRejectedLeads
  const refreshAllSection = content.substring(
    content.indexOf("const handleRefreshAll = () => {"),
    content.indexOf("const isGlobalLoading =")
  );
  assert.ok(
    refreshAllSection.includes("fetchRejectedLeads("),
    "handleRefreshAll re-fetches rejected leads and count"
  );

  // 6. RejectedLeadTable receives totalCount
  assert.ok(
    content.includes("totalCount={rejectedTotalCount}"),
    "Passes totalCount={rejectedTotalCount} to RejectedLeadTable component"
  );
});

test("Lead Rejection UI: RejectedLeadTable supports totalCount in StatusBadge", () => {
  const tablePath = path.join(__dirname, "../src/features/leads/components/RejectedLeadTable.tsx");
  const content = fs.readFileSync(tablePath, "utf-8");

  assert.ok(
    content.includes("totalCount?: number"),
    "RejectedLeadTableProps defines optional totalCount"
  );
  assert.ok(
    content.includes("totalCount !== undefined ? totalCount : leads.length"),
    "StatusBadge displays totalCount when provided, falling back to leads.length"
  );
});
