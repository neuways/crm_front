/**
 * Neuways CRM - Team Leader (TEAM_LEADER) & 4-Level Hierarchy UI Tests
 *
 * Verifies:
 * 1. UserRole includes 'TEAM_LEADER' across client types
 * 2. AppSidebar defines teamLeaderNavItems (/team-leader/*), role headers & preserves Manager items
 * 3. AppRoutes registers /team-leader/* protected routes reusing Manager dashboard/team/leads pages
 * 4. LoginPage, ProtectedRoute & AuthorizedLandingPage isolate and route TEAM_LEADER cleanly
 * 5. Admin UI supports creating, listing, filtering & editing TEAM_LEADER + UNASSIGNED supervisors
 * 6. Manager/TL shared UI hides lead reassignment from TEAM_LEADER while keeping Manager hierarchy assignment & CSV export
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');

test('Types: UserRole and User payloads include TEAM_LEADER and hierarchy fields', () => {
  const authTypes = readSrc('types/auth.types.ts');
  const userTypes = readSrc('types/user.types.ts');
  const enquiryTypes = readSrc('types/enquiry.types.ts');

  assert.ok(authTypes.includes("'TEAM_LEADER'") || authTypes.includes('"TEAM_LEADER"'), 'auth.types.ts defines TEAM_LEADER');
  assert.ok(userTypes.includes("'TEAM_LEADER'"), 'user.types.ts defines TEAM_LEADER');
  assert.ok(enquiryTypes.includes('teamLeaders?: EligibleAgentSummary[]'), 'GetTeamRosterResponse exposes teamLeaders');
  assert.ok(enquiryTypes.includes('managerRole?: string | null'), 'EligibleAgentSummary exposes managerRole');
});

test('Sidebar & Routing: TEAM_LEADER navigation and protected /team-leader/* routes reuse Manager structure', () => {
  const sidebar = readSrc('components/layout/AppSidebar.tsx');
  const routes = readSrc('routes/AppRoutes.tsx');
  const protectedRoute = readSrc('components/auth/ProtectedRoute.tsx');
  const loginPage = readSrc('features/auth/LoginPage.tsx');
  const landing = readSrc('features/auth/AuthorizedLandingPage.tsx');

  const expectedTlPaths = [
    '/team-leader/dashboard',
    '/team-leader/team-performance',
    '/team-leader/leads',
    '/team-leader/follow-ups/pending',
    '/team-leader/follow-ups/future',
    '/team-leader/completed-deals',
    '/team-leader/rejected-deals',
    '/team-leader/activities',
    '/notifications',
  ];
  for (const p of expectedTlPaths) {
    assert.ok(sidebar.includes(`"${p}"`), `AppSidebar includes TL route: ${p}`);
  }
  assert.ok(!sidebar.includes('path: "/team-leader/team"'), 'AppSidebar removes legacy /team-leader/team');
  assert.ok(sidebar.includes('teamLeaderNavItems'), 'AppSidebar defines teamLeaderNavItems');
  assert.ok(sidebar.includes('Team Leader Navigation'), 'AppSidebar displays Team Leader Navigation');
  assert.ok(sidebar.includes('Manager Navigation'), 'AppSidebar preserves Manager Navigation');

  assert.ok(
    routes.includes("user?.role === 'TEAM_LEADER'") && routes.includes("return '/team-leader/dashboard'"),
    'AppRoutes redirects TEAM_LEADER root to /team-leader/dashboard'
  );
  assert.ok(routes.includes("allowedRoles={['TEAM_LEADER']}"), 'AppRoutes guards /team-leader/* routes');
  assert.ok(routes.includes('path="team-leader/dashboard"'), 'AppRoutes registers team-leader/dashboard');
  assert.ok(routes.includes('path="team-leader/team-performance"'), 'AppRoutes registers team-leader/team-performance');
  assert.ok(routes.includes('<Navigate to="/team-leader/team-performance" replace />'), 'AppRoutes redirects legacy team-leader/team to /team-leader/team-performance');
  assert.ok(routes.includes('ManagerDashboardPage'), 'TEAM_LEADER reuses ManagerDashboardPage');
  assert.ok(!routes.includes('ManagerTeamPage'), 'AppRoutes removes legacy ManagerTeamPage');

  assert.ok(protectedRoute.includes('/team-leader/dashboard'), 'ProtectedRoute knows TL dashboard fallback');
  assert.ok(loginPage.includes('/team-leader/dashboard'), 'LoginPage redirects TL cleanly');
  assert.ok(landing.includes('/team-leader/dashboard'), 'AuthorizedLandingPage supports TL actions');
});

test('Admin Provisioning UI: Supports TEAM_LEADER role creation, filtering, editing, and UNASSIGNED option', () => {
  const adminDash = readSrc('features/admin/AdminDashboardPage.tsx');
  const empMgmt = readSrc('features/admin/EmployeeManagementPage.tsx');
  const addModal = readSrc('features/admin/components/AddEmployeeModal.tsx');
  const addPage = readSrc('features/admin/AddEmployeePage.tsx');
  const editModal = readSrc('features/admin/components/EditEmployeeModal.tsx');

  assert.ok(adminDash.includes('TEAM_LEADER'), 'AdminDashboardPage tracks Team Leaders');
  assert.ok(empMgmt.includes('TEAM_LEADER'), 'EmployeeManagementPage filters & badges TEAM_LEADER');
  assert.ok(addModal.includes('TEAM_LEADER') && addModal.includes('UNASSIGNED'), 'AddEmployeeModal supports TL & UNASSIGNED');
  assert.ok(addPage.includes('TEAM_LEADER') && addPage.includes('UNASSIGNED'), 'AddEmployeePage supports TL & UNASSIGNED');
  assert.ok(editModal.includes('TEAM_LEADER') && editModal.includes('teamLeaders'), 'EditEmployeeModal supports TL editing');
});

test('Team Leader Non-Reassignment & Hierarchy Controls: UI prevents TL reassigning assigned leads', () => {
  const mgrDash = readSrc('features/manager/ManagerDashboardPage.tsx');
  const teamPerfPage = readSrc('features/team-performance/TeamPerformancePage.tsx');
  const assignAgentModal = readSrc('features/manager/components/AssignAgentModal.tsx');
  const removeAgentModal = readSrc('features/manager/components/RemoveTeamAgentModal.tsx');
  const newLeadTable = readSrc('features/sales-dashboard/components/NewLeadTable.tsx');
  const followUpMgr = readSrc('features/sales-dashboard/components/SalesFollowUpManager.tsx');
  const assignLeadsPage = readSrc('features/manager/AssignLeadsPage.tsx');
  const leadsPage = readSrc('features/leads/LeadsPage.tsx');

  assert.ok(
    mgrDash.includes('isTeamLeader') &&
      mgrDash.includes('viewerRole="TEAM_LEADER"') &&
      mgrDash.includes('viewerRole="MANAGER"'),
    'ManagerDashboardPage supports both TEAM_LEADER and MANAGER views cleanly'
  );
  assert.ok(
    (newLeadTable.includes("auth?.user?.role === 'TEAM_LEADER'") ||
      newLeadTable.includes('auth?.user?.role === "TEAM_LEADER"')) &&
      newLeadTable.includes('isLeadAssignableForViewer'),
    'NewLeadTable hides assign action from TEAM_LEADER on already-assigned leads'
  );
  assert.ok(
    followUpMgr.includes("viewerRole !== 'TEAM_LEADER'"),
    'SalesFollowUpManager hides Reassign action for TEAM_LEADER'
  );
  assert.ok(
    assignLeadsPage.includes('!isTeamLeader') && assignLeadsPage.includes('/team-leader/team-performance'),
    'AssignLeadsPage disables Assigned Leads reassignment tab for TEAM_LEADER and links to Team Performance'
  );
  assert.ok(
    leadsPage.includes("ASSIGNMENT_LOCKED_MESSAGE") &&
      leadsPage.includes("isLeadAssignmentLockedForSupervisor") &&
      leadsPage.includes("isTeamLeaderRole || isManagerRole"),
    'LeadsPage guards against TL and Manager reassigning already-assigned leads'
  );
  assert.ok(
    removeAgentModal.includes('if (isTeamLeader) return []'),
    'RemoveTeamAgentModal disables peer-agent lead reassignment for TEAM_LEADER'
  );
  assert.ok(
    teamPerfPage.includes('viewerRole={supervisorRole}') &&
      assignAgentModal.includes('TEAM_LEADERS') &&
      assignAgentModal.includes('supervisorId'),
    'TeamPerformancePage & AssignAgentModal allow Manager to assign TLs and organize Sales under TLs'
  );
});
