import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import {
  Bot,
  RefreshCw,
  Play,
  Pause,
  Search,
  ExternalLink,
  CheckCircle2,
  Settings,
  Database,
  History,
  Plus,
  Trash2,
  Wifi,
  Upload,
  Eye,
  X,
  Ban,
  Users,
  Sparkles,
  Clock,
  ChevronDown,
  ChevronUp,
  Coins,
  Globe,
  MapPin,
  Loader2,
} from "lucide-react";
import { BackButton } from "../../components/ui/BackButton.js";
import { leadAutomationService } from "../../services/lead-automation.service.js";
import type {
  AutomationLeadType,
  AutomationLocationConfig,
  AutomationPropertyType,
  AutomationProspectRecord,
  AutomationProspectStatus,
  AutomationRunRecord,
  AutomationVerificationStatus,
  BacklogAutoImportProgress,
  LeadAutomationConfig,
  LeadAutomationProviderStatus,
  LeadAutomationSummary,
  LeadAutomationTransparency,
  LiveAutomationStatus,
  LiveAutomationStatusSnapshot,
  ProspectSortMode,
  SearchDiscoveryMode,
} from "../../types/lead-automation.types.js";

function formatCleanLocationLabel(loc: { city: string; locality?: string }): string {
  const city = (loc.city || "").trim();
  const locality = (loc.locality || "").trim();
  if (!locality || locality.toLowerCase() === city.toLowerCase()) return city;
  return `${locality}, ${city}`;
}

function formatIstDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatCountdown(targetIso?: string | null, nowMs = Date.now()): string {
  if (!targetIso) return "—";
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return "—";
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec === 0) return "Due now";
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const AutomationCountdown: React.FC<{
  targetIso?: string | null;
  active: boolean;
}> = React.memo(({ targetIso, active }) => {
  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!active || !targetIso) return;
    const tick = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        setCountdownNowMs(Date.now());
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [active, targetIso]);

  return <>{active ? formatCountdown(targetIso, countdownNowMs) : "—"}</>;
});
AutomationCountdown.displayName = "AutomationCountdown";

function isSafeExternalUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

const STATUS_BADGE_MAP: Record<AutomationProspectStatus, string> = {
  PENDING: "bg-slate-100 text-slate-700 border-slate-200",
  ELIGIBLE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  IMPORTED: "bg-blue-50 text-blue-700 border-blue-200",
  DUPLICATE: "bg-amber-50 text-amber-700 border-amber-200",
  INVALID_PHONE: "bg-rose-50 text-rose-700 border-rose-200",
  MISSING_PHONE: "bg-rose-50 text-rose-700 border-rose-200",
  DNC_BLOCKED: "bg-red-100 text-red-800 border-red-300",
  REVIEW_REQUIRED: "bg-amber-50 text-amber-800 border-amber-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
};

const SIMPLE_STATUS_LABELS: Record<AutomationProspectStatus, string> = {
  PENDING: "Pending",
  ELIGIBLE: "Ready for Pool",
  IMPORTED: "In Calling Pool",
  DUPLICATE: "Duplicate",
  INVALID_PHONE: "Invalid Phone",
  MISSING_PHONE: "No Phone",
  DNC_BLOCKED: "DNC Blocked",
  REVIEW_REQUIRED: "Needs Review",
  FAILED: "Failed",
};

const SIMPLE_HEADER_STATUS: Record<
  LiveAutomationStatus,
  { bg: string; dot: string; text: string; label: string; pulse?: boolean }
> = {
  CONNECTED_RUNNING: {
    bg: "bg-emerald-50 border-emerald-200",
    dot: "bg-emerald-500",
    text: "text-emerald-800",
    label: "Automation Running",
    pulse: true,
  },
  FETCHING: {
    bg: "bg-blue-50 border-blue-200",
    dot: "bg-blue-500",
    text: "text-blue-800",
    label: "Finding Leads",
    pulse: true,
  },
  PAUSED: {
    bg: "bg-orange-50 border-orange-200",
    dot: "bg-orange-500",
    text: "text-orange-800",
    label: "Automation Paused",
  },
  CREDITS_EXHAUSTED: {
    bg: "bg-orange-50 border-orange-200",
    dot: "bg-orange-500",
    text: "text-orange-800",
    label: "Credits Exhausted",
  },
  DISCONNECTED: {
    bg: "bg-red-50 border-red-200",
    dot: "bg-red-500",
    text: "text-red-800",
    label: "Connection Problem",
  },
  STATUS_UNAVAILABLE: {
    bg: "bg-red-50 border-red-200",
    dot: "bg-red-500",
    text: "text-red-800",
    label: "Connection Problem",
  },
};

const PROPERTY_FILTER_CHOICES: AutomationPropertyType[] = [
  "COMMERCIAL",
  "RESIDENTIAL",
  "PLOT",
  "STUDIO",
  "SHOP",
  "SHOWROOM",
  "OFFICE",
  "FOOD_COURT",
];

const STORAGE_KEY = "nw_lead_automation_ui_state_v1";

const NORMALIZED_CATEGORY_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "JEWELLERY", label: "Jewellery" },
  { value: "SAREE_AND_TEXTILE", label: "Saree & Textile" },
  { value: "FASHION_AND_APPAREL", label: "Fashion & Apparel" },
  { value: "FOOD_AND_HOSPITALITY", label: "Food & Hospitality" },
  { value: "AUTOMOBILE", label: "Automobile" },
  { value: "FURNITURE_AND_INTERIORS", label: "Furniture & Interiors" },
  { value: "MANUFACTURING", label: "Manufacturing" },
  { value: "INDUSTRIAL", label: "Industrial" },
  { value: "ELECTRONICS", label: "Electronics" },
  { value: "WHOLESALE", label: "Wholesale" },
  { value: "DISTRIBUTION", label: "Distribution" },
  { value: "CORPORATE", label: "Corporate" },
  { value: "HEALTHCARE", label: "Healthcare" },
  { value: "EDUCATION", label: "Education" },
  { value: "LOGISTICS", label: "Logistics" },
  { value: "REAL_ESTATE_RELATED_BUSINESS", label: "Real Estate Related" },
  { value: "OTHER", label: "Other" },
];

interface PersistedUiState {
  prospectPage?: number;
  sortMode?: ProspectSortMode;
  simpleFilter?: SimpleTableFilter;
  tableCategory?: string;
  tableLocation?: string;
  searchTerm?: string;
  selectedIds?: string[];
  mixSeed?: string;
  snapshotAt?: string;
  scrollY?: number;
}

function loadPersistedUiState(): PersistedUiState {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return {};
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedUiState;
  } catch {
    return {};
  }
}

