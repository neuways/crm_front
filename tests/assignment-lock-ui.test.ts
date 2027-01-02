import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASSIGNMENT_LOCKED_MESSAGE,
  isLeadAssignmentLockedForSupervisor,
} from '../src/utils/leadAssignment.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const readSrc = (rel: string): string =>
  fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

test('Assignment Lock Utility: Enforces lock rules accurately for Manager, TL, and Admin', () => {
  const manager = { id: 'mgr-1', role: 'MANAGER' };
  const tl = { id: 'tl-1', role: 'TEAM_LEADER' };
  const admin = { id: 'admin-1', role: 'ADMIN' };

  assert.strictEqual(
    ASSIGNMENT_LOCKED_MESSAGE,
    'This lead is already assigned and cannot be reassigned.'
  );

  // Unassigned leads are unlocked for Manager & TL
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor({ assignedTo: null, isAssignmentLocked: false }, manager),
    false,
    'Unassigned lead is unlocked for Manager'
  );
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor({ assignedTo: null, isAssignmentLocked: false }, tl),
    false,
    'Unassigned lead is unlocked for Team Leader'
  );

  // Unlocked own-pool leads created by supervisor are eligible for initial assignment
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor(
      { assignedTo: 'mgr-1', createdById: 'mgr-1', isAssignmentLocked: false },
      manager
    ),
    false,
    'Manager own unlocked lead can be initially assigned'
  );
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor(
      { assignedTo: 'tl-1', createdById: 'tl-1', isAssignmentLocked: false },
      tl
    ),
    false,
    'TL own unlocked lead can be initially assigned'
  );

  // Explicitly locked leads (including self-locked or Admin/Manager-assigned to TL) are locked
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor(
      { assignedTo: 'tl-1', assignedBy: 'admin-1', isAssignmentLocked: true },
      tl
    ),
    true,
    'Admin-assigned lead held by TL is locked against TL transfer'
  );
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor(
      { assignedTo: 'tl-1', assignedBy: 'tl-1', isAssignmentLocked: true },
      tl
    ),
    true,
    'Self-locked lead held by TL is locked against subsequent transfer'
  );

  // Leads assigned to Sales Agents or Team Leaders are locked for both Manager & TL
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor({ assignedTo: { id: 'sales-1', role: 'SALES' } }, manager),
    true,
    'Sales-held lead is locked against Manager reassignment'
  );
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor({ assignedTo: { id: 'tl-1', role: 'TEAM_LEADER' } }, manager),
    true,
    'TL-held lead is locked against Manager reassignment'
  );
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor({ assignedTo: { id: 'sales-1', role: 'SALES' } }, tl),
    true,
    'Sales-held lead is locked against TL reassignment'
  );

  // Admin override remains unlocked
  assert.strictEqual(
    isLeadAssignmentLockedForSupervisor(
      { assignedTo: { id: 'sales-1', role: 'SALES' }, isAssignmentLocked: true },
      admin
    ),
    false,
    'Admin retains full assignment control'
  );
});

test('Frontend Assignment Lock UI: Hides/blocks Manager & TL reassignment while preserving initial assignment', () => {
  const newLeadTable = readSrc('features/sales-dashboard/components/NewLeadTable.tsx');
  const assignModal = readSrc('features/leads/components/AssignLeadModal.tsx');
  const leadsPage = readSrc('features/leads/LeadsPage.tsx');
  const mgrDash = readSrc('features/manager/ManagerDashboardPage.tsx');
  const followUpMgr = readSrc('features/sales-dashboard/components/SalesFollowUpManager.tsx');
  const teamPanel = readSrc('features/manager/components/TeamStrengthPanel.tsx');
  const mgrTeam = readSrc('features/manager/ManagerTeamPage.tsx');
  const reassignAgentModal = readSrc('features/manager/components/ReassignAgentLeadsModal.tsx');
  const reassignLeadModal = readSrc('features/manager/components/ReassignLeadModal.tsx');
  const assignLeadsPage = readSrc('features/manager/AssignLeadsPage.tsx');
  const adminDash = readSrc('features/admin/AdminDashboardPage.tsx');

  // 1. NewLeadTable hides Assign Lead on locked/already-assigned leads for BOTH Manager & TL
  assert.ok(
    newLeadTable.includes('isLeadAssignmentLockedForSupervisor') &&
      /auth\?\.user\?\.role\s*===\s*['"]MANAGER['"]/.test(newLeadTable),
    'NewLeadTable gates Assign Lead using shared lock check for both Manager & Team Leader'
  );

  // 2. AssignLeadModal shows self, TLs (for Manager), & active Sales Agents + blocks locked leads
  assert.ok(
    assignModal.includes('res.data.teamLeaders') &&
      assignModal.includes('hasLockedSelectedLead') &&
      assignModal.includes('ASSIGNMENT_LOCKED_MESSAGE') &&
      assignModal.includes('Yourself'),
    'AssignLeadModal includes TLs/Self/Sales dropdown and blocks locked leads with exact message'
  );

  // 3. LeadsPage, ManagerDashboardPage, SalesFollowUpManager, TeamStrengthPanel, ManagerTeamPage, ReassignAgentLeadsModal, AssignLeadsPage
  assert.ok(
    leadsPage.includes('ASSIGNMENT_LOCKED_MESSAGE') &&
      leadsPage.includes('isLeadAssignmentLockedForSupervisor'),
    'LeadsPage enforces assignment lock notice'
  );
  assert.ok(
    mgrDash.includes('ASSIGNMENT_LOCKED_MESSAGE') && !mgrDash.includes('onReassignClick='),
    'ManagerDashboardPage disables follow-up Reassign and enforces lock check'
  );
  assert.ok(
    followUpMgr.includes("viewerRole !== 'MANAGER'") &&
      followUpMgr.includes("viewerRole !== 'TEAM_LEADER'"),
    'SalesFollowUpManager hides Reassign action for both Manager & Team Leader'
  );
  assert.ok(
    teamPanel.includes("viewerRole !== 'MANAGER'") && teamPanel.includes('!isTeamLeader'),
    'TeamStrengthPanel hides peer agent Reassign button for both Manager & Team Leader'
  );
  assert.ok(
    mgrTeam.includes("viewerRole !== 'MANAGER'"),
    'ManagerTeamPage disables ReassignAgentLeadsModal for Manager'
  );
  assert.ok(
    reassignAgentModal.includes('ASSIGNMENT_LOCKED_MESSAGE') &&
      reassignAgentModal.includes('disabled={true}'),
    'ReassignAgentLeadsModal displays lock banner and disables submission'
  );
  assert.ok(
    reassignLeadModal.includes('isLeadAssignmentLockedForSupervisor') &&
      reassignLeadModal.includes('ASSIGNMENT_LOCKED_MESSAGE'),
    'ReassignLeadModal excludes locked leads cleanly'
  );
  assert.ok(
    assignLeadsPage.includes('!isTeamLeader && !isSupervisor') &&
      assignLeadsPage.includes('ASSIGNMENT_LOCKED_MESSAGE'),
    'AssignLeadsPage restricts Manager & Team Leader to eligible unassigned allocation'
  );

  // 4. Admin dashboard remains unaffected
  assert.ok(
    adminDash.includes('handleOpenQuickReassign') && adminDash.includes('onReassignClick'),
    'AdminDashboardPage retains existing Admin assignment controls'
  );
});
