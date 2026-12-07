import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enquiryService } from '../src/services/enquiry.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("Team Leader's Leads & Manager's Leads Categorization (UI & Service Integration)", () => {
  it('enquiryService.getEnquiries serializes managerLeadsOnly and assignedOnly filter params cleanly', async () => {
    const calls: string[] = [];
    const originalFetch = globalThis.fetch;

    (globalThis as any).fetch = async (url: string) => {
      calls.push(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            enquiries: [],
            pagination: { page: 1, limit: 10, totalCount: 0, totalPages: 1 }
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      await enquiryService.getEnquiries({
        managerLeadsOnly: true,
        status: 'ACTIVE',
        excludeCompletedDeals: true,
        page: 1,
        limit: 10
      });
      await enquiryService.getEnquiries({
        assignedOnly: true,
        unassigned: false,
        status: 'ACTIVE',
        excludeCompletedDeals: true,
        page: 1,
        limit: 10
      });

      assert.equal(calls.length, 2);
      assert.ok(calls[0].includes('managerLeadsOnly=true'));
      assert.ok(calls[0].includes('status=ACTIVE'));
      assert.ok(calls[0].includes('excludeCompletedDeals=true'));
      assert.ok(calls[1].includes('assignedOnly=true') && calls[1].includes('unassigned=false'));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("LeadsPage enforces current-owner separation between Team Leader's / Manager's Leads and Assigned Leads", () => {
    const leadsPageSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/leads/LeadsPage.tsx'),
      'utf8'
    );

    assert.ok(
      leadsPageSrc.includes("const isManagerRole = currentUser.role === 'MANAGER' || isTeamLeaderRole;"),
      'Enables Own Leads tab for both MANAGER and TEAM_LEADER'
    );
    assert.ok(
      leadsPageSrc.includes('{isTeamLeaderRole ? "Team Leader\'s Leads" : "Manager\'s Leads"}'),
      "Displays Team Leader's Leads for TEAM_LEADER and Manager's Leads for MANAGER"
    );
    assert.ok(
      leadsPageSrc.includes('managerLeadsOnly: true'),
      "Own Leads tab queries managerLeadsOnly: true"
    );
    assert.ok(
      leadsPageSrc.includes('return Boolean(assigneeId) && assigneeId === currentId;') &&
        !leadsPageSrc.includes('if (!rawAssignee) return true;'),
      "matchesManagerLeadScope strictly admits leads currently assigned to currentUser (never unassigned)"
    );
    assert.ok(
      leadsPageSrc.includes('matchesAssignedLeadScope') &&
        leadsPageSrc.includes('return Boolean(currentId) && assigneeId !== currentId;'),
      'Assigned Leads strictly excludes leads directly owned by the logged-in TL or Manager'
    );
    assert.ok(
      !leadsPageSrc.includes('<option value="UNASSIGNED">Unassigned Only</option>') &&
        !leadsPageSrc.includes('<option value="me">Admin Assigned to Me</option>'),
      'Removes stale Unassigned Only / Admin Assigned to Me dropdown options from Own Leads toolbar'
    );
    assert.ok(
      leadsPageSrc.includes("currentUser.role === 'MANAGER' ? rosterRes.data.teamLeaders || [] : []"),
      'Includes active Team Leaders in Manager Assigned Leads member filter'
    );
    assert.ok(
      leadsPageSrc.includes('setManagerLeads((prev) => prev.filter((l) => !assignedIds.has(l.id)))') &&
        leadsPageSrc.includes('setAssignedTotalCount((prev) => prev + removedFromManagerLeadsCount)'),
      'Assigning an own lead moves it optimistically out of Own Leads and increments Assigned Leads badge count'
    );
  });
});
