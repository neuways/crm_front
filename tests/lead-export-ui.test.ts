/**
 * Neuways CRM - Frontend ADMIN-Only "Export All Leads" Excel Export Regression Tests
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');
const SERVER_SRC = path.join(__dirname, '../../server/src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');
const readServerSrc = (rel: string) => fs.readFileSync(path.join(SERVER_SRC, rel), 'utf-8');

test('NewLeadTable renders "Export All Leads" button ONLY for ADMIN with loading & disabled guard', () => {
  const src = readSrc('features/sales-dashboard/components/NewLeadTable.tsx');
  assert.ok(src.includes('const isAdmin = auth?.user?.role === "ADMIN";'), 'Checks ADMIN role strictly');
  assert.ok(src.includes('{isAdmin && ('), 'Conditionally renders export button ONLY for ADMIN');
  assert.ok(src.includes('if (!isAdmin || isExportBusy || exportInFlightRef.current) return;'), 'Blocks non-ADMIN click handler invocation');
  assert.ok(src.includes('data-testid="export-all-leads-btn"'), 'Has export-all-leads-btn test ID');
  assert.ok(src.includes('"Preparing Excel..."'), 'Shows "Preparing Excel..." while exporting');
  assert.ok(src.includes('"Export All Leads"'), 'Displays exact "Export All Leads" label');
  assert.ok(src.includes('disabled={isExportBusy}'), 'Disables repeated clicks while exporting');
  assert.ok(src.includes('exportInFlightRef'), 'Uses ref guard against duplicate rapid clicks');
  assert.ok(src.includes('"Export Successful"'), 'Shows SweetAlert2 Export Successful title');
  assert.ok(src.includes('exported successfully.'), 'Uses dynamic exported count message');
  assert.ok(!src.includes('downloadNewLeadsCsv'), 'Replaces legacy client-side filtered CSV export');
});

test('LeadsPage restricts handleExportAllLeads and onExport prop strictly to ADMIN', () => {
  const src = readSrc('features/leads/LeadsPage.tsx');
  assert.ok(src.includes("const isAdminRole = currentUser.role === 'ADMIN';"), 'Computes strict ADMIN role flag');
  assert.ok(src.includes('if (!isAdminRole || exportAllInFlightRef.current) return;'), 'Guards export handler against non-ADMIN calls');
  assert.ok(src.includes('onExport={isAdminRole ? handleExportAllLeads : undefined}'), 'Passes onExport ONLY for ADMIN');
  assert.ok(src.includes('isExporting={isAdminRole ? isExportingAllLeads : false}'), 'Passes isExporting ONLY for ADMIN');
  assert.ok(src.includes('enquiryService.exportAllLeadsExcel()'), 'Calls backend exportAllLeadsExcel');
  assert.ok(src.includes("title: 'Export Successful'"), 'Shows SweetAlert2 success alert');
  assert.ok(src.includes("title: 'Export Failed'"), 'Shows SweetAlert2 error alert');
  assert.ok(!src.includes('handleExportAssignedLeads'), 'Removes legacy filtered Assigned CSV export');
  assert.ok(!src.includes('handleExportManagerLeads'), 'Removes legacy filtered Manager CSV export');
  assert.ok(!src.includes('escapeCsvCell'), 'Removes legacy CSV escaping from LeadsPage');
});

test('ManagerDashboardPage (MANAGER & TEAM_LEADER) removes all lead export buttons and CSV exports', () => {
  const src = readSrc('features/manager/ManagerDashboardPage.tsx');
  assert.ok(!src.includes('handleExportTeamLeads'), 'Removes handleExportTeamLeads');
  assert.ok(!src.includes('downloadNewLeadsCsv'), 'Removes downloadNewLeadsCsv import and calls');
  assert.ok(!src.includes('onExport='), 'Does not pass onExport to NewLeadTable');
});

test('SalesDashboardPage (SALES) removes Export Summary button and all lead export handlers', () => {
  const src = readSrc('features/sales-dashboard/SalesDashboardPage.tsx');
  assert.ok(!src.includes('Export Summary'), 'Removes standalone Export Summary button');
  assert.ok(!src.includes('handleExportSalesSummary'), 'Removes handleExportSalesSummary handler');
  assert.ok(!src.includes('downloadNewLeadsCsv'), 'Removes downloadNewLeadsCsv import and calls');
  assert.ok(!src.includes('onExport='), 'Does not pass onExport to NewLeadTable');
});

test('EnquiryService.exportAllLeadsExcel calls GET /enquiries/export/all with auth helper', () => {
  const src = readSrc('services/enquiry.service.ts');
  assert.ok(src.includes('async exportAllLeadsExcel()'), 'Exports exportAllLeadsExcel method');
  assert.ok(src.includes('api.authorizedFetch("/enquiries/export/all")'), 'Uses authorizedFetch on /enquiries/export/all');
  assert.ok(src.includes('X-Export-Count'), 'Reads dynamic X-Export-Count header');
  assert.ok(src.includes('Content-Disposition'), 'Reads Content-Disposition filename header');
  assert.ok(src.includes('Neuways_All_Leads_'), 'Fallback filename matches Neuways_All_Leads_DD-MM-YYYY.xlsx');
});

test('Backend route and controller restrict GET /api/v1/enquiries/export/all to ADMIN only', () => {
  const routes = readServerSrc('routes/enquiry.routes.ts');
  const exportIdx = routes.indexOf('"/export/all"');
  const exportBlock = exportIdx !== -1 ? routes.slice(exportIdx, exportIdx + 200) : '';
  assert.ok(exportBlock.includes('requireAuth'), 'Route requires authentication (401)');
  assert.ok(exportBlock.includes('requireRole("ADMIN")'), 'Route allows ADMIN only (403 for others)');
  assert.ok(!exportBlock.includes('"MANAGER"'), 'MANAGER blocked on route');
  assert.ok(!exportBlock.includes('"TEAM_LEADER"'), 'TEAM_LEADER blocked on route');
  assert.ok(!exportBlock.includes('"SALES"'), 'SALES blocked on route');

  const controller = readServerSrc('controllers/enquiry.controller.ts');
  assert.ok(controller.includes('if (req.user.role !== "ADMIN")'), 'Controller verifies ADMIN role explicitly');
});