function generateMixSeed(): string {
  return `mix_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

type SimpleTableFilter =
  | "ALL"
  | "TODAY"
  | "REVIEW_REQUIRED"
  | "ELIGIBLE"
  | "IMPORTED"
  | "HAS_WEBSITE"
  | "HAS_EXPANSION"
  | "BUYER_REQUIREMENT"
  | "EXPANSION_PROSPECT";

export const LeadAutomationPage: React.FC = () => {
  const navigate = useNavigate();
  const initialUi = useMemo(() => loadPersistedUiState(), []);
  const [summary, setSummary] = useState<LeadAutomationSummary | null>(null);
  const [providerStatus, setProviderStatus] =
    useState<LeadAutomationProviderStatus | null>(null);
  const [liveStatus, setLiveStatus] =
    useState<LiveAutomationStatusSnapshot | null>(null);
  const [transparency, setTransparency] =
    useState<LeadAutomationTransparency | null>(null);
  const [config, setConfig] = useState<LeadAutomationConfig | null>(null);
  const [prospects, setProspects] = useState<AutomationProspectRecord[]>([]);
  const [prospectTotal, setProspectTotal] = useState(0);
  const [prospectPage, setProspectPage] = useState<number>(initialUi.prospectPage || 1);
  const [runs, setRuns] = useState<AutomationRunRecord[]>([]);
  const [runPage, setRunPage] = useState(1);
  const [runTotal, setRunTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialUi.selectedIds || []);
  const [detailProspect, setDetailProspect] =
    useState<AutomationProspectRecord | null>(null);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [backlogProgress, setBacklogProgress] =
    useState<BacklogAutoImportProgress | null>(null);
  const backlogCompletionNotifiedJobRef = useRef<string | null>(null);
  const lastSeenFetchAtRef = useRef<string | null>(null);
  const fetchTrackerReadyRef = useRef(false);
  const scrollRestoredRef = useRef(false);

  // Stable mixed-session seed & snapshot boundary (prevents cross-page duplicates & sudden shifts)
  const [mixSeed] = useState<string>(() => initialUi.mixSeed || generateMixSeed());
  const [snapshotAt, setSnapshotAt] = useState<string>(
    () => initialUi.snapshotAt || new Date().toISOString(),
  );
  const [hasNewContactsAvailable, setHasNewContactsAvailable] = useState(false);

  // Simple Business Search fields (Default Screen Section 3)
  const [selectedCategoryKeyword, setSelectedCategoryKeyword] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");

  // Simple Table Filters & Sort/View (Default Screen Section 4)
  const [searchTerm, setSearchTerm] = useState(initialUi.searchTerm || "");
  const [simpleFilter, setSimpleFilter] = useState<SimpleTableFilter>(
    initialUi.simpleFilter || "ALL",
  );
  const [tableCategory, setTableCategory] = useState(initialUi.tableCategory || "");
  const [tableLocation, setTableLocation] = useState(initialUi.tableLocation || "");
  const [sortMode, setSortMode] = useState<ProspectSortMode>(initialUi.sortMode || "MIXED");

  // Advanced Settings state (Hidden by default inside collapsible panel)
  const [newCity, setNewCity] = useState("");
  const [newLocality, setNewLocality] = useState("");
  const [newKeyword, setNewKeyword] = useState("");
  const [newBuyerKw, setNewBuyerKw] = useState("");
  const [newExpansionKw, setNewExpansionKw] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatGroup, setNewCatGroup] = useState("Corporate Businesses");
  const [multiLocations, setMultiLocations] = useState<string[]>([]);
  const [isMultiModeOpen, setIsMultiModeOpen] = useState(false);

  const loadCore = useCallback(async () => {
    const [sumRes, statusRes, cfgRes, liveRes, transRes] = await Promise.all([
      leadAutomationService.getSummary(),
      leadAutomationService.getProviderStatus(false),
      leadAutomationService.getConfig(),
      leadAutomationService.getLiveStatus(),
      leadAutomationService.getTransparency(),
    ]);
    if (sumRes.success && sumRes.data) setSummary(sumRes.data);
    if (statusRes.success && statusRes.data) setProviderStatus(statusRes.data);
    if (cfgRes.success && cfgRes.data) setConfig(cfgRes.data);
    if (liveRes.success && liveRes.data) {
      setLiveStatus(liveRes.data);
      lastSeenFetchAtRef.current = liveRes.data.lastSuccessfulFetchAt || null;
      fetchTrackerReadyRef.current = true;
    }
    if (transRes.success && transRes.data) setTransparency(transRes.data);
  }, []);

  const loadProspects = useCallback(
    async (
      page = prospectPage,
      overrideOpts?: { snapshotAt?: string; mixSeed?: string },
    ) => {
      const todayIso = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      });
      const res = await leadAutomationService.listProspects({
        search: searchTerm,
        status:
          simpleFilter === "ELIGIBLE"
            ? "ELIGIBLE"
            : simpleFilter === "IMPORTED"
              ? "IMPORTED"
              : simpleFilter === "REVIEW_REQUIRED"
                ? "REVIEW_REQUIRED"
                : undefined,
        leadType:
          simpleFilter === "BUYER_REQUIREMENT" || simpleFilter === "EXPANSION_PROSPECT"
            ? simpleFilter
            : undefined,
        hasWebsite: simpleFilter === "HAS_WEBSITE" ? true : undefined,
        hasExpansionEvidence: simpleFilter === "HAS_EXPANSION" ? true : undefined,
        category: tableCategory || undefined,
        location: tableLocation || undefined,
        dateFrom: simpleFilter === "TODAY" ? todayIso : undefined,
        dateTo: simpleFilter === "TODAY" ? todayIso : undefined,
        sortMode,
        mixSeed: overrideOpts?.mixSeed || mixSeed,
        snapshotAt: overrideOpts?.snapshotAt || snapshotAt,
        preferredPerCategory: config?.displaySettings?.preferredPerCategory,
        maxPerCategory: config?.displaySettings?.maxPerCategory,
        page,
        limit: 15,
      });
      if (res.success && res.data) {
        setProspects(res.data.items);
        setProspectTotal(res.data.total);
        if (typeof res.data.newContactsAvailable === "number" && res.data.newContactsAvailable > 0) {
          setHasNewContactsAvailable(true);
        }
      }
    },
    [
      prospectPage,
      searchTerm,
      simpleFilter,
      tableCategory,
      tableLocation,
      sortMode,
      mixSeed,
      snapshotAt,
      config?.displaySettings?.preferredPerCategory,
      config?.displaySettings?.maxPerCategory,
    ],
  );

  const loadRuns = useCallback(
    async (page = runPage) => {
      const res = await leadAutomationService.listRuns({ page, limit: 10 });
      if (res.success && res.data) {
        setRuns(res.data.items);
        setRunTotal(res.data.total);
      }
    },
    [runPage],
  );

  const loadLiveStatus = useCallback(async () => {
    try {
      const res = await leadAutomationService.getLiveStatus();
      if (res.success && res.data) {
        const incoming = res.data;
        const incomingTs = incoming.lastSuccessfulFetchAt || null;
        const prevTs = lastSeenFetchAtRef.current;
        setLiveStatus(incoming);

        // Notify Admin when a background scheduled run finishes WITHOUT unexpectedly reordering current review rows
        if (
          fetchTrackerReadyRef.current &&
          incomingTs &&
          incomingTs !== prevTs &&
          (!prevTs || new Date(incomingTs).getTime() > new Date(prevTs).getTime())
        ) {
          lastSeenFetchAtRef.current = incomingTs;
          await Promise.all([
            loadCore(),
            loadRuns(runPage),
          ]);
          const newCount =
            typeof incoming.lastNewProspectsCount === "number"
              ? incoming.lastNewProspectsCount
              : typeof incoming.lastResultCount === "number"
                ? incoming.lastResultCount
                : 0;
          if (newCount > 0) {
            setHasNewContactsAvailable(true);
          }
          void Swal.fire({
            toast: true,
            position: "top-end",
            icon: newCount > 0 ? "success" : "info",
            title:
              newCount > 0
                ? `${newCount} new business contact${newCount === 1 ? "" : "s"} found.`
                : "Business Leads updated — no new unique contacts.",
            showConfirmButton: false,
            timer: 4500,
            timerProgressBar: true,
            customClass: { container: "nw-swal-top-z" },
          });
        } else if (!fetchTrackerReadyRef.current) {
          lastSeenFetchAtRef.current = incomingTs;
          fetchTrackerReadyRef.current = true;
        }
      } else {
        const is404 = res.statusCode === 404 || /404/i.test(res.message || "");
        setLiveStatus((prev) => ({
          liveStatus: is404 ? "STATUS_UNAVAILABLE" : "DISCONNECTED",
          statusLabel: is404
            ? "Status Endpoint Unavailable (HTTP 404)"
            : "Connection Problem",
          workerStatus: is404 ? "UNKNOWN" : "OFFLINE",
          workerHeartbeatAt: prev?.workerHeartbeatAt || null,
          isFetching: false,
          isRunning: false,
          isPaused: prev?.isPaused ?? true,
          schedulerEnabled: prev?.schedulerEnabled ?? false,
          autoImportEnabled: prev?.autoImportEnabled ?? false,
          connected: is404 ? Boolean(prev?.connected) : false,
          connectionError: is404
            ? "Status endpoint returned HTTP 404 — rebuild and restart the backend server."
            : res.message || "Unable to reach backend automation service.",
          lastSuccessfulFetchAt: prev?.lastSuccessfulFetchAt || null,
          nextScheduledFetchAt: prev?.nextScheduledFetchAt || null,
          currentSearchEngine: prev?.currentSearchEngine || null,
          currentKeyword: prev?.currentKeyword || null,
          currentLocation: prev?.currentLocation || null,
          remainingCredits: prev?.remainingCredits ?? null,
          searchesPerMonth: prev?.searchesPerMonth ?? null,
          planName: prev?.planName || null,
          creditsExhausted: prev?.creditsExhausted ?? false,
          intervalHours: prev?.intervalHours ?? 4,
          checkedAt: new Date().toISOString(),
        }));
      }
    } catch {
      setLiveStatus((prev) => ({
        liveStatus: "DISCONNECTED",
        statusLabel: "Connection Problem",
        workerStatus: "UNKNOWN",
        workerHeartbeatAt: prev?.workerHeartbeatAt || null,
        isFetching: false,
        isRunning: false,
        isPaused: prev?.isPaused ?? true,
        schedulerEnabled: prev?.schedulerEnabled ?? false,
        autoImportEnabled: prev?.autoImportEnabled ?? false,
        connected: false,
        connectionError: "Backend connectivity lost. Please check server and retry.",
        lastSuccessfulFetchAt: prev?.lastSuccessfulFetchAt || null,
        nextScheduledFetchAt: null,
        currentSearchEngine: prev?.currentSearchEngine || null,
        currentKeyword: prev?.currentKeyword || null,
        currentLocation: prev?.currentLocation || null,
        remainingCredits: prev?.remainingCredits ?? null,
        searchesPerMonth: prev?.searchesPerMonth ?? null,
        planName: prev?.planName || null,
        creditsExhausted: prev?.creditsExhausted ?? false,
        intervalHours: prev?.intervalHours ?? 4,
        checkedAt: new Date().toISOString(),
      }));
    }
  }, [loadCore, loadRuns, runPage]);

  const refreshAll = useCallback(
    async (opts?: { includeNewSnapshot?: boolean }) => {
      setLoading(true);
      try {
        const nextSnap = opts?.includeNewSnapshot ? new Date().toISOString() : snapshotAt;
        // Preserve mixSeed when Admin has selected rows so Refresh never unexpectedly reorders selected rows
        const nextSeed =
          opts?.includeNewSnapshot && selectedIds.length === 0 ? mixSeed : mixSeed;
        if (opts?.includeNewSnapshot) {
          setSnapshotAt(nextSnap);
          setHasNewContactsAvailable(false);
        }
        await Promise.all([
          loadCore(),
          loadProspects(prospectPage, { snapshotAt: nextSnap, mixSeed: nextSeed }),
          loadRuns(runPage),
        ]);
      } finally {
        setLoading(false);
      }
    },
    [loadCore, loadProspects, loadRuns, prospectPage, runPage, snapshotAt, mixSeed, selectedIds.length],
  );

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Persist pagination, filters, sort mode, mixSeed, snapshotAt, and selections for Back navigation
  useEffect(() => {
    try {
      if (typeof window === "undefined" || !window.sessionStorage) return;
      const payload: PersistedUiState = {
        prospectPage,
        sortMode,
        simpleFilter,
        tableCategory,
        tableLocation,
        searchTerm,
        selectedIds,
        mixSeed,
        snapshotAt,
        scrollY: typeof window.scrollY === "number" ? window.scrollY : 0,
      };
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    prospectPage,
    sortMode,
    simpleFilter,
    tableCategory,
    tableLocation,
    searchTerm,
    selectedIds,
    mixSeed,
    snapshotAt,
  ]);

  useEffect(() => {
    if (!loading && !scrollRestoredRef.current) {
      scrollRestoredRef.current = true;
      if (typeof initialUi.scrollY === "number" && initialUi.scrollY > 0 && typeof window !== "undefined") {
        window.scrollTo({ top: initialUi.scrollY, behavior: "instant" as ScrollBehavior });
      }
    }
  }, [loading, initialUi.scrollY]);

  useEffect(() => {
    const handleScroll = () => {
      try {
        if (typeof window === "undefined" || !window.sessionStorage) return;
        const current = loadPersistedUiState();
        window.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...current, scrollY: window.scrollY }),
        );
      } catch {
        // Ignore
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const poll = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void loadLiveStatus();
      }
    }, 30_000);
    return () => clearInterval(poll);
  }, [loadLiveStatus]);

  // Sync active backlog auto-import progress from liveStatus (e.g., on refresh / another Admin tab)
  useEffect(() => {
    const incoming = liveStatus?.autoImportProgress;
    if (incoming && (incoming.inProgress || incoming.status === "RUNNING")) {
      setBacklogProgress((prev) =>
        prev?.inProgress && prev.jobId === incoming.jobId && prev.processed > incoming.processed
          ? prev
          : incoming,
      );
    }
  }, [liveStatus?.autoImportProgress]);

  // Poll live backlog processing progress cleanly every 650ms while active
  useEffect(() => {
    if (!backlogProgress?.inProgress) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await leadAutomationService.getAutoImportStatus();
        if (!active || !res.success || !res.data) return;
        const nextProg = res.data.backlogImport;
        setBacklogProgress(nextProg);
        if (res.data.summary) setSummary(res.data.summary);

        if (!nextProg.inProgress) {
          clearInterval(timer);
          await refreshAll();
          if (
            nextProg.jobId &&
            backlogCompletionNotifiedJobRef.current !== nextProg.jobId
          ) {
            backlogCompletionNotifiedJobRef.current = nextProg.jobId;
            if (nextProg.status === "COMPLETED") {
              await Swal.fire({
                icon: nextProg.failed > 0 ? "warning" : "success",
                title: "Pool Processing Completed",
                text:
                  nextProg.message ||
                  `${nextProg.imported} contact(s) added to the Automation Leads pool. Zero CRM enquiries created.`,
                customClass: { container: "nw-swal-top-z" },
              });
            }
          }
        }
      } catch {
        // Non-fatal progress polling error
      }
    }, 650);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [backlogProgress?.inProgress, refreshAll]);

  // Grouped business categories (11 groups)
  const groupedCategories = useMemo(() => {
    const map = new Map<string, NonNullable<LeadAutomationConfig["categories"]>>();
    for (const cat of config?.categories || []) {
      const groupName = cat.group || "Other Businesses";
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName)!.push(cat);
    }
    return Array.from(map.entries());
  }, [config?.categories]);

  // Grouped Delhi NCR markets (Delhi / Noida / Other NCR)
  const groupedLocations = useMemo(() => {
    const map = new Map<string, AutomationLocationConfig[]>();
    for (const loc of config?.locations || []) {
      if (!loc.enabled) continue;
      const region =
        loc.marketRegion ||
        (loc.city.toLowerCase() === "noida"
          ? "Noida"
          : loc.city.toLowerCase().includes("delhi")
            ? "Delhi"
            : "Other NCR");
      if (!map.has(region)) map.set(region, []);
      map.get(region)!.push(loc);
    }
    return Array.from(map.entries());
  }, [config?.locations]);

  const handleFindLeads = async () => {
    if (busyAction) return;
    const catLabel = selectedCategoryKeyword
      ? (config?.categories || []).find((c) => c.keyword === selectedCategoryKeyword)
          ?.name || selectedCategoryKeyword
      : "All Business Categories (Auto Rotate)";
    const locLabel = selectedLocation || "All Delhi NCR (Auto Rotate)";

    const confirm = await Swal.fire({
      icon: "question",
      title: "Find New Business Leads?",
      html: `<div style="text-align:left;font-size:13px;line-height:1.6">
        <strong>Category:</strong> ${catLabel}<br/>
        <strong>Location:</strong> ${locLabel}<br/>
        <strong>Credits Used:</strong> 1 search credit<br/>
        <span style="color:#64748b">Results appear below for review before importing to CRM.</span>
      </div>`,
      showCancelButton: true,
      confirmButtonText: "Find Leads",
      confirmButtonColor: "#2563eb",
      customClass: { container: "nw-swal-top-z" },
    });
    if (!confirm.isConfirmed) return;

    setBusyAction("find-leads");
    try {
      const res = await leadAutomationService.previewLeads({
        searchEngine: "google_maps",
        discoveryCategory: "RAW_BUSINESS_CONTACT",
        ...(selectedCategoryKeyword ? { keyword: selectedCategoryKeyword } : {}),
        ...(selectedLocation ? { location: selectedLocation } : {}),
      });
      await refreshAll({ includeNewSnapshot: true });
      await Swal.fire({
        icon: res.success ? "success" : "warning",
        title: res.success ? "Business Leads Updated" : "Could Not Find Leads",
        text:
          (res.data as { reason?: string; status?: string } | undefined)?.reason ||
          res.message ||
          "Search completed.",
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStateAction = async (action: "START" | "PAUSE" | "RESUME") => {
    if (busyAction) return;
    if (action !== "PAUSE") {
      const confirm = await Swal.fire({
        icon: "question",
        title: action === "START" ? "Start Automatic Search?" : "Resume Automatic Search?",
        text: "The system will find relevant Delhi NCR business leads on the configured schedule.",
        showCancelButton: true,
        confirmButtonText: action === "START" ? "Start" : "Resume",
        customClass: { container: "nw-swal-top-z" },
      });
      if (!confirm.isConfirmed) return;
    }

    setBusyAction(action);
    try {
      const res =
        action === "START"
          ? await leadAutomationService.startAutomation()
          : action === "PAUSE"
            ? await leadAutomationService.pauseAutomation()
            : await leadAutomationService.resumeAutomation();
      if (res.data?.config) setConfig(res.data.config);
      if (res.data?.liveStatus) setLiveStatus(res.data.liveStatus);
      await refreshAll();
      await Swal.fire({
        icon: res.success ? "success" : "warning",
        title: res.success
          ? action === "PAUSE"
            ? "Automation Paused"
            : "Automation Running"
          : "Connection Problem",
        text: res.message || "Status updated.",
        timer: res.success ? 1600 : undefined,
        showConfirmButton: !res.success,
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestConnection = async () => {
    if (busyAction) return;
    setBusyAction("test");
    try {
      const res = await leadAutomationService.testConnection();
      if (res.data) setProviderStatus(res.data);
      await loadCore();
      await Swal.fire({
        icon: res.success ? "success" : "warning",
        title: res.success ? "Connection Working" : "Connection Problem",
        text: res.message || "Provider status refreshed.",
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = async (override?: Partial<LeadAutomationConfig>) => {
    if (!config || busyAction) return;
    const payload = { ...config, ...(override || {}) };
    setBusyAction("save-config");
    try {
      const res = await leadAutomationService.updateConfig({
        activeSearchEngine: payload.activeSearchEngine,
        searchMode: payload.searchMode,
        propertyFilters: payload.propertyFilters,
        buyerRequirementKeywords: payload.buyerRequirementKeywords,
        expansionKeywords: payload.expansionKeywords,
        rawBusinessKeywords: payload.rawBusinessKeywords,
        autoImportByCategory: payload.autoImportByCategory,
        locations: payload.locations,
        categories: payload.categories,
        customKeywords: payload.customKeywords,
        intervalHours: Number(payload.intervalHours),
        maxSearchesPerRun: Number(payload.maxSearchesPerRun || 1),
        multiSearchApproved: Boolean(payload.multiSearchApproved),
        processBacklogPoolOnRun: payload.processBacklogPoolOnRun !== false,
        autoImportEnabled: payload.autoImportEnabled,
        dryRunMode: payload.dryRunMode,
        schedulerEnabled: payload.schedulerEnabled,
        displaySettings: payload.displaySettings,
      });
      if (res.success && res.data) {
        setConfig(res.data);
        await loadCore();
        await Swal.fire({
          icon: "success",
          title: "Settings Saved",
          timer: 1400,
          showConfirmButton: false,
          customClass: { container: "nw-swal-top-z" },
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportIds = async (ids: string[]) => {
    if (ids.length === 0 || busyAction) return;
    const confirm = await Swal.fire({
      icon: "question",
      title: `Add ${ids.length} Contact(s) to Automation Pool?`,
      text: "Selected contacts stay in the separate Automation Leads calling pool for Excel export/printing. Zero CRM enquiries are created until a Sales Agent confirms interest.",
      showCancelButton: true,
      confirmButtonText: "Add to Automation Pool",
      confirmButtonColor: "#2563eb",
      customClass: { container: "nw-swal-top-z" },
    });
    if (!confirm.isConfirmed) return;

    setBusyAction("import");
    try {
      const res = await leadAutomationService.importSelected(ids);
      setSelectedIds([]);
      setDetailProspect(null);
      await refreshAll();
      await Swal.fire({
        icon: res.success ? "success" : "warning",
        title: "Import Completed",
        text: res.message || "Selected leads processed.",
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSkipProspect = async (id: string) => {
    if (busyAction) return;
    setBusyAction(`skip-${id}`);
    try {
      await leadAutomationService.verifyProspect(id, {
        verificationStatus: "REJECTED",
        reason: "Skipped by Admin",
      });
      if (detailProspect?._id === id) setDetailProspect(null);
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  };

  const handleMarkVerified = async (id: string) => {
    if (busyAction) return;
    setBusyAction(`verify-${id}`);
    try {
      const res = await leadAutomationService.verifyProspect(id, {
        verificationStatus: "ADMIN_VERIFIED",
      });
      if (res.success && detailProspect?._id === id && res.data) {
        setDetailProspect(res.data);
      }
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunMultiLocations = async () => {
    if (busyAction || multiLocations.length === 0) return;
    const avail =
      providerStatus?.remainingSearches ?? liveStatus?.remainingCredits ?? "Unknown";
    const confirm = await Swal.fire({
      icon: "warning",
      title: `Run ${multiLocations.length} Location Searches?`,
      html: `<div style="text-align:left;font-size:13px;line-height:1.6">
        <strong>Locations:</strong> ${multiLocations.join(", ")}<br/>
        <strong>Category:</strong> ${selectedCategoryKeyword || "Auto Rotate"}<br/>
        <strong>Expected API Credits:</strong> ${multiLocations.length}<br/>
        <strong>Available Credits:</strong> ${avail}
      </div>`,
      showCancelButton: true,
      confirmButtonText: `Confirm (${multiLocations.length} Searches)`,
      customClass: { container: "nw-swal-top-z" },
    });
    if (!confirm.isConfirmed) return;

    setBusyAction("multi-fetch");
    try {
      const res = await leadAutomationService.fetchMultiLocations({
        locations: multiLocations,
        discoveryCategory: "RAW_BUSINESS_CONTACT",
        searchEngine: "google_maps",
        ...(selectedCategoryKeyword ? { keyword: selectedCategoryKeyword } : {}),
        confirmed: true,
        dryRun: true,
      });
      setMultiLocations([]);
      setIsMultiModeOpen(false);
      await refreshAll();
      await Swal.fire({
        icon: res.success ? "success" : "warning",
        title: "Multi-Location Search Complete",
        text: res.message || "Completed selected searches.",
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAutoImport = async (targetEnabled: boolean) => {
    if (busyAction || !config) return;
    const prevConfig = config;
    const prevLive = liveStatus;

    if (targetEnabled) {
      const eligibleCount =
        summary?.eligibleAutoImportCount ?? summary?.eligibleLeads ?? 0;
      const confirm = await Swal.fire({
        icon: "question",
        title: "Enable Auto Add to Automation Pool?",
        text: `${eligibleCount} eligible business contacts are currently available. Eligible contacts will be added to the separate Automation Leads calling pool (zero CRM enquiries created).`,
        showCancelButton: true,
        confirmButtonText: "Enable Auto Add",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#059669",
        customClass: { container: "nw-swal-top-z" },
      });
      if (!confirm.isConfirmed) return;
    }

    setBusyAction("toggle-auto-import");
    try {
      const res = await leadAutomationService.toggleAutoImport(targetEnabled);
      if (!res.success || !res.data) {
        setConfig(prevConfig);
        setLiveStatus(prevLive);
        await Swal.fire({
          icon: "error",
          title: "Could Not Update Auto Import",
          text:
            res.message ||
            "Failed to save Auto Import setting. Restored previous confirmed status.",
          customClass: { container: "nw-swal-top-z" },
        });
        return;
      }

      setConfig(res.data.config);
      setLiveStatus(res.data.liveStatus);
      if (res.data.backlogImport) {
        setBacklogProgress(res.data.backlogImport);
      }
      await refreshAll();

      if (!targetEnabled) {
        await Swal.fire({
          icon: "success",
          title: "Auto Import Disabled",
          text: "Auto Import disabled. Business lead fetching will continue for manual review.",
          timer: 2200,
          showConfirmButton: false,
          customClass: { container: "nw-swal-top-z" },
        });
      } else if (!res.data.isAutomationRunning) {
        await Swal.fire({
          icon: "info",
          title: "Auto Import Enabled",
          text: res.data.message,
          customClass: { container: "nw-swal-top-z" },
        });
      } else if (!res.data.startedBacklogImport && res.data.eligibleCount === 0) {
        await Swal.fire({
          icon: "success",
          title: "Auto Import Enabled",
          text: "Auto Import is active. Future eligible business contacts will automatically be imported into Unassigned Automation Leads.",
          timer: 2000,
          showConfirmButton: false,
          customClass: { container: "nw-swal-top-z" },
        });
      }
    } catch (err: unknown) {
      setConfig(prevConfig);
      setLiveStatus(prevLive);
      await Swal.fire({
        icon: "error",
        title: "Could Not Update Auto Import",
        text:
          err instanceof Error
            ? err.message
            : "Failed to save Auto Import setting. Restored previous confirmed status.",
        customClass: { container: "nw-swal-top-z" },
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAutoImportCategory = async (
    key: AutomationLeadType,
    checked: boolean,
  ) => {
    if (!config) return;
    if (key === "RAW_BUSINESS_CONTACT") {
      await handleToggleAutoImport(checked);
      return;
    }
    if (checked) {
      const confirm = await Swal.fire({
        icon: "warning",
        title: "Enable Automatic CRM Import?",
        text: "Verified leads in this category will automatically enter Automation Unassigned Leads without individual manual approval.",
        showCancelButton: true,
        confirmButtonText: "Enable Auto Import",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#d97706",
        customClass: { container: "nw-swal-top-z" },
      });
      if (!confirm.isConfirmed) return;
    }
    setConfig({
      ...config,
      autoImportByCategory: {
        BUYER_REQUIREMENT: Boolean(config.autoImportByCategory?.BUYER_REQUIREMENT),
        EXPANSION_PROSPECT: Boolean(config.autoImportByCategory?.EXPANSION_PROSPECT),
        RAW_BUSINESS_CONTACT: Boolean(config.autoImportByCategory?.RAW_BUSINESS_CONTACT),
        [key]: checked,
      },
    });
  };

  const currentLiveState: LiveAutomationStatus =
    liveStatus?.liveStatus ||
    (config?.schedulerEnabled && !config?.isPaused
      ? "CONNECTED_RUNNING"
      : "PAUSED");
  const headerBadge = SIMPLE_HEADER_STATUS[currentLiveState];
  const isRunning =
    currentLiveState === "CONNECTED_RUNNING" || currentLiveState === "FETCHING";
  const isPausedState = currentLiveState === "PAUSED";
  const isStoppedState = !config?.schedulerEnabled && isPausedState;
  const isDisconnected =
    currentLiveState === "DISCONNECTED" ||
    currentLiveState === "STATUS_UNAVAILABLE";

  const isAutoImportEnabled = Boolean(
    config ? config.autoImportEnabled : liveStatus?.autoImportEnabled,
  );
  const isSavingAutoImport = busyAction === "toggle-auto-import";
  const remainingCredits =
    providerStatus?.remainingSearches ?? summary?.remainingApiSearches ?? "—";

  const primaryCards: Array<{
    label: string;
    value: number | string;
    filter: SimpleTableFilter | null;
    icon: React.ReactNode;
    tone: string;
  }> = [
    {
      label: "Total Business Contacts",
      value: summary?.totalBusinessesFetched ?? 0,
      filter: "ALL",
      icon: <Users className="w-5 h-5 text-blue-600" />,
      tone: "bg-blue-50",
    },
    {
      label: "Today's New Contacts",
      value: summary?.todayBusinessesFetched ?? 0,
      filter: "TODAY",
      icon: <Sparkles className="w-5 h-5 text-indigo-600" />,
      tone: "bg-indigo-50",
    },
    {
      label: "Ready for Review",
      value: summary?.reviewRequired ?? 0,
      filter: "REVIEW_REQUIRED",
      icon: <Clock className="w-5 h-5 text-amber-600" />,
      tone: "bg-amber-50",
    },
    {
      label: "Imported Leads",
      value: summary?.importedLeads ?? 0,
      filter: "IMPORTED",
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" />,
      tone: "bg-emerald-50",
    },
    {
      label: "Remaining API Credits",
      value: remainingCredits,
      filter: null,
      icon: <Coins className="w-5 h-5 text-slate-700" />,
      tone: "bg-slate-100",
    },
  ];

  const prospectTotalPages = Math.max(1, Math.ceil(prospectTotal / 15));
  const runTotalPages = Math.max(1, Math.ceil(runTotal / 10));

  return (
    <div className="space-y-5 pb-12">
      {/* Page Title & Settings Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <BackButton fallbackPath="/admin/dashboard" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Bot className="w-6 h-6 text-brand-primary" />
              Lead Automation
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Find established Delhi NCR businesses for your sales team to contact.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="toggle-advanced-settings-btn"
            onClick={() => setShowAdvancedSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
            {showAdvancedSettings ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 1. CLEAN HORIZONTAL AUTOMATION STATUS HEADER */}
      <section
        data-testid="automation-status-header"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              data-testid="automation-live-status-badge"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${headerBadge.bg} ${headerBadge.text}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${headerBadge.dot} ${headerBadge.pulse ? "animate-pulse" : ""}`}
              />
              {headerBadge.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              {currentLiveState === "FETCHING"
                ? "Searching Businesses"
                : currentLiveState === "CONNECTED_RUNNING"
                  ? "Waiting for Next Search"
                  : currentLiveState === "PAUSED"
                    ? "Paused by Admin"
                    : currentLiveState === "CREDITS_EXHAUSTED"
                      ? "API Credits Exhausted"
                      : currentLiveState === "STATUS_UNAVAILABLE"
                        ? "Backend Unavailable"
                        : liveStatus?.workerStatus === "OFFLINE"
                          ? "Worker Offline"
                          : "Backend Unavailable"}
            </span>
            <span
              data-testid="automation-mode-badge"
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800"
            >
              Mode: Automatic Fetch + {isAutoImportEnabled ? "Auto Add to Pool" : "Manual Review"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isAutoImportEnabled}
              aria-label={`Auto Add to Automation Pool ${isAutoImportEnabled ? "Enabled" : "Disabled"}`}
              data-testid="auto-import-toggle"
              disabled={Boolean(busyAction)}
              onClick={() => void handleToggleAutoImport(!isAutoImportEnabled)}
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                isAutoImportEnabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  isAutoImportEnabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
                    isAutoImportEnabled ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
              {isSavingAutoImport && (
                <Loader2 className="h-3 w-3 animate-spin shrink-0" />
              )}
              <span>
                Auto Add to Pool: {isAutoImportEnabled ? "Enabled" : "Disabled"}
              </span>
            </button>
            {isDisconnected && liveStatus?.connectionError && (
              <span className="text-xs text-red-700">
                {liveStatus.connectionError}
              </span>
            )}
          </div>

          {backlogProgress?.inProgress && (
            <div
              data-testid="auto-import-progress-banner"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                  Importing eligible contacts... {backlogProgress.processed} of{" "}
                  {backlogProgress.totalEligible}
                </span>
                <span className="text-[11px] font-normal text-emerald-800">
                  {backlogProgress.imported} imported · {backlogProgress.duplicates} duplicates
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${
                      backlogProgress.totalEligible > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (backlogProgress.processed / backlogProgress.totalEligible) *
                                100,
                            ),
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs text-slate-600">
            <div
              data-testid="last-search-panel"
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 space-y-1"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                LAST SEARCH
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <span className="text-slate-500">Category:</span>{" "}
                  <strong className="text-slate-900">
                    {liveStatus?.lastSearchKeyword ||
                      transparency?.lastSearchSummary?.keyword ||
                      "—"}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Location:</span>{" "}
                  <strong className="text-slate-900">
                    {liveStatus?.lastSearchLocation ||
                      transparency?.lastSearchSummary?.location ||
                      "—"}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Executed:</span>{" "}
                  <strong className="text-slate-900">
                    {formatIstDateTime(liveStatus?.lastSuccessfulFetchAt)}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Results:</span>{" "}
                  <strong className="text-slate-900">
                    {typeof liveStatus?.lastNewProspectsCount === "number" &&
                    typeof liveStatus?.lastResultCount === "number"
                      ? `${liveStatus.lastNewProspectsCount} new (${liveStatus.lastResultCount} fetched)`
                      : typeof liveStatus?.lastResultCount === "number"
                        ? `${liveStatus.lastResultCount} businesses`
                        : "—"}
                  </strong>
                </span>
              </div>
            </div>

            <div
              data-testid="next-search-panel"
              className="rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 space-y-1"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                NEXT SEARCH
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <span className="text-slate-500">Category:</span>{" "}
                  <strong className="text-slate-900">
                    {transparency?.nextSearchPreview?.keyword ||
                      liveStatus?.nextSearchKeyword ||
                      "—"}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Location:</span>{" "}
                  <strong className="text-slate-900">
                    {transparency?.nextSearchPreview?.location ||
                      liveStatus?.nextSearchLocation ||
                      "—"}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Scheduled:</span>{" "}
                  <strong className="text-slate-900">
                    {isRunning ? formatIstDateTime(liveStatus?.nextScheduledFetchAt) : "—"}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500">Countdown:</span>{" "}
                  <strong className="text-slate-900 font-mono">
                    <AutomationCountdown
                      targetIso={liveStatus?.nextScheduledFetchAt}
                      active={isRunning}
                    />
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {transparency?.lastRunSummary && (
            <div
              data-testid="run-summary-panel"
              className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 px-3 py-2 text-[11px] text-slate-700 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  LATEST HOURLY CYCLE SUMMARY
                </span>
                <span className="text-slate-500">
                  Next: {transparency.nextSearchPreview?.keyword || "—"} —{" "}
                  {transparency.nextSearchPreview?.location || "—"} (
                  {formatIstDateTime(liveStatus?.nextScheduledFetchAt)})
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  New Fetched:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.newlyFetchedCount}
                  </strong>
                </span>
                <span>
                  Pool Backlog Eligible:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.poolPreviouslyFetchedEligibleCount}
                  </strong>
                </span>
                <span>
                  Total Eligible Pool:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.eligibleContactsAvailable}
                  </strong>
                </span>
                <span>
                  Auto Imported:{" "}
                  <strong className="text-emerald-700">
                    {transparency.lastRunSummary.automaticallyImported}
                  </strong>{" "}
                  <span className="text-slate-500">
                    ({transparency.lastRunSummary.newlyFetchedImportedCount} new,{" "}
                    {transparency.lastRunSummary.poolBacklogImportedCount} pool)
                  </span>
                </span>
                <span>
                  Categories Covered:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.categoriesCoveredCount}
                  </strong>
                  {transparency.lastRunSummary.categoriesCovered?.length > 0 && (
                    <span className="text-slate-500">
                      {" "}
                      (
                      {transparency.lastRunSummary.categoriesCovered
                        .slice(0, 6)
                        .map((c) => `${c.label}: ${c.imported || c.eligible}`)
                        .join(", ")}
                      )
                    </span>
                  )}
                </span>
                <span>
                  Locations Covered:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.locationsCoveredCount}
                  </strong>
                  {transparency.lastRunSummary.locationsCovered?.length > 0 && (
                    <span className="text-slate-500">
                      {" "}
                      ({transparency.lastRunSummary.locationsCovered.slice(0, 5).join(", ")})
                    </span>
                  )}
                </span>
                <span>
                  Duplicates:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.duplicatesDetected}
                  </strong>
                </span>
                <span>
                  Pending Review:{" "}
                  <strong className="text-amber-700">
                    {transparency.lastRunSummary.pendingReviewCount}
                  </strong>
                </span>
                <span>
                  Remaining Credits:{" "}
                  <strong className="text-slate-900">
                    {transparency.lastRunSummary.remainingCredits ??
                      liveStatus?.remainingCredits ??
                      "—"}
                  </strong>
                </span>
              </div>
              {transparency.lastRunSummary.limitedCategoryDiversity &&
                transparency.lastRunSummary.diversityNote && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    {transparency.lastRunSummary.diversityNote}
                  </p>
                )}
            </div>
          )}
        </div>

        {/* Single Contextual Action Button */}
        <div className="flex items-center gap-2 shrink-0">
          {isDisconnected ? (
            <button
              type="button"
              data-testid="retry-connection-btn"
              onClick={() => void handleTestConnection()}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Connection
            </button>
          ) : isRunning ? (
            <button
              type="button"
              data-testid="pause-automation-btn"
              onClick={() => void handleStateAction("PAUSE")}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-60"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause Automation
            </button>
          ) : isStoppedState ? (
            <button
              type="button"
              data-testid="start-automation-btn"
              onClick={() => void handleStateAction("START")}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5" />
              Start Automation
            </button>
          ) : (
            <button
              type="button"
              data-testid="resume-automation-btn"
              onClick={() => void handleStateAction("RESUME")}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5" />
              Resume Automation
            </button>
          )}
        </div>
      </section>

      {/* 2. FIVE PRIMARY SUMMARY CARDS (Clickable to Filter) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {primaryCards.map((card) => {
          const isActive = card.filter !== null && simpleFilter === card.filter;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => {
                if (!card.filter) return;
                setSimpleFilter(card.filter);
                setProspectPage(1);
              }}
              className={`text-left rounded-xl border p-4 shadow-sm transition-colors ${
                card.filter ? "cursor-pointer hover:border-brand-primary/50" : "cursor-default"
              } ${
                isActive
                  ? "border-brand-primary bg-blue-50/40"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{card.label}</span>
                <span className={`p-1.5 rounded-lg ${card.tone}`}>{card.icon}</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
            </button>
          );
        })}
      </section>

      {/* 3. SIMPLE BUSINESS SEARCH: "Find Business Leads" */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
          <Search className="w-4 h-4 text-brand-primary" />
          Find Business Leads
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <label className="space-y-1 text-xs flex-1 min-w-0">
            <span className="font-medium text-slate-600">Business Category</span>
            <select
              data-testid="simple-category-select"
              value={selectedCategoryKeyword}
              onChange={(e) => setSelectedCategoryKeyword(e.target.value)}
              className="w-full h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">All Business Categories</option>
              {groupedCategories.map(([groupName, cats]) => (
                <optgroup key={groupName} label={groupName}>
                  {cats.map((cat) => (
                    <option key={cat.id} value={cat.keyword}>
                      {cat.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs flex-1 min-w-0">
            <span className="font-medium text-slate-600">Location</span>
            <select
              data-testid="simple-location-select"
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="w-full h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">All Delhi NCR</option>
              {groupedLocations.map(([region, locs]) => (
                <optgroup key={region} label={region}>
                  {locs.map((loc) => {
                    const label = formatCleanLocationLabel(loc);
                    return (
                      <option key={loc.id} value={label}>
                        {label}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          </label>

          <button
            type="button"
            data-testid="find-leads-btn"
            onClick={() => void handleFindLeads()}
            disabled={Boolean(busyAction) || Boolean(liveStatus?.creditsExhausted)}
            className="h-[40px] min-h-[40px] w-full sm:w-[152px] shrink-0 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-brand-primary text-white text-xs sm:text-sm font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>{busyAction === "find-leads" ? "Finding..." : "Find Leads"}</span>
          </button>
        </div>
      </section>

      {/* 4. SIMPLIFIED BUSINESS LEADS TABLE */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-brand-primary" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">
              Business Leads ({prospectTotal})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleImportIds(selectedIds)}
                disabled={Boolean(busyAction)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Selected ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshAll({ includeNewSnapshot: true })}
              disabled={loading || Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {hasNewContactsAvailable && (
          <div
            data-testid="new-contacts-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
          >
            <span className="font-medium">
              New business contacts available — refresh to include them while keeping your current selections.
            </span>
            <button
              type="button"
              data-testid="new-contacts-refresh-btn"
              onClick={() => void refreshAll({ includeNewSnapshot: true })}
              disabled={loading || Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh List
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setProspectPage(1);
              setSearchTerm(e.target.value);
            }}
            placeholder="Search business name, phone, or area..."
            className="min-h-[38px] rounded-lg border border-slate-200 px-3 py-1.5"
          />
          <select
            value={simpleFilter}
            onChange={(e) => {
              setProspectPage(1);
              setSimpleFilter(e.target.value as SimpleTableFilter);
            }}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5"
          >
            <option value="ALL">All Records</option>
            <option value="TODAY">Today&apos;s New Contacts</option>
            <option value="ELIGIBLE">Ready to Import</option>
            <option value="REVIEW_REQUIRED">Ready for Review</option>
            <option value="IMPORTED">Imported Leads</option>
            <option value="HAS_WEBSITE">Has Official Website</option>
            <option value="HAS_EXPANSION">Has Expansion Evidence</option>
            <option value="BUYER_REQUIREMENT">Buyer Requirements</option>
            <option value="EXPANSION_PROSPECT">Expansion Prospects</option>
          </select>
          <select
            aria-label="Filter by Business Category"
            data-testid="prospect-category-filter"
            value={tableCategory}
            onChange={(e) => {
              setProspectPage(1);
              setTableCategory(e.target.value);
            }}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5"
          >
            <option value="">All Categories</option>
            {NORMALIZED_CATEGORY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by Location"
            data-testid="prospect-location-filter"
            value={tableLocation}
            onChange={(e) => {
              setProspectPage(1);
              setTableLocation(e.target.value);
            }}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5"
          >
            <option value="">All Locations</option>
            {groupedLocations.map(([region, locs]) => (
              <optgroup key={region} label={region}>
                {locs.map((loc) => {
                  const label = formatCleanLocationLabel(loc);
                  return (
                    <option key={loc.id} value={label}>
                      {label}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </select>
          <select
            aria-label="Sort or View Order"
            data-testid="prospect-sort-select"
            value={sortMode}
            onChange={(e) => {
              setProspectPage(1);
              setSortMode(e.target.value as ProspectSortMode);
            }}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="MIXED">Mixed Leads — Default</option>
            <option value="LATEST">Latest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="CATEGORY">Business Category</option>
            <option value="LOCATION">Location Wise</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-xs divide-y divide-slate-200">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-2.5 py-2.5 text-left w-8">
                  <span className="sr-only">Select</span>
                </th>
                <th className="px-2.5 py-2.5 text-left">Business Name</th>
                <th className="px-2.5 py-2.5 text-left">Mobile Number</th>
                <th className="px-2.5 py-2.5 text-left">Business Category</th>
                <th className="px-2.5 py-2.5 text-left">Location</th>
                <th className="px-2.5 py-2.5 text-left">Status</th>
                <th className="px-2.5 py-2.5 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {prospects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No business leads found matching this filter.
                  </td>
                </tr>
              ) : (
                prospects.map((row) => {
                  const lt = (row.leadType || "RAW_BUSINESS_CONTACT") as AutomationLeadType;
                  const vs = (row.verificationStatus ||
                    "UNVERIFIED") as AutomationVerificationStatus;
                  const canImport =
                    row.importStatus === "ELIGIBLE" &&
                    (lt === "RAW_BUSINESS_CONTACT" || vs === "ADMIN_VERIFIED");
                  const isSkipped = vs === "REJECTED";
                  const phoneDisplay =
                    row.normalizedPhone ||
                    row.publicEnquiryContact ||
                    row.originalPhone ||
                    "Not available";
                  const locationDisplay =
                    row.actualLocationLabel ||
                    (row.businessLocality && row.city
                      ? `${row.businessLocality}, ${row.city}`
                      : row.city) ||
                    row.interestedLocation ||
                    row.searchLocation ||
                    "—";

                  return (
                    <tr key={row._id} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2.5">
                        {canImport && !isSkipped && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(row._id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(row._id)
                                  ? prev.filter((id) => id !== row._id)
                                  : [...prev, row._id],
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 max-w-[240px]">
                        <div className="font-semibold text-slate-900 truncate" title={row.businessName}>
                          {row.businessName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                          <span>
                            {lt === "BUYER_REQUIREMENT"
                              ? "Buyer Requirement"
                              : lt === "EXPANSION_PROSPECT"
                                ? "Expansion Prospect"
                                : "Business Contact"}
                          </span>
                          {row.website && (
                            <span className="inline-flex items-center gap-0.5 text-blue-600">
                              <Globe className="w-2.5 h-2.5" /> Website
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-slate-800">
                        <div>{phoneDisplay}</div>
                        <div className="text-[10px] text-slate-400">Business contact</div>
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-700">
                        <div>{row.businessCategory || row.searchKeyword || "—"}</div>
                        {row.normalizedCategoryLabel && (
                          <div className="text-[10px] text-slate-400">
                            {row.normalizedCategoryLabel}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-slate-700 whitespace-nowrap">
                        {locationDisplay}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        {isSkipped ? (
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            Skipped
                          </span>
                        ) : (
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE_MAP[row.importStatus]}`}
                            title={row.duplicateReason || row.validationReason}
                          >
                            {SIMPLE_STATUS_LABELS[row.importStatus]}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailProspect(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="w-3 h-3" /> View Details
                          </button>
                          {row.importStatus === "IMPORTED" && row.crmLeadId && (
                            <button
                              type="button"
                              data-testid="view-crm-lead-btn"
                              onClick={() => navigate(`/admin/leads/${row.crmLeadId}/workflow`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" /> View CRM Lead
                            </button>
                          )}
                          {canImport && !isSkipped && (
                            <button
                              type="button"
                              onClick={() => void handleImportIds([row._id])}
                              disabled={Boolean(busyAction)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-primary text-white text-[11px] font-semibold hover:opacity-95 disabled:opacity-50"
                            >
                              Import to CRM
                            </button>
                          )}
                          {!isSkipped && row.importStatus !== "IMPORTED" && (
                            <button
                              type="button"
                              onClick={() => void handleSkipProspect(row._id)}
                              disabled={Boolean(busyAction)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                            >
                              <Ban className="w-3 h-3" /> Skip
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {prospectPage} of {prospectTotalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={prospectPage <= 1}
              onClick={() => setProspectPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-50"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={prospectPage >= prospectTotalPages}
              onClick={() => setProspectPage((p) => Math.min(prospectTotalPages, p + 1))}
              className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* 5. COLLAPSIBLE ADVANCED SETTINGS PANEL (All technical controls preserved) */}
      {showAdvancedSettings && (
        <div
          data-testid="advanced-settings-panel"
          className="space-y-5 rounded-xl border border-slate-300 bg-slate-50/70 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Advanced Settings</h2>
              <p className="text-xs text-slate-500">
                Technical controls, API status, keywords, coverage, and automation history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvancedSettings(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              Hide
            </button>
          </div>

          {/* API Provider Status & Worker Heartbeat */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Wifi className="w-4 h-4 text-brand-primary" />
                API Provider Status &amp; Worker Details
              </h3>
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={Boolean(busyAction)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-60"
              >
                Test Connection
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Provider</span>
                <p className="font-semibold">{providerStatus?.providerName || "SerpApi"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Connection</span>
                <p className="font-semibold">{providerStatus?.connectionStatus || "NOT_CHECKED"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Worker Status</span>
                <p className="font-semibold">{liveStatus?.workerStatus || "UNKNOWN"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Worker Heartbeat</span>
                <p className="font-semibold">{formatIstDateTime(liveStatus?.workerHeartbeatAt)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Monthly Plan Credits</span>
                <p className="font-semibold">{providerStatus?.monthlySearchLimit ?? "Pending"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Consumed / Remaining</span>
                <p className="font-semibold">
                  {providerStatus?.searchesConsumed ?? 0} / {providerStatus?.remainingSearches ?? "—"}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Today App Searches</span>
                <p className="font-semibold">{providerStatus?.todayAppSearches ?? 0}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <span className="text-slate-500">Last Account Sync</span>
                <p className="font-semibold">{formatIstDateTime(providerStatus?.lastCheckedAt)}</p>
              </div>
            </div>
          </section>

          {/* Search Configuration */}
          {config && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Engine, Schedule, Categories &amp; Markets
                </h3>
                <button
                  type="button"
                  onClick={() => void handleSaveConfig()}
                  disabled={Boolean(busyAction)}
                  className="px-4 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold disabled:opacity-60"
                >
                  Save Settings
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600">Search Mode</span>
                  <select
                    value={config.searchMode || "ALL"}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        searchMode: e.target.value as SearchDiscoveryMode,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="RAW_BUSINESS_CONTACT">Business Contacts Only</option>
                    <option value="BUYER_REQUIREMENT">Buyer Requirements Only</option>
                    <option value="EXPANSION_PROSPECT">Expansion Prospects Only</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600">Search Engine</span>
                  <select
                    value={config.activeSearchEngine}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        activeSearchEngine: e.target.value as LeadAutomationConfig["activeSearchEngine"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  >
                    <option value="AUTO_ROTATE">Auto Rotate</option>
                    <option value="google_maps">Google Maps</option>
                    <option value="google">Google Search</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600">Execution Interval (Hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={config.intervalHours}
                    onChange={(e) =>
                      setConfig({ ...config, intervalHours: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600">
                    Mixed View: Preferred Contacts / Category
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={config.displaySettings?.preferredPerCategory ?? 2}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        displaySettings: {
                          defaultSortMode: config.displaySettings?.defaultSortMode || "MIXED",
                          preferredPerCategory: Number(e.target.value) || 2,
                          maxPerCategory: Math.max(
                            Number(e.target.value) || 2,
                            config.displaySettings?.maxPerCategory ?? 3,
                          ),
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600">
                    Mixed View: Max Contacts / Category / Page
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={config.displaySettings?.maxPerCategory ?? 3}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        displaySettings: {
                          defaultSortMode: config.displaySettings?.defaultSortMode || "MIXED",
                          preferredPerCategory:
                            config.displaySettings?.preferredPerCategory ?? 2,
                          maxPerCategory: Number(e.target.value) || 3,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                </label>
              </div>

              {/* Balanced Pool & Optional Multi-Search Credit Guard */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.processBacklogPoolOnRun !== false}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        processBacklogPoolOnRun: e.target.checked,
                      })
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-semibold text-slate-700">
                      Process Shared Eligible Contact Pool
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Mixes previously fetched eligible contacts with newly fetched leads (1-3 per category/round, 0 extra SerpApi credits).
                    </span>
                  </span>
                </label>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(config.multiSearchApproved)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          multiSearchApproved: e.target.checked,
                          maxSearchesPerRun: e.target.checked
                            ? Math.max(2, config.maxSearchesPerRun || 2)
                            : 1,
                        })
                      }
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block font-semibold text-slate-700">
                        Approve Multi-Search per Hourly Run
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        Default is 1 credit/hour. Enabling consumes{" "}
                        <strong>
                          {config.multiSearchApproved
                            ? Math.max(1, Math.min(5, config.maxSearchesPerRun || 1))
                            : 1}
                        </strong>{" "}
                        SerpApi credit(s) per scheduled run for faster category coverage.
                      </span>
                    </span>
                  </label>
                  {config.multiSearchApproved && (
                    <label className="flex items-center justify-between gap-2 text-[11px] pt-1">
                      <span className="font-medium text-slate-600">
                        Searches per Hourly Run (1-5)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={config.maxSearchesPerRun || 1}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            maxSearchesPerRun: Math.max(
                              1,
                              Math.min(5, Number(e.target.value) || 1),
                            ),
                          })
                        }
                        className="w-20 rounded border border-slate-200 bg-white px-2 py-1"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Multi-Location Search Mode */}
              <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsMultiModeOpen((v) => !v)}
                  className="font-semibold text-brand-primary hover:underline"
                >
                  {isMultiModeOpen ? "Hide Multi-Location Search" : "+ Multi-Location Search Mode"}
                </button>
                {isMultiModeOpen && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(config.locations || [])
                        .filter((l) => l.enabled)
                        .map((loc) => {
                          const label = formatCleanLocationLabel(loc);
                          const checked = multiLocations.includes(label);
                          return (
                            <label
                              key={loc.id}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 cursor-pointer ${
                                checked
                                  ? "bg-blue-50 border-blue-200 text-blue-800"
                                  : "bg-white border-slate-200 text-slate-700"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setMultiLocations((prev) =>
                                    checked
                                      ? prev.filter((x) => x !== label)
                                      : [...prev, label],
                                  )
                                }
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                    </div>
                    <button
                      type="button"
                      disabled={multiLocations.length === 0 || Boolean(busyAction)}
                      onClick={() => void handleRunMultiLocations()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-50"
                    >
                      Run Selected ({multiLocations.length} credits)
                    </button>
                  </div>
                )}
              </div>

              {/* Auto-Import & Property Filters */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">Auto-Import (Disabled by default)</div>
                  {!config.autoImportEnabled &&
                    !config.autoImportByCategory?.RAW_BUSINESS_CONTACT &&
                    !config.autoImportByCategory?.BUYER_REQUIREMENT &&
                    !config.autoImportByCategory?.EXPANSION_PROSPECT && (
                      <p className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-800">
                        Manual Review Mode — New contacts require Admin approval before CRM import.
                      </p>
                    )}
                  {(
                    [
                      ["RAW_BUSINESS_CONTACT", "Auto-Import Raw Business Contacts"],
                      ["BUYER_REQUIREMENT", "Auto-Import Verified Buyer Requirements"],
                      ["EXPANSION_PROSPECT", "Auto-Import Verified Expansion Prospects"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={Boolean(busyAction)}
                        checked={
                          key === "RAW_BUSINESS_CONTACT"
                            ? Boolean(config.autoImportEnabled)
                            : Boolean(config.autoImportByCategory?.[key])
                        }
                        onChange={(e) =>
                          void handleToggleAutoImportCategory(key, e.target.checked)
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">Property Type Configuration</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PROPERTY_FILTER_CHOICES.map((pt) => {
                      const active = (config.propertyFilters || []).includes(pt);
                      return (
                        <label
                          key={pt}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 cursor-pointer ${
                            active
                              ? "bg-blue-50 border-blue-200 text-blue-800"
                              : "bg-slate-50 border-slate-200 text-slate-500"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {
                              const curr = config.propertyFilters || [];
                              setConfig({
                                ...config,
                                propertyFilters: active
                                  ? curr.filter((x) => x !== pt)
                                  : [...curr, pt],
                              });
                            }}
                          />
                          <span>{pt.replace("_", " ")}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Manage Business Categories */}
              <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                <div className="font-semibold text-slate-700">
                  Business Categories ({config.categories.filter((c) => c.enabled).length} enabled)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add category (e.g. Textile Exporter)"
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                  <select
                    value={newCatGroup}
                    onChange={(e) => setNewCatGroup(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                  >
                    {groupedCategories.map(([g]) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatName.trim()) return;
                      setConfig({
                        ...config,
                        categories: [
                          ...config.categories,
                          {
                            id: `cat_${Date.now()}`,
                            name: newCatName.trim(),
                            keyword: newCatName.trim().toLowerCase(),
                            group: newCatGroup,
                            enabled: true,
                          },
                        ],
                      });
                      setNewCatName("");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-medium hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Category
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 pt-1">
                  {config.categories.map((cat) => (
                    <label
                      key={cat.id}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 cursor-pointer ${
                        cat.enabled
                          ? "border-blue-200 bg-blue-50/40 text-slate-900"
                          : "border-slate-200 text-slate-500"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={cat.enabled}
                        onChange={() =>
                          setConfig({
                            ...config,
                            categories: config.categories.map((x) =>
                              x.id === cat.id ? { ...x, enabled: !x.enabled } : x,
                            ),
                          })
                        }
                      />
                      <span className="truncate">{cat.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Manage Locations */}
              <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                <div className="font-semibold text-slate-700">
                  Delhi NCR Markets ({config.locations.filter((l) => l.enabled).length} enabled)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="City (e.g. Delhi)"
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    value={newLocality}
                    onChange={(e) => setNewLocality(e.target.value)}
                    placeholder="Market / Locality"
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCity.trim()) return;
                      setConfig({
                        ...config,
                        locations: [
                          ...config.locations,
                          {
                            id: `loc_${Date.now()}`,
                            city: newCity.trim(),
                            locality: newLocality.trim() || undefined,
                            country: "India",
                            enabled: true,
                          },
                        ],
                      });
                      setNewCity("");
                      setNewLocality("");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-medium hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Market
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto flex flex-wrap gap-1.5">
                  {config.locations.map((loc) => (
                    <span
                      key={loc.id}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${
                        loc.enabled
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={loc.enabled}
                        onChange={() =>
                          setConfig({
                            ...config,
                            locations: config.locations.map((x) =>
                              x.id === loc.id ? { ...x, enabled: !x.enabled } : x,
                            ),
                          })
                        }
                      />
                      <span>{formatCleanLocationLabel(loc)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            locations: config.locations.filter((x) => x.id !== loc.id),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Advanced Keyword Lists */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">
                    Buyer Requirement Keywords ({(config.buyerRequirementKeywords || []).length})
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newBuyerKw}
                      onChange={(e) => setNewBuyerKw(e.target.value)}
                      placeholder="Add buyer keyword..."
                      className="flex-1 rounded-lg border border-slate-200 px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newBuyerKw.trim()) return;
                        setConfig({
                          ...config,
                          buyerRequirementKeywords: [
                            ...(config.buyerRequirementKeywords || []),
                            newBuyerKw.trim(),
                          ],
                        });
                        setNewBuyerKw("");
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200"
                    >
                      Add
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">
                    Expansion Keywords ({(config.expansionKeywords || []).length})
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newExpansionKw}
                      onChange={(e) => setNewExpansionKw(e.target.value)}
                      placeholder="Add expansion keyword..."
                      className="flex-1 rounded-lg border border-slate-200 px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newExpansionKw.trim()) return;
                        setConfig({
                          ...config,
                          expansionKeywords: [
                            ...(config.expansionKeywords || []),
                            newExpansionKw.trim(),
                          ],
                        });
                        setNewExpansionKw("");
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200"
                    >
                      Add
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">
                    Custom Keywords ({(config.customKeywords || []).length})
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newKeyword}
                      onChange={(e) => setNewKeyword(e.target.value)}
                      placeholder="Add custom keyword..."
                      className="flex-1 rounded-lg border border-slate-200 px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newKeyword.trim()) return;
                        setConfig({
                          ...config,
                          customKeywords: [...config.customKeywords, newKeyword.trim()],
                        });
                        setNewKeyword("");
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Location Coverage & Rotation Details */}
          {transparency && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Search Rotation &amp; Location Coverage
              </h3>
              {transparency.nextSearchPreview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs rounded-lg bg-blue-50/50 border border-blue-100 p-3">
                  <div>
                    <span className="text-slate-500">Next Location</span>
                    <p className="font-semibold">{transparency.nextSearchPreview.location}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Next Keyword</span>
                    <p className="font-semibold truncate">{transparency.nextSearchPreview.keyword}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Engine</span>
                    <p className="font-semibold">{transparency.nextSearchPreview.searchEngine}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Est. Credits</span>
                    <p className="font-semibold">{transparency.nextSearchPreview.estimatedApiSearches}</p>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto max-h-60">
                <table className="min-w-full text-xs divide-y divide-slate-200">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0">
                    <tr>
                      <th className="px-2 py-1.5 text-left">Location</th>
                      <th className="px-2 py-1.5 text-left">Searches</th>
                      <th className="px-2 py-1.5 text-left">Fetched</th>
                      <th className="px-2 py-1.5 text-left">Eligible</th>
                      <th className="px-2 py-1.5 text-left">Duplicates</th>
                      <th className="px-2 py-1.5 text-left">Last Searched</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transparency.locationCoverage.map((row) => (
                      <tr key={row.location}>
                        <td className="px-2 py-1 font-medium">{row.location}</td>
                        <td className="px-2 py-1">{row.totalSearches}</td>
                        <td className="px-2 py-1">{row.totalFetched}</td>
                        <td className="px-2 py-1">{row.eligibleRecords}</td>
                        <td className="px-2 py-1">{row.duplicateRecords}</td>
                        <td className="px-2 py-1 whitespace-nowrap">{formatIstDateTime(row.lastSearchedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Automation History & Error Logs */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-brand-primary" />
              Automation History &amp; Error Logs ({runTotal})
            </h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs divide-y divide-slate-200">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Date (IST)</th>
                    <th className="px-2 py-1.5 text-left">Query / Location</th>
                    <th className="px-2 py-1.5 text-left">Results</th>
                    <th className="px-2 py-1.5 text-left">Status</th>
                    <th className="px-2 py-1.5 text-left">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((run) => (
                    <tr key={run._id}>
                      <td className="px-2 py-1.5 whitespace-nowrap">{formatIstDateTime(run.startedAt)}</td>
                      <td className="px-2 py-1.5">{run.searchQuery}</td>
                      <td className="px-2 py-1.5">{run.totalResults}</td>
                      <td className="px-2 py-1.5">{run.status}</td>
                      <td className="px-2 py-1.5 text-rose-600">{run.errorMessage || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Page {runPage} of {runTotalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={runPage <= 1}
                  onClick={() => setRunPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={runPage >= runTotalPages}
                  onClick={() => setRunPage((p) => Math.min(runTotalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Business Details Modal */}
      {detailProspect && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {detailProspect.businessName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailProspect.leadType === "BUYER_REQUIREMENT"
                    ? "Public Buyer Requirement"
                    : detailProspect.leadType === "EXPANSION_PROSPECT"
                      ? "Public Expansion Announcement"
                      : "Business Contact — Property Interest Unverified"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailProspect(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500">Business Phone</span>
                <p className="font-semibold">
                  {detailProspect.normalizedPhone ||
                    detailProspect.publicEnquiryContact ||
                    detailProspect.originalPhone ||
                    "Not available"}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Business Category</span>
                <p className="font-semibold">
                  {detailProspect.businessCategory || detailProspect.searchKeyword || "—"}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Full Address</span>
                <p className="font-semibold flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{detailProspect.businessAddress || detailProspect.searchLocation || "Not available"}</span>
                </p>
              </div>
              <div>
                <span className="text-slate-500">Rating &amp; Reviews</span>
                <p className="font-semibold">
                  {typeof detailProspect.rating === "number"
                    ? `${detailProspect.rating} ★ (${detailProspect.reviewCount ?? 0} reviews)`
                    : "Not available"}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Source</span>
                <p className="font-semibold">
                  {detailProspect.sourceDomain || detailProspect.searchEngineLabel}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Duplicate / Import Status</span>
                <p className="font-semibold">{SIMPLE_STATUS_LABELS[detailProspect.importStatus]}</p>
              </div>
              <div>
                <span className="text-slate-500">Verification Status</span>
                <p className="font-semibold">{detailProspect.verificationStatus || "UNVERIFIED"}</p>
              </div>
              <div>
                <span className="text-slate-500">Fetched Date (IST)</span>
                <p className="font-semibold">{formatIstDateTime(detailProspect.fetchedAt)}</p>
              </div>
            </div>

            {detailProspect.evidenceExcerpt && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-700">Public Evidence</div>
                <p className="text-slate-800 whitespace-pre-wrap">{detailProspect.evidenceExcerpt}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap gap-2">
                {isSafeExternalUrl(detailProspect.website) && (
                  <a
                    href={detailProspect.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    Website <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {isSafeExternalUrl(detailProspect.googleMapsUrl || detailProspect.originalSourceUrl) && (
                  <a
                    href={detailProspect.googleMapsUrl || detailProspect.originalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    Google Maps / Source <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {detailProspect.verificationStatus !== "ADMIN_VERIFIED" && (
                  <button
                    type="button"
                    onClick={() => void handleMarkVerified(detailProspect._id)}
                    disabled={Boolean(busyAction)}
                    className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                  >
                    Mark Verified
                  </button>
                )}
                {detailProspect.importStatus !== "IMPORTED" && (
                  <button
                    type="button"
                    onClick={() => void handleSkipProspect(detailProspect._id)}
                    disabled={Boolean(busyAction)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Skip
                  </button>
                )}
                {detailProspect.importStatus === "IMPORTED" && detailProspect.crmLeadId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = detailProspect.crmLeadId!;
                      setDetailProspect(null);
                      navigate(`/admin/leads/${targetId}/workflow`);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> View CRM Lead
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleImportIds([detailProspect._id])}
                    disabled={
                      Boolean(busyAction) ||
                      detailProspect.importStatus !== "ELIGIBLE" ||
                      ((detailProspect.leadType === "BUYER_REQUIREMENT" ||
                        detailProspect.leadType === "EXPANSION_PROSPECT") &&
                        detailProspect.verificationStatus !== "ADMIN_VERIFIED")
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    Import to CRM
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
