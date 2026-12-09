import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext } from '../src/context/AuthContext.js';
import { Button } from '../src/components/ui/Button.js';
import { NewLeadTable } from '../src/features/sales-dashboard/components/NewLeadTable.js';
import { NewLeadItem } from '../src/features/sales-dashboard/types/dashboard.types.js';
import { api } from '../src/services/api.js';
import { UserProfile } from '../src/types/auth.types.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');

function makeAuthValue(role: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES') {
  const user: UserProfile = {
    id: `user-${role.toLowerCase()}`,
    name: `${role} Tester`,
    email: `${role.toLowerCase()}@neuways.local`,
    role,
  };
  return {
    user,
    token: 'mock-token',
    isAuthenticated: true,
    isLoading: false,
    isInitializing: false,
    isDemoMode: false,
    login: async () => true,
    logout: () => {},
    enterDemoMode: () => {},
    exitDemoMode: () => {},
    refreshMustChangePassword: () => {},
    clearMustChangePassword: () => {},
  };
}

const SAMPLE_LEADS: NewLeadItem[] = [
  {
    id: 'lead-101',
    srNo: '01',
    name: 'Aarav Sharma',
    initials: 'AS',
    avatarColor: 'bg-blue-100 text-brand-primary',
    mobile: '987654••••',
    price: '₹85,00,000',
    remark: 'Callback at 5 PM',
    isMockData: false,
    projectName: 'Skyline Residences',
    assignedTo: { id: 'user-sales', name: 'Agent Rahul', role: 'SALES' },
    status: 'ACTIVE',
    currentStage: 'FOLLOW_UP',
    lastFollowUpOutcome: 'CONNECTED',
    nextFollowUpDate: '2026-12-10T00:00:00.000Z',
    nextFollowUpTime: '11:30',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
];

test('Follow-up Button Styling: Renders green success variant without conflicting outline/white classes across roles and viewports', () => {
  for (const role of ['ADMIN', 'MANAGER', 'TEAM_LEADER', 'SALES'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthValue(role) as any },
        React.createElement(NewLeadTable, {
          title: 'New Leads',
          leads: SAMPLE_LEADS,
          hideAgentFilter: role === 'SALES',
          onFollowUpClick: () => {},
          onAssignLeadClick: role === 'SALES' ? undefined : () => {},
        })
      )
    );

    const followUpButtons = Array.from(
      html.matchAll(/<button\b(?:(?!<\/?button\b)[\s\S])*?\bFollow-up<\/button>/g)
    ).map((m) => m[0]);

    assert.strictEqual(
      followUpButtons.length,
      2,
      `${role}: renders both mobile card and desktop table Follow-up buttons`
    );

    for (const btnHtml of followUpButtons) {
      assert.ok(btnHtml.includes('bg-green-700'), `${role}: has bg-green-700`);
      assert.ok(btnHtml.includes('text-white'), `${role}: has high-contrast text-white`);
      assert.ok(btnHtml.includes('border-green-800'), `${role}: has border-green-800`);
      assert.ok(btnHtml.includes('hover:bg-green-800'), `${role}: has hover:bg-green-800`);
      assert.ok(btnHtml.includes('active:bg-green-900'), `${role}: has active:bg-green-900`);
      assert.ok(
        btnHtml.includes('focus-visible:ring-green-600'),
        `${role}: has focus-visible:ring-green-600`
      );
      assert.ok(
        btnHtml.includes('disabled:hover:bg-green-700') && btnHtml.includes('disabled:opacity-60'),
        `${role}: preserves accessible disabled state`
      );

      // Ensure conflicting classes that previously broke background/icon are gone
      assert.ok(!btnHtml.includes('bg-surface-card'), `${role}: must not include bg-surface-card`);
      assert.ok(!btnHtml.includes('text-content-secondary'), `${role}: must not include text-content-secondary`);
      assert.ok(!btnHtml.includes('text-brand-white'), `${role}: must not include undefined text-brand-white`);
      assert.ok(!btnHtml.includes('hover:bg-brand-primary'), `${role}: must not include hover:bg-brand-primary`);
    }

    // Mobile button keeps 40px+ touch target and flex growth
    assert.ok(followUpButtons[0].includes('min-h-[40px]'), `${role}: mobile button preserves 40px touch height`);
  }
});

test('Button Success Variant: Compiled Tailwind CSS bundle contains green base, hover, active, focus, and disabled rules', () => {
  const disabledHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: 'success', size: 'sm', disabled: true }, 'Follow-up')
  );
  assert.ok(disabledHtml.includes('disabled=""'), 'Renders disabled attribute cleanly');
  assert.ok(disabledHtml.includes('bg-green-700'), 'Disabled success button retains green base');

  const assetsDir = path.join(CLIENT_ROOT, 'dist/assets');
  const cssFile = fs
    .readdirSync(assetsDir)
    .find((f) => f.startsWith('index-') && f.endsWith('.css'));
  assert.ok(cssFile, 'Compiled client CSS bundle must exist in dist/assets');

  const css = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
  assert.ok(css.includes('.bg-green-700{'), 'Compiled CSS defines .bg-green-700');
  assert.ok(css.includes('.hover\\:bg-green-800:hover{'), 'Compiled CSS defines hover:bg-green-800');
  assert.ok(css.includes('.active\\:bg-green-900:active{'), 'Compiled CSS defines active:bg-green-900');
  assert.ok(css.includes('focus-visible\\:ring-green-600'), 'Compiled CSS defines focus-visible:ring-green-600');
});

after(() => {
  (api as any).authChannel?.close?.();
});
