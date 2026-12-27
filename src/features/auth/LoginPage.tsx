import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  Download,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext.js";
import { Button } from "../../components/ui/Button.js";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Capture the prompt even while the authentication screen is initializing.
let installedThisVisit = false;
let pendingInstallPrompt: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const notifyInstallListeners = () => installListeners.forEach((listener) => listener());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pendingInstallPrompt = event as InstallPromptEvent;
    notifyInstallListeners();
  });
  window.addEventListener("appinstalled", () => {
    installedThisVisit = true;
    pendingInstallPrompt = null;
    notifyInstallListeners();
  });
}

const isStandalone = () =>
  installedThisVisit || window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    login,
    isLoading,
    user,
    sessionError,
    retryAfterSeconds = 0,
    loginRetryAfterSeconds = 0,
    retrySessionVerification,
  } = useAuth();

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [installed, setInstalled] = useState(isStandalone);
  const [installing, setInstalling] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const sync = () => setInstalled(isStandalone());
    installListeners.add(sync);
    displayMode.addEventListener("change", sync);
    sync();
    return () => {
      installListeners.delete(sync);
      displayMode.removeEventListener("change", sync);
    };
  }, []);

  const handleInstall = async () => {
    if (installing || isStandalone()) return;
    const prompt = pendingInstallPrompt;
    if (!prompt) {
      setShowInstallHelp((previous) => !previous);
      return;
    }
    pendingInstallPrompt = null;
    setInstalling(true);
    setShowInstallHelp(false);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      setShowInstallHelp(true);
    } finally {
      setInstalling(false);
      setInstalled(isStandalone());
    }
  };

  // Determine redirection destination after login
  const redirectState = (location.state as {
    from?: { pathname?: string; search?: string; hash?: string };
  } | null)?.from;
  const fromLocation = redirectState?.pathname
    ? `${redirectState.pathname}${redirectState.search || ''}${redirectState.hash || ''}`
    : undefined;

  const handleAuthSuccess = () => {
    let storedRole: string | undefined;
    try {
      const stored = localStorage.getItem("nueways_user");
      if (stored) {
        const parsed = JSON.parse(stored) as { role?: string } | null;
        storedRole = typeof parsed?.role === "string" ? parsed.role : undefined;
      }
    } catch {
      storedRole = undefined;
    }
    const role = storedRole || user?.role;

    // Validate if fromLocation is authorized for the authenticated role
    const isSales = role === "SALES";
    const isManager = role === "MANAGER";
    const isTeamLeader = role === "TEAM_LEADER";
    const isMarketingManager = role === "MARKETING_MANAGER";

    const isRestrictedForSales =
      fromLocation?.startsWith("/manager") ||
      fromLocation?.startsWith("/team-leader") ||
      fromLocation?.startsWith("/admin") ||
      fromLocation?.startsWith("/marketing-manager");

    const isRestrictedForManager =
      fromLocation?.startsWith("/admin") ||
      fromLocation?.startsWith("/team-leader") ||
      fromLocation?.startsWith("/marketing-manager");

    const isRestrictedForTeamLeader =
      fromLocation?.startsWith("/admin") ||
      fromLocation?.startsWith("/manager") ||
      fromLocation?.startsWith("/marketing-manager");

    const isRestrictedForMarketingManager =
      !fromLocation?.startsWith("/marketing-manager");

    if (fromLocation && fromLocation !== "/login" && fromLocation !== "/") {
      if (isMarketingManager && isRestrictedForMarketingManager) {
        navigate("/marketing-manager/dashboard", { replace: true });
      } else if (isSales && isRestrictedForSales) {
        navigate("/sales/dashboard", { replace: true });
      } else if (isManager && isRestrictedForManager) {
        navigate("/manager/dashboard", { replace: true });
      } else if (isTeamLeader && isRestrictedForTeamLeader) {
        navigate("/team-leader/dashboard", { replace: true });
      } else {
        navigate(fromLocation, { replace: true });
      }
    } else if (role === "MARKETING_MANAGER") {
      navigate("/marketing-manager/dashboard", { replace: true });
    } else if (role === "SALES") {
      navigate("/sales/dashboard", { replace: true });
    } else if (role === "MANAGER") {
      navigate("/manager/dashboard", { replace: true });
    } else if (role === "TEAM_LEADER") {
      navigate("/team-leader/dashboard", { replace: true });
    } else if (role === "ADMIN") {
      navigate("/admin/dashboard", { replace: true });
    } else {
      navigate("/sales/dashboard", { replace: true });
    }
  };

  const validateForm = (): boolean => {
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setFormError("Email cannot be empty.");
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(trimmedEmail)) {
      setFormError("Please enter a valid email address.");
      return false;
    }

    if (!password) {
      setFormError("Password cannot be empty.");
      return false;
    }

    setFormError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLoading || loginRetryAfterSeconds > 0) return;
    if (!validateForm()) return;

    setFormError(null);

    const result = await login({
      email: email.trim(),
      password,
    });

    if (result.success) {
      handleAuthSuccess();
    } else {
      setFormError(
        result.error ||
          "Authentication failed. Please verify your credentials.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-surface-page flex flex-col justify-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img
            src="/neuways-logo.png"
            alt="Neuways CRM Logo"
            className="h-16 w-16 object-contain rounded-2xl shadow-sm mb-3"
          />

          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            Nueways CRM
          </h1>

          <span className="text-xs font-bold tracking-widest text-content-muted uppercase mt-0.5">
            Enterprise Real-Estate Sales
          </span>
        </div>

        {/* Login Card */}
        <div className="mt-8 bg-surface-card py-8 px-6 shadow-card border border-edge rounded-card sm:px-10">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-content-primary">
              Sign In to Your Workspace
            </h2>

            <p className="text-xs text-content-muted mt-1 leading-relaxed">
              Enter your corporate employee credentials to access lead queues
              and pipeline activities.
            </p>
          </div>

          {/* Session Verification Transient Error Banner */}
          {sessionError && (
            <div
              className="mb-5 p-3.5 bg-amber-50/90 border border-amber-200 rounded-lg flex items-start justify-between gap-2.5 text-xs text-amber-900"
              role="status"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span className="leading-relaxed font-medium">
                  {sessionError}
                  {retryAfterSeconds > 0 ? ` Retry available in ${retryAfterSeconds}s.` : ""}
                </span>
              </div>
              {retrySessionVerification && (
                <button
                  type="button"
                  disabled={retryAfterSeconds > 0 || isLoading}
                  onClick={() => {
                    if (retryAfterSeconds > 0) return;
                    void retrySessionVerification();
                  }}
                  className="shrink-0 px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 disabled:opacity-50 disabled:cursor-not-allowed text-amber-900 font-semibold text-[11px] cursor-pointer transition-colors"
                >
                  {retryAfterSeconds > 0 ? `Wait ${retryAfterSeconds}s` : "Retry"}
                </button>
              )}
            </div>
          )}

          {/* Form Error Banner */}
          {formError && (
            <div
              className="mb-5 p-3.5 bg-red-50/80 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-status-danger"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">
                {formError}
                {loginRetryAfterSeconds > 0 && /too many requests/i.test(formError)
                  ? ` (${loginRetryAfterSeconds}s)`
                  : ""}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Email Field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-content-secondary mb-1.5"
              >
                Employee Email
              </label>

              <div className="relative rounded-lg shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-content-subtle">
                  <Mail className="h-4 w-4" />
                </div>

                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="agent@neuways.com"
                  className="min-h-[40px] block w-full pl-9 pr-3 py-2 bg-surface-subtle/50 focus:bg-surface-card border border-edge rounded-lg text-sm text-content-primary placeholder:text-content-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition-colors"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-content-secondary mb-1.5"
              >
                Password
              </label>

              <div className="relative rounded-lg shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-content-subtle">
                  <Lock className="h-4 w-4" />
                </div>

                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-h-[40px] block w-full pl-9 pr-10 py-2 bg-surface-subtle/50 focus:bg-surface-card border border-edge rounded-lg text-sm text-content-primary placeholder:text-content-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition-colors"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-content-subtle hover:text-content-secondary"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isLoading}
                disabled={loginRetryAfterSeconds > 0 && Boolean(formError && /too many requests/i.test(formError))}
                className="min-h-[44px] w-full shadow-sm shadow-blue-500/25"
              >
                {loginRetryAfterSeconds > 0 && formError && /too many requests/i.test(formError)
                  ? `Wait ${loginRetryAfterSeconds}s`
                  : "Sign In"}
              </Button>
            </div>
          </form>

          {!installed && (
            <div className="mt-4">
              <button
                type="button"
                onClick={handleInstall}
                disabled={installing}
                className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-lg border border-edge bg-surface-card px-4 py-2 text-sm font-semibold text-content-primary hover:bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {installing ? "Opening installer..." : "Install CRM App"}
              </button>
              {showInstallHelp && (
                <p className="mt-3 text-xs leading-relaxed text-content-muted" role="status">
                  {isIOS
                    ? "Open this website in Safari, tap Share, then Add to Home Screen and Add."
                    : "Open this website in Chrome or Edge. Use the browser menu or address bar and choose Install app or Add to Home screen, if available."}
                </p>
              )}
            </div>
          )}

          {/* Session Security Indicator */}
          <div className="mt-6 pt-5 border-t border-edge flex items-center justify-center gap-1.5 text-[11px] text-content-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-status-success" />
            <span>Encrypted renewable 30-day authentication session</span>
          </div>
        </div>
      </div>
    </div>
  );
};
