import React, { useEffect, useState } from 'react';
import { Navigate, Link, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '../../types/auth.types.js';
import { ChangePasswordModal } from './ChangePasswordModal.js';

const SPINNER_DELAY_MS = 250;
const COLD_START_HINT_MS = 4000;

/**
 * Lightweight delayed session loader: avoids flashing a full-screen spinner
 * during fast restorations while offering calm feedback on slow cold starts.
 */
export const SessionVerificationSplash: React.FC = () => {
  const [showSpinner, setShowSpinner] = useState(false);
  const [showSlowHint, setShowSlowHint] = useState(false);

  useEffect(() => {
    const spinnerTimer = window.setTimeout(() => setShowSpinner(true), SPINNER_DELAY_MS);
    const slowTimer = window.setTimeout(() => setShowSlowHint(true), COLD_START_HINT_MS);
    return () => {
      window.clearTimeout(spinnerTimer);
      window.clearTimeout(slowTimer);
    };
  }, []);

  if (!showSpinner) {
    return <div className="min-h-screen bg-surface-page" aria-busy="true" />;
  }

  return (
    <div className="min-h-screen bg-surface-page flex items-center justify-center p-4" aria-busy="true">
      <div className="flex flex-col items-center gap-3 text-center max-w-xs">
        <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-semibold text-content-muted">Verifying session...</span>
        {showSlowHint && (
          <span className="text-[11px] text-content-subtle leading-relaxed">
            Connecting to server, please wait a moment...
          </span>
        )}
      </div>
    </div>
  );
};

export interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  children,
}) => {
  const {
    isAuthenticated,
    isDemoMode,
    user,
    isInitializing,
    isLoading,
    sessionError,
    retryAfterSeconds = 0,
    retrySessionVerification,
  } = useAuth();
  const location = useLocation();

  // If initial session verification is in flight, display delayed loading indicator to avoid premature redirect
  if (isInitializing ?? isLoading) {
    return <SessionVerificationSplash />;
  }

  // On temporary network/cold-start failure, preserve deep link & session state and offer Retry
  if (!isAuthenticated && !isDemoMode && sessionError) {
    return (
      <div className="min-h-screen bg-surface-page flex items-center justify-center p-4">
        <div className="bg-surface-card border border-edge rounded-card shadow-card p-6 max-w-md w-full text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-amber-50 text-amber-600 mx-auto flex items-center justify-center">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-content-primary">
              Unable to Verify Session
            </h2>
            <p className="text-xs text-content-muted leading-relaxed">
              {sessionError}
              {retryAfterSeconds > 0 ? ` Retry available in ${retryAfterSeconds}s.` : ''}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={retryAfterSeconds > 0}
              onClick={() => {
                if (retryAfterSeconds > 0) return;
                void retrySessionVerification?.();
              }}
              className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 border border-transparent text-xs font-semibold rounded-lg shadow-sm text-white bg-brand-primary hover:bg-brand-secondary disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none cursor-pointer"
            >
              {retryAfterSeconds > 0
                ? `Retry Verification (${retryAfterSeconds}s)`
                : 'Retry Verification'}
            </button>
            <Link
              to="/login"
              state={{ from: location }}
              className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 border border-edge text-xs font-semibold rounded-lg text-content-primary bg-surface-card hover:bg-surface-subtle focus:outline-none"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // If unauthenticated and not in explicit demo mode, redirect to /login
  if (!isAuthenticated && !isDemoMode) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If user must change temporary password, block all protected views and render mandatory password change
  if (user?.mustChangePassword && !isDemoMode) {
    return (
      <div className="min-h-screen bg-surface-page flex items-center justify-center p-4">
        <ChangePasswordModal isOpen={true} isMandatory={true} />
      </div>
    );
  }

  // If specific roles are required, verify role authorization
  if (allowedRoles && user && !isDemoMode && !allowedRoles.includes(user.role)) {
    // If ADMIN, MANAGER, or TEAM_LEADER attempts to navigate to a restricted route, redirect cleanly
    if (user.role === 'ADMIN' || user.role === 'MANAGER') {
      return <Navigate to="/authorized-landing" replace />;
    }

    if (user.role === 'TEAM_LEADER') {
      return <Navigate to="/team-leader/dashboard" replace />;
    }

    if (user.role === 'MARKETING_MANAGER') {
      return <Navigate to="/marketing-manager/dashboard" replace />;
    }

    // If SALES attempts to navigate to a MANAGER or ADMIN restricted route, redirect to Sales Dashboard
    if (user.role === 'SALES') {
      return <Navigate to="/sales/dashboard" replace />;
    }

    return (
      <div className="min-h-screen bg-surface-page flex items-center justify-center p-4">
        <div className="bg-surface-card border border-edge rounded-card shadow-card p-6 max-w-md w-full text-center">
          <div className="h-12 w-12 rounded-full bg-red-50 text-status-danger mx-auto flex items-center justify-center mb-3">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-base font-bold text-content-primary mb-1">Access Restricted (403)</h2>
          <p className="text-xs text-content-muted mb-4">
            You do not have permission to access this page.
          </p>
          <Link
            to="/authorized-landing"
            className="inline-flex items-center px-4 py-2 border border-transparent text-xs font-semibold rounded-md shadow-sm text-white bg-brand-primary hover:bg-brand-secondary focus:outline-none"
          >
            Go to My Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};
