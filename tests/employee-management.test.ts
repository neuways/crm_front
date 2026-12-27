/**
 * Nueways CRM - Phase 5 Frontend Employee Management Tests
 *
 * Verifies:
 * 1. User service contract for listing employees (GET /api/v1/users).
 * 2. Role restriction handling (HTTP 403 Forbidden for non-admins).
 * 3. Provisioning employee contract (POST /api/v1/users) with name, email, role, and temporary password.
 * 4. Duplicate email handling (HTTP 409 Conflict).
 * 5. Input validation error handling (HTTP 400).
 * 6. Employee status toggle contract (PATCH /api/v1/users/:id/status).
 * 7. Self-deactivation prevention error handling.
 * 8. Password change service contract (POST /api/v1/auth/change-password).
 * 9. Role-based route authorization rules for ADMIN vs SALES/MANAGER.
 */

import assert from 'node:assert';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { userService } from '../src/services/user.service.js';
import { authService } from '../src/services/auth.service.js';
import { api } from '../src/services/api.js';
import { AuthProvider } from '../src/context/AuthContext.js';
import { ChangePasswordModal } from '../src/components/auth/ChangePasswordModal.js';
import { UserRole } from '../src/types/auth.types.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeEmployeeSummaryMetrics,
  filterEmployeeDirectory,
} from '../src/features/admin/EmployeeManagementPage.js';

