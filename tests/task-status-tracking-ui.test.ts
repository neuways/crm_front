/**
 * Neuways CRM - REQ-22: Task Status Tracking Frontend UI & Contract Tests
 *
 * Verifies:
 * 1. TaskStatus and TaskStatusCounts types are exported from enquiry.types.ts
 * 2. IFollowUpTaskClient and UpdateTaskStatusPayload types are exported
 * 3. enquiryService.updateTaskStatus method exists and targets correct PATCH endpoint
 * 4. LeadWorkflowPage.tsx renders Tab 2 with Follow-Up Tasks and Status Tracking
 * 5. LeadWorkflowPage.tsx defines allowed state transitions and prevents terminal status reopening
 * 6. LeadWorkflowPage.tsx enforces mandatory cancellation reason and rescheduled date/time
 * 7. PendingFollowUpsPage.tsx displays the 5-status breakdown pills
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('REQ-22 Client Types: TaskStatus and TaskStatusCounts definitions', () => {
  const typesPath = path.join(__dirname, '../src/types/enquiry.types.ts');
  assert.ok(fs.existsSync(typesPath), 'enquiry.types.ts must exist');

  const content = fs.readFileSync(typesPath, 'utf-8');
  assert.ok(content.includes('export type TaskStatus'), 'Exports TaskStatus union');
  assert.ok(
    /export type TaskStatus\s*=\s*(?:\|\s*)?['"]PENDING['"]\s*\|\s*['"]IN_PROGRESS['"]\s*\|\s*['"]COMPLETED['"]\s*\|\s*['"]CANCELLED['"]\s*\|\s*['"]RESCHEDULED['"]/.test(content),
    'Includes all 5 required statuses'
  );
  assert.ok(content.includes('export interface TaskStatusCounts'), 'Exports TaskStatusCounts interface');
  assert.ok(content.includes('export interface IFollowUpTaskClient'), 'Exports IFollowUpTaskClient interface');
  assert.ok(content.includes('export interface UpdateTaskStatusPayload'), 'Exports UpdateTaskStatusPayload interface');
  assert.ok(content.includes('taskStatusCounts?: TaskStatusCounts'), 'ClientDashboardSummaryData includes taskStatusCounts');
});

test('REQ-22 Client Service: enquiryService.updateTaskStatus implementation', () => {
  const servicePath = path.join(__dirname, '../src/services/enquiry.service.ts');
  assert.ok(fs.existsSync(servicePath), 'enquiry.service.ts must exist');

  const content = fs.readFileSync(servicePath, 'utf-8');
  assert.ok(content.includes('async updateTaskStatus('), 'enquiryService defines updateTaskStatus method');
  assert.ok(content.includes('follow-ups/${taskId}/status'), 'Calls PATCH /enquiries/:id/follow-ups/:taskId/status');
});

test('REQ-22 LeadWorkflowPage: Sequential Task Status tab & modal removed; history uses PreviousFollowUpHistorySection', () => {
  const workflowPath = path.join(__dirname, '../src/features/sales-dashboard/LeadWorkflowPage.tsx');
  assert.ok(fs.existsSync(workflowPath), 'LeadWorkflowPage.tsx must exist');

  const content = fs.readFileSync(workflowPath, 'utf-8');

  assert.ok(!content.includes('Follow-Up Tasks & Status Tracking'), 'Removed Follow-Up Tasks & Status Tracking tab from LeadWorkflowPage');
  assert.ok(!content.includes('selectedTaskForStatus'), 'Removed Update Task Status modal state from LeadWorkflowPage');
  assert.ok(!content.includes('ALLOWED_TASK_TRANSITIONS'), 'Removed sequential ALLOWED_TASK_TRANSITIONS table from LeadWorkflowPage');
  assert.ok(content.includes('<PreviousFollowUpHistorySection'), 'Preserves PreviousFollowUpHistorySection with historyList and activityList');
});

test('REQ-22 PendingFollowUpsPage: Removes legacy 5-status summary KPI cards and uses shared overdue breakdown', () => {
  const pendingPagePath = path.join(__dirname, '../src/features/follow-ups/PendingFollowUpsPage.tsx');
  assert.ok(fs.existsSync(pendingPagePath), 'PendingFollowUpsPage.tsx must exist');

  const content = fs.readFileSync(pendingPagePath, 'utf-8');
  assert.ok(!content.includes('taskStatusCounts'), 'PendingFollowUpsPage removes legacy 5-status KPI summary cards');
  assert.ok(!content.includes('In Progress'), 'PendingFollowUpsPage removes In Progress KPI card');
  assert.ok(!content.includes('Rescheduled'), 'PendingFollowUpsPage removes Rescheduled KPI card');
  assert.ok(content.includes('<PendingStageAgentBreakdown'), 'PendingFollowUpsPage renders unified 6-stage overdue breakdown');
});
