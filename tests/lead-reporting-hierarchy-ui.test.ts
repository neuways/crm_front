import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveLeadHierarchyDisplay } from '../src/utils/leadHierarchy.js';
import { LeadHierarchyDisplay } from '../src/components/ui/LeadHierarchyDisplay.js';
import { NewLeadTable } from '../src/features/sales-dashboard/components/NewLeadTable.js';
import { AuthContext } from '../src/context/AuthContext.js';
import type { NewLeadItem } from '../src/features/sales-dashboard/types/dashboard.types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const readSrc = (rel: string) =>
  fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

const stripTags = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const makeAuthValue = (role: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES') => ({
  user: {
    id: `user-${role.toLowerCase()}`,
    name: `${role} User`,
    email: `${role.toLowerCase()}@nueways.com`,
    role,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  isAuthenticated: true,
  isLoading: false,
  login: async () => ({ success: true }),
  logout: () => {},
});

test('Case 1: Sales Agent under Team Leader & Manager displays Sales, TL, and Manager accurately', () => {
  const lead = {
    id: 'lead-mohan',
    name: 'Mohan Das',
    assignedTo: {
      id: 'sales-vijay',
      name: 'Vijay',
      role: 'SALES',
      teamLeaderName: 'Santosh Kumar',
      reportingManagerName: 'Muskan Verma',
      managerName: 'Muskan Verma',
      managerRole: 'MANAGER',
    },
    reportingHierarchy: {
      assignedUserRole: 'SALES',
      salesAgent: { id: 'sales-vijay', name: 'Vijay', role: 'SALES' },
      teamLeader: { id: 'tl-santosh', name: 'Santosh Kumar', role: 'TEAM_LEADER' },
      manager: { id: 'mgr-muskan', name: 'Muskan Verma', role: 'MANAGER' },
    },
  };

  const resolved = resolveLeadHierarchyDisplay(lead);
  assert.equal(resolved.salesAgentName, 'Vijay');
  assert.equal(resolved.teamLeaderName, 'Santosh Kumar');
  assert.equal(resolved.managerName, 'Muskan Verma');

  const html = renderToStaticMarkup(React.createElement(LeadHierarchyDisplay, { lead, variant: 'badges' }));
  const text = stripTags(html);
  assert.ok(text.includes('Sales: Vijay'), `Expected Sales: Vijay in "${text}"`);
  assert.ok(text.includes('TL: Santosh Kumar'), `Expected TL: Santosh Kumar in "${text}"`);
  assert.ok(text.includes('Manager: Muskan Verma'), `Expected Manager: Muskan Verma in "${text}"`);
  assert.ok(!/Manager:\s*Santosh Kumar|Mgr:\s*Santosh Kumar/i.test(text), 'Must NEVER display TL Santosh Kumar as Manager');
});

test('Case 2: Lead assigned directly to Team Leader shows TL and Manager without inventing a Sales Agent', () => {
  const lead = {
    id: 'lead-munna',
    name: 'Munna Sharma',
    assignedTo: {
      id: 'tl-santosh',
      name: 'Santosh Kumar',
      role: 'TEAM_LEADER',
      teamLeaderName: 'Santosh Kumar',
      reportingManagerName: 'Muskan Verma',
      managerName: 'Muskan Verma',
      managerRole: 'MANAGER',
    },
    reportingHierarchy: {
      assignedUserRole: 'TEAM_LEADER',
      salesAgent: null,
      teamLeader: { id: 'tl-santosh', name: 'Santosh Kumar', role: 'TEAM_LEADER' },
      manager: { id: 'mgr-muskan', name: 'Muskan Verma', role: 'MANAGER' },
    },
  };

  const resolved = resolveLeadHierarchyDisplay(lead);
  assert.equal(resolved.salesAgentName, null);
  assert.equal(resolved.teamLeaderName, 'Santosh Kumar');
  assert.equal(resolved.managerName, 'Muskan Verma');

  const text = stripTags(
    renderToStaticMarkup(React.createElement(LeadHierarchyDisplay, { lead, variant: 'badges' }))
  );
  assert.ok(!text.includes('Sales:'), `Must not invent Sales Agent in "${text}"`);
  assert.ok(text.includes('TL: Santosh Kumar'), `Expected TL: Santosh Kumar in "${text}"`);
  assert.ok(text.includes('Manager: Muskan Verma'), `Expected Manager: Muskan Verma in "${text}"`);
});

test('Case 3: Lead assigned directly to Manager displays Manager only without Sales Agent or TL', () => {
  const lead = {
    id: 'lead-mgr-direct',
    name: 'Direct Manager Lead',
    assignedTo: {
      id: 'mgr-muskan',
      name: 'Muskan Verma',
      role: 'MANAGER',
      reportingManagerName: 'Muskan Verma',
      managerName: 'Muskan Verma',
      managerRole: 'MANAGER',
    },
    reportingHierarchy: {
      assignedUserRole: 'MANAGER',
      salesAgent: null,
      teamLeader: null,
      manager: { id: 'mgr-muskan', name: 'Muskan Verma', role: 'MANAGER' },
    },
  };

  const resolved = resolveLeadHierarchyDisplay(lead);
  assert.equal(resolved.salesAgentName, null);
  assert.equal(resolved.teamLeaderName, null);
  assert.equal(resolved.managerName, 'Muskan Verma');

  const text = stripTags(
    renderToStaticMarkup(React.createElement(LeadHierarchyDisplay, { lead, variant: 'badges' }))
  );
  assert.ok(!text.includes('Sales:'));
  assert.ok(!text.includes('TL:'));
  assert.ok(text.includes('Manager: Muskan Verma'));
});