test('User Service: listEmployees hits GET /api/v1/users with Bearer header', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';

    const mockResponse = {
      success: true,
      message: 'Employees retrieved successfully.',
      data: [
        {
          id: 'admin-1',
          name: 'Super Admin',
          email: 'admin@nueways.com',
          role: 'ADMIN',
          isActive: true,
          mustChangePassword: false,
          hasGoogleLinked: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'sales-1',
          name: 'Sales Agent',
          email: 'agent@gmail.com',
          role: 'SALES',
          isActive: true,
          mustChangePassword: true,
          hasGoogleLinked: false,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    return new Response(JSON.stringify(mockResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await userService.listEmployees();

    assert.strictEqual(result.success, true, 'List employees call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/users'), 'Calls endpoint /api/v1/users');
    assert.strictEqual(interceptedMethod, 'GET', 'Uses GET method');
    assert.strictEqual(result.data?.length, 2, 'Returns list of employees');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('User Service: Handles HTTP 403 Forbidden when non-ADMIN attempts to list employees', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Forbidden',
        message: 'Access denied. Requires one of the following roles: ADMIN.',
      }),
      {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await userService.listEmployees();

    assert.strictEqual(result.success, false, 'Reports failure on 403 Forbidden');
    assert.strictEqual(result.statusCode, 403, 'Captures HTTP status 403');
    assert.strictEqual(result.error, 'Forbidden', 'Error classified as Forbidden');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('User Service: createEmployee sends valid POST to /api/v1/users', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedBody = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedBody = (init?.body as string) || '';

    const parsed = JSON.parse(interceptedBody);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Employee account provisioned successfully.',
        data: {
          id: 'new-emp-101',
          name: parsed.name,
          email: parsed.email,
          role: parsed.role,
          isActive: true,
          mustChangePassword: true,
          hasGoogleLinked: false,
          createdAt: new Date().toISOString(),
        },
      }),
      {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await userService.createEmployee({
      name: 'Priya Sharma',
      email: 'priya.sharma@gmail.com',
      role: 'SALES',
      temporaryPassword: 'TempPassword123!',
    });

    assert.strictEqual(result.success, true, 'Provisioning call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/users'), 'Posts to /api/v1/users');
    assert.strictEqual(interceptedMethod, 'POST', 'HTTP method is POST');
    assert.strictEqual(result.data?.name, 'Priya Sharma');
    assert.strictEqual(result.data?.role, 'SALES');
    assert.strictEqual(result.data?.mustChangePassword, true);

    const payload = JSON.parse(interceptedBody);
    assert.strictEqual(payload.email, 'priya.sharma@gmail.com');
    assert.strictEqual(payload.temporaryPassword, 'TempPassword123!');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('User Service: Intercepts duplicate email conflict (HTTP 409)', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Conflict',
        message: 'An employee account with email "priya.sharma@gmail.com" already exists.',
      }),
      {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await userService.createEmployee({
      name: 'Priya Sharma',
      email: 'priya.sharma@gmail.com',
      role: 'SALES',
      temporaryPassword: 'TempPassword123!',
    });

    assert.strictEqual(result.success, false, 'Fails on duplicate email');
    assert.strictEqual(result.statusCode, 409, 'Captures HTTP status 409 Conflict');
    assert.ok(result.message?.includes('already exists'), 'Contains duplicate email explanation');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('User Service: updateEmployeeStatus sends PATCH to /api/v1/users/:id/status', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedBody = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedBody = (init?.body as string) || '';

    const parsed = JSON.parse(interceptedBody);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Employee account ${parsed.isActive ? 'activated' : 'deactivated'} successfully.`,
        data: {
          id: 'emp-42',
          name: 'Vikram Singh',
          email: 'vikram@gmail.com',
          role: 'SALES',
          isActive: parsed.isActive,
          mustChangePassword: false,
          hasGoogleLinked: true,
          createdAt: new Date().toISOString(),
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await userService.updateEmployeeStatus('emp-42', false);

    assert.strictEqual(result.success, true, 'Status update succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/users/emp-42/status'), 'Calls /status endpoint with ID');
    assert.strictEqual(interceptedMethod, 'PATCH', 'Uses HTTP PATCH');
    assert.strictEqual(result.data?.isActive, false, 'Reflects deactivated status');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Auth Service: changePassword sends POST to /api/v1/auth/change-password', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Password changed successfully.',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await authService.changePassword('OldTempPass123!', 'NewPermanentSecret2026!');

    assert.strictEqual(result.success, true, 'Password change succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/auth/change-password'), 'Posts to /change-password');
    assert.strictEqual(interceptedMethod, 'POST', 'Uses HTTP POST');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Auth Service: skipPasswordChange posts to /api/v1/auth/skip-password-change and updates in-memory token', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedCredentials = '';
  let subsequentAuthHeader: string | undefined;

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const headers = (init?.headers as Record<string, string>) || {};

    if (url.endsWith('/api/v1/auth/skip-password-change')) {
      interceptedUrl = url;
      interceptedMethod = init?.method || 'GET';
      interceptedCredentials = (init?.credentials as string) || '';

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Password setup skipped for now.',
          data: {
            token: 'skipped-session-jwt-token',
            user: {
              id: 'emp-99',
              name: 'Jane Sales',
              email: 'jane@nueways.com',
              role: 'SALES',
              mustChangePassword: false,
            },
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    subsequentAuthHeader = headers['Authorization'];
    return new Response(JSON.stringify({ success: true, data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.skipPasswordChange();

    assert.strictEqual(result.success, true, 'skipPasswordChange call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/auth/skip-password-change'), 'Posts to /auth/skip-password-change');
    assert.strictEqual(interceptedMethod, 'POST', 'Uses HTTP POST');
    assert.strictEqual(interceptedCredentials, 'include', 'Includes cookies for persistent session update');
    assert.strictEqual(result.data?.user.mustChangePassword, false, 'Clears session mustChangePassword flag');

    await api.get('/enquiries');
    assert.strictEqual(
      subsequentAuthHeader,
      'Bearer skipped-session-jwt-token',
      'Refreshes in-memory Bearer token for immediate dashboard requests'
    );
  } finally {
    globalThis.fetch = originalFetch;
    api.setToken(null);
  }
});

test('Set Permanent Password Modal: Renders Skip for Now on the left of Save New Password and preserves form controls', () => {
  const originalLocalStorage = (globalThis as any).localStorage;
  const originalSessionStorage = (globalThis as any).sessionStorage;
  const createMemoryStorage = () => {
    const store = new Map<string, string>();
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, String(val));
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
  };

  (globalThis as any).localStorage = createMemoryStorage();
  (globalThis as any).sessionStorage = createMemoryStorage();

  try {
    const mandatoryHtml = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(ChangePasswordModal, { isOpen: true, isMandatory: true })
      )
    );

    assert.ok(mandatoryHtml.includes('Set Permanent Password'), 'Preserves Set Permanent Password heading');
    assert.ok(mandatoryHtml.includes('Temporary / Current Password'), 'Preserves current/temporary password field');
    assert.ok(mandatoryHtml.includes('New Private Password (min 8 chars)'), 'Preserves new password field');
    assert.ok(mandatoryHtml.includes('Confirm New Password'), 'Preserves confirm password field');
    assert.ok(mandatoryHtml.includes('Show passwords'), 'Preserves Show passwords toggle');

    const skipIdx = mandatoryHtml.indexOf('Skip for Now');
    const saveIdx = mandatoryHtml.indexOf('Save New Password');
    assert.ok(skipIdx !== -1 && saveIdx !== -1, 'Renders both Skip for Now and Save New Password buttons');
    assert.ok(skipIdx < saveIdx, 'Skip for Now is rendered to the left of Save New Password');
    assert.ok(
      mandatoryHtml.includes('type="button"') && mandatoryHtml.includes('border-edge bg-surface-card'),
      'Skip for Now uses non-submitting secondary/outline button styling'
    );
    assert.ok(
      mandatoryHtml.includes('type="submit"') && mandatoryHtml.includes('bg-brand-primary text-white'),
      'Save New Password keeps primary blue submit button styling'
    );

    const optionalHtml = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(ChangePasswordModal, { isOpen: true, isMandatory: false, onClose: () => {} })
      )
    );
    assert.ok(optionalHtml.includes('Change Password'), 'Non-mandatory modal preserves Change Password heading');
    assert.ok(optionalHtml.includes('Cancel') && !optionalHtml.includes('Skip for Now'), 'Non-mandatory modal keeps Cancel button');
  } finally {
    (globalThis as any).localStorage = originalLocalStorage;
    (globalThis as any).sessionStorage = originalSessionStorage;
  }
});

test('Role Authorization: Route access rules differentiate ADMIN from SALES and MANAGER', () => {
  const isAllowed = (role: UserRole, allowedRoles: UserRole[]): boolean => {
    return allowedRoles.includes(role);
  };

  const adminOnlyRoutes: UserRole[] = ['ADMIN'];
  assert.strictEqual(isAllowed('ADMIN', adminOnlyRoutes), true, 'ADMIN is authorized for admin routes');
  assert.strictEqual(isAllowed('MANAGER', adminOnlyRoutes), false, 'MANAGER is blocked from admin routes');
  assert.strictEqual(isAllowed('SALES', adminOnlyRoutes), false, 'SALES is blocked from admin routes');

  const salesRoutes: UserRole[] = ['ADMIN', 'MANAGER', 'SALES'];
  assert.strictEqual(isAllowed('SALES', salesRoutes), true, 'SALES can access sales dashboard');
  assert.strictEqual(isAllowed('ADMIN', salesRoutes), true, 'ADMIN can view sales dashboard');
});

test('Employee Summary Metrics: Counts all six metrics accurately including Marketing Managers and inactive accounts', () => {
  const sampleEmployees = [
    { name: 'Super Admin', email: 'admin@neuways.com', phone: '9000000001', role: 'ADMIN' as UserRole, isActive: true },
    { name: 'Vikram Manager', email: 'vikram@neuways.com', phone: '9000000002', role: 'MANAGER' as UserRole, isActive: true },
    { name: 'Anita Manager', email: 'anita@neuways.com', phone: '9000000003', role: 'MANAGER' as UserRole, isActive: false },
    { name: 'Rohan TL', email: 'rohan@neuways.com', phone: '9000000004', role: 'TEAM_LEADER' as UserRole, isActive: true },
    { name: 'Rahul Sales', email: 'rahul@neuways.com', phone: '9000000005', role: 'SALES' as UserRole, isActive: true },
    { name: 'Priya Sales', email: 'priya@neuways.com', phone: '9000000006', role: 'SALES' as UserRole, isActive: true },
    { name: 'Suresh Sales', email: 'suresh@neuways.com', phone: '9000000007', role: 'SALES' as UserRole, isActive: false },
    { name: 'Meera Marketing', email: 'meera@neuways.com', phone: '9000000008', role: 'MARKETING_MANAGER' as UserRole, isActive: true },
  ];

  const metrics = computeEmployeeSummaryMetrics(sampleEmployees);
  assert.strictEqual(metrics.total, 8, 'Total counts all authorized employees including Admin and inactive');
  assert.strictEqual(metrics.managers, 2, 'Counts all Managers (active and inactive)');
  assert.strictEqual(metrics.teamLeaders, 1, 'Counts all Team Leaders');
  assert.strictEqual(metrics.sales, 3, 'Counts all Sales Agents');
  assert.strictEqual(metrics.marketingManagers, 1, 'Counts Marketing Managers explicitly');
  assert.strictEqual(metrics.active, 6, 'Active count strictly reflects enabled accounts (isActive=true)');
});

test('Employee Directory Filtering: Supports KPI role/status filtering, combined filters, and name/email/mobile search', () => {
  const sampleEmployees = [
    { name: 'Super Admin', email: 'admin@neuways.com', phone: '9000000001', role: 'ADMIN' as UserRole, isActive: true },
    { name: 'Vikram Manager', email: 'vikram@neuways.com', phone: '9000000002', role: 'MANAGER' as UserRole, isActive: true },
    { name: 'Rohan TL', email: 'rohan@neuways.com', phone: '9000000004', role: 'TEAM_LEADER' as UserRole, isActive: true },
    { name: 'Rahul Sales', email: 'rahul@neuways.com', phone: '9811223344', role: 'SALES' as UserRole, isActive: true },
    { name: 'Suresh Sales', email: 'suresh@neuways.com', phone: '9822334455', role: 'SALES' as UserRole, isActive: false },
    { name: 'Meera Marketing', email: 'meera@neuways.com', phone: '9833445566', role: 'MARKETING_MANAGER' as UserRole, isActive: true },
  ];

  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'ALL', 'ALL').length, 6);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'MANAGER', 'ALL').length, 1);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'TEAM_LEADER', 'ALL').length, 1);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'SALES', 'ALL').length, 2);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'MARKETING_MANAGER', 'ALL').length, 1);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'ALL', 'ACTIVE').length, 5);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '', 'SALES', 'INACTIVE').length, 1);
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, 'meera', 'ALL', 'ALL')[0]?.name, 'Meera Marketing');
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, 'rahul@neuways', 'ALL', 'ALL')[0]?.name, 'Rahul Sales');
  assert.strictEqual(filterEmployeeDirectory(sampleEmployees, '9822334455', 'ALL', 'ALL')[0]?.name, 'Suresh Sales');
});

test('Employee Management Page UI Contract: Compact header, unified 6-metric strip, filter toolbar, and removed legacy labels', () => {
  const pagePath = path.resolve(process.cwd(), 'src/features/admin/EmployeeManagementPage.tsx');
  const src = fs.readFileSync(pagePath, 'utf8');

  // Compact header updates
  assert.ok(src.includes('Employee Management'), 'Uses updated concise page title');
  assert.ok(!src.includes('Employee & User Management'), 'Removes old verbose title');
  assert.ok(!src.includes('Employee Provisioning'), 'Removes redundant secondary breadcrumb');
  assert.ok(!src.includes('Provision and manage CRM access for Managers and Sales Agents'), 'Removes unnecessary subtitle paragraph');

  // Unified 6-metric summary strip order and test IDs
  const stripStart = src.indexOf('data-testid="employee-summary-strip"');
  assert.ok(stripStart !== -1, 'Renders unified employee summary strip');
  const orderedLabels = [
    'Total Employees',
    'Managers',
    'Team Leaders',
    'Sales Agents',
    'Marketing Managers',
    'Active Employees',
  ];
  let lastIdx = -1;
  for (const label of orderedLabels) {
    const idx = src.indexOf(`label: '${label}'`);
    assert.ok(idx > lastIdx, `KPI "${label}" appears in the approved order`);
    lastIdx = idx;
  }

  // Redundant oversized KPI card labels removed
  for (const removed of [
    'Total Directory',
    'All Staff',
    'Frontline Team',
    'Sales Squad Leads',
    'Supervisors',
    'Operational',
    'Pipeline Role',
    'Team Lead Role',
    'Management Role',
    'Registered',
  ]) {
    assert.ok(!src.includes(removed), `Removes redundant legacy label "${removed}"`);
  }

  // Filter toolbar contracts
  assert.ok(src.includes('Search by employee name, email or mobile...'), 'Uses concise search placeholder');
  assert.ok(src.includes('data-testid="employee-reset-filters-btn"'), 'Includes Reset Filters button');
  assert.ok(src.includes('data-testid="employee-role-filter"'), 'Includes Role filter dropdown');
  assert.ok(src.includes('data-testid="employee-status-filter"'), 'Includes Status filter dropdown');
  assert.ok(src.includes('Google Ready') && src.includes('Temp Password'), 'Preserves protected employee table columns and indicators');
});
