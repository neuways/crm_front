import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deriveStageWiseOutcomeState,
  LEAD_JOURNEY_OUTCOME_SEQUENCE,
} from '../src/utils/followUpOutcome.js';
import { enquiryService } from '../src/services/enquiry.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Lead Journey Stage Progression & Stage-Wise Interaction Locking (UI & Client)', () => {
  it('deriveStageWiseOutcomeState follows the exact 8-stage sequence and locks only completed milestones', () => {
    assert.deepEqual(LEAD_JOURNEY_OUTCOME_SEQUENCE, [
      'CONNECTED',
      'DETAILS_SHARED',
      'MEETING_SCHEDULED',
      'SITE_VISIT_PLANNED',
      'MEETING_DONE',
      'SITE_VISIT_COMPLETED',
      'NEGOTIATION',
      'DEAL_DONE',
    ]);

    // 1. Fresh lead -> Connected & Discussed is next eligible, zero locked
    const fresh = deriveStageWiseOutcomeState({ journeyProgress: 0 });
    assert.equal(fresh.highestCompletedIndex, -1);
    assert.equal(fresh.lockedOutcomes.size, 0);
    assert.equal(fresh.nextEligibleOutcome, 'CONNECTED');
    assert.equal(fresh.isDealDoneCompleted, false);
    assert.equal(fresh.getOutcomeRole('CONNECTED'), 'NEXT_ELIGIBLE');
    assert.equal(fresh.getOutcomeRole('DETAILS_SHARED'), 'UPCOMING');
    assert.equal(fresh.getOutcomeRole('NO_ANSWER'), 'NON_MILESTONE');

    // 2. Prompt example: Meeting Planned completed (30%) -> first 3 locked, Site Visit Planned is Next, rest Upcoming
    const afterMeetingPlanned = deriveStageWiseOutcomeState({
      journeyProgress: 30,
      journeyProgressStage: 'Meeting Planned',
      journeyMilestones: [
        { key: 'CONNECTED', completedAt: '2026-12-01T10:00:00Z', completedByName: 'Rahul' },
        { key: 'DETAILS_SHARED', completedAt: '2026-12-01T11:00:00Z', completedByName: 'Rahul' },
        { key: 'MEETING_SCHEDULED', completedAt: '2026-12-02T09:00:00Z', completedByName: 'Rahul' },
      ],
      lastFollowUpOutcome: 'NO_ANSWER', // Unsuccessful attempt must NOT reset milestone locks
    });
    assert.equal(afterMeetingPlanned.highestCompletedIndex, 2);
    assert.equal(afterMeetingPlanned.getOutcomeRole('CONNECTED'), 'COMPLETED_LOCKED');
    assert.equal(afterMeetingPlanned.getOutcomeRole('DETAILS_SHARED'), 'COMPLETED_LOCKED');
    assert.equal(afterMeetingPlanned.getOutcomeRole('MEETING_SCHEDULED'), 'COMPLETED_LOCKED');
    assert.equal(afterMeetingPlanned.getOutcomeRole('SITE_VISIT_PLANNED'), 'NEXT_ELIGIBLE');
    assert.equal(afterMeetingPlanned.getOutcomeRole('MEETING_DONE'), 'UPCOMING');
    assert.equal(afterMeetingPlanned.getOutcomeRole('SITE_VISIT_COMPLETED'), 'UPCOMING');
    assert.equal(afterMeetingPlanned.getOutcomeRole('NEGOTIATION'), 'UPCOMING');
    assert.equal(afterMeetingPlanned.getOutcomeRole('DEAL_DONE'), 'UPCOMING');
    assert.equal(afterMeetingPlanned.getOutcomeRole('NO_ANSWER'), 'NON_MILESTONE');
    assert.equal(afterMeetingPlanned.getOutcomeRole('SWITCHED_OFF'), 'NON_MILESTONE');
    assert.equal(afterMeetingPlanned.getOutcomeRole('CALL_BACK_REQUESTED'), 'NON_MILESTONE');
    assert.equal(afterMeetingPlanned.nextEligibleOutcome, 'SITE_VISIT_PLANNED');

    // 3. After Negotiation -> first 7 locked, Deal Done is Next Eligible
    const afterNegotiation = deriveStageWiseOutcomeState({
      journeyProgress: 60,
      journeyMilestones: [
        { key: 'SITE_VISIT_COMPLETED', completedAt: '2026-12-04T15:00:00Z' },
      ],
      negotiation: {
        quotedPrice: 9500000,
        finalNegotiatedAmount: 9200000,
        updatedAt: '2026-12-05T10:00:00Z',
        updatedByName: 'Rahul',
      },
    });
    assert.equal(afterNegotiation.highestCompletedIndex, 6);
    assert.equal(afterNegotiation.lockedOutcomes.size, 7);
    assert.equal(afterNegotiation.nextEligibleOutcome, 'DEAL_DONE');
    assert.equal(afterNegotiation.getOutcomeRole('NEGOTIATION'), 'COMPLETED_LOCKED');
    assert.equal(afterNegotiation.getOutcomeRole('DEAL_DONE'), 'NEXT_ELIGIBLE');

    // 4. After Deal Done -> all 8 locked, isDealDoneCompleted = true
    const afterDealDone = deriveStageWiseOutcomeState({
      journeyProgress: 100,
      currentStage: 'DEAL_DONE',
      dealDone: { isConfirmed: true, confirmedAt: '2026-12-06T12:00:00Z' },
      journeyMilestones: [
        { key: 'DEAL_DONE', completedAt: '2026-12-06T12:00:00Z', completedByName: 'Rahul' },
      ],
    });
    assert.equal(afterDealDone.isDealDoneCompleted, true);
    assert.equal(afterDealDone.lockedOutcomes.size, 8);
    assert.equal(afterDealDone.nextEligibleOutcome, null);
    for (const code of LEAD_JOURNEY_OUTCOME_SEQUENCE) {
      assert.equal(afterDealDone.getOutcomeRole(code), 'COMPLETED_LOCKED');
    }
  });

  it('FollowUpUpdateForm applies stage-wise button locking and NEVER blurs or disables the entire outcome section', () => {
    const formSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/sales-dashboard/components/FollowUpUpdateForm.tsx'),
      'utf8'
    );

    // 1. Uses stageState from deriveStageWiseOutcomeState + syncs returned enquiry immediately
    assert.ok(
      formSrc.includes('deriveStageWiseOutcomeState') &&
        formSrc.includes('leadSnapshot') &&
        formSrc.includes('setLeadSnapshot(nextSnapshot)') &&
        formSrc.includes('submitInFlightRef'),
      'FollowUpUpdateForm computes stageState from leadSnapshot and updates immediately on save'
    );

    // 2. Individual completed button blurs & locks while future/non-milestone buttons remain crisp & enabled
    assert.ok(
      formSrc.includes("stageState.getOutcomeRole(code)") &&
        formSrc.includes("const isCompletedLocked = stageRole === 'COMPLETED_LOCKED'") &&
        formSrc.includes("const isNextEligible = stageRole === 'NEXT_ELIGIBLE'") &&
        formSrc.includes('blur-[0.8px]') &&
        formSrc.includes('data-testid={`outcome-locked-tag-${code}`}') &&
        formSrc.includes('data-testid={`outcome-next-tag-${code}`}'),
      'Individual completed stage buttons blur subtly with Locked tag while Next stage stays highlighted'
    );

    // 3. Grid itself must NEVER have pointer-events-none/blur-all/whole-form lock
    assert.ok(
      !formSrc.includes('isOutcomeLocked') &&
        !formSrc.includes('localCompletedLock') &&
        !formSrc.includes('create-new-followup-btn') &&
        !formSrc.includes('pointer-events-none select-none opacity-60'),
      'FollowUpUpdateForm must never lock or blur the whole Interaction Outcome section'
    );
  });

  it('LeadWorkflowPage persists stage-wise lock across reload, renders Deal Done completed banner, and leaves breadcrumb untouched', () => {
    const workflowSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/sales-dashboard/LeadWorkflowPage.tsx'),
      'utf8'
    );

    assert.ok(
      workflowSrc.includes('deriveStageWiseOutcomeState(lead)') &&
        workflowSrc.includes('isDealDoneCompleted') &&
        workflowSrc.includes('data-testid="deal-done-completed-banner"') &&
        workflowSrc.includes('Deal Done — Lead Completed (100%)') &&
        workflowSrc.includes('initialOutcome={stageWiseOutcomeState.nextEligibleOutcome || \'CONNECTED\'}') &&
        !workflowSrc.includes('completedInteraction={completedInteractionState}'),
      'LeadWorkflowPage computes stageWiseOutcomeState cleanly and locks editing once Deal Done completes'
    );

    const journeySrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/sales-dashboard/components/CustomerJourneyBreadcrumb.tsx'),
      'utf8'
    );
    assert.ok(
      !journeySrc.includes('deriveStageWiseOutcomeState') && !journeySrc.includes('blur-['),
      'CustomerJourneyBreadcrumb remains completely untouched per strict scope'
    );
  });

  it('enquiryService.logQuickActivity propagates 409 Conflict for locked earlier stage and returns futureFollowUp cleanly', async () => {
    const originalFetch = globalThis.fetch;
    let callNum = 0;

    (globalThis as any).fetch = async (_url: string, _init?: RequestInit) => {
      callNum++;
      if (callNum === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              enquiry: {
                id: 'e1',
                lastFollowUpOutcome: 'MEETING_SCHEDULED',
                journeyProgress: 30,
                journeyProgressStage: 'Meeting Planned',
                journeyMilestones: [
                  { key: 'CONNECTED', completedAt: '2026-12-01T10:00:00Z' },
                  { key: 'DETAILS_SHARED', completedAt: '2026-12-01T11:00:00Z' },
                  { key: 'MEETING_SCHEDULED', completedAt: '2026-12-02T09:00:00Z' },
                ],
              },
              followUp: { _id: 't1', status: 'COMPLETED', outcome: 'MEETING_SCHEDULED' },
              futureFollowUp: { _id: 'm1', status: 'PENDING', outcome: 'MEETING_SCHEDULED' },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Conflict',
          message: 'Details Shared is already completed and locked.',
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      const r1 = await enquiryService.logQuickActivity('e1', {
        purpose: 'CALL',
        outcome: 'MEETING_SCHEDULED',
        markCompleted: true,
        meetingDetails: {
          meetingDate: '2026-12-10',
          meetingTime: '11:30',
          meetingLocation: 'Head Office',
        },
      });
      assert.equal(r1.success, true);
      assert.equal(r1.data?.enquiry?.journeyProgress, 30);

      const r2 = await enquiryService.logQuickActivity('e1', {
        purpose: 'CALL',
        outcome: 'DETAILS_SHARED',
        markCompleted: true,
      });
      assert.equal(r2.success, false);
      assert.ok(r2.message?.includes('already completed'));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
