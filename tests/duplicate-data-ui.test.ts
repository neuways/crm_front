import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPendingDuplicateSwalOptions } from '../src/utils/duplicateSweetAlert.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

test('Duplicate Data Types: Definitions include DuplicateRecordItem, GetDuplicateRecordsResult, and PreviousEnquirySummary', () => {
  const filePath = path.join(CLIENT_SRC, 'types/enquiry.types.ts');
  assert.ok(fs.existsSync(filePath), 'enquiry.types.ts must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('export interface PreviousEnquirySummary'), 'Defines PreviousEnquirySummary interface');
  assert.ok(
    content.includes("previousStatus: 'Deal Done' | 'Rejected'") ||
      content.includes('previousStatus: "Deal Done" | "Rejected"'),
    'Includes previousStatus with Deal Done | Rejected',
  );
  assert.ok(content.includes('previousAssignedAgent?: string'), 'Includes previousAssignedAgent');
  assert.ok(content.includes('previousManager?: string'), 'Includes previousManager');
  assert.ok(content.includes('previousRemarks?: string'), 'Includes previousRemarks');
  assert.ok(content.includes('export interface DuplicateRecordItem'), 'Defines DuplicateRecordItem interface');
  assert.ok(content.includes('export interface GetDuplicateRecordsResult'), 'Defines GetDuplicateRecordsResult interface');
  assert.ok(content.includes('isRedFlag?: boolean'), 'Includes isRedFlag flag');
  assert.ok(content.includes('allowReEnquiry?: boolean'), 'Includes allowReEnquiry flag');
  assert.ok(content.includes('isReEnquiry?: boolean'), 'Includes isReEnquiry flag');
});

test('Notification Types: Includes RETURNING_CUSTOMER_RE_ENQUIRY in NotificationType enum', () => {
  const filePath = path.join(CLIENT_SRC, 'types/notification.types.ts');
  assert.ok(fs.existsSync(filePath), 'notification.types.ts must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes("'RETURNING_CUSTOMER_RE_ENQUIRY'"), 'Includes RETURNING_CUSTOMER_RE_ENQUIRY notification type');
});

test('Enquiry Service: Client service defines getDuplicateRecords and getDuplicateCount', () => {
  const filePath = path.join(CLIENT_SRC, 'services/enquiry.service.ts');
  assert.ok(fs.existsSync(filePath), 'enquiry.service.ts must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('getDuplicateRecords('), 'Defines getDuplicateRecords method');
  assert.ok(content.includes('getDuplicateCount('), 'Defines getDuplicateCount method');
  assert.ok(content.includes('/duplicates'), 'Calls /duplicates endpoint');
  assert.ok(content.includes('/duplicates/count'), 'Calls /duplicates/count endpoint');
});

test('AppSidebar: Renders Duplicate Data link for Admin, Manager, and Sales roles', () => {
  const filePath = path.join(CLIENT_SRC, 'components/layout/AppSidebar.tsx');
  assert.ok(fs.existsSync(filePath), 'AppSidebar.tsx must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('path: "/duplicate-data"'), 'Includes /duplicate-data route link');
  assert.ok(content.includes('name: "Duplicate Data"'), 'Includes Duplicate Data label');
  assert.ok(content.includes('icon: Copy'), 'Uses Copy icon for Duplicate Data');
  assert.ok(content.includes('getDuplicateCount'), 'Fetches live synced Duplicate Data pending badge count');
  assert.ok(content.includes('nueways:duplicate-updated'), 'Subscribes sidebar badge to duplicate-updated events');
});

test('AppRoutes: Registers /duplicate-data and /duplicates route endpoints protected with Layout', () => {
  const filePath = path.join(CLIENT_SRC, 'routes/AppRoutes.tsx');
  assert.ok(fs.existsSync(filePath), 'AppRoutes.tsx must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('DuplicateDataPage'), 'Imports DuplicateDataPage component');
  assert.ok(content.includes('path="duplicate-data"'), 'Registers duplicate-data path');
  assert.ok(content.includes('path="duplicates"'), 'Registers duplicates alias path');
});

test('DuplicateDataPage: Component exists with role subtitle, duplicate metrics, search, and table', () => {
  const filePath = path.join(CLIENT_SRC, 'features/duplicate-data/DuplicateDataPage.tsx');
  assert.ok(fs.existsSync(filePath), 'DuplicateDataPage.tsx must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('Duplicate Data Management'), 'Contains page title');
  assert.ok(content.includes('Company-wide duplicate records across all teams'), 'Contains Admin role description');
  assert.ok(content.includes('Duplicate records belonging only to your team members'), 'Contains Manager role description');
  assert.ok(content.includes('Duplicate records scoped strictly to your assigned leads'), 'Contains Sales role description');
  assert.ok(content.includes('getDuplicateRecords'), 'Calls getDuplicateRecords API');
  assert.ok(content.includes('Existing / Previous Lead Record'), 'Renders existing/previous lead column');
  assert.ok(content.includes('Attempted Lead Details'), 'Renders attempted lead details');
});

test('NewEnquiryModal & SweetAlert Utilities: Implements blur/debounced check and SweetAlert2 confirmation workflows', () => {
  const filePath = path.join(CLIENT_SRC, 'features/sales-dashboard/components/NewEnquiryModal.tsx');
  assert.ok(fs.existsSync(filePath), 'NewEnquiryModal.tsx must exist');

  const content = fs.readFileSync(filePath, 'utf-8');
  assert.ok(content.includes('isRedFlag'), 'Tracks isRedFlag state');
  assert.ok(content.includes('previousEnquiry'), 'Tracks previousEnquiry state');
  assert.ok(content.includes('RED FLAG — Returning Customer Detected'), 'Renders prominent Red Flag banner');
  assert.ok(content.includes('Previous Project / Property'), 'Displays previous project');
  assert.ok(content.includes('Previous Assigned Sales Agent'), 'Displays previous sales agent');
  assert.ok(content.includes('Previous Manager'), 'Displays previous manager');
  assert.ok(content.includes('Previous Budget'), 'Displays previous budget');
  assert.ok(content.includes('Previous Enquiry Date'), 'Displays previous enquiry date');
  assert.ok(content.includes('Previous Remarks'), 'Displays previous remarks');
  assert.ok(content.includes('runDuplicatePreCheck'), 'Implements blur & debounced duplicate pre-check');
  assert.ok(content.includes('AbortController'), 'Cancels stale in-flight duplicate check requests');
  assert.ok(content.includes('isCheckingDuplicate'), 'Tracks pending duplicate validation and blocks submit while validating');
  assert.ok(content.includes('presentDuplicateSweetAlert'), 'Presents SweetAlert summary and confirmation modal');
  assert.ok(content.includes('allowReEnquiry'), 'Preserves allowReEnquiry field in payload interface usage');
  assert.ok(content.includes('previousEnquiryId'), 'Passes previousEnquiryId in createEnquiry payload');

  const swalPath = path.join(CLIENT_SRC, 'utils/duplicateSweetAlert.ts');
  assert.ok(fs.existsSync(swalPath), 'duplicateSweetAlert.ts utility must exist');
  const swalContent = fs.readFileSync(swalPath, 'utf-8');
  assert.ok(swalContent.includes('Lead Already Exists'), 'Renders Lead Already Exists active popup');
  assert.ok(swalContent.includes('Previous Lead Found'), 'Renders Previous Lead Found inactive popup');
  assert.ok(swalContent.includes('Returning Customer — Previous Deal Completed'), 'Renders Returning Customer Deal Done popup');
  assert.ok(swalContent.includes('DO NOT CONTACT'), 'Renders DO NOT CONTACT warning popup');
  assert.ok(swalContent.includes('Already in Duplicate Data'), 'Renders Already in Duplicate Data popup');
  assert.ok(swalContent.includes('escapeHtml'), 'Escapes customer-provided content to prevent XSS');
});

test('DuplicateDataPage: Implements SweetAlert2 confirmation, category separation, DNC/active guards, and counters', () => {
  const pagePath = path.join(CLIENT_SRC, 'features/duplicate-data/DuplicateDataPage.tsx');
  const content = fs.readFileSync(pagePath, 'utf-8');

  assert.ok(content.includes("import('sweetalert2')"), 'Uses SweetAlert2 dynamically');
  assert.ok(content.includes("title: 'Reopen as New Lead?'"), 'Displays exact SweetAlert2 confirmation title');
  assert.ok(
    content.includes("text: 'Do you want to reopen this duplicate enquiry as a new lead?'"),
    'Displays exact SweetAlert2 confirmation message'
  );
  assert.ok(content.includes("confirmButtonText: 'Yes, Reopen'"), 'Has Yes, Reopen button');
  assert.ok(content.includes("cancelButtonText: 'Cancel'"), 'Has Cancel button');
  assert.ok(content.includes("title: 'Lead Reopened Successfully!'"), 'Displays exact SweetAlert2 success title');
  assert.ok(
    content.includes("text: 'The duplicate enquiry has been reopened successfully.'"),
    'Displays exact SweetAlert2 success message'
  );
  assert.ok(content.includes("'View Lead'"), 'Provides View Lead button when destination available');
  assert.ok(content.includes('reopenLock.current'), 'Prevents duplicate submissions from repeated clicks');
  assert.ok(content.includes("item.reviewStatus === 'REOPENED'"), 'Renders Reopened status and disables repeated reopen');
  assert.ok(content.includes('Pending Duplicates'), 'Separates Pending Duplicates tab');
  assert.ok(content.includes('Reopened History'), 'Separates Reopened History tab');
  assert.ok(content.includes('DNC Restricted'), 'Separates DNC Restricted tab');
  assert.ok(content.includes('Active Lead Exists'), 'Blocks reopen when matching active lead exists');
  assert.ok(content.includes('fetchDuplicates(page)'), 'Refreshes duplicate list after reopen');

  const serviceContent = fs.readFileSync(path.join(CLIENT_SRC, 'services/enquiry.service.ts'), 'utf-8');
  assert.ok(serviceContent.includes('/enquiries/duplicates/reopen'), 'Calls POST /enquiries/duplicates/reopen');
  assert.ok(serviceContent.includes('/enquiries/duplicates/check'), 'Calls POST /enquiries/duplicates/check');
  assert.ok(serviceContent.includes('/enquiries/duplicates/confirm'), 'Calls POST /enquiries/duplicates/confirm');
  assert.ok(serviceContent.includes('nueways:duplicate-reopened'), 'Dispatches duplicate-reopened event to refresh lists/counters');
  assert.ok(serviceContent.includes('nueways:duplicate-updated'), 'Dispatches duplicate-updated event to refresh lists/counters');
});

test('Duplicate SweetAlert Permissions: Enables View Duplicate Record only when authorized and disables with grey styling + explanatory message otherwise', () => {
  const authorizedSummary = {
    duplicateId: 'dup-123',
    previousEnquiryId: 'enq-123',
    previousCustomerName: 'Rajesh Kumar',
    maskedMobile: '98XXXX3210',
    existingDuplicateStatus: 'PENDING_REVIEW',
    firstDetectionDate: '2026-10-10T00:00:00.000Z',
    previousLeadStatus: 'CLOSED' as const,
    previousAssignedAgent: 'Rahul Agent A1',
    isDoNotContact: false,
    canViewDuplicateRecord: true,
    authorizedDestination: '/duplicate-data',
  };

  const authBuilt = buildPendingDuplicateSwalOptions(authorizedSummary);
  assert.strictEqual(authBuilt.canView, true, 'Authorized Sales Agent/TL/Manager/Admin has canView = true');
  assert.strictEqual(authBuilt.options.confirmButtonText, 'View Duplicate Record');
  assert.strictEqual(authBuilt.options.cancelButtonText, 'Close');
  assert.strictEqual(authBuilt.options.focusCancel, false);
  assert.strictEqual(authBuilt.options.preConfirm?.(undefined), true);
  assert.ok(
    !String(authBuilt.options.html).includes('This lead is assigned to another sales agent.'),
    'Authorized popup omits unauthorized notice'
  );

  // Unauthorized / other Sales Agent lead (canViewDuplicateRecord: false)
  const unauthorizedSummary = {
    ...authorizedSummary,
    duplicateId: '',
    previousEnquiryId: '',
    canViewDuplicateRecord: false,
    authorizedDestination: undefined,
  };
  const unauthBuilt = buildPendingDuplicateSwalOptions(unauthorizedSummary);
  assert.strictEqual(unauthBuilt.canView, false, 'Unauthorized user has canView = false');
  assert.strictEqual(unauthBuilt.options.confirmButtonText, 'View Duplicate Record');
  assert.strictEqual(unauthBuilt.options.cancelButtonText, 'Close');
  assert.strictEqual(unauthBuilt.options.focusCancel, true, 'Close button receives focus when View is disabled');
  assert.strictEqual(unauthBuilt.options.preConfirm?.(undefined), false, 'Blocks confirm / keyboard Enter activation');
  const html = String(unauthBuilt.options.html);
  assert.ok(
    html.includes('This lead is assigned to another sales agent. You do not have permission to view this record.'),
    'Displays exact explanatory permission message'
  );
  assert.ok(!html.includes('dup-123') && !html.includes('enq-123'), 'No unauthorized IDs or links rendered');

  // Verify didOpen genuinely disables the SweetAlert confirm button with grey styling
  const attrs = new Map<string, string>();
  const mockConfirmBtn = {
    disabled: false,
    style: {} as Record<string, string>,
    setAttribute: (k: string, v: string) => attrs.set(k, v),
  };
  const registeredListeners: Record<string, Function[]> = {};
  const mockPopup = {
    querySelector: (selector: string) => (selector === '.swal2-confirm' ? mockConfirmBtn : null),
    addEventListener: (ev: string, fn: Function) => {
      registeredListeners[ev] = registeredListeners[ev] || [];
      registeredListeners[ev].push(fn);
    },
    ownerDocument: { activeElement: mockConfirmBtn },
  };
  unauthBuilt.options.didOpen?.(mockPopup as unknown as HTMLElement);
  assert.strictEqual(mockConfirmBtn.disabled, true, 'Confirm button DOM element is genuinely disabled');
  assert.strictEqual(attrs.get('disabled'), 'disabled');
  assert.strictEqual(attrs.get('aria-disabled'), 'true');
  assert.strictEqual(attrs.get('tabindex'), '-1', 'Removed from keyboard tab order');
  assert.strictEqual(mockConfirmBtn.style.cursor, 'not-allowed');
  assert.strictEqual(mockConfirmBtn.style.backgroundColor, '#cbd5e1', 'Grey disabled background applied');

  // Missing permission flag defaults to disabled
  const missingPermBuilt = buildPendingDuplicateSwalOptions({
    ...authorizedSummary,
    canViewDuplicateRecord: undefined as unknown as boolean,
  });
  assert.strictEqual(missingPermBuilt.canView, false, 'Missing permission defaults to disabled');
  assert.strictEqual(missingPermBuilt.options.preConfirm?.(undefined), false);

  // Verify NewEnquiryModal and DuplicateDataPage consistently enforce backend permission flags
  const modalSrc = fs.readFileSync(
    path.join(CLIENT_SRC, 'features/sales-dashboard/components/NewEnquiryModal.tsx'),
    'utf-8'
  );
  assert.ok(modalSrc.includes('canViewDuplicateRecord === true'), 'NewEnquiryModal checks canViewDuplicateRecord === true before redirect');
  assert.ok(modalSrc.includes('canViewExistingLead === true'), 'NewEnquiryModal checks canViewExistingLead === true before redirect');
});