test('Case 4: Lead with missing TL or Manager relationships and legacy TL fallback renders safely without mislabeling TL as Manager', () => {
  // Missing Manager above TL (even if legacy fields passed managerRole: TEAM_LEADER)
  const legacyTlMistake = {
    assignedTo: {
      id: 'sales-suresh',
      name: 'Suresh',
      role: 'SALES',
      managerName: 'Ramesh TL',
      managerRole: 'TEAM_LEADER',
    },
  };
  const resolvedTl = resolveLeadHierarchyDisplay(legacyTlMistake);
  assert.equal(resolvedTl.salesAgentName, 'Suresh');
  assert.equal(resolvedTl.teamLeaderName, 'Ramesh TL');
  assert.equal(resolvedTl.managerName, null);

  // Orphan Sales Agent missing both TL and Manager
  const orphanLead = {
    assignedTo: { id: 'sales-ajay', name: 'Ajay', role: 'SALES', managerId: null },
    reportingHierarchy: {
      assignedUserRole: 'SALES',
      salesAgent: { id: 'sales-ajay', name: 'Ajay', role: 'SALES' },
      teamLeader: null,
      manager: null,
    },
  };
  const resolvedOrphan = resolveLeadHierarchyDisplay(orphanLead);
  assert.equal(resolvedOrphan.salesAgentName, 'Ajay');
  assert.equal(resolvedOrphan.teamLeaderName, null);
  assert.equal(resolvedOrphan.managerName, null);

  const orphanText = stripTags(
    renderToStaticMarkup(React.createElement(LeadHierarchyDisplay, { lead: orphanLead, variant: 'badges' }))
  );
  assert.equal(orphanText, 'Sales: Ajay');
});

test('SSR Integration: NewLeadTable renders accurate Sales / TL / Manager hierarchy for Admin, Manager, and TL views and hides supervisors for Sales', () => {
  const sampleLeads: NewLeadItem[] = [
    {
      id: 'lead-1',
      srNo: '01',
      name: 'Mohan Das',
      initials: 'MD',
      avatarColor: 'bg-blue-100 text-brand-primary',
      mobile: '987654••••',
      price: '₹85,00,000',
      remark: 'Active customer',
      isMockData: false,
      projectName: 'Skyline',
      assignedTo: {
        id: 'sales-vijay',
        name: 'Vijay',
        role: 'SALES',
        teamLeaderName: 'Santosh Kumar',
        reportingManagerName: 'Muskan Verma',
        managerName: 'Muskan Verma',
        managerRole: 'MANAGER',
      } as any,
      reportingHierarchy: {
        assignedUserRole: 'SALES',
        salesAgent: { id: 'sales-vijay', name: 'Vijay', role: 'SALES' },
        teamLeader: { id: 'tl-santosh', name: 'Santosh Kumar', role: 'TEAM_LEADER' },
        manager: { id: 'mgr-muskan', name: 'Muskan Verma', role: 'MANAGER' },
      },
      status: 'ACTIVE',
      currentStage: 'FOLLOW_UP',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  for (const role of ['ADMIN', 'MANAGER', 'TEAM_LEADER'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthValue(role) as any },
        React.createElement(NewLeadTable, {
          leads: sampleLeads,
          onLeadClick: () => {},
          onShowNotice: () => {},
        })
      )
    );
    const text = stripTags(html);
    assert.ok(text.includes('Sales: Vijay'), `${role}: shows Sales: Vijay`);
    assert.ok(text.includes('TL: Santosh Kumar'), `${role}: shows TL: Santosh Kumar`);
    assert.ok(text.includes('Manager: Muskan Verma'), `${role}: shows Manager: Muskan Verma`);
    assert.ok(!/Mgr:\s*Santosh Kumar/i.test(text), `${role}: never shows Mgr: Santosh Kumar`);
  }
});

test('Audit check: All CRM lead screens delegate hierarchy display cleanly', () => {
  const files = [
    'features/sales-dashboard/components/NewLeadTable.tsx',
    'features/manager/AssignLeadsPage.tsx',
    'features/sales-dashboard/LeadWorkflowPage.tsx',
    'features/sales-dashboard/CompletedDealsPage.tsx',
    'features/sales-dashboard/CompletedDealDetailPage.tsx',
    'features/sales-dashboard/components/SalesFollowUpManager.tsx',
    'features/sales-dashboard/components/LeadQualificationTable.tsx',
    'features/manager/components/WorkloadRecordsDrilldown.tsx',
    'features/follow-ups/PendingFollowUpsPage.tsx',
    'features/manager/components/FilteredPendingLeadsModal.tsx',
    'features/duplicate-data/DuplicateDataPage.tsx',
    'utils/leadCsvExport.ts',
    'features/leads/LeadsPage.tsx',
  ];
  for (const rel of files) {
    const src = readSrc(rel);
    assert.ok(
      src.includes('LeadHierarchyDisplay') || src.includes('resolveLeadHierarchyDisplay'),
      `${rel} must use shared lead hierarchy helper/component`
    );
  }
});
