import React, { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppSidebar } from "./AppSidebar.js";
import { AppHeader } from "./AppHeader.js";
import { UserProfile } from "../../types/auth.types.js";
import { useAuth } from "../../context/AuthContext.js";
import { CheckCircle2, Bell, LogOut, X } from "lucide-react";
import { Button } from "../ui/Button.js";
import { ChangePasswordModal } from "../auth/ChangePasswordModal.js";
import { NetworkRecoveryBanner } from "./NetworkRecoveryBanner.js";
import { PushOnboardingBanner } from "../notifications/PushOnboardingBanner.js";
import { notificationService } from "../../services/notification.service.js";
import { clearAllNavigationData } from "../../utils/navigationHistory.js";

export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpenMobile, setIsOpenMobile] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pushToast, setPushToast] = useState<{
    title: string;
    body?: string;
    link?: string;
    notificationId?: string | null;
  } | null>(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);

  const currentUser: UserProfile = user || {
    id: "demo-agent",
    name: "Demo Sales Agent",
    email: "sales.agent@nueways.local",
    role: "SALES",
    isActive: true,
  };

  const handleConfirmLogout = () => {
    setIsLogoutModalOpen(false);
    clearAllNavigationData(user?.id);
    logout();
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!pushToast) return;
    const timer = window.setTimeout(() => setPushToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [pushToast]);

  const isMarketingManager = currentUser.role === "MARKETING_MANAGER";

  useEffect(() => {
    if (typeof window === "undefined" || isMarketingManager) return;

    const handlePushToast = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          title?: string;
          body?: string;
          link?: string;
          notificationId?: string | null;
        }>
      ).detail;
      if (!detail?.title) return;
      setPushToast({
        title: detail.title,
        body: detail.body,
        link: detail.link,
        notificationId: detail.notificationId,
      });
    };

    const handleFcmNavigate = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string }>).detail;
      if (detail?.path && detail.path.startsWith("/")) {
        navigate(detail.path);
      }
    };

    window.addEventListener("crm:push-toast", handlePushToast);
    window.addEventListener("crm:navigate", handleFcmNavigate);
    return () => {
      window.removeEventListener("crm:push-toast", handlePushToast);
      window.removeEventListener("crm:navigate", handleFcmNavigate);
    };
  }, [navigate]);

  const handleShowPlaceholderNotice = (message: string) => {
    const clean = typeof message === "string" ? message.trim() : "";
    if (!clean) return;
    setToastMessage(clean);
  };

  return (
    <div className="min-h-screen bg-surface-page flex flex-col font-sans">
      {/* Reusable Left Sidebar */}
      <AppSidebar
        currentUser={currentUser}
        isOpenMobile={isOpenMobile}
        onCloseMobile={() => setIsOpenMobile(false)}
        onShowPlaceholderNotice={handleShowPlaceholderNotice}
        onRequestLogout={() => setIsLogoutModalOpen(true)}
      />

      {/* Main Content Area (Offset by sidebar width on large screens) */}
      <div className="flex-1 flex flex-col min-w-0 w-full md:pl-64">
        {/* Network & Reconnection Status Banner */}
        <NetworkRecoveryBanner />

        {/* Reusable Header */}
        <AppHeader
          currentUser={currentUser}
          onOpenMobileMenu={() => setIsOpenMobile(true)}
          onShowPlaceholderNotice={handleShowPlaceholderNotice}
        />

        {/* Post-login Push Permission Onboarding Banner (hidden for Marketing Manager) */}
        {!isMarketingManager && <PushOnboardingBanner userId={user?.id} />}

        {/* Content Outlet (defense-in-depth route isolation for Marketing Manager) */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full min-w-0 mx-auto">
          {isMarketingManager && !location.pathname.startsWith("/marketing-manager") ? (
            <Navigate to="/marketing-manager/dashboard" replace />
          ) : (
            <Outlet
              context={{
                currentUser,
                onShowPlaceholderNotice: handleShowPlaceholderNotice,
              }}
            />
          )}
        </main>
      </div>

      {/* Non-blocking Toast Banner */}
      {toastMessage && (
        <div
          className="fixed top-4 right-3 left-3 sm:left-auto sm:right-4 z-50 sm:max-w-sm sm:w-auto bg-white border border-emerald-200 rounded-xl shadow-dropdown px-4 py-3 flex items-start gap-2.5 animate-in fade-in slide-in-from-top-2 duration-150"
          role="status"
          aria-live="polite"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-xs font-medium text-content-primary leading-snug flex-1">
            {toastMessage}
          </p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-content-subtle hover:text-content-primary p-0.5 rounded shrink-0 cursor-pointer"
            aria-label="Dismiss toast notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Non-blocking Foreground Push Alert Banner */}
      {pushToast && (
        <div
          onClick={() => {
            const target = pushToast.link;
            if (pushToast.notificationId) {
              void notificationService.markAsClicked(pushToast.notificationId);
            }
            setPushToast(null);
            if (target && target.startsWith("/")) {
              navigate(target);
            }
          }}
          className="fixed bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-50 sm:max-w-sm sm:w-auto bg-white border border-blue-200 rounded-xl shadow-dropdown px-4 py-3 flex items-start gap-2.5 cursor-pointer hover:bg-blue-50/40 transition-colors"
          role="status"
          aria-live="polite"
        >
          <Bell className="h-4 w-4 text-brand-primary shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-content-primary leading-snug truncate">
              {pushToast.title}
            </p>
            {pushToast.body && (
              <p className="text-[11px] text-content-secondary leading-snug line-clamp-2 mt-0.5">
                {pushToast.body}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPushToast(null);
            }}
            className="text-content-subtle hover:text-content-primary p-0.5 rounded shrink-0 cursor-pointer"
            aria-label="Dismiss push alert"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {isLogoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-sm w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 bg-red-50 text-status-danger rounded-xl shrink-0">
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-content-primary">
                  Sign Out
                </h3>
                <span className="text-xs text-content-muted">
                  End your current session
                </span>
              </div>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed mb-5">
              Are you sure you want to log out of Nueways CRM? You will need to enter your email and password to access the sales workspace again.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsLogoutModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                className="bg-red-600 hover:bg-red-700 text-white border-transparent"
                onClick={handleConfirmLogout}
              >
                Log Out
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory First-Time Password Change Modal */}
      <ChangePasswordModal
        isOpen={Boolean(currentUser.mustChangePassword)}
        isMandatory={true}
      />
    </div>
  );
};
