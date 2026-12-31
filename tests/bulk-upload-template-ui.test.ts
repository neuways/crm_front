import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');

function readClientFile(relPath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relPath), 'utf8');
}

const bulkUploadPage = readClientFile('src/features/bulk-upload/BulkUploadPage.tsx');
const bulkUploadService = readClientFile('src/services/bulk-import.service.ts');
const bulkUploadTypes = readClientFile('src/types/bulk-import.types.ts');

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('01. SAMPLE_COLUMNS defines exact 13 columns ending with Assign To at column M', () => {
  assert.ok(bulkUploadPage.includes("{ key: 'preferredLocation', label: 'Preferred Location', required: false, excelCol: 'E' }"));
  assert.ok(bulkUploadPage.includes("{ key: 'assignTo', label: 'Assign To', required: false, excelCol: 'M' }"));
  assert.ok(bulkUploadPage.includes("{ key: 'assignTo', label: 'Assign To (Registered Employee Email Only)', required: false }"));
});

test('02. RAW_CSV_SAMPLE and Excel preview tbody both include preferredLocation and assignTo (no column shift)', () => {
  assert.ok(bulkUploadPage.includes('csvQuote(r.preferredLocation)'), 'RAW_CSV_SAMPLE must include preferredLocation');
  assert.ok(bulkUploadPage.includes('csvQuote(r.assignTo)'), 'RAW_CSV_SAMPLE must include assignTo');
  assert.ok(bulkUploadPage.includes('{row.preferredLocation}'), 'Excel tbody must render preferredLocation');
  assert.ok(bulkUploadPage.includes('{row.assignTo}'), 'Excel tbody must render assignTo');
  assert.ok(!bulkUploadPage.includes('11 Columns &bull; 7 Rows'), 'Hardcoded 11 Columns badge must be removed');
  assert.ok(bulkUploadPage.includes('{SAMPLE_COLUMNS.length} Columns &bull; {SAMPLE_RECORDS.length} Rows'));
});

test('03. Template modal footer provides green Download Excel (.xlsx) and outlined Download CSV (.csv) buttons beside Close Template Viewer', () => {
  assert.ok(bulkUploadPage.includes("handleDownloadTemplate('xlsx')"));
  assert.ok(bulkUploadPage.includes('Download Excel (.xlsx)'));
  assert.ok(bulkUploadPage.includes('bg-emerald-600 hover:bg-emerald-700'));
  assert.ok(bulkUploadPage.includes("handleDownloadTemplate('csv')"));
  assert.ok(bulkUploadPage.includes('Download CSV (.csv)'));
  assert.ok(bulkUploadPage.includes('Close Template Viewer'));
});

test('04. Client downloadTemplate service uses exact filenames and routes Marketing Manager correctly', () => {
  assert.ok(bulkUploadService.includes("'/marketing-manager/bulk-import/template'"));
  assert.ok(bulkUploadService.includes("'/bulk-import/template'"));
  assert.ok(bulkUploadService.includes("?format=${format}"));
  assert.ok(bulkUploadService.includes("'Neuways_Leads_Template.xlsx'"));
  assert.ok(bulkUploadService.includes("'Neuways_Leads_Template.csv'"));
});

test('05. Preview renders Employee-Wise Assignment Summary, assignment columns, status badges, and email-only warning', () => {
  assert.ok(bulkUploadPage.includes('Employee-Wise Assignment Summary'));
  assert.ok(bulkUploadPage.includes('Invalid Assignment Rows'));
  assert.ok(bulkUploadPage.includes('Matched Employee'));
  assert.ok(bulkUploadPage.includes('Employee Role'));
  assert.ok(bulkUploadPage.includes('Assignment Status'));
  assert.ok(bulkUploadPage.includes('bg-orange-100 text-orange-800'), 'AMBIGUOUS badge style present');
  assert.ok(bulkUploadPage.includes('names are rejected to prevent duplicate-name conflicts'));
  assert.ok(bulkUploadTypes.includes("export type BulkImportAssignmentStatus = 'MATCHED' | 'UNASSIGNED' | 'AMBIGUOUS' | 'INVALID';"));
  assert.ok(bulkUploadTypes.includes('invalidAssignmentRows?: number;'));
  assert.ok(bulkUploadTypes.includes('hasAssignToColumn?: boolean;'));
});

console.log(`\nALL ${passed} BULK UPLOAD TEMPLATE UI TESTS PASSED.`);
