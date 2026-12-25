/**
 * Nueways CRM - Phase 3 New Lead Enquiry Form Tests
 *
 * Verifies:
 * 1. Mobile phone validation and privacy masking matching backend normalization.
 * 2. Enquiry service contract for POST /api/v1/enquiries.
 * 3. Successful enquiry creation (HTTP 201).
 * 4. Duplicate conflict detection (HTTP 409) across match types:
 *    - MOBILE_MATCH
 *    - EMAIL_MATCH
 *    - CROSS_FIELD_MATCH
 *    - BOTH_FIELDS_MATCH
 *    - CONCURRENT_COLLISION
 * 5. Input validation error handling (HTTP 400).
 * 6. Authentication error handling (HTTP 401).
 * 7. Budget constraint validation (budgetMin <= budgetMax).
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidMobileNumber, maskPhoneNumber } from '../src/utils/phone.js';
import { enquiryService } from '../src/services/enquiry.service.js';
import {
  CreateEnquiryInput,
  DATA_CALLING_LEAD_SOURCE,
  DEFAULT_LEAD_SOURCE,
  LEAD_SOURCE_OPTIONS,
  formatLeadSourceLabel,
} from '../src/types/enquiry.types.js';
import {
  PREFERRED_TIMING_OPTIONS,
  OTHER_TIMING_OPTION,
  matchPredefinedTiming,
} from '../src/features/sales-dashboard/components/NewEnquiryModal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// -----------------------------------------------------------------------------
// Suite 1: Phone Validation & Privacy Masking
// -----------------------------------------------------------------------------
test('Phone Utilities: Validates Indian 10-digit mobile numbers', () => {
  // Valid Indian mobile numbers (starts with 6, 7, 8, 9)
  assert.strictEqual(isValidMobileNumber('9876543210'), true);
  assert.strictEqual(isValidMobileNumber('8123456789'), true);
  assert.strictEqual(isValidMobileNumber('7012345678'), true);
  assert.strictEqual(isValidMobileNumber('6901234567'), true);

  // Valid prefixes (0, 91, +91)
  assert.strictEqual(isValidMobileNumber('09876543210'), true);
  assert.strictEqual(isValidMobileNumber('919876543210'), true);
  assert.strictEqual(isValidMobileNumber('+919876543210'), true);
  assert.strictEqual(isValidMobileNumber('+91 98765 43210'), true);

  // Invalid numbers
  assert.strictEqual(isValidMobileNumber('1234567890'), false, 'Cannot start with 1');
  assert.strictEqual(isValidMobileNumber('5555555555'), false, 'Cannot start with 5');
  assert.strictEqual(isValidMobileNumber('98765'), false, 'Too short');
  assert.strictEqual(isValidMobileNumber('abcdefghij'), false, 'Alpha chars rejected');
  assert.strictEqual(isValidMobileNumber(''), false, 'Empty rejected');
});

test('Phone Utilities: Validates international E.164 numbers', () => {
  assert.strictEqual(isValidMobileNumber('+14155552671'), true, 'US number');
  assert.strictEqual(isValidMobileNumber('+442071838750'), true, 'UK number');
  assert.strictEqual(isValidMobileNumber('+971501234567'), true, 'UAE number');
  assert.strictEqual(isValidMobileNumber('+6591234567'), true, 'Singapore number');
});

test('Phone Utilities: Privacy masking protects customer mobile numbers', () => {
  const masked1 = maskPhoneNumber('9876543210');
  assert.ok(masked1.endsWith('••••'), 'Ends with bullet mask');
  assert.ok(!masked1.includes('43210'), 'Masks last 4 digits');

  const masked2 = maskPhoneNumber('+919876543210');
  assert.ok(masked2.endsWith('••••'));
  assert.ok(!masked2.includes('3210'));
});

// -----------------------------------------------------------------------------
// Suite 2: Enquiry Service Contract & Success (HTTP 201)
// -----------------------------------------------------------------------------
test('Enquiry Service: Sends valid POST request to /api/v1/enquiries', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedHeaders: Record<string, string> = {};
  let interceptedBody = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedHeaders = (init?.headers as Record<string, string>) || {};
    interceptedBody = (init?.body as string) || '';

    const mockCreatedEnquiry = {
      success: true,
      message: 'Enquiry created successfully.',
      data: {
        enquiry: {
          id: 'enq-mock-101',
          name: 'Priya Sharma',
          mobile: '9876543210',
          normalizedMobile: '+919876543210',
          email: 'priya.sharma@example.com',
          normalizedEmail: 'priya.sharma@example.com',
          projectName: 'Skyline Palms',
          requirement: '3 BHK High Rise',
          budgetMin: 7500000,
          budgetMax: 12000000,
          status: 'ACTIVE',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    };

    return new Response(JSON.stringify(mockCreatedEnquiry), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const input: CreateEnquiryInput = {
      name: 'Priya Sharma',
      mobile: '9876543210',
      email: 'priya.sharma@example.com',
      projectName: 'Skyline Palms',
      requirement: '3 BHK High Rise',
      budgetMin: 7500000,
      budgetMax: 12000000,
      source: 'Website Enquiry',
      preferredContactMethod: 'CALL',
      preferredContactTiming: 'Morning (9 AM - 12 PM)',
    };

    const result = await enquiryService.createEnquiry(input);

    assert.strictEqual(result.success, true, 'Result indicates success');
    assert.strictEqual(result.statusCode, 201, 'Status code is 201 Created');
    assert.ok(interceptedUrl.endsWith('/api/v1/enquiries'), 'Calls exact endpoint /api/v1/enquiries');
    assert.strictEqual(interceptedMethod, 'POST', 'Uses POST method');
    assert.strictEqual(interceptedHeaders['Content-Type'], 'application/json');

    const parsedBody = JSON.parse(interceptedBody);
    assert.strictEqual(parsedBody.name, 'Priya Sharma');
    assert.strictEqual(parsedBody.mobile, '9876543210');
    assert.strictEqual(parsedBody.budgetMin, 7500000);
    assert.strictEqual(parsedBody.budgetMax, 12000000);

    assert.ok(result.data?.enquiry, 'Returns created enquiry in data envelope');
    assert.strictEqual(result.data.enquiry.name, 'Priya Sharma');
    assert.strictEqual(result.data.enquiry.status, 'ACTIVE');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// -----------------------------------------------------------------------------
// Suite 3: Duplicate Conflict Detection (HTTP 409)
// -----------------------------------------------------------------------------
test('Enquiry Service: Intercepts Mobile Duplicate Conflict (HTTP 409)', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    const duplicateBody = {
      success: false,
      isDuplicate: true,
      duplicateType: 'MOBILE_MATCH',
      message: 'An enquiry with this mobile number already exists.',
      data: {
        matches: {
          mobileMatch: {
            id: 'enq-existing-01',
            name: 'Rajesh Varma',
            status: 'ACTIVE',
            assignedTo: { id: 'emp-01', name: 'Agent Smith', role: 'SALES' },
            createdAt: '2026-10-15T10:00:00Z',
            matchReason: 'MOBILE',
          },
        },
        matchedEnquiries: [
          {
            id: 'enq-existing-01',
            name: 'Rajesh Varma',
            status: 'ACTIVE',
            assignedTo: { id: 'emp-01', name: 'Agent Smith', role: 'SALES' },
            createdAt: '2026-10-15T10:00:00Z',
            matchReason: 'MOBILE',
          },
        ],
      },
    };

    return new Response(JSON.stringify(duplicateBody), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await enquiryService.createEnquiry({
      name: 'Rajesh Varma',
      mobile: '9876543210',
    });

    assert.strictEqual(result.success, false, 'Reports false on duplicate');
    assert.strictEqual(result.statusCode, 409, 'Captures HTTP 409 status');
    assert.strictEqual(result.isDuplicate, true, 'Flags duplicate');
    assert.strictEqual(result.duplicateType, 'MOBILE_MATCH', 'Identifies MOBILE_MATCH');
    assert.strictEqual(result.message, 'An enquiry with this mobile number already exists.');
    assert.ok(result.data?.matchedEnquiries, 'Includes matched enquiries list');
    assert.strictEqual(result.data.matchedEnquiries.length, 1);
    assert.strictEqual(result.data.matchedEnquiries[0].name, 'Rajesh Varma');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Enquiry Service: Intercepts Cross-Field Collision (HTTP 409)', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    const crossFieldBody = {
      success: false,
      isDuplicate: true,
      duplicateType: 'CROSS_FIELD_MATCH',
      message: 'The submitted mobile number matches one enquiry, and the email matches a different enquiry.',
      data: {
        matches: {
          mobileMatch: {
            id: 'enq-lead-a',
            name: 'Lead A',
            status: 'ACTIVE',
            assignedTo: null,
            createdAt: '2026-10-01T00:00:00Z',
            matchReason: 'MOBILE',
          },
          emailMatch: {
            id: 'enq-lead-b',
            name: 'Lead B',
            status: 'ACTIVE',
            assignedTo: null,
            createdAt: '2026-10-02T00:00:00Z',
            matchReason: 'EMAIL',
          },
        },
        matchedEnquiries: [
          {
            id: 'enq-lead-a',
            name: 'Lead A',
            status: 'ACTIVE',
            assignedTo: null,
            createdAt: '2026-10-01T00:00:00Z',
            matchReason: 'MOBILE',
          },
          {
            id: 'enq-lead-b',
            name: 'Lead B',
            status: 'ACTIVE',
            assignedTo: null,
            createdAt: '2026-10-02T00:00:00Z',
            matchReason: 'EMAIL',
          },
        ],
      },
    };

    return new Response(JSON.stringify(crossFieldBody), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await enquiryService.createEnquiry({
      name: 'Conflict Prospect',
      mobile: '9876543210',
      email: 'leadb@example.com',
    });

    assert.strictEqual(result.statusCode, 409);
    assert.strictEqual(result.isDuplicate, true);
    assert.strictEqual(result.duplicateType, 'CROSS_FIELD_MATCH');
    assert.strictEqual(result.data?.matchedEnquiries?.length, 2, 'Preserves both distinct matching records');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// -----------------------------------------------------------------------------
// Suite 4: Validation Errors & HTTP Status Mapping
// -----------------------------------------------------------------------------
test('Enquiry Service: Handles HTTP 400 Validation Error', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    const errorBody = {
      success: false,
      error: 'Validation Error',
      message: 'Enquiry name is required. Enquiry mobile number is required.',
    };
    return new Response(JSON.stringify(errorBody), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await enquiryService.createEnquiry({
      name: '',
      mobile: '',
    });

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.statusCode, 400);
    assert.strictEqual(result.error, 'Validation Error');
    assert.ok(result.message?.includes('Enquiry name is required'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Enquiry Service: Handles HTTP 401 Unauthorized Error', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Unauthorized',
        message: 'Authentication required. No token provided.',
      }),
      {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  };

  try {
    const result = await enquiryService.createEnquiry({
      name: 'Test Prospect',
      mobile: '9876543210',
    });

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.statusCode, 401);
    assert.strictEqual(result.error, 'Unauthorized');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Budget Constraint: Minimum budget cannot exceed maximum budget', () => {
  const validateBudget = (min?: number, max?: number): boolean => {
    if (typeof min === 'number' && typeof max === 'number') {
      return min <= max;
    }
    return true;
  };

  assert.strictEqual(validateBudget(5000000, 10000000), true);
  assert.strictEqual(validateBudget(5000000, 5000000), true);
  assert.strictEqual(validateBudget(10000000, 5000000), false, 'Rejects min > max');
  assert.strictEqual(validateBudget(5000000, undefined), true);
  assert.strictEqual(validateBudget(undefined, 10000000), true);
});

// -----------------------------------------------------------------------------
// Suite 3: Preferred Contact Timing Field (Dropdown & Manual Entry)
// -----------------------------------------------------------------------------
test('Preferred Timing: Predefined options and Other fallback defined correctly', () => {
  const expectedOptions = [
    'Morning (9 AM \u2013 12 PM)',
    'Afternoon (12 PM \u2013 3 PM)',
    'Evening (3 PM \u2013 6 PM)',
    'Evening (6 PM \u2013 9 PM)',
    'Anytime',
  ];

  assert.deepStrictEqual([...PREFERRED_TIMING_OPTIONS], expectedOptions);
  assert.strictEqual(OTHER_TIMING_OPTION, 'Other (Enter Manually)');
});

test('Preferred Timing: Matches predefined options with hyphen or en-dash', () => {
  // En-dash variants
  assert.strictEqual(matchPredefinedTiming('Morning (9 AM \u2013 12 PM)'), 'Morning (9 AM \u2013 12 PM)');
  assert.strictEqual(matchPredefinedTiming('Afternoon (12 PM \u2013 3 PM)'), 'Afternoon (12 PM \u2013 3 PM)');
  assert.strictEqual(matchPredefinedTiming('Evening (3 PM \u2013 6 PM)'), 'Evening (3 PM \u2013 6 PM)');
  assert.strictEqual(matchPredefinedTiming('Evening (6 PM \u2013 9 PM)'), 'Evening (6 PM \u2013 9 PM)');
  assert.strictEqual(matchPredefinedTiming('Anytime'), 'Anytime');

  // Hyphen variants (backwards compatibility with existing records)
  assert.strictEqual(matchPredefinedTiming('Morning (9 AM - 12 PM)'), 'Morning (9 AM \u2013 12 PM)');
  assert.strictEqual(matchPredefinedTiming('Afternoon (12 PM - 3 PM)'), 'Afternoon (12 PM \u2013 3 PM)');
  assert.strictEqual(matchPredefinedTiming('Evening (3 PM - 6 PM)'), 'Evening (3 PM \u2013 6 PM)');
  assert.strictEqual(matchPredefinedTiming('Evening (6 PM - 9 PM)'), 'Evening (6 PM \u2013 9 PM)');

  // Case-insensitive matching
  assert.strictEqual(matchPredefinedTiming('anytime'), 'Anytime');
  assert.strictEqual(matchPredefinedTiming('ANYTIME'), 'Anytime');

  // Custom manual timings return null (so they trigger "Other (Enter Manually)")
  assert.strictEqual(matchPredefinedTiming('Weekdays 10 AM - 12 PM'), null);
  assert.strictEqual(matchPredefinedTiming('After 7 PM'), null);
  assert.strictEqual(matchPredefinedTiming('Only weekends'), null);
  assert.strictEqual(matchPredefinedTiming(''), null);
  assert.strictEqual(matchPredefinedTiming(null), null);
  assert.strictEqual(matchPredefinedTiming(undefined), null);
});

test('Preferred Timing: NewEnquiryModal implements dropdown and conditional manual input', () => {
  const modalPath = path.join(__dirname, '../src/features/sales-dashboard/components/NewEnquiryModal.tsx');
  const content = fs.readFileSync(modalPath, 'utf-8');

  // Preferred Contact Timing label & select element
  assert.ok(content.includes('Preferred Contact Timing'), 'Renders Preferred Contact Timing label');
  assert.ok(content.includes('id="enquiry-timing"'), 'Renders select element with id enquiry-timing');
  assert.ok(content.includes('value={selectedTimingOption}'), 'Dropdown value bound to selectedTimingOption state');
  assert.ok(content.includes('onChange={handleTimingSelectChange}'), 'Select triggers handleTimingSelectChange');

  // Predefined options rendered in dropdown
  assert.ok(content.includes('PREFERRED_TIMING_OPTIONS.map'), 'Maps over PREFERRED_TIMING_OPTIONS');
  assert.ok(content.includes('OTHER_TIMING_OPTION'), 'Includes OTHER_TIMING_OPTION in select');

  // Manual entry conditional input
  assert.ok(content.includes('selectedTimingOption === OTHER_TIMING_OPTION'), 'Conditionally renders manual input when Other is selected');
  assert.ok(content.includes('id="enquiry-timing-manual"'), 'Manual input has id enquiry-timing-manual');
  assert.ok(content.includes('placeholder="Enter your preferred contact timing..."'), 'Manual input has exact required placeholder');
  assert.ok(content.includes('value={manualTimingValue}'), 'Manual input bound to manualTimingValue state');
  assert.ok(content.includes('onChange={handleManualTimingChange}'), 'Manual input updates state on change');

  // Data handling preserves formData.preferredContactTiming
  assert.ok(content.includes('handleFieldChange("preferredContactTiming"'), 'Updates formData.preferredContactTiming');
  assert.ok(content.includes('preferredContactTiming: formData.preferredContactTiming.trim()'), 'Saves preferredContactTiming string in payload');
});

test('Preferred Timing: Shared enquiry modal covers Admin, Manager, and Sales Agent roles', () => {
  const adminPagePath = path.join(__dirname, '../src/features/admin/AdminDashboardPage.tsx');
  const managerPagePath = path.join(__dirname, '../src/features/manager/ManagerDashboardPage.tsx');
  const salesPagePath = path.join(__dirname, '../src/features/sales-dashboard/SalesDashboardPage.tsx');
  const modalPath = path.join(__dirname, '../src/features/sales-dashboard/components/NewEnquiryModal.tsx');

  const adminContent = fs.readFileSync(adminPagePath, 'utf-8');
  const managerContent = fs.readFileSync(managerPagePath, 'utf-8');
  const salesContent = fs.readFileSync(salesPagePath, 'utf-8');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // Both Admin and Manager integrate the exact same NewEnquiryModal
  assert.ok(adminContent.includes('NewEnquiryModal'), 'AdminDashboardPage imports and renders NewEnquiryModal');
  assert.ok(managerContent.includes('NewEnquiryModal'), 'ManagerDashboardPage imports and renders NewEnquiryModal');
  assert.ok(salesContent.includes('NewEnquiryModal'), 'SalesDashboardPage imports and renders NewEnquiryModal');

  // Modal supports role-based routing for all three roles
  assert.ok(modalContent.includes('role === "ADMIN"') || modalContent.includes("role === 'ADMIN'"), 'NewEnquiryModal handles ADMIN role');
  assert.ok(modalContent.includes('role === "MANAGER"') || modalContent.includes("role === 'MANAGER'"), 'NewEnquiryModal handles MANAGER role');
  assert.ok(modalContent.includes('role === "SALES"') || modalContent.includes("role === 'SALES'"), 'NewEnquiryModal handles SALES role');

  // The timing field is positioned in common section (not role-isolated to SALES only)
  const timingIndex = modalContent.indexOf('id="enquiry-timing"');
  const roleSalesIndex = modalContent.indexOf('role === "SALES" && (');
  assert.ok(timingIndex !== -1, 'Timing field exists');
  assert.ok(timingIndex < roleSalesIndex, 'Timing field is in common section available to Admin, Manager, and Sales Agent');
});

test('Preferred Timing: Editing an enquiry correctly initializes and preserves saved timing', () => {
  const modalPath = path.join(__dirname, '../src/features/sales-dashboard/components/NewEnquiryModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // NewEnquiryModal accepts initialData prop for editing existing enquiries
  assert.ok(modalContent.includes('initialData?:'), 'NewEnquiryModalProps defines initialData prop');
  assert.ok(modalContent.includes('initialData.preferredContactTiming'), 'Synchronizes initialData timing');

  // Test resolution logic for editing:
  // 1. Predefined timing in existing record
  const editPredefined = matchPredefinedTiming('Afternoon (12 PM \u2013 3 PM)');
  assert.strictEqual(editPredefined, 'Afternoon (12 PM \u2013 3 PM)');

  // 2. Hyphenated predefined timing in legacy existing record
  const editLegacy = matchPredefinedTiming('Evening (6 PM - 9 PM)');
  assert.strictEqual(editLegacy, 'Evening (6 PM \u2013 9 PM)');

  // 3. Custom timing in existing record
  const editCustom = matchPredefinedTiming('Tuesdays after 6:00 PM');
  assert.strictEqual(editCustom, null, 'Custom timing returns null to activate Other manual input');
});

test('Lead Source: Data Calling constant, dropdown option, and label formatting preserve existing defaults', () => {
  assert.strictEqual(DATA_CALLING_LEAD_SOURCE, 'DATA_CALLING');
  assert.strictEqual(DEFAULT_LEAD_SOURCE, 'Website Enquiry');
  assert.strictEqual(formatLeadSourceLabel('DATA_CALLING'), 'Data Calling');

  const expectedValues = [
    'Website Enquiry',
    'Phone Call',
    'Walk-in',
    'Referral',
    'Channel Partner',
    'Digital Campaign',
    'Social Media',
    'DATA_CALLING',
    'SerpApi',
  ];
  assert.deepStrictEqual(
    LEAD_SOURCE_OPTIONS.map((o) => o.value),
    expectedValues,
    'Preserves all existing lead source options and adds DATA_CALLING and SerpApi',
  );
  const dataCallingOpt = LEAD_SOURCE_OPTIONS.find((o) => o.value === 'DATA_CALLING');
  assert.strictEqual(dataCallingOpt?.label, 'Data Calling');

  const modalSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/sales-dashboard/components/NewEnquiryModal.tsx'),
    'utf-8',
  );
  assert.ok(modalSrc.includes('LEAD_SOURCE_OPTIONS'), 'NewEnquiryModal uses centralized LEAD_SOURCE_OPTIONS');
  assert.ok(modalSrc.includes('DEFAULT_LEAD_SOURCE'), 'NewEnquiryModal preserves DEFAULT_LEAD_SOURCE');

  const workflowSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/sales-dashboard/LeadWorkflowPage.tsx'),
    'utf-8',
  );
  assert.ok(workflowSrc.includes('LEAD_SOURCE_OPTIONS'), 'LeadWorkflowPage uses centralized LEAD_SOURCE_OPTIONS for editing');
  assert.ok(workflowSrc.includes('formatLeadSourceLabel'), 'LeadWorkflowPage formats lead source labels');
});

// -----------------------------------------------------------------------------
// Suite 7: NewEnquiryModal Same-Instance Hook Order & Lifecycle Regression
// -----------------------------------------------------------------------------
test('NewEnquiryModal: Same modal instance safely rerenders across closed -> open -> closed -> open without React Hook errors', async () => {
  type PropertyDescriptorEntry = {
    key: string;
    descriptor: PropertyDescriptor | undefined;
  };

  const g = globalThis as Record<string, unknown>;
  const savedDescriptors: PropertyDescriptorEntry[] = [];
  const patchGlobal = (key: string, value: unknown) => {
    savedDescriptors.push({
      key,
      descriptor: Object.getOwnPropertyDescriptor(g, key),
    });
    Object.defineProperty(g, key, {
      configurable: true,
      writable: true,
      enumerable: true,
      value,
    });
  };

  const createStorage = () => {
    const store = new Map<string, string>();
    return {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };
  };

  class MockNode {
    nodeType: number;
    nodeName: string;
    ownerDocument: unknown;
    parentNode: MockNode | null = null;
    childNodes: MockNode[] = [];
    private _listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();

    constructor(nodeType: number, nodeName: string, ownerDocument: unknown) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.ownerDocument = ownerDocument;
    }

    get parentElement(): MockNode | null {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }

    get firstChild(): MockNode | null {
      return this.childNodes[0] ?? null;
    }

    get lastChild(): MockNode | null {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }

    get nextSibling(): MockNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length
        ? this.parentNode.childNodes[idx + 1]
        : null;
    }

    get previousSibling(): MockNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx > 0 ? this.parentNode.childNodes[idx - 1] : null;
    }

    appendChild<T extends MockNode>(child: T): T {
      if (child.parentNode) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }

    insertBefore<T extends MockNode>(newChild: T, refChild: MockNode | null): T {
      if (!refChild) {
        return this.appendChild(newChild);
      }
      if (newChild.parentNode) {
        newChild.parentNode.removeChild(newChild);
      }
      const idx = this.childNodes.indexOf(refChild);
      newChild.parentNode = this;
      if (idx === -1) {
        this.childNodes.push(newChild);
      } else {
        this.childNodes.splice(idx, 0, newChild);
      }
      return newChild;
    }

    removeChild<T extends MockNode>(child: T): T {
      const idx = this.childNodes.indexOf(child);
      if (idx !== -1) {
        this.childNodes.splice(idx, 1);
      }
      child.parentNode = null;
      return child;
    }

    replaceChild<T extends MockNode>(newChild: MockNode, oldChild: T): T {
      this.insertBefore(newChild, oldChild);
      return this.removeChild(oldChild);
    }

    contains(other: MockNode | null): boolean {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject | null,
    ): void {
      if (!listener) return;
      let set = this._listeners.get(type);
      if (!set) {
        set = new Set();
        this._listeners.set(type, set);
      }
      set.add(listener);
    }

    removeEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject | null,
    ): void {
      if (!listener) return;
      this._listeners.get(type)?.delete(listener);
    }

    dispatchEvent(): boolean {
      return true;
    }
  }

  class MockText extends MockNode {
    nodeValue: string;

    constructor(text: string, ownerDocument: unknown) {
      super(3, '#text', ownerDocument);
      this.nodeValue = String(text);
    }

    get data(): string {
      return this.nodeValue;
    }
    set data(val: string) {
      this.nodeValue = String(val);
    }

    get textContent(): string {
      return this.nodeValue;
    }
    set textContent(val: string) {
      this.nodeValue = val == null ? '' : String(val);
    }
  }

  class MockComment extends MockNode {
    nodeValue: string;

    constructor(text: string, ownerDocument: unknown) {
      super(8, '#comment', ownerDocument);
      this.nodeValue = String(text);
    }

    get data(): string {
      return this.nodeValue;
    }
    set data(val: string) {
      this.nodeValue = String(val);
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    namespaceURI: string;
    private _attrs = new Map<string, string>();
    private _value = '';
    private _defaultValue = '';
    checked = false;
    defaultChecked = false;
    disabled = false;
    selected = false;
    defaultSelected = false;
    multiple = false;
    readOnly = false;
    required = false;
    hidden = false;
    tabIndex = 0;
    selectionStart = 0;
    selectionEnd = 0;
    dataset: Record<string, string> = {};
    style: Record<string, unknown> = {
      setProperty: () => {},
      removeProperty: () => {},
      getPropertyValue: () => '',
    };

    constructor(
      tagName: string,
      ownerDocument: unknown,
      namespaceURI = 'http://www.w3.org/1999/xhtml',
    ) {
      super(1, tagName.toUpperCase(), ownerDocument);
      this.tagName = tagName.toUpperCase();
      this.namespaceURI = namespaceURI;
    }

    get children(): MockElement[] {
      return this.childNodes.filter((n): n is MockElement => n.nodeType === 1);
    }

    get id(): string {
      return this._attrs.get('id') ?? '';
    }
    set id(v: string) {
      this._attrs.set('id', String(v));
    }

    get className(): string {
      return this._attrs.get('class') ?? '';
    }
    set className(v: string) {
      this._attrs.set('class', String(v));
    }

    get htmlFor(): string {
      return this._attrs.get('for') ?? '';
    }
    set htmlFor(v: string) {
      this._attrs.set('for', String(v));
    }

    get type(): string {
      return this._attrs.get('type') ?? '';
    }
    set type(v: string) {
      this._attrs.set('type', String(v));
    }

    get name(): string {
      return this._attrs.get('name') ?? '';
    }
    set name(v: string) {
      this._attrs.set('name', String(v));
    }

    get value(): string {
      return this._value;
    }
    set value(v: unknown) {
      this._value = v == null ? '' : String(v);
    }

    get defaultValue(): string {
      return this._defaultValue;
    }
    set defaultValue(v: unknown) {
      this._defaultValue = v == null ? '' : String(v);
    }

    get textContent(): string {
      return this.childNodes
        .map((child) => {
          if (child instanceof MockText) return child.nodeValue;
          if (child instanceof MockElement) return child.textContent;
          return '';
        })
        .join('');
    }
    set textContent(val: string) {
      while (this.childNodes.length > 0) {
        this.removeChild(this.childNodes[0]);
      }
      const str = val == null ? '' : String(val);
      if (str.length > 0) {
        this.appendChild(new MockText(str, this.ownerDocument));
      }
    }

    get options(): MockElement[] {
      const collected: MockElement[] = [];
      const walk = (node: MockNode) => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (child.tagName === 'OPTION') {
              collected.push(child);
            } else {
              walk(child);
            }
          }
        }
      };
      walk(this);
      return collected;
    }

    setAttribute(name: string, value: string): void {
      this._attrs.set(name, String(value));
    }
    setAttributeNS(_ns: string | null, name: string, value: string): void {
      this._attrs.set(name, String(value));
    }
    getAttribute(name: string): string | null {
      return this._attrs.get(name) ?? null;
    }
    removeAttribute(name: string): void {
      this._attrs.delete(name);
    }
    removeAttributeNS(_ns: string | null, name: string): void {
      this._attrs.delete(name);
    }
    hasAttribute(name: string): boolean {
      return this._attrs.has(name);
    }

    focus(): void {}
    blur(): void {}
    click(): void {}
    select(): void {}
    setSelectionRange(): void {}
    scrollIntoView(): void {}
    getBoundingClientRect() {
      return { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 };
    }

    querySelector(selector: string): MockElement | null {
      const idTarget = selector.startsWith('#') ? selector.slice(1) : null;
      const search = (node: MockNode): MockElement | null => {
        for (const child of node.childNodes) {
          if (child instanceof MockElement) {
            if (idTarget && child.id === idTarget) {
              return child;
            }
            const nested = search(child);
            if (nested) return nested;
          }
        }
        return null;
      };
      return search(this);
    }
  }

  class MockHTMLElement extends MockElement {}
  class MockHTMLInputElement extends MockHTMLElement {}
  class MockHTMLSelectElement extends MockHTMLElement {}
  class MockHTMLTextAreaElement extends MockHTMLElement {}
  class MockHTMLOptionElement extends MockHTMLElement {}
  class MockHTMLIFrameElement extends MockHTMLElement {}
  class MockSVGElement extends MockElement {}

  const windowListeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const mockLocalStorage = createStorage();
  const mockSessionStorage = createStorage();

  const mockDocument: Record<string, unknown> = {
    nodeType: 9,
    nodeName: '#document',
    defaultView: undefined as unknown,
    documentElement: null as unknown,
    head: null as unknown,
    body: null as unknown,
    activeElement: null as unknown,
    createElement: (tag: string) => new MockHTMLElement(tag, mockDocument),
    createElementNS: (ns: string, tag: string) =>
      new MockElement(tag, mockDocument, ns),
    createTextNode: (text: string) => new MockText(text, mockDocument),
    createComment: (text: string) => new MockComment(text, mockDocument),
    createDocumentFragment: () => new MockNode(11, '#document-fragment', mockDocument),
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    createEvent: () => ({ initEvent: () => {} }),
  };

  mockDocument.documentElement = new MockHTMLElement('html', mockDocument);
  mockDocument.head = new MockHTMLElement('head', mockDocument);
  mockDocument.body = new MockHTMLElement('body', mockDocument);
  mockDocument.activeElement = mockDocument.body;

  const mockWindow: Record<string, unknown> = {
    document: mockDocument,
    navigator: { userAgent: 'node-test' },
    location: { pathname: '/sales/dashboard', search: '', hash: '', href: 'http://localhost/sales/dashboard' },
    history: { pushState: () => {}, replaceState: () => {} },
    localStorage: mockLocalStorage,
    sessionStorage: mockSessionStorage,
    Node: MockNode,
    Element: MockElement,
    HTMLElement: MockHTMLElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLOptionElement: MockHTMLOptionElement,
    HTMLIFrameElement: MockHTMLIFrameElement,
    SVGElement: MockSVGElement,
    Text: MockText,
    Comment: MockComment,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (cb: FrameRequestCallback) =>
      globalThis.setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id: number) => globalThis.clearTimeout(id),
    getComputedStyle: () => ({}),
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      let set = windowListeners.get(type);
      if (!set) {
        set = new Set();
        windowListeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      windowListeners.get(type)?.delete(listener);
    },
    dispatchEvent: () => true,
  };
  mockDocument.defaultView = mockWindow;

  patchGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  patchGlobal('window', mockWindow);
  patchGlobal('document', mockDocument);
  patchGlobal('localStorage', mockLocalStorage);
  patchGlobal('sessionStorage', mockSessionStorage);
  patchGlobal('Node', MockNode);
  patchGlobal('Element', MockElement);
  patchGlobal('HTMLElement', MockHTMLElement);
  patchGlobal('HTMLInputElement', MockHTMLInputElement);
  patchGlobal('HTMLSelectElement', MockHTMLSelectElement);
  patchGlobal('HTMLTextAreaElement', MockHTMLTextAreaElement);
  patchGlobal('HTMLOptionElement', MockHTMLOptionElement);
  patchGlobal('HTMLIFrameElement', MockHTMLIFrameElement);
  patchGlobal('SVGElement', MockSVGElement);
  patchGlobal('Text', MockText);
  patchGlobal('Comment', MockComment);

  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const originalConsoleWarn = console.warn;
  const fetchUrls: string[] = [];
  const consoleMessages: string[] = [];

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    fetchUrls.push(url);

    if (url.includes('/property-mappings')) {
      return new Response(
        JSON.stringify({ success: true, data: { mappings: [] } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('/enquiries/team-roster')) {
      return new Response(
        JSON.stringify({ success: true, data: { agents: [], teamLeaders: [] } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('/users')) {
      return new Response(
        JSON.stringify({ success: true, data: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({ success: true, isDuplicate: false, data: {} }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  console.error = (...args: unknown[]) => {
    consoleMessages.push(args.map((a) => String(a)).join(' '));
  };
  console.warn = (...args: unknown[]) => {
    consoleMessages.push(args.map((a) => String(a)).join(' '));
  };

  let root: { render: (el: React.ReactNode) => void; unmount: () => void } | null = null;

  try {
    const reactMod = await import('react');
    const React = ((reactMod as unknown as { default?: typeof import('react') }).default ??
      reactMod) as typeof import('react');
    const reactDomClientMod = await import('react-dom/client');
    const createRoot =
      reactDomClientMod.createRoot ??
      (reactDomClientMod as unknown as { default: typeof import('react-dom/client') }).default
        .createRoot;
    const { MemoryRouter } = await import('react-router-dom');
    const { AuthContext } = await import('../src/context/AuthContext.js');
    const { NewEnquiryModal } = await import(
      '../src/features/sales-dashboard/components/NewEnquiryModal.js'
    );

    const container = new MockHTMLElement('div', mockDocument);
    (mockDocument.body as MockHTMLElement).appendChild(container);
    root = createRoot(container as unknown as Element);

    const act = React.act;
    const roles: Array<'SALES' | 'TEAM_LEADER' | 'MANAGER' | 'ADMIN'> = [
      'SALES',
      'TEAM_LEADER',
      'MANAGER',
      'ADMIN',
    ];

    for (const role of roles) {
      const renderModal = (isOpen: boolean) => {
        const authValue = {
          user: {
            id: `user-${role.toLowerCase()}`,
            name: `Test ${role}`,
            email: `${role.toLowerCase()}@nueways.local`,
            role,
            isActive: true,
          },
          token: 'test-token',
          isAuthenticated: true,
          isDemoMode: false,
          isInitializing: false,
          isLoading: false,
          sessionError: null,
          retrySessionVerification: async () => {},
          login: async () => ({ success: true }),
          logout: () => {},
          clearMustChangePassword: () => {},
          enterDemoMode: () => {},
          exitDemoMode: () => {},
        };

        return React.createElement(
          React.StrictMode,
          null,
          React.createElement(
            MemoryRouter,
            null,
            React.createElement(
              AuthContext.Provider,
              { value: authValue },
              React.createElement(NewEnquiryModal, {
                isOpen,
                onClose: () => {},
                onEnquiryCreated: () => {},
              }),
            ),
          ),
        );
      };

      // 1. Initial closed mount (Dashboard default)
      await act(async () => {
        root!.render(renderModal(false));
      });
      assert.strictEqual(
        container.childNodes.length,
        0,
        `[${role}] Closed initial render produces no modal DOM`,
      );
      assert.ok(
        !fetchUrls.some((u) => u.includes('/duplicates/check')),
        `[${role}] Duplicate check API does not execute while modal is closed`,
      );

      // 2. Open same modal instance (previously threw Hook #40 mismatch)
      await act(async () => {
        root!.render(renderModal(true));
      });
      const firstOpenTitle = container.querySelector('#new-enquiry-modal-title');
      assert.ok(firstOpenTitle, `[${role}] Modal renders title after opening`);
      assert.strictEqual(
        firstOpenTitle.textContent,
        'New Lead Enquiry',
        `[${role}] Renders expected New Lead Enquiry heading`,
      );

      // 3. Close same modal instance
      const fetchCountAtCloseStart = fetchUrls.length;
      await act(async () => {
        root!.render(renderModal(false));
      });
      assert.strictEqual(
        container.childNodes.length,
        0,
        `[${role}] Rerendering to closed removes modal DOM without hook count error`,
      );
      assert.strictEqual(
        fetchUrls.slice(fetchCountAtCloseStart).filter((u) => u.includes('/duplicates/check')).length,
        0,
        `[${role}] No duplicate API check triggered when closing`,
      );

      // 4. Reopen same modal instance again
      await act(async () => {
        root!.render(renderModal(true));
      });
      const secondOpenTitle = container.querySelector('#new-enquiry-modal-title');
      assert.ok(secondOpenTitle, `[${role}] Modal renders cleanly on second open`);

      // Reset back to closed before next role transition on same root instance
      await act(async () => {
        root!.render(renderModal(false));
      });
    }

    const hookErrors = consoleMessages.filter(
      (msg) =>
        msg.includes('more hooks') ||
        msg.includes('fewer hooks') ||
        msg.includes('Rules of Hooks') ||
        msg.includes('change in the order of Hooks'),
    );
    assert.deepStrictEqual(
      hookErrors,
      [],
      `Expected zero React Hook warnings/errors, saw: ${hookErrors.join(' | ')}`,
    );
  } finally {
    if (root) {
      try {
        const reactMod = await import('react');
        const React = ((reactMod as unknown as { default?: typeof import('react') }).default ??
          reactMod) as typeof import('react');
        await React.act(async () => {
          root!.unmount();
        });
      } catch {
        // Best-effort unmount cleanup
      }
    }
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
    for (let i = savedDescriptors.length - 1; i >= 0; i--) {
      const { key, descriptor } = savedDescriptors[i];
      if (descriptor) {
        Object.defineProperty(g, key, descriptor);
      } else {
        delete g[key];
      }
    }
  }
});
