import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, LayoutDashboard, Inbox } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { NewEnquiryModal } from '../sales-dashboard/components/NewEnquiryModal.js';

/**
 * Reuses the exact original CRM NewEnquiryModal for Marketing Manager
 * so Sidebar -> Add New Lead and Dashboard -> New Lead Enquiry open the identical full form.
 */
export const MarketingManagerAddLeadPage: React.FC = () => {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(true);
  const [createdCount, setCreatedCount] = useState(0);

  return (
    <div className="space-y-4 w-full max-w-3xl">
      <div className="pb-2 border-b border-edge">
        <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
          Add New Lead Enquiry
        </h1>
      </div>

      <Card className="p-6 space-y-4">
        <p className="text-xs text-content-secondary">
          {createdCount > 0
            ? `${createdCount} lead(s) submitted successfully. You can add another lead enquiry or return to the dashboard.`
            : 'Open the full New Lead Enquiry form to register a prospect with all CRM fields and authorized assignment options.'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsModalOpen(true)}
          >
            New Lead Enquiry
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<LayoutDashboard className="h-3.5 w-3.5" />}
            onClick={() => navigate('/marketing-manager/dashboard')}
          >
            Back to Dashboard
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<Inbox className="h-3.5 w-3.5" />}
            onClick={() => navigate('/marketing-manager/unassigned-leads')}
          >
            Unassigned Leads
          </Button>
        </div>
      </Card>

      <NewEnquiryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onEnquiryCreated={() => {
          setCreatedCount((c) => c + 1);
        }}
      />
    </div>
  );
};
