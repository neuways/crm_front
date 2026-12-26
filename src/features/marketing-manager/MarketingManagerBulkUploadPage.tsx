import React from 'react';
import { BulkUploadPage } from '../bulk-upload/BulkUploadPage.js';

/**
 * Reuses the exact original CRM BulkUploadPage in Marketing Manager restricted mode
 * (routed through /api/v1/marketing-manager/bulk-import/* with contact masking & no error CSV export).
 */
export const MarketingManagerBulkUploadPage: React.FC = () => {
  return <BulkUploadPage />;
};
