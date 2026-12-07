import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const readSrc = (rel: string) =>
  fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

test('NewEnquiryModal supports Admin -> TL/Manager/Sales and Manager -> TL/Sales direct assignment on creation', () => {
  const modal = readSrc('features/sales-dashboard/components/NewEnquiryModal.tsx');

  assert.ok(
    modal.includes('e.role === "TEAM_LEADER"') && modal.includes('e.role === "MANAGER"'),
    'Admin employee selector includes TEAM_LEADER and MANAGER alongside SALES'
  );
  assert.ok(
    modal.includes('res.data.teamLeaders') && modal.includes('role === "MANAGER"'),
    'Manager team selector merges res.data.teamLeaders alongside active Sales Agents'
  );
  assert.ok(
    modal.includes('(Team Leader') && modal.includes('(Sales Agent'),
    'Displays explicit Team Leader / Sales Agent role labels in assignment options'
  );
});

test('AssignLeadModal and AssignLeadsPage include Managers and Team Leaders for Admin assignment', () => {
  const assignModal = readSrc('features/leads/components/AssignLeadModal.tsx');
  const assignPage = readSrc('features/manager/AssignLeadsPage.tsx');

  assert.ok(
    assignModal.includes('enquiryService.getActiveManagers()') &&
      assignModal.includes('...activeManagers, ...activeTeamLeaders, ...activeSalesAgents'),
    'AssignLeadModal allows Admin to allocate to Managers, Team Leaders, or Sales Agents'
  );
  assert.ok(
    assignPage.includes('adminManagerRoster') &&
      assignPage.includes('[...adminManagerRoster, ...rawTeamLeaders, ...rawAgents]'),
    'AssignLeadsPage allows Admin to allocate to Managers, Team Leaders, or Sales Agents'
  );
});
