/**
 * Neuways CRM - Current Stage Display Accuracy Regression Tests
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  JOURNEY_STAGE_FILTER_OPTIONS,
  getWorkflowStageMeta,
  normalizeJourneyStageKey,
  resolveAuthoritativeJourneyStageKey,
  resolveLeadDisplayStageMeta,
} from "../src/utils/followUpOutcome.js";
import { mapEnquiryToNewLeadItem } from "../src/features/sales-dashboard/hooks/useSalesDashboard.js";
import {
  matchesGlobalFilter,
  matchesTableFilters,
} from "../src/features/sales-dashboard/utils/dashboardFilters.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("Resolves all 9 customer journey stages accurately even when legacy currentStage is FOLLOW_UP", () => {
  // Untouched legacy FOLLOW_UP with no outcome/interaction resolves to canonical "New Lead" (no generic Follow-up stage).
  assert.strictEqual(
    resolveLeadDisplayStageMeta({ currentStage: "FOLLOW_UP" }).label,
    "New Lead",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      lastFollowUpOutcome: "CONNECTED",
    }).label,
    "Connected & Discussed",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      journeyProgress: 20,
      journeyProgressStage: "Details Shared",
    }).label,
    "Details Shared",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      meetingPlan: { meetingDate: "2026-12-28", status: "SCHEDULED" },
    }).label,
    "Meeting Planned",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      meetingPlan: { meetingDate: "2026-12-20", isCompleted: true },
    }).label,
    "Meeting Done",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      siteVisitPlan: { siteVisitDate: "2026-12-29", status: "SCHEDULED" },
    }).label,
    "Site Visit Planned",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      siteVisitPlan: { siteVisitDate: "2026-12-21", isCompleted: true },
    }).label,
    "Site Visit Done",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      negotiation: { quotedPrice: 8500000 },
    }).label,
    "Negotiation",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta({
      currentStage: "FOLLOW_UP",
      dealDone: { isConfirmed: true },
    }).label,
    "Deal Done",
  );
});

test("Temporary call outcomes (NO_ANSWER, SWITCHED_OFF, CALL_BACK_REQUESTED, OTHER) never downgrade or falsely promote stage", () => {
  // Fresh lead with only NO_ANSWER stays Follow-up
  assert.strictEqual(
    resolveAuthoritativeJourneyStageKey({
      currentStage: "FOLLOW_UP",
      lastFollowUpOutcome: "NO_ANSWER",
    }),
    "FOLLOW_UP",
  );
  assert.strictEqual(
    resolveAuthoritativeJourneyStageKey({
      currentStage: "FOLLOW_UP",
      lastFollowUpOutcome: "SWITCHED_OFF",
    }),
    "FOLLOW_UP",
  );
  assert.strictEqual(
    resolveAuthoritativeJourneyStageKey({
      currentStage: "FOLLOW_UP",
      lastFollowUpOutcome: "CALL_BACK_REQUESTED",
    }),
    "FOLLOW_UP",
  );

  // Advanced lead with subsequent NO_ANSWER / SWITCHED_OFF keeps advanced stage
  const meetingLead = {
    currentStage: "FOLLOW_UP",
    lastFollowUpOutcome: "NO_ANSWER" as const,
    journeyProgress: 30,
    journeyProgressStage: "Meeting Planned",
    journeyMilestones: [
      {
        key: "MEETING_SCHEDULED" as const,
        label: "Meeting Planned",
        percentage: 30,
        completedAt: "2026-12-20T10:00:00Z",
      },
    ],
  };
  assert.strictEqual(
    resolveAuthoritativeJourneyStageKey(meetingLead),
    "MEETING_SCHEDULED",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta(meetingLead).label,
    "Meeting Planned",
  );

  const negotiationLead = {
    currentStage: "FOLLOW_UP",
    lastFollowUpOutcome: "SWITCHED_OFF" as const,
    negotiation: { finalNegotiatedAmount: 9000000 },
  };
  assert.strictEqual(
    resolveAuthoritativeJourneyStageKey(negotiationLead),
    "NEGOTIATION",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta(negotiationLead).label,
    "Negotiation",
  );
});

test("getWorkflowStageMeta never blindly defaults unrecognized stage strings to 'Follow-up'", () => {
  const unknown = getWorkflowStageMeta("CUSTOM_EXTERNAL_STAGE");
  assert.strictEqual(unknown.label, "Custom External Stage");
  assert.notStrictEqual(unknown.label, "Follow-up");
  assert.strictEqual(
    normalizeJourneyStageKey("MEETING_PLAN"),
    "MEETING_SCHEDULED",
  );
  assert.strictEqual(
    normalizeJourneyStageKey("02. Meeting Plan"),
    "MEETING_SCHEDULED",
  );
  assert.strictEqual(
    normalizeJourneyStageKey("SITE_VISIT_PLAN"),
    "SITE_VISIT_PLANNED",
  );
  assert.strictEqual(
    normalizeJourneyStageKey("03. Site Visit Plan"),
    "SITE_VISIT_PLANNED",
  );
});

test("mapEnquiryToNewLeadItem preserves meetingPlan/siteVisitPlan and stage filters match displayed stage", () => {
  const item = mapEnquiryToNewLeadItem(
    {
      _id: "lead-1",
      id: "lead-1",
      name: "Priya Sharma",
      mobile: "9876543210",
      status: "ACTIVE",
      currentStage: "FOLLOW_UP",
      lastFollowUpOutcome: "NO_ANSWER",
      siteVisitPlan: {
        siteVisitDate: "2026-12-28",
        status: "SCHEDULED",
        isCompleted: false,
      },
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-23T10:00:00Z",
    } as any,
    0,
  );
  assert.ok(
    item.siteVisitPlan?.siteVisitDate === "2026-12-28",
    "siteVisitPlan preserved on NewLeadItem",
  );
  assert.strictEqual(
    resolveLeadDisplayStageMeta(item).label,
    "Site Visit Planned",
  );

  // Both canonical and legacy alias filters match consistently
  assert.strictEqual(
    matchesTableFilters(item, {
      stage: "SITE_VISIT_PLANNED",
      status: "ALL",
      agent: "ALL",
      followUp: "ALL",
    }),
    true,
  );
  assert.strictEqual(
    matchesTableFilters(item, {
      stage: "SITE_VISIT_PLAN",
      status: "ALL",
      agent: "ALL",
      followUp: "ALL",
    }),
    true,
  );
  assert.strictEqual(
    matchesTableFilters(item, {
      stage: "FOLLOW_UP",
      status: "ALL",
      agent: "ALL",
      followUp: "ALL",
    }),
    false,
  );
  assert.strictEqual(matchesGlobalFilter(item, "site visit planned"), true);
  assert.strictEqual(JOURNEY_STAGE_FILTER_OPTIONS.length, 9);
});

test("All shared UI views use resolveLeadDisplayStageMeta and LeadsPage refreshes on follow-up updates", () => {
  const filesToCheck = [
    "features/sales-dashboard/components/NewLeadTable.tsx",
    "features/sales-dashboard/LeadWorkflowPage.tsx",
    "features/sales-dashboard/components/QuickCallLogModal.tsx",
    "features/sales-dashboard/components/FollowUpUpdateForm.tsx",
    "features/manager/AssignLeadsPage.tsx",
    "features/manager/components/AssignAgentModal.tsx",
  ];
  for (const rel of filesToCheck) {
    const src = fs.readFileSync(path.join(CLIENT_SRC, rel), "utf-8");
    assert.ok(
      src.includes("resolveLeadDisplayStageMeta"),
      `${rel} must use resolveLeadDisplayStageMeta`,
    );
  }
  const leadsPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf-8",
  );
  assert.ok(
    leadsPage.includes("nueways:followup-updated"),
    "LeadsPage listens for follow-up updates for immediate stage refresh",
  );
});
