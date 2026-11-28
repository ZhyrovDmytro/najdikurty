import { AxyroPromotion } from "./axyro-promotion";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock3,
  CloudSun,
  Cookie,
  ExternalLink,
  FileText,
  Info,
  Image,
  Link2,
  ListOrdered,
  LayoutGrid,
  Menu,
  MapPin,
  Moon,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  SearchCheck,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Scale,
  Sun,
  Timer,
  TriangleAlert,
  UsersRound,
  WalletCards,
  X
} from "lucide-react";
import {
  buildBookableSlots,
  buildDurationOptions,
  buildTimeOptions,
  formatDuration,
  localizeCourtName,
  toMinutes,
  type AvailabilityResult,
  type BookableSlot,
  type TimeRange
} from "./availability";
import {
  databaseSearchToAvailabilityByClub,
  fetchDatabaseSearchWithRetry
} from "./database-search";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  readAnalyticsConsent,
  type AnalyticsConsent
} from "./analytics-consent";
import { browserCoordinates, distanceInKilometers, type Coordinates } from "./distance";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Select, Skeleton } from "./ui";
import { AvailabilityTimeline } from "./availability-timeline";
import i18n, { LANGUAGE_OPTIONS, LANGUAGE_STORAGE_KEY, languageFromPathname, type LanguageCode } from "./i18n";
import { hasManualRefreshCompleted, type ManualRefreshStatusResponse } from "./manual-refresh";
import {
  captureEvent,
  capturePageView,
  isAnalyticsAvailable,
  isAnalyticsEnabled,
  setAnalyticsConsent
} from "./posthog";
import { approximateCountdown, nextApproximateCheck } from "./refresh-schedule";
import { shareSlotsAsImage, type ShareableSlot } from "./slot-share";
import {
  LatestNewsCards,
  NewsArticlePage,
  NewsIndexPage,
  localizedNewsArticle,
  newsArticle,
  newsPath,
  newsPostPath,
  type NewsArticle
} from "./news";
import { ClubEditorial, ClubBookingNotes, DataMethodology, EditorialPage, EditorialLinks, editorialClubs, EDITORIAL_PAGES, EDITORIAL_DATE, EDITORIAL_MODIFIED_DATE, editorialImage, editorialPath, type Editorial } from "./editorial";
import { clubSearchDescription, czechCourtCount, formatOpeningHours, localizedClubPrice, matchesDirectoryFilters, courtTypeForSelectedClubs } from "./club-presentation";
import { lowestPrice } from "./pricing";
import clubFactsData from "./club-facts.json";
import { AdvancedSearch } from "./advanced-search";
import { normalizeSearchPreferences, searchDates, type SearchPreferences } from "./search-preferences";
import { readSavedSearches } from "./saved-searches";
import { SavedSearchesPanel } from "./saved-searches-panel";
import "./styles.css";

const MAX_SEARCH_DAYS_AHEAD = 7;
const initialParams = new URLSearchParams(window.location.search);
const initialCurrentDate = pragueDateInputValue(new Date());
const today = selectableDate(initialParams.get("date"), initialCurrentDate);
const initialTheme = localStorage.getItem("mamekurt-theme") === "dark" ? "dark" : "light";
const initialLanguage = i18n.language as LanguageCode;
const initialResultsView = localStorage.getItem("mamekurt-results-view");
const initialShortInfoMode = initialResultsView === "cards" ? false : true;
const CONFIGURED_API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const GITHUB_PAGES_API_BASE_URL = "https://najdikurty.onrender.com";
const API_BASE_URL = (
  CONFIGURED_API_BASE_URL ||
  (import.meta.env.MODE === "production" && window.location.hostname.endsWith("github.io") ? GITHUB_PAGES_API_BASE_URL : "")
).replace(/\/$/, "");
const USE_DATABASE_SEARCH = import.meta.env.VITE_USE_DATABASE_SEARCH === "true";
type Page = "editorial" | "clubs" | "allClubs" | "news" | "about" | "privacy" | "terms" | "cookies";
const initialRoute = routeFromLocation(window.location.pathname, initialParams);
const initialPage: Page = initialRoute.page;
const initialMultisportSearch = initialPage === "clubs" && !initialRoute.clubSlug && initialParams.get("multisport") === "1";
type CourtType = "indoor" | "outdoor";
type CourtTypeFilter = CourtType | "all";
type FindCourtSort = "name" | "priceAsc" | "priceDesc" | "multisport" | "indoor" | "outdoor";
const FIND_COURT_SORT_STORAGE_KEY = "mamekurt-results-sort";
const ALL_CLUBS_SORT_STORAGE_KEY = "mamekurt-all-clubs-sort";
const FIND_COURT_SORT_VALUES: readonly FindCourtSort[] = [
  "name",
  "priceAsc",
  "priceDesc",
  "multisport",
  "indoor",
  "outdoor"
];
type LocationStatus = "idle" | "requesting" | "available" | "denied" | "unavailable";
type ManualRefreshTone = "info" | "success" | "warning";
const TIME_PICKER_RANGE: TimeRange = { start: "00:00", end: "24:00" };
const AVAILABILITY_REQUEST_TIMEOUT_MS = 30_000;
const AVAILABILITY_REQUEST_MAX_ATTEMPTS = 2;
const AVAILABILITY_REQUEST_RETRY_DELAY_MS = 1_000;
const AVAILABILITY_REQUEST_CONCURRENCY = 3;
const DATABASE_SEARCH_REQUEST_TIMEOUT_MS = 20_000;
const DATABASE_SEARCH_REQUEST_MAX_ATTEMPTS = 3;
const DATABASE_SEARCH_MAX_DURATION_MINUTES = 8 * 60;
const MANUAL_REFRESH_POLL_INTERVAL_MS = 5_000;
const MANUAL_REFRESH_WAIT_TIMEOUT_MS = 15 * 60_000;
const databaseBackendWarmup = USE_DATABASE_SEARCH
  ? fetchAvailabilityRequest(`${API_BASE_URL}/api/ready`).then((response) => {
      if (!response.ok) throw new Error(`Database readiness check failed (${response.status})`);
    }).catch(() => undefined)
  : Promise.resolve();
const localeByLanguage: Record<LanguageCode, string> = {
  cz: "cs",
  en: "en",
  ua: "uk"
};
const SITE_ORIGIN = "https://hledejkurty.cz";
const SERVICE_OPERATOR_NAME = "Dmytro Zhyrov";
const SOCIAL_IMAGE_URL = `${SITE_ORIGIN}/social-card.png`;
const DEFAULT_META_DESCRIPTION =
  "Find available padel courts in Prague. Compare times, prices, indoor and outdoor courts, and MultiSport, then book directly with the club.";

interface SeoMeta {
  canonicalUrl: string;
  description: string;
  alternateUrls: Partial<Record<LanguageCode, string>>;
  imageUrl: string;
  jsonLd: Record<string, unknown>;
  locale: string;
  openGraphType: "article" | "website";
  title: string;
}

interface Club {
  slug: string;
  name: string;
  sport: string;
  imageUrl: string;
  address: string;
  district: string;
  locality: string;
  coordinates: Coordinates;
  phone: string;
  secondaryPhone?: string;
  priceInfo: string;
  courtCount: number;
  availabilityCourtCount?: number;
  courtTypes: CourtType[];
  courtTypeLabel: string;
  hasSinglesCourt?: boolean;
  acceptsMultisport?: boolean;
  availabilityEnabled?: boolean;
  openingHours?: Record<number, TimeRange>;
  bookingUrl: (date: string) => string;
}

const bookingUrls: Record<string, Club["bookingUrl"]> = {
  "tk-sparta-praha": (date: string) =>
      `https://jdemenato.cz/reservation/myportalorganizationcalendar.navigation.daynavigationbar:selectdayinternal/${date}`,
  "padel-prosek": (date: string) => skySportCityTimelineUrl(date),
  "padel-club-spoje": (date: string) => playtomicClubUrl("padel-club-spoje", date),
  "tenis-a-padel-klub-pisecna": (date: string) => playtomicClubUrl("tenis-a-padel-klub-pisecna", date),
  "sk-slavia-praha-padel": (date: string) => `https://rezervace.padelslavia.cz/cs/rezervace/index/padel/${date}`,
  "head-tenis-centrum-vestec": () => "https://teniscentrum.isportsystem.cz/?op=tab-id-13",
  "plechovka-dubec": () => "https://plechovka.isportsystem.cz/?op=tab-id-20",
  "padel-radotin": () => "https://padelradotin.isportsystem.cz/",
  "padel-hall-radotin": () => "https://padelhall.isportsystem.cz/",
  "padel-cakovice": () => "https://padelautomat.isportsystem.cz/",
  "the-court": () => "https://thecourt.isportsystem.cz/",
  "ltc-modrany-2005": () => "https://tenismodrany.isportsystem.cz/?op=tab-id-8",
  "padel-neride": () => "https://padelneride.cz/rezervace/",
  "padel-dzus": (date: string) => bookaballUrl(date),
  "padel-powers-smichov": () => padelosCompanyUrl(),
  "one-padel": () => "https://onepadel.cz/book",
  "cisarska-louka-padel": (date: string) => reenioBookingUrl(date),
  "sk-satalice": (date: string) => rogerOnlineUrl(date)
};
const CLUBS: Club[] = (clubFactsData as Omit<Club, "imageUrl" | "bookingUrl">[]).map(club => ({
  ...club,
  imageUrl: assetPath(`clubs/${club.slug}.png`),
  bookingUrl: bookingUrls[club.slug]
}));

const FETCHABLE_CLUBS = CLUBS.filter((club) => club.availabilityEnabled !== false);
const defaultSearch = { date: initialCurrentDate, endDate: initialCurrentDate, clubSlugs: FETCHABLE_CLUBS.map(club => club.slug), duration: 60, courtsNeeded: 1, courtType: "all" as const, multisportOnly: false, startTime: null, endTime: null };
const initialSavedSearches = readSavedSearches({ getItem: key => window.localStorage.getItem(key) }, defaultSearch, i18n.t("savedSearches.legacyName"));
const savedSearch = normalizeSearchPreferences(initialSavedSearches[0]?.params ?? defaultSearch, defaultSearch, addDaysToDateInput(initialCurrentDate, MAX_SEARCH_DAYS_AHEAD));
const HOME_FEATURED_CLUB_SLUGS = [
  "padel-prosek",
  "padel-club-spoje",
  "padel-neride",
  "padel-dzus",
  "padel-powers-smichov",
  "one-padel"
] as const;
const ABOUT_FAQ_KEYS = ["availability", "updates", "booking", "trackedClubs", "accuracy", "multisport"] as const;
const CLUB_IMAGE_DIMENSIONS: Record<string, { height: number; width: number }> = {
  "cisarska-louka-padel": { height: 768, width: 1024 },
  "head-tenis-centrum-vestec": { height: 1536, width: 2048 },
  "ltc-modrany-2005": { height: 1200, width: 1600 },
  "one-padel": { height: 497, width: 402 },
  "padel-hall-radotin": { height: 820, width: 1920 },
  "plechovka-dubec": { height: 726, width: 2167 },
  "padel-cakovice": { height: 612, width: 900 },
  "padel-club-spoje": { height: 833, width: 1360 },
  "padel-dzus": { height: 640, width: 480 },
  "padel-neride": { height: 500, width: 500 },
  "padel-powers-smichov": { height: 259, width: 389 },
  "padel-prosek": { height: 600, width: 640 },
  "padel-radotin": { height: 300, width: 168 },
  "sk-satalice": { height: 675, width: 900 },
  "sk-slavia-praha-padel": { height: 200, width: 341 },
  "tenis-a-padel-klub-pisecna": { height: 1186, width: 2192 },
  "the-court": { height: 1429, width: 2560 },
  "tk-sparta-praha": { height: 940, width: 1920 }
};
type AvailabilityByClub = Record<string, AvailabilityResult>;
type FailedClub = {
  date?: string;
  club: Club;
  reason: string;
};
interface TrackedClub {
  club: Club;
  priceFrom: number;
}

interface LoadProgress {
  completed: number;
  total: number;
}

interface AvailabilityLoadOptions {
  source?: "manual" | "quick_search" | "saved_search" | "multisport_guide" | "refresh";
  courtsNeeded?: number;
  customEndTime?: string | null;
  customStartTime?: string | null;
  date?: string;
  endDate?: string;
  clubSlugs?: string[];
  multisportOnly?: boolean;
  duration?: number;
  selectedClubSlug?: string | null;
  courtTypeFilter?: CourtTypeFilter;
}

async function parseAvailabilityResponse(response: Response): Promise<AvailabilityResult & { error?: string }> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  throw new Error(
    response.ok
      ? i18n.t("availability.failedJson")
      : `Availability request failed with ${response.status} ${response.statusText || text.slice(0, 120)}`
  );
}

async function fetchAvailabilityRequest(
  url: string,
  timeoutMs = AVAILABILITY_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(i18n.t("availability.timeout", { seconds: Math.round(timeoutMs / 1000) }));
    }

    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchAvailabilityWithRetry(url: string, clubName: string): Promise<AvailabilityResult> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= AVAILABILITY_REQUEST_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetchAvailabilityRequest(url);
      const payload = await parseAvailabilityResponse(response);

      if (!response.ok) {
        throw new Error(payload.error ?? `Failed to load ${clubName}`);
      }

      return payload;
    } catch (error) {
      lastError = error;
      if (attempt === AVAILABILITY_REQUEST_MAX_ATTEMPTS) break;
      await delay(AVAILABILITY_REQUEST_RETRY_DELAY_MS);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(i18n.t("availability.unknownCheckFailure"));
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  task: (item: T) => Promise<void>
): Promise<void> {
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(concurrency, 1), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        await task(item);
      }
    })
  );
}

function App() {
  const { t } = useTranslation();
  const [page, setPage] = useState<Page>(initialPage);
  const startingSearch = initialMultisportSearch ? { ...defaultSearch, date: today, endDate: today, multisportOnly: true } : savedSearch;
  const [date, setDate] = useState(initialParams.has("date") ? today : startingSearch.date);
  const [endDate, setEndDate] = useState(initialParams.has("date") && today !== startingSearch.date ? today : startingSearch.endDate);
  const [searchClubSlugs, setSearchClubSlugs] = useState(FETCHABLE_CLUBS.filter(club => startingSearch.clubSlugs.includes(club.slug) && clubMatchesCourtType(club, startingSearch.courtType) && (!startingSearch.multisportOnly || club.acceptsMultisport === true)).map(club => club.slug));
  const [searchMultisportOnly, setSearchMultisportOnly] = useState(startingSearch.multisportOnly);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [savedSearchesOpen, setSavedSearchesOpen] = useState(false);
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [availabilityByDate, setAvailabilityByDate] = useState<Record<string, AvailabilityByClub>>({});
  const [searchedDates, setSearchedDates] = useState<string[]>([]);
  const [courtsNeeded, setCourtsNeeded] = useState(startingSearch.courtsNeeded);
  const [duration, setDuration] = useState(startingSearch.duration);
  const [courtTypeFilter, setCourtTypeFilter] = useState<CourtTypeFilter>(startingSearch.courtType);
  const [customStartTime, setCustomStartTime] = useState<string | null>(startingSearch.startTime);
  const [customEndTime, setCustomEndTime] = useState<string | null>(startingSearch.endTime);
  const [now, setNow] = useState(() => new Date());
  const [availabilityByClub, setAvailabilityByClub] = useState<AvailabilityByClub>({});
  const [selectedClubSlug, setSelectedClubSlug] = useState<string | null>(initialPage === "clubs" ? initialRoute.clubSlug : null);
  const [selectedEditorialPath, setSelectedEditorialPath] = useState<string | null>(initialRoute.editorialPath ?? null);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(initialPage === "news" ? initialRoute.articleSlug : null);
  const [allClubsSort, setAllClubsSort] = useState<FindCourtSort>(() => storedSortPreference(ALL_CLUBS_SORT_STORAGE_KEY));
  const [findCourtSort, setFindCourtSort] = useState<FindCourtSort>(() => storedSortPreference(FIND_COURT_SORT_STORAGE_KEY));
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);
  const [isShortInfoMode, setIsShortInfoMode] = useState(initialShortInfoMode);
  const [expandedCompactClubSlugs, setExpandedCompactClubSlugs] = useState<Set<string>>(() => new Set());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [failedClubs, setFailedClubs] = useState<FailedClub[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manualRefreshMessage, setManualRefreshMessage] = useState<string | null>(null);
  const [manualRefreshTone, setManualRefreshTone] = useState<ManualRefreshTone>("info");
  const [isManualRefreshRequesting, setIsManualRefreshRequesting] = useState(false);
  const [isManualRefreshWaiting, setIsManualRefreshWaiting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<LoadProgress>({
    completed: 0,
    total: 0
  });
  const [checkedClubSlugs, setCheckedClubSlugs] = useState<Set<string>>(() => new Set());
  const [availabilityCheckClubs, setAvailabilityCheckClubs] = useState<Club[]>([]);
  const [hasSearchedAvailability, setHasSearchedAvailability] = useState(
    initialPage === "clubs" && Boolean(initialRoute.clubSlug)
  );
  const [userCoordinates, setUserCoordinates] = useState<Coordinates | null>(null);
  const startedMultisportSearch = useRef(false);
  const [sortByDistance, setSortByDistance] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");
  const [analyticsConsent, setAnalyticsConsentState] = useState<AnalyticsConsent | null>(() => readAnalyticsConsent());
  const [isCookieSettingsOpen, setIsCookieSettingsOpen] = useState(false);
  const [isSlotSelectionMode, setIsSlotSelectionMode] = useState(false);
  const [selectedShareSlotIds, setSelectedShareSlotIds] = useState<Set<string>>(() => new Set());
  const [isSharingSlots, setIsSharingSlots] = useState(false);
  const loadSequenceRef = useRef(0);
  const manualRefreshSequenceRef = useRef(0);
  const currentPragueDate = pragueDateInputValue(now);
  const maximumSelectableDate = addDaysToDateInput(currentPragueDate, MAX_SEARCH_DAYS_AHEAD);
  const currentSearchPreferences: SearchPreferences = {
    date, endDate: endDate < date ? date : endDate, clubSlugs: searchClubSlugs,
    duration, courtsNeeded, courtType: courtTypeFilter, multisportOnly: searchMultisportOnly,
    startTime: customStartTime, endTime: customEndTime
  };
  const trackedClubs = useMemo(() => sortTrackedClubs(buildTrackedClubs(CLUBS), allClubsSort), [allClubsSort]);

  function clearAvailabilityResults() {
    loadSequenceRef.current += 1;
    setAvailabilityByClub({});
    setAvailabilityByDate({});
    setSearchedDates([]);
    setFailedClubs([]);
    setLoadError(null);
    setIsLoading(false);
    setLoadProgress({ completed: 0, total: 0 });
    setCheckedClubSlugs(new Set());
    setAvailabilityCheckClubs([]);
  }

  async function loadAvailability(options: AvailabilityLoadOptions = {}) {
    const hasOption = (key: keyof AvailabilityLoadOptions) => Object.prototype.hasOwnProperty.call(options, key);
    const searchDate = options.date ?? date;
    const searchStartTime = hasOption("customStartTime") ? options.customStartTime ?? null : customStartTime;
    const searchEndTime = hasOption("customEndTime") ? options.customEndTime ?? null : customEndTime;
    const searchSelectedClubSlug = hasOption("selectedClubSlug") ? options.selectedClubSlug ?? null : selectedClubSlug;
    const searchCourtTypeFilter = options.courtTypeFilter ?? courtTypeFilter;
    const searchDuration = options.duration ?? duration;
    const searchCourtsNeeded = options.courtsNeeded ?? courtsNeeded;
    const searchEndDate = options.endDate ?? (options.date ? searchDate : endDate);
    const searchClubs = options.clubSlugs ?? searchClubSlugs;
    const searchMultisport = options.multisportOnly ?? searchMultisportOnly;
    const dates = searchSelectedClubSlug ? [searchDate] : searchDates(searchDate, searchEndDate < searchDate ? searchDate : searchEndDate);
    const targetClubs = FETCHABLE_CLUBS.filter(club =>
      (searchSelectedClubSlug ? club.slug === searchSelectedClubSlug : searchClubs.includes(club.slug)) &&
      clubMatchesCourtType(club, searchCourtTypeFilter) &&
      (searchSelectedClubSlug || !searchMultisport || club.acceptsMultisport === true)
    );
    const jobs = dates.flatMap(day => {
      const window = effectiveTimeWindowForDate(day, searchStartTime, searchEndTime, now);
      return targetClubs.filter(club => clubCanMatchSearchWindow(club, day, searchDuration, window, now))
        .map(club => ({ club, day, window }));
    });
    const loadId = ++loadSequenceRef.current;
    const startedAt = performance.now();
    const matchingClubs = new Set<string>();
    let matchingSlotCount = 0;
    let failedChecks = 0;
    let loadFailed = false;
    if (options.source && options.source !== "refresh") {
      captureEvent("availability_searched", {
        source: options.source,
        court_type: searchCourtTypeFilter,
        date: searchDate,
        duration_minutes: searchDuration,
        selected_club: searchSelectedClubSlug !== null,
        multisport_only: searchMultisport
      });
    }
    setIsLoading(true);
    setAvailabilityByClub({});
    setAvailabilityByDate({});
    setSearchedDates(dates);
    setFailedClubs([]);
    setLoadError(null);
    setLoadProgress({ completed: 0, total: jobs.length });
    setCheckedClubSlugs(new Set());
    setAvailabilityCheckClubs(targetClubs);

    function storeDay(day: string, availability: AvailabilityByClub) {
      if (loadSequenceRef.current !== loadId) return;
      const window = effectiveTimeWindowForDate(day, searchStartTime, searchEndTime, now);
      for (const [slug, result] of Object.entries(availability)) {
        const slots = buildBookableSlots(result, searchDuration, searchCourtsNeeded, window, now);
        if (slots.length > 0) matchingClubs.add(slug);
        matchingSlotCount += slots.length;
      }
      setAvailabilityByDate(current => ({ ...current, [day]: { ...current[day], ...availability } }));
      if (day === searchDate) setAvailabilityByClub(current => ({ ...current, ...availability }));
    }
    const completedByClub = new Map<string, number>();
    function complete(clubs: Club[]) {
      if (loadSequenceRef.current !== loadId) return;
      for (const club of clubs) completedByClub.set(club.slug, (completedByClub.get(club.slug) ?? 0) + 1);
      setCheckedClubSlugs(new Set(targetClubs.filter(club =>
        (completedByClub.get(club.slug) ?? 0) >= jobs.filter(job => job.club.slug === club.slug).length
      ).map(club => club.slug)));
      setLoadProgress(current => ({ ...current, completed: current.completed + clubs.length }));
    }
    function fail(clubs: Club[], day: string, error: unknown) {
      if (loadSequenceRef.current !== loadId) return;
      failedChecks += clubs.length;
      const reason = `${day}: ${error instanceof Error ? error.message : t("availability.failedLoad")}`;
      setFailedClubs(current => [...current, ...clubs.map(club => ({ club, reason, date: day }))]);
    }
    try {
      if (USE_DATABASE_SEARCH) {
        await databaseBackendWarmup;
        await runWithConcurrency(dates, 2, async day => {
          const dayJobs = jobs.filter(job => job.day === day);
          const clubs = dayJobs.map(job => job.club);
          if (clubs.length === 0 || loadSequenceRef.current !== loadId) return;
          const window = dayJobs[0].window;
          const params = new URLSearchParams({ date: day, from: window.start, to: window.end,
            duration: String(searchDuration), clubs: clubs.map(club => club.slug).join(",") });
          if (searchCourtTypeFilter !== "all") params.set("indoor", String(searchCourtTypeFilter === "indoor"));
          try {
            const response = await fetchDatabaseSearchWithRetry(`${API_BASE_URL}/api/search?${params}`,
              url => fetchAvailabilityRequest(url, DATABASE_SEARCH_REQUEST_TIMEOUT_MS),
              { attempts: DATABASE_SEARCH_REQUEST_MAX_ATTEMPTS, delay, retryDelayMs: AVAILABILITY_REQUEST_RETRY_DELAY_MS });
            storeDay(day, databaseSearchToAvailabilityByClub(response, {
              date: day, durationMinutes: searchDuration,
              dayRangeByClub: Object.fromEntries(clubs.map(club => [club.slug, club.openingHours?.[weekdayForDate(day)] ?? TIME_PICKER_RANGE]))
            }));
          } catch (error) { fail(clubs, day, error); }
          finally { complete(clubs); }
        });
      } else {
        await runWithConcurrency(jobs, AVAILABILITY_REQUEST_CONCURRENCY, async ({ club, day }) => {
          if (loadSequenceRef.current !== loadId) return;
          const params = new URLSearchParams({ club: club.slug, sport: club.sport, date: day });
          try {
            const payload = await fetchAvailabilityWithRetry(`${API_BASE_URL}/api/availability?${params}`, club.name);
            storeDay(day, { [club.slug]: payload });
          } catch (error) { fail([club], day, error); }
          finally { complete([club]); }
        });
      }
    } catch (error) {
      loadFailed = true;
      if (loadSequenceRef.current === loadId) setLoadError(error instanceof Error ? error.message : t("availability.failedLoad"));
    } finally {
      if (loadSequenceRef.current === loadId) {
        setIsLoading(false);
        captureEvent("availability_load_finished", {
          source: options.source ?? "club_detail",
          backend: USE_DATABASE_SEARCH ? "database" : "availability",
          club_slug: searchSelectedClubSlug,
          club_count: targetClubs.length,
          day_count: dates.length,
          check_count: jobs.length,
          failed_check_count: failedChecks,
          matching_club_count: matchingClubs.size,
          matching_slot_count: matchingSlotCount,
          multisport_only: searchMultisport,
          load_failed: loadFailed,
          elapsed_ms: Math.round(performance.now() - startedAt)
        });
      }
    }
  }

  async function requestLocationForDistances() {
    if (userCoordinates || locationStatus !== "idle") return;
    if (!navigator.geolocation) {
      captureEvent("location_permission_result", { result: "unavailable" });
      setLocationStatus("unavailable");
      return;
    }

    setLocationStatus("requesting");
    try {
      const coordinates = await browserCoordinates(navigator.geolocation);
      setUserCoordinates(coordinates);
      setLocationStatus("available");
      captureEvent("location_permission_result", { result: "granted" });
    } catch (error) {
      const result = geolocationErrorCode(error) === 1 ? "denied" : "unavailable";
      setLocationStatus(result);
      captureEvent("location_permission_result", { result });
    }
  }


  useEffect(() => {
    if (page !== "clubs") return;
    if (!selectedClubSlug) return;
    void loadAvailability();
  }, [courtTypeFilter, date, duration, customStartTime, customEndTime, page, selectedClubSlug]);

  useEffect(() => {
    if (!initialMultisportSearch || startedMultisportSearch.current) return;
    startedMultisportSearch.current = true;
    setHasSearchedAvailability(true);
    void loadAvailability({ source: "multisport_guide" });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("mamekurt-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = localeByLanguage[language];
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    void i18n.changeLanguage(language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem("mamekurt-results-view", isShortInfoMode ? "compact" : "cards");
  }, [isShortInfoMode]);

  useEffect(() => {
    localStorage.setItem(FIND_COURT_SORT_STORAGE_KEY, findCourtSort);
  }, [findCourtSort]);

  useEffect(() => {
    localStorage.setItem(ALL_CLUBS_SORT_STORAGE_KEY, allClubsSort);
  }, [allClubsSort]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [page, selectedArticleSlug, selectedClubSlug, selectedEditorialPath]);

  useEffect(() => {
    manualRefreshSequenceRef.current += 1;
    setIsManualRefreshWaiting(false);
    setManualRefreshMessage(null);
  }, [date, selectedClubSlug]);

  useEffect(() => {
    setIsSlotSelectionMode(false);
    setSelectedShareSlotIds(new Set());
  }, [courtTypeFilter, courtsNeeded, date, duration, selectedClubSlug, customStartTime, customEndTime]);

  useEffect(() => {
    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      const nextRoute = routeFromLocation(window.location.pathname, params);
      const nextPage = nextRoute.page;
      setLanguage(nextRoute.language);
      setPage(nextPage);
      setSelectedEditorialPath(nextRoute.editorialPath ?? null);
      setDate(selectableDate(params.get("date"), pragueDateInputValue(new Date())));
      setSelectedClubSlug(nextPage === "clubs" ? nextRoute.clubSlug : null);
      setSelectedArticleSlug(nextPage === "news" ? nextRoute.articleSlug : null);
      setHasSearchedAvailability(nextPage === "clubs" && Boolean(nextRoute.clubSlug));
      if (nextPage === "clubs" && !nextRoute.clubSlug) {
        clearAvailabilityResults();
      }
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    const urlDate = new URLSearchParams(window.location.search).get("date");
    const nextSelectableDate = selectableDate(urlDate, currentPragueDate);
    if (page === "clubs" && urlDate && urlDate !== nextSelectableDate) {
      writeUrl({ date: nextSelectableDate, clubSlug: selectedClubSlug, mode: "replace", multisport: !selectedClubSlug && searchMultisportOnly });
    }
  }, []);

  useEffect(() => {
    const nextSelectableDate = selectableDate(date, currentPragueDate);
    if (date === nextSelectableDate) return;

    setDate(nextSelectableDate);
    if (page === "clubs") {
      writeUrl({ date: nextSelectableDate, clubSlug: selectedClubSlug, mode: "replace", multisport: !selectedClubSlug && searchMultisportOnly });
    }
  }, [currentPragueDate, date, page, selectedClubSlug]);

  const selectedClub = page === "clubs" ? (CLUBS.find((club) => club.slug === selectedClubSlug) ?? null) : null;
  const selectedArticle = page === "news" ? newsArticle(selectedArticleSlug) : null;
  const selectedEditorial = page === "editorial" ? EDITORIAL_PAGES.find(item => item.basePath === selectedEditorialPath && item.language === language) ?? null : null;
  const selectedAvailability = selectedClub ? availabilityByClub[selectedClub.slug] : null;
  const selectedClubFailure = selectedClub ? failedClubs.find(({ club }) => club.slug === selectedClub.slug) : null;
  const isSelectedClubSlotsLoading =
    selectedClub !== null &&
    selectedClub.availabilityEnabled !== false &&
    clubMatchesCourtType(selectedClub, courtTypeFilter) &&
    !selectedAvailability &&
    !selectedClubFailure;

  useEffect(() => {
    applySeoMeta(buildSeoMeta({ date, language, page, selectedArticle, selectedClub, selectedEditorial }));
  }, [date, language, page, selectedArticle, selectedClub, selectedEditorial]);

  const durationOptions = useMemo(() => {
    const firstAvailability = Object.values(availabilityByClub)[0];
    const options = buildDurationOptions(
      firstAvailability?.dayRange ?? (USE_DATABASE_SEARCH ? TIME_PICKER_RANGE : undefined)
    );
    return USE_DATABASE_SEARCH
      ? options.filter((minutes) => minutes <= DATABASE_SEARCH_MAX_DURATION_MINUTES)
      : options;
  }, [availabilityByClub]);
  const timeOptions = useMemo(() => buildTimeOptions(TIME_PICKER_RANGE), []);
  const minimumStartTime = useMemo(() => !selectedClub && endDate > date ? TIME_PICKER_RANGE.start : defaultStartTimeForDate(date, now), [date, endDate, now, selectedClub]);
  const timeWindow = useMemo<TimeRange>(
    () => ({
      start: latestTime(customStartTime ?? minimumStartTime, minimumStartTime),
      end: customEndTime ?? TIME_PICKER_RANGE.end
    }),
    [customEndTime, customStartTime, minimumStartTime]
  );

  useEffect(() => {
    if (durationOptions.length > 0 && !durationOptions.includes(duration)) {
      setDuration(durationOptions[0] ?? 60);
    }
  }, [duration, durationOptions]);

  useEffect(() => {
    const maxCourtCount = Math.max(
      ...Object.values(availabilityByClub).map((availability) => availability.courts.length),
      USE_DATABASE_SEARCH ? Math.max(...FETCHABLE_CLUBS.map((club) => club.courtCount)) : 2
    );
    if (courtsNeeded > maxCourtCount) {
      setCourtsNeeded(maxCourtCount);
    }
  }, [availabilityByClub, courtsNeeded]);

  useEffect(() => {
    if (timeOptions.length === 0) return;

    const firstTime = minimumStartTime;
    const lastTime = timeOptions[timeOptions.length - 1];
    const nextStart =
      customStartTime && timeOptions.includes(customStartTime) && customStartTime >= minimumStartTime ? customStartTime : null;
    const nextEnd = customEndTime && timeOptions.includes(customEndTime) ? customEndTime : null;

    if (customStartTime && !nextStart) {
      setCustomStartTime(firstTime);
    }

    if (customEndTime && !nextEnd) {
      setCustomEndTime(lastTime);
    }

    const effectiveStart = nextStart ?? firstTime;
    const effectiveEnd = nextEnd ?? lastTime;
    if (toComparableTime(effectiveStart) >= toComparableTime(effectiveEnd)) {
      setCustomEndTime(nextTimeOption(effectiveStart, timeOptions) ?? lastTime);
    }
  }, [customEndTime, customStartTime, minimumStartTime, timeOptions]);

  const clubResults = useMemo(() => {
    return CLUBS.map((club) => {
      const availability = availabilityByClub[club.slug];
      const bookableSlots = availability ? buildBookableSlots(availability, duration, courtsNeeded, timeWindow, now) : [];
      return { club, availability, bookableSlots };
    });
  }, [availabilityByClub, duration, courtsNeeded, timeWindow, now]);

  const dailyResults = searchedDates.map(day => ({ day, results: sortClubResults(
    CLUBS.flatMap(club => {
      const availability = availabilityByDate[day]?.[club.slug];
      if (!availability || !clubMatchesCourtType(club, courtTypeFilter)) return [];
      const bookableSlots = buildBookableSlots(availability, duration, courtsNeeded, effectiveTimeWindowForDate(day, customStartTime, customEndTime, now), now);
      return bookableSlots.length ? [{ club, availability, bookableSlots }] : [];
    }), findCourtSort, sortByDistance ? userCoordinates : null
  ) }));
  const isRangeSearch = !selectedClub && searchedDates.length > 1;
  const visibleClubResults = sortClubResults(
    clubResults.filter((result) => result.bookableSlots.length > 0 && clubMatchesCourtType(result.club, courtTypeFilter)),
    findCourtSort, sortByDistance ? userCoordinates : null
  );
  const selectedSlots =
    selectedClub && selectedAvailability && clubMatchesCourtType(selectedClub, courtTypeFilter)
      ? buildBookableSlots(selectedAvailability, duration, courtsNeeded, timeWindow, now).map((slot) => ({
          ...slot,
          bookingUrl: slot.bookingUrl ?? selectedClub.bookingUrl(selectedAvailability.date)
        }))
      : [];
  const shareableSlots: ShareableSlot[] = selectedClub
    ? selectedSlots.map((slot) => toShareableSlot(selectedClub, selectedAvailability?.date ?? date, slot, language, courtsNeeded))
    : (isRangeSearch ? dailyResults.flatMap(day => day.results) : visibleClubResults).flatMap(({ club, availability, bookableSlots }) =>
        bookableSlots.map((slot) => toShareableSlot(club, availability?.date ?? date, slot, language))
      );
  const selectedShareSlots = shareableSlots.filter((slot) => selectedShareSlotIds.has(slot.id));
  const maxCourtCount = selectedClub
    ? selectedClub.courtCount
    : Math.max(
        ...Object.values(availabilityByClub).map((availability) => availability.courts.length),
        USE_DATABASE_SEARCH ? Math.max(...FETCHABLE_CLUBS.map((club) => club.courtCount)) : 2
      );
  const searchTimeError = duration > toMinutes(timeWindow.end) - toMinutes(timeWindow.start);
  const startTimeOptions = timeOptions.filter((time) => time >= minimumStartTime && time < timeWindow.end);
  const endTimeOptions = timeOptions.filter((time) => time > timeWindow.start);
  const visibleClubSlugs = [...new Set((isRangeSearch ? dailyResults.flatMap(day => day.results) : visibleClubResults).map(result => result.club.slug))];
  const areAllCompactRowsExpanded =
    visibleClubSlugs.length > 0 && visibleClubSlugs.every((clubSlug) => expandedCompactClubSlugs.has(clubSlug));
  const shouldShowMainResults = Boolean(selectedClub) || hasSearchedAvailability;

  function toggleShareSlot(slotId: string) {
    setSelectedShareSlotIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (nextIds.has(slotId)) nextIds.delete(slotId);
      else nextIds.add(slotId);
      return nextIds;
    });
  }

  function toggleSlotSelectionMode() {
    if (isSlotSelectionMode) {
      setIsSlotSelectionMode(false);
      setSelectedShareSlotIds(new Set());
      return;
    }

    setIsSlotSelectionMode(true);
    setSelectedShareSlotIds(new Set());
    if (!selectedClub) {
      setIsShortInfoMode(true);
      setExpandedCompactClubSlugs(new Set(visibleClubSlugs));
    }
    captureEvent("slot_selection_started", { club_count: selectedClub ? 1 : visibleClubSlugs.length, date });
  }

  async function shareSelectedSlots() {
    if (selectedShareSlots.length === 0 || isSharingSlots) return;
    setIsSharingSlots(true);
    try {
      const result = await shareSlotsAsImage(selectedShareSlots, {
        title: t("share.title"),
        subtitle: t("share.subtitle", { count: selectedShareSlots.length }),
        availabilityNote: t("share.availabilityNote")
      });
      captureEvent("slots_shared", {
        club_count: new Set(selectedShareSlots.map((slot) => slot.clubName)).size,
        date,
        method: result,
        slot_count: selectedShareSlots.length
      });
      setIsSlotSelectionMode(false);
      setSelectedShareSlotIds(new Set());
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        captureEvent("slots_share_failed", { date, slot_count: selectedShareSlots.length });
      }
    } finally {
      setIsSharingSlots(false);
    }
  }

  async function requestManualRefresh() {
    const clubSlugs = selectedClubSlug ? [selectedClubSlug] : searchClubSlugs;
    const refreshSequence = manualRefreshSequenceRef.current + 1;
    const requestedAtFallback = new Date().toISOString();
    manualRefreshSequenceRef.current = refreshSequence;
    setIsManualRefreshRequesting(true);
    setIsManualRefreshWaiting(false);
    setManualRefreshTone("info");
    setManualRefreshMessage(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clubSlugs, date })
      });
      const payload = await response.json() as {
        error?: string;
        requestedAt?: string;
        results?: Array<{ outcome: "queued" | "already_queued" | "already_running" }>;
      };
      if (!response.ok) throw new Error(payload.error ?? `Refresh request failed (${response.status})`);
      loadSequenceRef.current += 1;
      setAvailabilityByClub({});
      setFailedClubs([]);
      setLoadError(null);
      setIsLoading(true);
      setLoadProgress({ completed: 0, total: clubSlugs.length });
      setCheckedClubSlugs(new Set());
      setAvailabilityCheckClubs(FETCHABLE_CLUBS.filter((club) => clubSlugs.includes(club.slug)));
      setIsManualRefreshRequesting(false);
      setIsManualRefreshWaiting(true);
      setManualRefreshTone("info");
      setManualRefreshMessage(t("availability.refreshWaiting"));
      captureEvent("availability_refresh_requested", {
        club_count: clubSlugs.length,
        club_slug: selectedClubSlug,
        date
      });
      void waitForManualRefresh(clubSlugs, date, payload.requestedAt ?? requestedAtFallback, refreshSequence);
    } catch {
      setIsManualRefreshRequesting(false);
      setIsManualRefreshWaiting(false);
      setIsLoading(false);
      setManualRefreshTone("warning");
      setManualRefreshMessage(t("availability.refreshFailed"));
    }
  }

  async function waitForManualRefresh(
    clubSlugs: string[],
    refreshDate: string,
    requestedAt: string,
    refreshSequence: number
  ) {
    const deadline = Date.now() + MANUAL_REFRESH_WAIT_TIMEOUT_MS;
    try {
      while (Date.now() < deadline && manualRefreshSequenceRef.current === refreshSequence) {
        const params = new URLSearchParams({ clubSlugs: clubSlugs.join(","), date: refreshDate });
        const response = await fetchAvailabilityRequest(`${API_BASE_URL}/api/refresh/status?${params}`);
        const payload = await response.json() as ManualRefreshStatusResponse & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? `Refresh status failed (${response.status})`);
        if (hasManualRefreshCompleted(payload.results, clubSlugs, requestedAt)) {
          if (manualRefreshSequenceRef.current !== refreshSequence) return;
          await loadAvailability({ source: "refresh" });
          if (manualRefreshSequenceRef.current !== refreshSequence) return;
          setIsManualRefreshWaiting(false);
          setManualRefreshTone("success");
          setManualRefreshMessage(t("availability.refreshComplete"));
          return;
        }
        await delay(MANUAL_REFRESH_POLL_INTERVAL_MS);
      }
      if (manualRefreshSequenceRef.current !== refreshSequence) return;
      setIsManualRefreshWaiting(false);
      setIsLoading(false);
      setManualRefreshTone("warning");
      setManualRefreshMessage(t("availability.refreshDelayed"));
    } catch {
      if (manualRefreshSequenceRef.current !== refreshSequence) return;
      setIsManualRefreshWaiting(false);
      setIsLoading(false);
      setManualRefreshTone("warning");
      setManualRefreshMessage(t("availability.refreshFailed"));
    }
  }

  const lastAnalyticsPath = useRef<string | null>(null);
  useEffect(() => {
    if (!isAnalyticsEnabled()) {
      lastAnalyticsPath.current = null;
      return;
    }
    const path = window.location.pathname;
    if (lastAnalyticsPath.current === path) return;
    lastAnalyticsPath.current = path;
    capturePageView({
      club_slug: selectedClubSlug,
      article_slug: selectedArticleSlug,
      date: page === "clubs" ? date : undefined,
      language,
      page,
      path
    });
  }, [analyticsConsent, date, language, page, selectedArticleSlug, selectedClubSlug, selectedEditorialPath]);

  const refreshAvailabilityButton = (
      <Button
      aria-label={t("actions.refreshAvailability")}
      icon={<RefreshCw className={isManualRefreshRequesting || isManualRefreshWaiting ? "refreshSpinner" : undefined} size={18} />}
      onClick={() => {
        void requestManualRefresh();
      }}
      size="icon"
      title={isRangeSearch ? t("advanced.refreshHint") : t("actions.refreshAvailability")}
      variant="secondary"
      disabled={isLoading || isManualRefreshRequesting || isManualRefreshWaiting || isRangeSearch}
    />
  );
  const searchAvailabilityButton = (
    <Button
      className="searchSubmitButton"
      disabled={isLoading || searchClubSlugs.length === 0 || searchTimeError}
      icon={isLoading ? <RefreshCw className="refreshSpinner" size={18} /> : <SearchCheck size={18} />}
      onClick={() => {
        setHasSearchedAvailability(true);
        void loadAvailability({ source: "manual" });
      }}
      type="button"
      variant="primary"
    >
      {t("actions.searchAvailability")}
    </Button>
  );
  const courtsNeededField = (
    <Field icon={<UsersRound size={16} />} label={t("club.needed")} className="searchField">
      <Select
        value={courtsNeeded}
        onChange={(event) => {
          const nextCourtsNeeded = Number(event.target.value);
          captureEvent("filters_changed", {
            club_slug: selectedClubSlug,
            date,
            filter: "courts_needed",
            value: nextCourtsNeeded
          });
          invalidateSearch();
          setCourtsNeeded(nextCourtsNeeded);
        }}
      >
        {Array.from({ length: maxCourtCount }, (_, index) => index + 1).map((count) => (
          <option value={count} key={count}>
            {i18n.language === "cz" ? czechCourtCount(count) : <>{count} {t("club.court", { count })}</>}
          </option>
        ))}
      </Select>
    </Field>
  );
  const quickSearchOptions = [
    {
      endTime: "22:00",
      id: "todayEvening",
      label: t("quickSearch.todayEvening"),
      startTime: "18:00",
      targetDate: currentPragueDate
    },
    {
      endTime: "12:00",
      id: "tomorrowMorning",
      label: t("quickSearch.tomorrowMorning"),
      startTime: "08:00",
      targetDate: addDaysToDateInput(currentPragueDate, 1)
    },
    {
      endTime: "22:00",
      id: "weekend",
      label: t("quickSearch.weekend"),
      startTime: "08:00",
      targetDate: nextSaturdayDateInput(currentPragueDate)
    }
  ];
  const clubResultActions = (
    <div className="resultActions">
      <div className="resultSortControl">
        <Select
          aria-label={t("sort.labelMatching")}
          className="resultSortSelect"
          value={sortByDistance ? "distance" : findCourtSort}
          onChange={(event) => {
            const nextSort = event.target.value;
            captureEvent("matching_clubs_sorted", { sort: nextSort });
            setSortByDistance(nextSort === "distance");
            if (nextSort === "distance") {
              void requestLocationForDistances();
            } else {
              setFindCourtSort(nextSort as FindCourtSort);
            }
          }}
        >
          <option value="name">{t("sort.name")}</option>
          <option value="distance">{t("sort.distance")}</option>
          <option value="priceAsc">{t("sort.lowestPrice")}</option>
          <option value="priceDesc">{t("sort.highestPrice")}</option>
          <option value="multisport">{t("sort.multisport")}</option>
          <option value="indoor">{t("sort.indoorFirst")}</option>
          <option value="outdoor">{t("sort.outdoorFirst")}</option>
        </Select>
      </div>
      {sortByDistance && !userCoordinates ? (
        <span className="resultLocationStatus" role="status">
          {t(locationStatus === "requesting" ? "sort.locationRequesting" : "sort.locationUnavailable")}
        </span>
      ) : null}
      {visibleClubSlugs.length > 0 ? (
        <Button
          aria-pressed={isSlotSelectionMode}
          className="slotSelectModeButton"
          icon={isSlotSelectionMode ? <X size={18} /> : <Check size={18} />}
          onClick={toggleSlotSelectionMode}
          variant={isSlotSelectionMode ? "primary" : "secondary"}
        >
          {isSlotSelectionMode ? t("actions.cancel") : t("actions.select")}
        </Button>
      ) : null}
      {isShortInfoMode && visibleClubSlugs.length > 0 ? (
        <Button
          aria-label={areAllCompactRowsExpanded ? t("actions.hideSlots") : t("actions.showSlots")}
          icon={areAllCompactRowsExpanded ? <ChevronsDownUp size={18} /> : <ChevronsUpDown size={18} />}
          onClick={() => {
            captureEvent("compact_slots_toggled", {
              action: areAllCompactRowsExpanded ? "collapse_all" : "expand_all",
              club_count: visibleClubSlugs.length
            });
            setExpandedCompactClubSlugs(
              areAllCompactRowsExpanded ? new Set() : new Set(visibleClubSlugs)
            );
          }}
          size="icon"
          title={areAllCompactRowsExpanded ? t("actions.hideSlots") : t("actions.showSlots")}
          variant="secondary"
        />
      ) : null}
      <Button
        aria-label={isShortInfoMode ? t("actions.showClubCards") : t("actions.showCompactList")}
        icon={isShortInfoMode ? <LayoutGrid size={18} /> : <ListOrdered size={18} />}
        onClick={() => {
          captureEvent("results_view_changed", { view: isShortInfoMode ? "cards" : "compact" });
          setIsShortInfoMode((currentMode) => !currentMode);
        }}
        size="icon"
        title={isShortInfoMode ? t("actions.showCards") : t("actions.showCompactList")}
        variant="secondary"
      />
      {refreshAvailabilityButton}
    </div>
  );

  const isSearchPage = page === "clubs" && !selectedClub && !selectedEditorial;
  const trackAxyroClick = (placement: "below_topbar" | "sidebar" | "inline" | "article_end") =>
    captureEvent("axyro_banner_clicked", { placement, page, language });
  const sidebarPromotion = <AxyroPromotion language={language} variant="side" onActivate={() => trackAxyroClick("sidebar")} />;
  const inlinePromotion = <div className="axyroInline">
    <AxyroPromotion language={language} variant="side" onActivate={() => trackAxyroClick("inline")} />
  </div>;
  const articlePromotion = <AxyroPromotion language={language} variant="article" onActivate={() => trackAxyroClick("article_end")} />;

  return (
    <main className="appShell">
      <nav className={page !== "clubs" || selectedClub ? "topbar topbar-withBreadcrumbs" : "topbar"} aria-label={t("nav.pageNavigation")}>
          <a className="brandMark" href={clubsHref(language)} onClick={(event) => handleInternalNavigation(event, () => navigateToClubs("push"))}>
          <LogoImage />
          {t("brand.name")}
        </a>
        <div className={isMobileMenuOpen ? "topbarNav topbarNavOpen" : "topbarNav"} aria-label={t("nav.primaryNavigation")}>
          <a className={page === "clubs" ? "topbarNavLink active" : "topbarNavLink"} href={clubsHref(language)} onClick={(event) => handleInternalNavigation(event, () => navigateToClubs("push"))}>
            {t("nav.findCourt")}
          </a>
          <a className={page === "allClubs" ? "topbarNavLink active" : "topbarNavLink"} href={allClubsHref(language)} onClick={(event) => handleInternalNavigation(event, () => navigateToAllClubs("push"))}>
            {t("nav.allClubs")}
          </a>
          <a className={page === "news" || selectedEditorial?.kind === "article" ? "topbarNavLink active" : "topbarNavLink"} href={newsPath(language)} onClick={(event) => handleInternalNavigation(event, () => navigateToNews(null, "push"))}>
            {t("nav.news")}
          </a>
          <a className={page === "about" ? "topbarNavLink active" : "topbarNavLink"} href={aboutHref(language)} onClick={(event) => handleInternalNavigation(event, () => navigateToAbout("push"))}>
            {t("nav.about")}
          </a>
        </div>
        <div className="topbarActions">
          <label className="languageSwitch">
            <span className="visuallyHidden">{t("actions.language")}</span>
            <Select
              aria-label={t("actions.language")}
              className="languageSelect"
              value={language}
              onChange={(event) => {
                const nextLanguage = event.target.value as LanguageCode;
                captureEvent("language_changed", { language: nextLanguage, previous_language: language });
                localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
                const currentUrlDate = new URLSearchParams(window.location.search).get("date");
                const nextUrl = selectedEditorial ? selectedEditorial.czechOnly ? newsPath(nextLanguage) : editorialPath(selectedEditorial.basePath, nextLanguage) : localizedPageUrl(page, selectedClubSlug, selectedArticleSlug, nextLanguage, currentUrlDate);
                window.location.assign(nextUrl);
              }}
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option value={option.code} key={option.code}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          <Button
            aria-label={theme === "dark" ? t("actions.switchToLightMode") : t("actions.switchToDarkMode")}
            icon={theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            onClick={() => {
              const nextTheme = theme === "dark" ? "light" : "dark";
              captureEvent("theme_changed", { theme: nextTheme });
              setTheme(nextTheme);
            }}
            size="icon"
            title={theme === "dark" ? t("actions.lightMode") : t("actions.darkMode")}
            variant="secondary"
          />
          <Button
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? t("actions.closeMenu") : t("actions.openMenu")}
            className="mobileMenuButton"
            icon={<Menu size={18} />}
            onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
            size="icon"
            title={isMobileMenuOpen ? t("actions.closeMenu") : t("actions.openMenu")}
            variant="secondary"
          />
        </div>
      </nav>
      <AxyroPromotion language={language} variant="topbar" onActivate={() => trackAxyroClick("below_topbar")} />
      {page !== "clubs" || selectedClub ? (
        <nav className="breadcrumbBar" aria-label={t("nav.pageNavigation")}>
          <Breadcrumbs
            article={selectedArticle}
            editorial={selectedEditorial}
            language={language}
            page={page}
            selectedClub={selectedClub}
            onHome={() => navigateToClubs("push")}
            onNews={() => navigateToNews(null, "push")}
          />
        </nav>
      ) : null}

      <div className={isSearchPage ? undefined : "axyroPageLayout"}>
        <div className="axyroPageContent">
      {selectedEditorial ? (
        <EditorialPage page={selectedEditorial} inlinePromotion={inlinePromotion} endPromotion={selectedEditorial.kind === "article" ? articlePromotion : undefined} />
      ) : page === "about" ? (
        <AboutPage inlinePromotion={inlinePromotion} onBrowseClubs={() => navigateToClubs("push")} />
      ) : page === "news" && selectedArticle ? (
        <NewsArticlePage article={selectedArticle} language={language} inlinePromotion={inlinePromotion} endPromotion={articlePromotion} onOpenClub={() => updateSelectedClub("the-court")} />
      ) : page === "news" ? (
        <NewsIndexPage inlinePromotion={inlinePromotion} language={language} onOpenPost={(slug) => navigateToNews(slug, "push")} />
      ) : page === "privacy" ? (
        <PrivacyPage inlinePromotion={inlinePromotion} />
      ) : page === "terms" ? (
        <TermsPage inlinePromotion={inlinePromotion} />
      ) : page === "cookies" ? (
        <CookiePolicyPage inlinePromotion={inlinePromotion} />
      ) : page === "allClubs" ? (
        <AllClubsPage
          inlinePromotion={inlinePromotion}
          clubs={trackedClubs}
          sort={allClubsSort}
          onSortChange={setAllClubsSort}
          onSelectClub={(club) => updateSelectedClub(club.slug)}
          userCoordinates={userCoordinates}
        />
      ) : (
        <div className={selectedClub ? "" : "searchWorkspace"}>
        <div className="searchMain">
          {!selectedClub && hasSearchedAvailability ? <h1 className="visuallyHidden">{t("home.title")}</h1> : null}
          {!selectedClub && !hasSearchedAvailability ? (
            <section className="searchIntro" aria-labelledby="search-title">
              <h1 id="search-title">{t("home.title")}</h1>
              <p>{t("home.intro")}</p>
            </section>
          ) : null}
          <Card className={`searchPanel ${!selectedClub ? "searchPanel-withSubmit" : ""}`}>
          {!selectedClub ? (
            <section className="quickSearches" aria-label={t("quickSearch.label")}>
              <span>{t("quickSearch.label")}</span>
              <div>
                {quickSearchOptions.map((option) => (
                  <Button
                    disabled={isLoading}
                    key={option.id}
                    onClick={() => runQuickSearch(option.id, option.targetDate, option.startTime, option.endTime)}
                    type="button"
                    variant="ghost"
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </section>
          ) : null}
        <div className="uiField searchField searchField-date">
          <span className="uiFieldLabel">
            <span className="uiFieldIcon">
              <CalendarDays size={16} />
            </span>
            {!selectedClub ? t("advanced.startDate") : t("club.date")}
          </span>
          <DateCalendarPicker
            value={date}
            label={t(selectedClub ? "club.date" : "advanced.startDate")}
            minDate={currentPragueDate}
            maxDate={maximumSelectableDate}
            language={language}
            onChange={updateDate}
          />
        </div>
        {!selectedClub ? <div className="uiField searchField searchField-throughDate">
          <span className="uiFieldLabel"><span className="uiFieldIcon"><CalendarDays size={16} /></span>{t("advanced.endDate")}</span>
          <DateCalendarPicker label={t("advanced.endDate")} value={endDate < date ? date : endDate} minDate={date} maxDate={maximumSelectableDate} language={language}
            onChange={value => { setEndDate(value); setHasSearchedAvailability(false); clearAvailabilityResults(); }} />
        </div> : null}
        <Field icon={<Timer size={16} />} label={t("club.startTime")} className="searchField searchField-startTime">
          <Select value={timeWindow.start} onChange={(event) => updateStartTime(event.target.value)} disabled={timeOptions.length === 0}>
            {startTimeOptions.map((time) => (
              <option value={time} key={time}>
                {time}
              </option>
            ))}
          </Select>
        </Field>
        <Field icon={<Timer size={16} />} label={t("club.endTime")} className="searchField searchField-endTime">
          <Select value={timeWindow.end} onChange={(event) => updateEndTime(event.target.value)} disabled={timeOptions.length === 0}>
            {endTimeOptions.map((time) => (
              <option value={time} key={time}>
                {time}
              </option>
            ))}
          </Select>
        </Field>
        {selectedClub ? courtsNeededField : null}
        {selectedClub ? (
          <Field icon={<CloudSun size={16} />} label={t("club.courtType")} className="searchField searchField-courtType">
            <Select
              value={courtTypeFilter}
              onChange={(event) => updateCourtType(event.target.value as CourtTypeFilter)}
            >
              <option value="all">{t("club.allCourts")}</option>
              <option value="indoor">{t("club.indoor")}</option>
              <option value="outdoor">{t("club.outdoor")}</option>
            </Select>
          </Field>
        ) : (
          <fieldset className="searchField searchCourtTypes">
            <legend className="uiFieldLabel">{t("club.courtType")}</legend>
            <div className="searchCourtTypeOptions">
              {(["all", "indoor", "outdoor"] as const).map((type) => (
                <label key={type}>
                  <input
                    className="visuallyHidden"
                    type="radio"
                    name="search-court-type"
                    value={type}
                    checked={courtTypeFilter === type}
                    onChange={() => updateCourtType(type)}
                  />
                  <span>{t(type === "all" ? "club.allCourts" : `club.${type}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Field icon={<SlidersHorizontal size={16} />} label={t("club.duration")} className="searchField">
          <Select
            value={duration}
            onChange={(event) => {
              const nextDuration = Number(event.target.value);
              captureEvent("filters_changed", {
                club_slug: selectedClubSlug,
                date,
                filter: "duration",
                value: nextDuration
              });
              invalidateSearch();
              setDuration(nextDuration);
            }}
          >
            {durationOptions.map((minutes) => (
              <option value={minutes} key={minutes}>
                {formatDuration(minutes, selectedAvailability?.dayRange ?? Object.values(availabilityByClub)[0]?.dayRange)}
              </option>
            ))}
          </Select>
        </Field>
        {!selectedClub ? <div className="searchField searchField-submit">{searchAvailabilityButton}</div> : null}
        {searchTimeError ? <p className="searchTimeError" role="alert">{t("savedSearches.timeWindowError")}</p> : null}
        {!selectedClub ? <AdvancedSearch
          clubs={FETCHABLE_CLUBS.filter(club => !searchMultisportOnly || club.acceptsMultisport === true)}
          selected={searchClubSlugs}
          multisportOnly={searchMultisportOnly}
          onMultisportChange={enabled => {
            setSearchMultisportOnly(enabled);
            const eligibleClubs = FETCHABLE_CLUBS.filter(club => clubMatchesCourtType(club, courtTypeFilter) &&
              (!enabled || club.acceptsMultisport === true));
            updateSearchClubs(eligibleClubs.map(club => club.slug));
          }}
          courtsNeeded={courtsNeededField}
          courtCount={courtsNeeded}
          dayCount={searchDates(date, endDate < date ? date : endDate).length}
          onChange={updateSearchClubs}
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
          onSave={() => setSaveSearchOpen(true)}
          onOpenSaved={() => setSavedSearchesOpen(true)}
          canSave={searchClubSlugs.length > 0 && !searchTimeError}
          searchButton={searchAvailabilityButton}
        /> : null}
          </Card>
          {!hasSearchedAvailability || selectedClub ? inlinePromotion : null}
          {searchMessage && !selectedClub ? <p className="searchFeedback" role="status">{searchMessage}</p> : null}

          {shouldShowMainResults ? (
            <section className="resultBar">
        <div>
          <Search size={18} />
          <strong>
            {isLoading && !selectedClub ? t("actions.searchingAvailability") : selectedClub ? t("club.slots", { count: selectedSlots.length }) : t("club.matchingClubs", { count: isRangeSearch ? new Set(dailyResults.flatMap(day => day.results.map(result => result.club.slug))).size : visibleClubResults.length })}
          </strong>
        </div>
        {selectedClub ? (
          <div className="resultActions">
            {selectedSlots.length > 0 ? (
              <Button
                aria-pressed={isSlotSelectionMode}
                className="slotSelectModeButton"
                icon={isSlotSelectionMode ? <X size={18} /> : <Check size={18} />}
                onClick={toggleSlotSelectionMode}
                variant={isSlotSelectionMode ? "primary" : "secondary"}
              >
                {isSlotSelectionMode ? t("actions.cancel") : t("actions.select")}
              </Button>
            ) : null}
            {refreshAvailabilityButton}
          </div>
        ) : null}
            </section>
          ) : null}

          {shouldShowMainResults && loadError ? <Alert icon={<AlertCircle size={18} />} title={loadError} /> : null}
          {shouldShowMainResults && manualRefreshMessage ? (
            <div
              className={`manualRefreshStatus manualRefreshStatus-${manualRefreshTone}`}
              role={manualRefreshTone === "warning" ? "alert" : "status"}
            >
              <RefreshCw className={isManualRefreshRequesting || isManualRefreshWaiting ? "refreshSpinner" : undefined} size={18} />
              <span>{manualRefreshMessage}</span>
            </div>
          ) : null}
          {shouldShowMainResults && !selectedClub && failedClubs.length > 0 ? <FailedClubAlert failedClubs={failedClubs} date={date} /> : null}

          {selectedClub && selectedAvailability ? (
            <ClubDetail
              club={selectedClub}
              availability={selectedAvailability}
              slots={selectedSlots}
              courtsNeeded={courtsNeeded}
              directBookingUrl={selectedClub.bookingUrl(selectedAvailability.date)}
              isSelectionMode={isSlotSelectionMode}
              selectedSlotIds={selectedShareSlotIds}
              onToggleSlot={toggleShareSlot}
              userCoordinates={userCoordinates}
            />
          ) : selectedClub && (isLoading || isSelectedClubSlotsLoading) ? (
            <ClubDetail
              club={selectedClub}
              slots={[]}
              courtsNeeded={courtsNeeded}
              directBookingUrl={selectedClub.bookingUrl(date)}
              isSelectionMode={isSlotSelectionMode}
              selectedSlotIds={selectedShareSlotIds}
              onToggleSlot={toggleShareSlot}
              slotsLoading
              userCoordinates={userCoordinates}
            />
          ) : selectedClub ? (
            <ClubDetail
              club={selectedClub}
              slots={[]}
              courtsNeeded={courtsNeeded}
              availabilityUnavailable
              unavailableReason={selectedClubFailure?.reason}
              directBookingUrl={selectedClub.bookingUrl(date)}
              isSelectionMode={isSlotSelectionMode}
              selectedSlotIds={selectedShareSlotIds}
              onToggleSlot={toggleShareSlot}
              userCoordinates={userCoordinates}
            />
          ) : shouldShowMainResults ? (
            <div className="dailySearchResults">
              {(isRangeSearch ? dailyResults : [{ day: date, results: visibleClubResults }]).map(({ day, results }, index) => <section key={day} aria-label={day}>
                {isRangeSearch ? <h2 className="searchDayHeading"><CalendarDays size={20} />{new Intl.DateTimeFormat(localeByLanguage[language], { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00`))}</h2> : null}
                <ClubList
                  results={results}
                  isLoading={isLoading}
                  loadProgress={loadProgress}
                  checkedClubSlugs={checkedClubSlugs}
                  failedClubs={failedClubs.filter(failure => !failure.date || failure.date === day)}
                  availabilityCheckClubs={availabilityCheckClubs}
                  actions={index === 0 ? clubResultActions : null}
                  compact={isShortInfoMode}
                  expandedClubSlugs={expandedCompactClubSlugs}
                  onExpandedClubSlugsChange={setExpandedCompactClubSlugs}
                  onSelectClub={(club) => updateSelectedClub(club.slug, day)}
                  isSelectionMode={isSlotSelectionMode}
                  selectedSlotIds={selectedShareSlotIds}
                  onToggleSlot={toggleShareSlot}
                  userCoordinates={userCoordinates}
                />
              </section>)}
              {inlinePromotion}
            </div>
          ) : (
            <HomeDiscovery
              clubs={trackedClubs}
              language={language}
              onBrowseClubs={() => navigateToAllClubs("push")}
              onOpenPost={(slug) => navigateToNews(slug, "push")}
              onSelectClub={(club) => updateSelectedClub(club.slug)}
              userCoordinates={userCoordinates}
            />
          )}
        </div>
        {!selectedClub ? <div className="axyroSearchRail"><SavedSearchesPanel
          params={currentSearchPreferences} defaults={{ ...defaultSearch, date: currentPragueDate }} maximumDate={maximumSelectableDate}
          clubs={FETCHABLE_CLUBS} language={language}
          open={savedSearchesOpen} onOpenChange={setSavedSearchesOpen}
          saveOpen={saveSearchOpen} onSaveOpenChange={setSaveSearchOpen}
          onApply={applySavedSearch} onMessage={setSearchMessage}
        /><aside className="axyroDesktopRail">{sidebarPromotion}</aside></div> : null}
        </div>
      )}
        </div>
        {!isSearchPage ? <aside className="axyroDesktopRail">{sidebarPromotion}</aside> : null}
      </div>
      <SiteFooter
        currentPage={page}
        onNavigateToClubs={() => navigateToClubs("push")}
        onNavigateToAllClubs={() => navigateToAllClubs("push")}
        onNavigateToNews={() => navigateToNews(null, "push")}
        onNavigateToAbout={() => navigateToAbout("push")}
        onNavigateToLegalPage={(nextPage) => navigateToLegalPage(nextPage, "push")}
        onOpenCookieSettings={() => setIsCookieSettingsOpen(true)}
      />
      {isSlotSelectionMode && selectedShareSlots.length > 0 ? (
        <div className="shareSelectionBar" role="status" aria-live="polite">
          <Button
            className="shareSelectionButton"
            disabled={isSharingSlots}
            icon={<Image size={20} />}
            onClick={() => void shareSelectedSlots()}
            variant="primary"
          >
            {isSharingSlots
              ? t("actions.preparingImage")
              : t("actions.shareSelected", { count: selectedShareSlots.length })}
          </Button>
        </div>
      ) : null}
      {isAnalyticsAvailable() && (analyticsConsent === null || isCookieSettingsOpen) ? (
        <CookieConsentBanner
          onChoose={(consent) => {
            setAnalyticsConsent(consent);
            setAnalyticsConsentState(consent);
            setIsCookieSettingsOpen(false);
            if (consent === "granted") captureEvent("analytics_consent_granted");
          }}
          onOpenCookiePolicy={() => navigateToLegalPage("cookies", "push")}
        />
      ) : null}
    </main>
  );

  function applySavedSearch(preferences: SearchPreferences) {
    captureEvent("saved_search_applied");
    setDate(preferences.date);
    setEndDate(preferences.endDate);
    setSearchClubSlugs(FETCHABLE_CLUBS.filter(club => preferences.clubSlugs.includes(club.slug) && clubMatchesCourtType(club, preferences.courtType) && (!preferences.multisportOnly || club.acceptsMultisport === true)).map(club => club.slug));
    setSearchMultisportOnly(preferences.multisportOnly);
    setCourtsNeeded(preferences.courtsNeeded);
    setDuration(preferences.duration);
    setCourtTypeFilter(preferences.courtType);
    setCustomStartTime(preferences.startTime);
    setCustomEndTime(preferences.endTime);
    setHasSearchedAvailability(true);
    clearAvailabilityResults();
    writeUrl({ date: preferences.date, clubSlug: null, mode: "replace" });
    void loadAvailability({
      source: "saved_search",
      date: preferences.date,
      endDate: preferences.endDate,
      clubSlugs: preferences.clubSlugs,
      multisportOnly: preferences.multisportOnly,
      duration: preferences.duration,
      courtsNeeded: preferences.courtsNeeded,
      courtTypeFilter: preferences.courtType,
      customStartTime: preferences.startTime,
      customEndTime: preferences.endTime,
      selectedClubSlug: null
    });
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".searchField-date .datePickerButton")?.focus());
  }

  function invalidateSearch() {
    if (selectedClubSlug) return;
    setHasSearchedAvailability(false);
    setSearchMessage(null);
    clearAvailabilityResults();
  }

  function updateCourtType(nextCourtType: CourtTypeFilter) {
    captureEvent("filters_changed", {
      club_slug: selectedClubSlug,
      date,
      filter: "court_type",
      value: nextCourtType
    });
    if (!selectedClubSlug) {
      setSearchClubSlugs(FETCHABLE_CLUBS.filter(club => clubMatchesCourtType(club, nextCourtType) && (!searchMultisportOnly || club.acceptsMultisport === true)).map(club => club.slug));
      setHasSearchedAvailability(false);
      clearAvailabilityResults();
    }
    setCourtTypeFilter(nextCourtType);
  }

  function updateSearchClubs(slugs: string[]) {
    setSearchClubSlugs(slugs);
    setCourtTypeFilter(courtTypeForSelectedClubs(FETCHABLE_CLUBS.filter(club => slugs.includes(club.slug)), courtTypeFilter));
    setHasSearchedAvailability(false);
    clearAvailabilityResults();
  }

  function updateDate(nextDate: string) {
    const nextSelectableDate = selectableDate(nextDate, currentPragueDate);
    captureEvent("filters_changed", {
      club_slug: selectedClubSlug,
      filter: "date",
      value: nextSelectableDate
    });
    setDate(nextSelectableDate);
    if (endDate < nextSelectableDate) setEndDate(nextSelectableDate);
    if (page === "clubs" && !selectedClubSlug) {
      setHasSearchedAvailability(false);
      clearAvailabilityResults();
    }
    writeUrl({ date: nextSelectableDate, clubSlug: selectedClubSlug, mode: "replace", multisport: !selectedClubSlug && searchMultisportOnly });
  }

  function runQuickSearch(preset: string, nextDate: string, nextStartTime: string, nextEndTime: string) {
    const nextSelectableDate = selectableDate(nextDate, currentPragueDate);
    captureEvent("quick_search_selected", {
      court_type: courtTypeFilter,
      date: nextSelectableDate,
      duration_minutes: duration,
      end_time: nextEndTime,
      preset,
      start_time: nextStartTime
    });
    setDate(nextSelectableDate);
    setEndDate(nextSelectableDate);
    setCourtsNeeded(1);
    setDuration(90);
    setCustomStartTime(nextStartTime);
    setCustomEndTime(nextEndTime);
    setHasSearchedAvailability(true);
    writeUrl({ date: nextSelectableDate, clubSlug: null, mode: "replace" });
    void loadAvailability({
      source: "quick_search",
      customEndTime: nextEndTime,
      customStartTime: nextStartTime,
      date: nextSelectableDate,
      duration: 90,
      courtsNeeded: 1,
      selectedClubSlug: null
    });
  }

  function updateStartTime(nextStartTime: string) {
    invalidateSearch();
    captureEvent("filters_changed", {
      club_slug: selectedClubSlug,
      date,
      filter: "start_time",
      value: nextStartTime
    });
    setCustomStartTime(nextStartTime);
    if (toComparableTime(nextStartTime) >= toComparableTime(timeWindow.end)) {
      setCustomEndTime(nextTimeOption(nextStartTime, timeOptions) ?? timeWindow.end);
    }
  }

  function updateEndTime(nextEndTime: string) {
    invalidateSearch();
    captureEvent("filters_changed", {
      club_slug: selectedClubSlug,
      date,
      filter: "end_time",
      value: nextEndTime
    });
    setCustomEndTime(nextEndTime);
    if (toComparableTime(nextEndTime) <= toComparableTime(timeWindow.start)) {
      setCustomStartTime(previousTimeOption(nextEndTime, timeOptions) ?? timeWindow.start);
    }
  }

  function updateSelectedClub(nextClubSlug: string | null, nextDate = date) {
    setDate(nextDate);
    if (nextClubSlug) {
      captureEvent("club_selected", {
        club_slug: nextClubSlug,
        date,
        source_page: page
      });
    }
    setPage("clubs");
    setSelectedArticleSlug(null);
    setSelectedClubSlug(nextClubSlug);
    setHasSearchedAvailability(Boolean(nextClubSlug));
    setFailedClubs([]);
    writeUrl({ date: nextDate, clubSlug: nextClubSlug, mode: "push" });
    window.scrollTo({ top: 0 });
  }

  function navigateToClubs(mode: "push" | "replace") {
    setPage("clubs");
    setSelectedArticleSlug(null);
    setSelectedClubSlug(null);
    setHasSearchedAvailability(false);
    clearAvailabilityResults();
    writeUrl({ date, clubSlug: null, mode });
    window.scrollTo({ top: 0 });
  }

  function navigateToAllClubs(mode: "push" | "replace") {
    setPage("allClubs");
    setSelectedArticleSlug(null);
    setSelectedClubSlug(null);
    setHasSearchedAvailability(false);
    writeUrl({ date, clubSlug: null, mode, page: "allClubs" });
    window.scrollTo({ top: 0 });
  }

  function navigateToAbout(mode: "push" | "replace") {
    setPage("about");
    setSelectedArticleSlug(null);
    setSelectedClubSlug(null);
    setHasSearchedAvailability(false);
    writeUrl({ date, clubSlug: null, mode, page: "about" });
    window.scrollTo({ top: 0 });
  }

  function navigateToLegalPage(nextPage: "privacy" | "terms" | "cookies", mode: "push" | "replace") {
    setPage(nextPage);
    setSelectedArticleSlug(null);
    setSelectedClubSlug(null);
    setHasSearchedAvailability(false);
    writeUrl({ date, clubSlug: null, mode, page: nextPage });
    window.scrollTo({ top: 0 });
  }

  function navigateToNews(articleSlug: string | null, mode: "push" | "replace") {
    setPage("news");
    setSelectedClubSlug(null);
    setSelectedArticleSlug(articleSlug);
    setHasSearchedAvailability(false);
    writeUrl({ articleSlug, date, clubSlug: null, mode, page: "news" });
    window.scrollTo({ top: 0 });
  }
}

function handleInternalNavigation(event: React.MouseEvent<HTMLAnchorElement>, navigate: () => void) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  navigate();
}

function Breadcrumbs({
  article,
  editorial,
  language,
  page,
  selectedClub,
  onHome,
  onNews
}: {
  article: NewsArticle | null;
  editorial: Editorial | null;
  language: LanguageCode;
  page: Page;
  selectedClub: Club | null;
  onHome: () => void;
  onNews: () => void;
}) {
  const { t } = useTranslation();

  return (
    <ol className="breadcrumbs">
      {page !== "news" && !editorial ? (
        <li>
          <button type="button" onClick={onHome}>
            {t("nav.clubs")}
          </button>
        </li>
      ) : null}
      {selectedClub ? (
        <li aria-current="page">
          <span>{selectedClub.name}</span>
        </li>
      ) : null}
      {page === "news" ? (
        <li aria-current={article ? undefined : "page"}>
          {article ? <button type="button" onClick={onNews}>{t("nav.news")}</button> : <span>{t("nav.news")}</span>}
        </li>
      ) : null}
      {editorial ? <>
        <li><button type="button" onClick={onHome}>HLEDEJKURTY</button></li>
        {editorial.kind === "article" ? <li><button type="button" onClick={onNews}>{t("nav.news")}</button></li> : null}
        <li aria-current="page"><span>{editorial.title}</span></li>
      </> : null}
      {article ? (
        <li aria-current="page">
          <span>{localizedNewsArticle(article, language).title}</span>
        </li>
      ) : null}
      {page === "about" ? (
        <li aria-current="page">
          <span>{t("nav.about")}</span>
        </li>
      ) : null}
      {page === "privacy" ? (
        <li aria-current="page">
          <span>{t("nav.privacy")}</span>
        </li>
      ) : null}
      {page === "terms" ? (
        <li aria-current="page">
          <span>{t("nav.terms")}</span>
        </li>
      ) : null}
      {page === "cookies" ? (
        <li aria-current="page">
          <span>{t("nav.cookies")}</span>
        </li>
      ) : null}
      {page === "allClubs" ? (
        <li aria-current="page">
          <span>{t("nav.allClubs")}</span>
        </li>
      ) : null}
    </ol>
  );
}

function SiteFooter({
  currentPage,
  onNavigateToClubs,
  onNavigateToAllClubs,
  onNavigateToNews,
  onNavigateToAbout,
  onNavigateToLegalPage,
  onOpenCookieSettings
}: {
  currentPage: Page;
  onNavigateToClubs: () => void;
  onNavigateToAllClubs: () => void;
  onNavigateToNews: () => void;
  onNavigateToAbout: () => void;
  onNavigateToLegalPage: (page: "privacy" | "terms" | "cookies") => void;
  onOpenCookieSettings: () => void;
}) {
  const { t } = useTranslation();
  const language = languageFromPathname(window.location.pathname);

  return (
    <footer className="siteFooter">
      <div className="footerBrand">
        <a className="footerLogo" href={clubsHref()} onClick={(event) => handleInternalNavigation(event, onNavigateToClubs)}>
          <LogoImage />
          <span>{t("brand.name")}</span>
        </a>
        <p>{t("footer.description")}</p>
      </div>

      <nav className="footerNav" aria-label={t("nav.primaryNavigation")}>
        <div>
          <h2>{t("footer.service")}</h2>
          <a href={clubsHref()} aria-current={currentPage === "clubs" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, onNavigateToClubs)}>
            {t("nav.findCourt")}
          </a>
          <a href={allClubsHref()} aria-current={currentPage === "allClubs" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, onNavigateToAllClubs)}>
            {t("nav.allClubs")}
          </a>
          <a href={newsPath(languageFromPathname(window.location.pathname))} aria-current={currentPage === "news" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, onNavigateToNews)}>
            {t("nav.news")}
          </a>
          <a href={aboutHref()} aria-current={currentPage === "about" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, onNavigateToAbout)}>
            {t("nav.about")}
          </a>
        </div>
        <div>
          <h2>{t("footer.legal")}</h2>
          <a href={legalHref("privacy")} aria-current={currentPage === "privacy" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, () => onNavigateToLegalPage("privacy"))}>
            {t("nav.privacy")}
          </a>
          <a href={legalHref("terms")} aria-current={currentPage === "terms" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, () => onNavigateToLegalPage("terms"))}>
            {t("nav.terms")}
          </a>
          <a href={legalHref("cookies")} aria-current={currentPage === "cookies" ? "page" : undefined} onClick={(event) => handleInternalNavigation(event, () => onNavigateToLegalPage("cookies"))}>
            {t("nav.cookies")}
          </a>
          <button className="footerTextButton" onClick={onOpenCookieSettings} type="button">
            {t("consent.settings")}
          </button>
        </div>
      </nav>

      <EditorialLinks language={language} />

      <div className="footerMeta">
        <a href="mailto:dmytrozhyrov@gmail.com">dmytrozhyrov@gmail.com</a>
        <span>{t("footer.availabilityNotice")}</span>
        <span>{t("footer.bookingNotice")}</span>
      </div>
    </footer>
  );
}

function CookieConsentBanner({
  onChoose,
  onOpenCookiePolicy
}: {
  onChoose: (consent: AnalyticsConsent) => void;
  onOpenCookiePolicy: () => void;
}) {
  const { t } = useTranslation();

  return (
    <section className="cookieConsent" aria-label={t("consent.title")} role="region">
      <div className="cookieConsentCopy">
        <Cookie aria-hidden="true" size={18} />
        <div>
          <h2>{t("consent.title")}</h2>
          <p>{t("consent.body")}</p>
          <button className="cookiePolicyButton" onClick={onOpenCookiePolicy} type="button">
            {t("consent.learnMore")}
          </button>
        </div>
      </div>
      <div className="cookieConsentActions">
        <Button onClick={() => onChoose("denied")} size="sm" type="button" variant="secondary">
          {t("consent.reject")}
        </Button>
        <Button onClick={() => onChoose("granted")} size="sm" type="button" variant="primary">
          {t("consent.accept")}
        </Button>
      </div>
    </section>
  );
}

function HomeDiscovery({
  clubs,
  language,
  onBrowseClubs,
  onOpenPost,
  onSelectClub,
  userCoordinates
}: {
  clubs: TrackedClub[];
  language: LanguageCode;
  onBrowseClubs: () => void;
  onOpenPost: (slug: string) => void;
  onSelectClub: (club: Club) => void;
  userCoordinates: Coordinates | null;
}) {
  const { t } = useTranslation();
  const availabilityTrackedClubs = clubs.filter(({ club }) => club.availabilityEnabled !== false);
  const totalCourtCount = availabilityTrackedClubs.reduce((total, { club }) => total + (club.availabilityCourtCount ?? club.courtCount), 0);
  const availabilityTrackedCount = availabilityTrackedClubs.length;
  const multisportClubCount = availabilityTrackedClubs.filter(({ club }) => club.acceptsMultisport).length;
  const weekdayLabels = t("date.weekdays", { returnObjects: true }) as string[];
  const featuredClubs = HOME_FEATURED_CLUB_SLUGS.map((slug) => clubs.find(({ club }) => club.slug === slug)).filter(
    (club): club is TrackedClub => Boolean(club)
  );

  return (
    <section className="homeDiscovery" aria-labelledby="home-discovery-title">
      <div className="homeDiscoveryIntro">
        <div>
          <h2 id="home-discovery-title">{t("home.landingTitle")}</h2>
          <p>{t("home.landingBody")}</p>
        </div>
        <a
          className="uiButton uiButton-secondary uiButton-md homeDiscoveryLink"
          href={allClubsHref()}
          onClick={(event) => handleInternalNavigation(event, onBrowseClubs)}
        >
          <span className="uiButtonIcon">
            <ListOrdered size={17} />
          </span>
          <span>{t("home.allClubsCta")}</span>
        </a>
      </div>

      <div className="homeStats" aria-label={t("home.statsLabel")}>
        <Card className="homeStat">
          <SearchCheck size={20} />
          <strong>{t("allClubs.tracked", { count: availabilityTrackedCount })}</strong>
          <span>{t("home.trackedClubsHelp")}</span>
        </Card>
        <Card className="homeStat">
          <Scale size={20} />
          <strong>{t("home.trackedCourts", { count: totalCourtCount })}</strong>
          <span>{t("home.trackedCourtsHelp")}</span>
        </Card>
        <Card className="homeStat">
          <WalletCards size={20} />
          <strong>{t("home.multisportClubs", { count: multisportClubCount })}</strong>
          <span>{t("home.multisportHelp")}</span>
        </Card>
      </div>

      <div className="homeDiscoveryGrid">
        <Card className="homeDiscoveryCard">
          <Clock3 size={21} />
          <h3>{t("home.featureTimeTitle")}</h3>
          <p>{t("home.featureTimeBody")}</p>
        </Card>
        <Card className="homeDiscoveryCard">
          <CloudSun size={21} />
          <h3>{t("home.featureCourtTitle")}</h3>
          <p>{t("home.featureCourtBody")}</p>
        </Card>
        <Card className="homeDiscoveryCard">
          <ExternalLink size={21} />
          <h3>{t("home.featureBookingTitle")}</h3>
          <p>{t("home.featureBookingBody")}</p>
        </Card>
      </div>

      <LatestNewsCards language={language} onOpenPost={onOpenPost} />

      <section className="homeFeaturedClubs" aria-labelledby="home-featured-clubs-title">
        <div>
          <h2 id="home-featured-clubs-title">{t("home.featuredClubsTitle")}</h2>
          <p>{t("home.featuredClubsBody")}</p>
        </div>
        <div className="homeClubCards">
          {featuredClubs.map(({ club, priceFrom }) => (
            <article
              className="homeClubCard"
              key={club.slug}
            >
              <a
                className="homeClubCardLink"
                href={clubHref(club.slug)}
                onClick={(event) => handleInternalNavigation(event, () => onSelectClub(club))}
              >
                <span className="homeClubCardHeader">
                  <span className="homeClubName">
                    <strong>{club.name}</strong>
                    <DistanceBadge club={club} userCoordinates={userCoordinates} />
                  </span>
                  <span className="trackedClubPrice">
                    {t("club.from")} <strong>{formatCzkPerHour(priceFrom)}</strong>
                  </span>
                </span>
                <span className="homeClubMetaLine">
                  <UsersRound size={15} />
                  <span>
                    {i18n.language === "cz" ? czechCourtCount(club.courtCount) : <>{club.courtCount} {t("club.court", { count: club.courtCount })}</>}
                  </span>
                  <CourtTypeBadges courtTypes={club.courtTypes} hasSinglesCourt={club.hasSinglesCourt} />
                </span>
                <span className="homeClubMetaLine">
                  <WalletCards size={15} />
                  {club.acceptsMultisport ? (
                    <span className="multisportBadge">{t("club.multisport")}</span>
                  ) : (
                    <span className="noMultisportBadge">{t("club.noMultisport")}</span>
                  )}
                </span>
                <span className="homeClubMetaLine">
                  <Clock3 size={15} />
                  <span>
                    {formatOpeningHours(club.openingHours, weekdayLabels, t("club.daily"), t("club.notPublished"))}
                  </span>
                </span>
              </a>
              <a
                className="homeClubMetaLine homeClubAddress"
                href={googleMapsUrl(club.address)}
                target="_blank"
                rel="noreferrer"
                onClick={() => captureEvent("map_opened", { club_slug: club.slug, source: "home_featured_clubs" })}
              >
                <MapPin size={15} />
                <span>{club.address}</span>
              </a>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function AllClubsPage({
  inlinePromotion,
  clubs,
  sort,
  onSortChange,
  onSelectClub,
  userCoordinates
}: {
  inlinePromotion: React.ReactNode;
  clubs: TrackedClub[];
  sort: FindCourtSort;
  onSortChange: (sort: FindCourtSort) => void;
  onSelectClub: (club: Club) => void;
  userCoordinates: Coordinates | null;
}) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [isCompactMode, setIsCompactMode] = useState(false);
  const [directoryCourtType, setDirectoryCourtType] = useState("all");
  const [district, setDistrict] = useState("");
  const [multisportOnly, setMultisportOnly] = useState(false);
  const normalizedSearchQuery = normalizeSearchText(searchQuery);
  const visibleClubs = clubs.filter(({ club }) => matchesDirectoryFilters(club, { query: searchQuery, district, courtType: directoryCourtType, multisport: multisportOnly }));

  useEffect(() => {
    if (!normalizedSearchQuery) return;

    const timeout = window.setTimeout(() => {
      captureEvent("all_clubs_searched", {
        query_length: searchQuery.trim().length,
        result_count: visibleClubs.length
      });
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [normalizedSearchQuery, searchQuery, visibleClubs.length]);

  return (
    <section className="allClubsPage" aria-labelledby="all-clubs-title">
      <div className="pageHeader">
        <div>
          <Badge tone="green">
            {visibleClubs.length === clubs.length
              ? `${t("allClubs.tracked", { count: FETCHABLE_CLUBS.length })} · ${t("allClubs.listed", { count: clubs.length })}`
              : `${visibleClubs.length}/${clubs.length} ${t("nav.clubs").toLocaleLowerCase()}`}
          </Badge>
          <h1 id="all-clubs-title">{t("nav.allClubs")}</h1>
        </div>
        <div className="pageHeaderControls">
          <Field icon={<Search size={16} />} label={t("allClubs.searchLabel")} className="allClubsSearchField">
            <Input
              aria-label={t("allClubs.searchAria")}
              placeholder={t("allClubs.searchPlaceholder")}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </Field>
          <Field label={t("club.courtType")}>
            <Select value={directoryCourtType} onChange={event => setDirectoryCourtType(event.target.value)}>
              <option value="all">{t("club.allCourts")}</option>
              <option value="indoor">{t("club.indoor")}</option>
              <option value="outdoor">{t("club.outdoor")}</option>
            </Select>
          </Field>
          <Field label={t("allClubs.district")}>
            <Select value={district} onChange={event => setDistrict(event.target.value)}>
              <option value="">{t("allClubs.allDistricts")}</option>
              {[...new Set(clubs.map(({ club }) => club.district))].sort((a, b) => a.localeCompare(b, "cs", { numeric: true })).map(value => <option key={value} value={value}>{value}</option>)}
            </Select>
          </Field>
          <label className="directoryCardFilter"><input type="checkbox" checked={multisportOnly} onChange={event => setMultisportOnly(event.target.checked)} />{t("allClubs.multisportOnly")}</label>
          <div className="resultSortControl">
            <Select
              aria-label={t("sort.labelClubs")}
              className="resultSortSelect"
              value={sort}
              onChange={(event) => {
                const nextSort = event.target.value as FindCourtSort;
                captureEvent("all_clubs_sorted", { sort: nextSort });
                onSortChange(nextSort);
              }}
            >
              <option value="name">{t("sort.name")}</option>
              <option value="priceAsc">{t("sort.lowestPrice")}</option>
              <option value="priceDesc">{t("sort.highestPrice")}</option>
              <option value="multisport">{t("sort.multisport")}</option>
              <option value="indoor">{t("sort.indoorFirst")}</option>
              <option value="outdoor">{t("sort.outdoorFirst")}</option>
            </Select>
          </div>
          <Button
            aria-label={isCompactMode ? t("actions.showClubCards") : t("actions.showCompactList")}
            className="allClubsViewButton"
            icon={isCompactMode ? <LayoutGrid size={18} /> : <ListOrdered size={18} />}
            onClick={() => {
              captureEvent("all_clubs_view_changed", { view: isCompactMode ? "cards" : "compact" });
              setIsCompactMode((currentMode) => !currentMode);
            }}
            size="icon"
            title={isCompactMode ? t("actions.showCards") : t("actions.showCompactList")}
            variant="secondary"
          />
        </div>
      </div>

      <section className={isCompactMode ? "trackedClubList trackedClubList-compact" : "trackedClubList"} aria-label="Tracked clubs">
        {visibleClubs.length > 0 ? (
          visibleClubs.map(({ club, priceFrom }, index) => (
          <React.Fragment key={club.slug}>
          <Card className={isCompactMode ? "trackedClubCard trackedClubCard-compact" : "trackedClubCard"} interactive>
            <button className="trackedClubSelect" type="button" onClick={() => onSelectClub(club)}>
              <ClubImage club={club} loading={index < 3 ? "eager" : "lazy"} />
              <div className="trackedClubBody">
                <div>
                  <h2>
                    {club.name}
                    <DistanceBadge club={club} userCoordinates={userCoordinates} />
                  </h2>
                  <p>
                    {i18n.language === "cz" ? czechCourtCount(club.courtCount) : <>{club.courtCount} {t("club.court", { count: club.courtCount })}</>}
                  </p>
                </div>
                <div className="trackedClubBadges">
                  {club.acceptsMultisport ? (
                    <span className="multisportBadge">{t("club.multisport")}</span>
                  ) : null}
                  <CourtTypeBadges courtTypes={club.courtTypes} hasSinglesCourt={club.hasSinglesCourt} />
                  <span className="trackedClubPrice">
                    {t("club.from")} <strong>{formatCzkPerHour(priceFrom)}</strong>
                  </span>
                </div>
              </div>
            </button>
            <a
              className="addressLink"
              href={googleMapsUrl(club.address)}
              target="_blank"
              rel="noreferrer"
              onClick={() => captureEvent("map_opened", { club_slug: club.slug, source: "all_clubs" })}
            >
              <MapPin size={15} />
              <span>{club.address}</span>
            </a>
          </Card>
          {index === Math.floor((visibleClubs.length - 1) / 2) ? inlinePromotion : null}
          </React.Fragment>
          ))
        ) : (
          <>
            <EmptyState title={t("allClubs.emptyTitle")}>{t("allClubs.emptyBody")}</EmptyState>
            {inlinePromotion}
          </>
        )}
      </section>
    </section>
  );
}

function AboutPage({ onBrowseClubs, inlinePromotion }: { onBrowseClubs: () => void; inlinePromotion: React.ReactNode }) {
  const { t } = useTranslation();

  return (
    <section className="aboutPage" aria-labelledby="about-title">
      <div className="aboutHero">
        <h1 id="about-title">{t("about.title")}</h1>
        <p>{t("about.body")}</p>
        <Button icon={<SearchCheck size={17} />} onClick={onBrowseClubs}>
          {t("actions.findCourt")}
        </Button>
      </div>

      <div className="aboutGrid">
        <Card className="aboutCard">
          <SearchCheck size={22} />
          <h2>{t("about.cardSearchTitle")}</h2>
          <p>{t("about.cardSearchBody")}</p>
        </Card>
        <Card className="aboutCard">
          <Link2 size={22} />
          <h2>{t("about.cardBookTitle")}</h2>
          <p>{t("about.cardBookBody")}</p>
        </Card>
        <Card className="aboutCard">
          <ShieldCheck size={22} />
          <h2>{t("about.cardLimitsTitle")}</h2>
          <p>{t("about.cardLimitsBody")}</p>
        </Card>
      </div>

      {inlinePromotion}
      <DataMethodology language={i18n.language as LanguageCode} />
      <FaqAccordion />
    </section>
  );
}

function FaqAccordion() {
  const { t } = useTranslation();

  return (
    <section className="faqSection" aria-labelledby="faq-title">
      <div className="faqHeader">
        <h2 id="faq-title">{t("about.faqTitle")}</h2>
      </div>
      <div className="faqList">
        {ABOUT_FAQ_KEYS.map((question) => (
          <details className="faqItem" key={question}>
            <summary>
              <span>{t(`about.faq.${question}.question`)}</span>
              <ChevronDown size={18} />
            </summary>
            <p>{t(`about.faq.${question}.answer`)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function PrivacyPage({ inlinePromotion }: { inlinePromotion: React.ReactNode }) {
  const { t } = useTranslation();

  return (
    <LegalPage
      badgeIcon={<ShieldCheck size={16} />}
      badgeText={t("legal.badgeLegal")}
      title={t("legal.privacyTitle")}
      intro={t("legal.privacyIntro")}
    >
      <LegalSection title={t("legal.privacySection1Title")}>
        <p>
          <strong>{SERVICE_OPERATOR_NAME}</strong>
          <br />
          {t("legal.contact")} <a href="mailto:dmytrozhyrov@gmail.com">dmytrozhyrov@gmail.com</a>.
        </p>
      </LegalSection>
      <LegalSection title={t("legal.privacySection2Title")}>
        <p>
          {t("legal.privacySection2Body1")} <code>mamekurt-theme</code> / <code>{LANGUAGE_STORAGE_KEY}</code> /{" "}
          <code>mamekurt-results-view</code> / <code>{FIND_COURT_SORT_STORAGE_KEY}</code> /{" "}
          <code>{ALL_CLUBS_SORT_STORAGE_KEY}</code> / <code>{ANALYTICS_CONSENT_STORAGE_KEY}</code>.
        </p>
        <p>{t("legal.privacySection2Body2")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.privacySection3Title")}>
        <p>{t("legal.privacySection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.privacySection4Title")}>
        <p>{t("legal.privacySection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

function TermsPage({ inlinePromotion }: { inlinePromotion: React.ReactNode }) {
  const { t } = useTranslation();

  return (
    <LegalPage
      badgeIcon={<Scale size={16} />}
      badgeText={t("legal.badgeTerms")}
      title={t("legal.termsTitle")}
      intro={t("legal.termsIntro")}
    >
      <LegalSection title={t("legal.termsSection1Title")}>
        <p>{t("legal.termsSection1Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.termsSection2Title")}>
        <p>{t("legal.termsSection2Body")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.termsSection3Title")}>
        <p>{t("legal.termsSection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.termsSection4Title")}>
        <p>{t("legal.termsSection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

function CookiePolicyPage({ inlinePromotion }: { inlinePromotion: React.ReactNode }) {
  const { t } = useTranslation();

  return (
    <LegalPage
      badgeIcon={<Cookie size={16} />}
      badgeText={t("legal.badgeCookies")}
      title={t("legal.cookiesTitle")}
      intro={t("legal.cookiesIntro")}
    >
      <LegalSection title={t("legal.cookiesSection1Title")}>
        <p>{t("legal.cookiesSection1Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.cookiesSection2Title")}>
        <p>{t("legal.cookiesSection2Body")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.cookiesSection3Title")}>
        <p>{t("legal.cookiesSection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.cookiesSection4Title")}>
        <p>{t("legal.cookiesSection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

function LegalPage({
  badgeIcon,
  badgeText,
  title,
  intro,
  children
}: {
  badgeIcon: React.ReactNode;
  badgeText: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <section className="legalPage" aria-labelledby="legal-title">
      <div className="legalHero">
        <Badge tone="blue" className="legalBadge">
          {badgeIcon}
          {badgeText}
        </Badge>
        <h1 id="legal-title">{title}</h1>
        <p>{intro}</p>
        <span>{t("legal.lastUpdated")}</span>
      </div>
      <Card className="legalContent">{children}</Card>
    </section>
  );
}

function LegalSection({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <section className="legalSection">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function ClubImage({ club, loading }: { club: Club; loading: "eager" | "lazy" }) {
  return (
    <picture>
      <source srcSet={optimizedClubImageSrcSet(club)} sizes="(max-width: 760px) 100vw, 33vw" type="image/webp" />
      <img
        src={club.imageUrl}
        alt={`${club.name} padel court in Prague`}
        loading={loading}
        decoding="async"
        {...clubImageDimensions(club)}
      />
    </picture>
  );
}

function LogoImage() {
  return (
    <img
      src={assetPath("logo-64.webp")}
      srcSet={`${assetPath("logo-64.webp")} 64w, ${assetPath("logo-128.webp")} 128w`}
      sizes="48px"
      alt=""
      width="48"
      height="48"
      decoding="async"
    />
  );
}

function FailedClubAlert({ failedClubs, date, title }: { failedClubs: FailedClub[]; date: string; title?: string }) {
  const { t } = useTranslation();

  return (
    <Alert aria-label={t("availability.uncheckedClubs", { count: failedClubs.length })} icon={<AlertCircle size={18} />} title={title ?? t("availability.uncheckedClubs", { count: failedClubs.length })}>
      <p>{t("availability.suggestion")}</p>
      <div className="failedLinks">
        {failedClubs.map(({ club, reason, date: failedDate }) => (
          <a
            href={club.bookingUrl(failedDate ?? date)}
            key={`${club.slug}-${reason}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => captureBookingSystemOpened(club, "availability_error", failedDate ?? date)}
          >
            {club.name}
          </a>
        ))}
      </div>
    </Alert>
  );
}

function ClubList({
  results,
  isLoading,
  loadProgress,
  checkedClubSlugs,
  failedClubs,
  availabilityCheckClubs,
  actions,
  compact,
  expandedClubSlugs,
  onExpandedClubSlugsChange,
  onSelectClub,
  isSelectionMode,
  selectedSlotIds,
  onToggleSlot,
  userCoordinates
}: {
  results: Array<{ club: Club; availability?: AvailabilityResult; bookableSlots: BookableSlot[] }>;
  isLoading: boolean;
  loadProgress: { completed: number; total: number };
  checkedClubSlugs: Set<string>;
  failedClubs: FailedClub[];
  availabilityCheckClubs: Club[];
  actions: React.ReactNode;
  compact: boolean;
  expandedClubSlugs: Set<string>;
  onExpandedClubSlugsChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onSelectClub: (club: Club) => void;
  isSelectionMode: boolean;
  selectedSlotIds: Set<string>;
  onToggleSlot: (slotId: string) => void;
  userCoordinates: Coordinates | null;
}) {
  const { t } = useTranslation();
  const resultsToolbar = (
    <div className="clubResultsToolbar">
      <LoadProgressBadge
        availabilityCheckClubs={availabilityCheckClubs}
        checkedClubSlugs={checkedClubSlugs}
        failedClubs={failedClubs}
        isLoading={isLoading}
        loadProgress={loadProgress}
      />
      {actions}
    </div>
  );

  if (isLoading && results.length === 0) {
    return (
      <section
        aria-busy="true"
        aria-label={t("nav.clubs")}
        className={compact ? "clubCompactList" : "clubGrid"}
      >
        {resultsToolbar}
        {Array.from({ length: 6 }, (_, index) => (
          compact ? (
            <Card className="clubCompactRow clubCompactRowSkeleton" key={index}>
              <div className="compactSkeletonMain">
                <Skeleton className="lineSkeleton compactNameSkeleton" />
                <Skeleton className="lineSkeleton compactCountSkeleton" />
              </div>
              <div className="compactSkeletonMeta">
                <Skeleton className="pillSkeleton compactPillSkeleton" />
                <Skeleton className="pillSkeleton compactPillSkeleton" />
                <Skeleton className="pillSkeleton compactChevronSkeleton" />
              </div>
            </Card>
          ) : (
            <Card className="clubCard clubCardSkeleton" key={index}>
              <Skeleton className="imageSkeleton" />
              <div className="clubBody">
                <div className="cardSkeletonTitle">
                  <Skeleton className="lineSkeleton wide" />
                  <Skeleton className="lineSkeleton short" />
                </div>
                <div className="cardSkeletonBadges">
                  <Skeleton className="pillSkeleton widePill" />
                  <Skeleton className="pillSkeleton" />
                </div>
                <Skeleton className="lineSkeleton cardSkeletonMeta" />
              </div>
              <div className="cardSkeletonAddress">
                <Skeleton className="lineSkeleton" />
              </div>
            </Card>
          )
        ))}
      </section>
    );
  }

  if (compact) {
    return (
      <section className="clubCompactList" aria-label={t("club.matchingClubs", { count: results.length })}>
        {resultsToolbar}
        {results.length > 0 ? (
          results.map(({ club, availability, bookableSlots }) => {
            const isExpanded = expandedClubSlugs.has(club.slug);
            const toggleExpanded = () => {
              captureEvent("compact_club_expanded", {
                action: isExpanded ? "collapse" : "expand",
                club_slug: club.slug
              });
              onExpandedClubSlugsChange((currentSlugs) => {
                const nextSlugs = new Set(currentSlugs);
                if (nextSlugs.has(club.slug)) {
                  nextSlugs.delete(club.slug);
                } else {
                  nextSlugs.add(club.slug);
                }
                return nextSlugs;
              });
            };

            return (
              <Card className="clubCompactRow" interactive key={club.slug}>
                <div className="clubCompactSelect">
                  <div className="clubCompactMain">
                    <button
                      className="clubCompactName"
                      type="button"
                      onClick={() => onSelectClub(club)}
                    >
                      {club.name}
                    </button>
                    <DistanceBadge club={club} userCoordinates={userCoordinates} />
                    <span className="clubCompactCount">{t("club.slots", { count: bookableSlots.length })}</span>
                  </div>
                  <div className="clubCompactToggle">
                    <div className="clubCompactMeta">
                      <div className="clubCompactCommercialMeta">
                        <span className="trackedClubPrice">
                          {Number.isFinite(lowestPrice(club.priceInfo)) ? `${t("club.from")} ${formatCzkPerHour(lowestPrice(club.priceInfo))}` : t("club.priceUnknown")}
                        </span>
                        {club.acceptsMultisport ? <span className="multisportBadge">{t("club.multisport")}</span> : null}
                        <CourtTypeBadges courtTypes={club.courtTypes} hasSinglesCourt={club.hasSinglesCourt} />
                      </div>
                      <div className="clubCompactScheduleMeta">
                        <span className="clubMeta">
                          <Clock3 size={15} />
                          {availability?.dayRange.start}-{availability?.dayRange.end}
                        </span>
                        <FreshnessBadge availability={availability} />
                      </div>
                    </div>
                    <Button
                      aria-expanded={isExpanded}
                      aria-label={`${t(isExpanded ? "actions.hideDetails" : "actions.showDetails")} · ${club.name}`}
                      className="clubCompactExpand"
                      icon={<ChevronDown className="clubCompactChevron" size={18} />}
                      onClick={toggleExpanded}
                      size="sm"
                      variant="ghost"
                    >{t(isExpanded ? "actions.hideDetails" : "actions.showDetails")}</Button>
                  </div>
                </div>
                <div className="clubCompactSlots">
                  {(isExpanded ? bookableSlots : bookableSlots.slice(0, 3)).map((slot) => {
                    const slotDate = availability?.date ?? today;
                    const bookingUrl = slot.bookingUrl ?? club.bookingUrl(slotDate);
                    const courtNames = formatCourtNames(slot.bookingUrl || slot.price != null ? slot.courts.slice(0, 1) : slot.courts);
                    const slotId = shareSlotId(club, slotDate, slot);
                    const isSelected = selectedSlotIds.has(slotId);

                    return (
                      <div
                        aria-pressed={isSelectionMode ? isSelected : undefined}
                        className={`clubCompactSlot ${isSelectionMode ? "selectableSlot" : ""} ${isSelected ? "selectedSlot" : ""}`}
                        key={`${club.slug}-${slot.start}-${slot.end}-${slot.courts.join("-")}`}
                        onClick={isSelectionMode ? () => onToggleSlot(slotId) : undefined}
                        onKeyDown={isSelectionMode ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onToggleSlot(slotId);
                          }
                        } : undefined}
                        role={isSelectionMode ? "button" : undefined}
                        tabIndex={isSelectionMode ? 0 : undefined}
                      >
                        <div className="slotSummary">
                          <strong>
                            {slot.start}–{slot.end}
                          </strong>
                          <span>{courtNames.join(" + ")}{slot.price != null ? ` · ${formatCzk(slot.price)}` : ""}</span>
                        </div>
                        {isSelectionMode ? (
                          <span className="slotSelectionIndicator" aria-hidden="true">
                            {isSelected ? <Check size={16} strokeWidth={3} /> : null}
                          </span>
                        ) : <div className="slotActions">
                          {isExpanded ? <button
                            className="slotAction slotAction-share"
                            type="button"
                            onClick={() => shareSlot(club, slot, slotDate, bookingUrl, courtNames, {
                              title: t("share.title"),
                              subtitle: t("share.subtitle", { count: 1 }),
                              availabilityNote: t("share.availabilityNote")
                            })}
                          >
                            {t("actions.share")}
                            <Share2 size={13} />
                          </button> : null}
                          <a
                            className="slotAction slotAction-book"
                            aria-label={`${t("actions.bookAtClub")} · ${club.name} · ${slot.start}–${slot.end}`}
                            href={bookingUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => captureBookingSystemOpened(club, "matching_slot", slotDate, slot)}
                          >
                            {t("actions.bookAtClub")}
                            <ExternalLink size={13} />
                          </a>
                        </div>}
                      </div>
                    );
                  })}
                </div>
                {isExpanded && availability ? (
                  <details className="clubCompactTimeline">
                    <summary>{t("club.fullAvailability")}</summary>
                    <AvailabilityTimeline
                      availability={availability}
                      bookingUrl={club.bookingUrl(availability.date)}
                      compact
                      onFreeSlotClick={(court, slot) => captureBookingSystemOpened(club, "compact_availability_timeline", availability.date, {
                        ...slot,
                        courts: [court]
                      })}
                    />
                  </details>
                ) : null}
              </Card>
            );
          })
        ) : (
          <EmptyState title={t("club.noMatchingTitle")}>{t("club.noMatchingBody")}</EmptyState>
        )}
      </section>
    );
  }

  return (
    <section className="clubGrid" aria-label={t("club.matchingClubs", { count: results.length })}>
      {resultsToolbar}
      {results.length > 0 ? (
        results.map(({ club, availability, bookableSlots }, index) => (
          <Card className="clubCard" interactive key={club.slug}>
            <div
              className="clubSelect"
              onClick={() => onSelectClub(club)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectClub(club);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <ClubImage club={club} loading={index < 2 ? "eager" : "lazy"} />
              <div className="clubBody">
                <div className="clubTitleRow">
                  <div>
                    <h2>
                      <a
                        className="clubExternalTitle"
                        href={club.bookingUrl(availability?.date ?? today)}
                        onClick={(event) => {
                          event.stopPropagation();
                          captureBookingSystemOpened(club, "club_card", availability?.date ?? today);
                        }}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {club.name}
                        <ExternalLink size={15} />
                      </a>
                      <DistanceBadge club={club} userCoordinates={userCoordinates} />
                    </h2>
                    <p>{t("club.matchingSlots", { count: bookableSlots.length })}</p>
                  </div>
                </div>
                <div className="clubCardMetaRow">
                  <span className="trackedClubPrice">
                    {t("club.from")} <strong>{formatCzkPerHour(lowestPrice(club.priceInfo))}</strong>
                  </span>
                  {club.acceptsMultisport ? <span className="multisportBadge">{t("club.multisport")}</span> : null}
                </div>
                <span className="clubMeta">
                  <Clock3 size={15} />
                  {availability?.dayRange.start}-{availability?.dayRange.end}
                </span>
                <FreshnessBadge availability={availability} />
                <CourtTypeBadges courtTypes={club.courtTypes} hasSinglesCourt={club.hasSinglesCourt} />
              </div>
            </div>
            <a
              className="addressLink"
              href={googleMapsUrl(club.address)}
              target="_blank"
              rel="noreferrer"
              onClick={() => captureEvent("map_opened", { club_slug: club.slug, source: "matching_clubs" })}
            >
              <MapPin size={15} />
              <span>{club.address}</span>
            </a>
          </Card>
        ))
      ) : (
        <EmptyState title={t("club.noMatchingTitle")}>{t("club.noMatchingBody")}</EmptyState>
      )}
    </section>
  );
}

function DistanceBadge({ club, userCoordinates }: { club: Club; userCoordinates: Coordinates | null }) {
  const { i18n: translation, t } = useTranslation();
  if (!userCoordinates) {
    return <DistanceInfo message={t("location.enableDistanceHelp")} />;
  }

  const distance = distanceInKilometers(userCoordinates, club.coordinates);
  const locale = localeByLanguage[translation.language as LanguageCode] ?? "en";
  const formattedDistance = new Intl.NumberFormat(locale, {
    maximumFractionDigits: distance < 10 ? 1 : 0
  }).format(distance);

  return (
    <span className="distanceIndicator distanceBadge" title={t("club.distanceStraightLine")}>
      <Navigation size={13} />
      {t("club.distanceFromYou", { distance: formattedDistance })}
    </span>
  );
}

function DistanceInfo({ message }: { message: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  function showTooltip() {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const bounds = anchor.getBoundingClientRect();
    const halfTooltipWidth = Math.min(130, Math.max(90, window.innerWidth / 2 - 12));
    setPosition({
      left: Math.min(window.innerWidth - halfTooltipWidth, Math.max(halfTooltipWidth, bounds.left + bounds.width / 2)),
      top: bounds.bottom + 8
    });
    setIsOpen(true);
  }

  useEffect(() => {
    if (!isOpen) return;
    const closeTooltip = () => setIsOpen(false);
    window.addEventListener("resize", closeTooltip);
    window.addEventListener("scroll", closeTooltip, true);
    return () => {
      window.removeEventListener("resize", closeTooltip);
      window.removeEventListener("scroll", closeTooltip, true);
    };
  }, [isOpen]);

  return (
    <>
      <span
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={isOpen}
        aria-label={message}
        className="distanceIndicator distanceInfo"
        onBlur={() => setIsOpen(false)}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isOpen) setIsOpen(false);
          else showTooltip();
        }}
        onFocus={showTooltip}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (isOpen) setIsOpen(false);
            else showTooltip();
          }
        }}
        onMouseEnter={showTooltip}
        onMouseLeave={() => setIsOpen(false)}
        ref={anchorRef}
        role="button"
        tabIndex={0}
      >
        <Info size={14} />
      </span>
      {isOpen ? createPortal(
        <span
          className="distanceTooltip"
          id={tooltipId}
          role="tooltip"
          style={{ left: position.left, top: position.top }}
        >
          {message}
        </span>,
        document.body
      ) : null}
    </>
  );
}

function LoadProgressBadge({
  availabilityCheckClubs,
  checkedClubSlugs,
  failedClubs,
  isLoading,
  loadProgress
}: {
  availabilityCheckClubs: Club[];
  checkedClubSlugs: Set<string>;
  failedClubs: FailedClub[];
  isLoading: boolean;
  loadProgress: { completed: number; total: number };
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const failedClubSlugs = new Set(failedClubs.map(({ club }) => club.slug));
  const currentTime = new Date();
  const nextCheck = nextApproximateCheck(pragueDateInputValue(currentTime), currentTime);
  const countdown = approximateCountdown(nextCheck, currentTime);
  const nextCheckTooltip = t("availability.nextCheckTooltip", { duration: countdown });

  if (loadProgress.total === 0) {
    return null;
  }

  return (
    <span className="loadProgressPopover">
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={isLoading ? "loadProgressBadge loadProgressBadge-loading" : "loadProgressBadge"}
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        {isLoading ? <span className="loadProgressSpinner" aria-hidden="true" /> : null}
        {loadProgress.completed}/{loadProgress.total} <span className="loadProgressLabel">{t("availability.checkedCount")}</span>
      </button>
      {!isLoading ? (
        <span
          aria-label={`${t("availability.nextCheck", { duration: countdown })}. ${nextCheckTooltip}`}
          className="nextCheckBadge"
          data-tooltip={nextCheckTooltip}
          tabIndex={0}
        >
          {t("availability.nextCheck", { duration: countdown })}
        </span>
      ) : null}
      {isOpen ? (
        <div className="checkedClubsPopover" role="dialog" aria-label={t("availability.checkedClubsTitle")}>
          <strong>{t("availability.checkedClubsTitle")}</strong>
          {availabilityCheckClubs.length > 0 ? (
            <ul>
              {availabilityCheckClubs.map((club) => {
                const isFailed = failedClubSlugs.has(club.slug);
                const isFetched = checkedClubSlugs.has(club.slug);
                const className = isFailed || !isFetched ? "checkedClubItem checkedClubItem-problem" : "checkedClubItem";

                return (
                  <li className={className} key={club.slug}>
                    {club.name}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>{t("availability.noCheckedClubs")}</p>
          )}
        </div>
      ) : null}
    </span>
  );
}

function DateCalendarPicker({
  value,
  minDate,
  maxDate,
  language,
  label,
  onChange
}: {
  label?: string;
  value: string;
  minDate: string;
  maxDate: string;
  language: LanguageCode;
  onChange: (date: string) => void;
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => monthInputValue(value));
  const pickerRef = useRef<HTMLDivElement>(null);
  const calendarDays = useMemo(() => buildCalendarDays(visibleMonth), [visibleMonth]);
  const previousMonth = addMonthsToMonthInput(visibleMonth, -1);
  const nextMonth = addMonthsToMonthInput(visibleMonth, 1);
  const isPreviousMonthDisabled = monthEndDate(previousMonth) < minDate;
  const isNextMonthDisabled = `${nextMonth}-01` > maxDate;

  useEffect(() => {
    if (isOpen) return;
    setVisibleMonth(monthInputValue(value));
  }, [isOpen, value]);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    (pickerRef.current?.querySelector<HTMLButtonElement>(".datePickerDay-selected:not(:disabled)") ?? pickerRef.current?.querySelector<HTMLButtonElement>(".datePickerDay:not(:disabled)"))?.focus();
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  return (
    <div className="datePicker" ref={pickerRef} onBlur={event => {
      // Tapping a button can blur the focused day without moving focus to the tapped button.
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
    }} onKeyDown={event => {
      if (event.key === "Escape" && isOpen) {
        event.stopPropagation();
        setIsOpen(false);
        pickerRef.current?.querySelector<HTMLButtonElement>(".datePickerButton")?.focus();
      }
    }}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={label ? `${label}: ${formatSelectedDateLabel(value, pragueDateInputValue(new Date()), language)}` : undefined}
        className="uiControl datePickerButton"
        type="button"
        onClick={() => setIsOpen((currentValue) => !currentValue)}
      >
        <span>{formatSelectedDateLabel(value, pragueDateInputValue(new Date()), language)}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      {isOpen ? (
        <div className="datePickerPopover" role="dialog" aria-label={t("date.chooseDate")}>
          <div className="datePickerHeader">
            <button
              aria-label={t("date.previousMonth")}
              className="datePickerNavButton"
              disabled={isPreviousMonthDisabled}
              type="button"
              onClick={() => setVisibleMonth(previousMonth)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <strong>{formatMonthLabel(visibleMonth, language)}</strong>
            <button
              aria-label={t("date.nextMonth")}
              className="datePickerNavButton"
              disabled={isNextMonthDisabled}
              type="button"
              onClick={() => setVisibleMonth(nextMonth)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="datePickerWeekdays" aria-hidden="true">
            {(t("date.weekdays", { returnObjects: true }) as string[]).map((weekday) => (
              <span key={weekday}>{weekday}</span>
            ))}
          </div>
          <div className="datePickerGrid">
            {calendarDays.map((day, index) =>
              day ? (
                <button
                  aria-current={day === pragueDateInputValue(new Date()) ? "date" : undefined}
                  aria-pressed={day === value}
                  className={day === value ? "datePickerDay datePickerDay-selected" : "datePickerDay"}
                  disabled={day < minDate || day > maxDate}
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange(day);
                    setIsOpen(false);
                    pickerRef.current?.querySelector<HTMLButtonElement>(".datePickerButton")?.focus();
                  }}
                >
                  {Number(day.slice(-2))}
                </button>
              ) : (
                <span className="datePickerDaySpacer" key={`spacer-${index}`} aria-hidden="true" />
              )
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CourtTypeBadges({
  courtTypes,
  hasSinglesCourt
}: {
  courtTypes: CourtType[];
  hasSinglesCourt?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className="courtTypeBadges" aria-label={t("club.courtTypes")}>
      {courtTypes.map((courtType) => (
        <span className={`courtTypeBadge courtTypeBadge-${courtType}`} key={courtType}>
          {courtType === "indoor" ? t("club.indoor") : t("club.outdoor")}
        </span>
      ))}
      {hasSinglesCourt ? <span className="singlesCourtBadge">1vs1</span> : null}
    </div>
  );
}

function PhoneInfoRow({ phone }: { phone: string }) {
  const { t } = useTranslation();
  const href = phoneHref(phone);

  if (!href) {
    return (
      <span className="detailInfoRow">
        <Phone size={16} />
        <span>{phone === "Not published" ? t("club.notPublished") : phone}</span>
      </span>
    );
  }

  return (
    <a className="detailInfoRow" href={`tel:${href}`}>
      <Phone size={16} />
      <span>{phone}</span>
    </a>
  );
}

function ClubDetail({
  club,
  availability,
  slots,
  courtsNeeded,
  slotsLoading = false,
  availabilityUnavailable = false,
  unavailableReason,
  directBookingUrl,
  isSelectionMode,
  selectedSlotIds,
  onToggleSlot,
  userCoordinates
}: {
  club: Club;
  availability?: AvailabilityResult;
  slots: BookableSlot[];
  courtsNeeded: number;
  slotsLoading?: boolean;
  availabilityUnavailable?: boolean;
  unavailableReason?: string;
  directBookingUrl?: string;
  isSelectionMode: boolean;
  selectedSlotIds: Set<string>;
  onToggleSlot: (slotId: string) => void;
  userCoordinates: Coordinates | null;
}) {
  const { t } = useTranslation();

  return (
    <>
      <Card className="clubDetail">
        <ClubImage club={club} loading="eager" />
        <div className="clubDetailBody">
          <div>
            <h1>{i18n.language === "cz" ? `${club.name} – padelové kurty, ceník a rezervace` : club.name}</h1>
            <div className="detailLocationRow">
              <a
                className="detailAddress"
                href={googleMapsUrl(club.address)}
                target="_blank"
                rel="noreferrer"
                onClick={() => captureEvent("map_opened", { club_slug: club.slug, source: "club_detail" })}
              >
                <MapPin size={16} />
                {club.address}
              </a>
              <DistanceBadge club={club} userCoordinates={userCoordinates} />
            </div>
            <div className="detailInfoList">
              <span className="detailInfoRow">
                <CloudSun size={16} />
                <span>{formatCourtTypeSummary(club)}</span>
              </span>
              {club.hasSinglesCourt ? (
                <span className="detailInfoRow">
                  <UsersRound size={16} />
                  <span className="singlesCourtBadge">1vs1</span>
                </span>
              ) : null}
              {club.acceptsMultisport ? (
                <span className="detailInfoRow">
                  <WalletCards size={16} />
                  <span className="multisportBadge">{t("club.multisport")}</span>
                </span>
              ) : null}
              <PhoneInfoRow phone={club.phone} />
              {club.secondaryPhone ? (
                <PhoneInfoRow phone={club.secondaryPhone} />
              ) : null}
              {directBookingUrl ? (
                <a
                  className="detailInfoRow detailBookingLink"
                  href={directBookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => captureBookingSystemOpened(club, "club_detail", availability?.date ?? today)}
                >
                  <ExternalLink size={16} />
                  <span>{t("actions.openBookingSystem")}</span>
                </a>
              ) : null}
              <FreshnessBadge availability={availability} />
              <span className="detailInfoRow priceInfoRow">
                <WalletCards size={16} />
                <span>{renderPriceInfo(localizedClubPrice(club, i18n.language as LanguageCode))}</span>
              </span>
            </div>
          </div>
        </div>
      </Card>

      <Card className="slotPanel">
        <div className="panelHeader">
          <div>
            <Badge tone="green">{t("club.slots", { count: slots.length })}</Badge>
            <h2>{t("club.availableTimes")}</h2>
          </div>
          <ExternalLink size={18} />
        </div>
        {availability ? (
          <AvailabilityTimeline
            availability={availability}
            bookingUrl={club.bookingUrl(availability.date)}
            onFreeSlotClick={(court, slot) => captureBookingSystemOpened(club, "club_detail_availability_timeline", availability.date, {
              ...slot,
              courts: [court]
            })}
          />
        ) : null}
        {slotsLoading ? (
          <SlotListSkeleton />
        ) : slots.length > 0 ? (
          <div className="slotList">
            {slots.map((slot) => {
              const slotDate = availability?.date ?? today;
              const bookingUrl = slot.bookingUrl ?? club.bookingUrl(slotDate);
              const courtNames = formatCourtNames(slot.courts.slice(0, courtsNeeded));
              const slotId = shareSlotId(club, slotDate, slot);
              const isSelected = selectedSlotIds.has(slotId);

              return (
                <div
                  aria-pressed={isSelectionMode ? isSelected : undefined}
                  className={`slot ${isSelectionMode ? "selectableSlot" : ""} ${isSelected ? "selectedSlot" : ""}`}
                  key={`${slot.start}-${slot.end}-${slot.courts.join("-")}`}
                  onClick={isSelectionMode ? () => onToggleSlot(slotId) : undefined}
                  onKeyDown={isSelectionMode ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onToggleSlot(slotId);
                    }
                  } : undefined}
                  role={isSelectionMode ? "button" : undefined}
                  tabIndex={isSelectionMode ? 0 : undefined}
                >
                  <div className="slotSummary">
                    <strong>
                      {slot.start} - {slot.end}
                    </strong>
                    <span>{courtNames.join(" + ")}</span>
                  </div>
                  {isSelectionMode ? (
                    <span className="slotSelectionIndicator" aria-hidden="true">
                      {isSelected ? <Check size={16} strokeWidth={3} /> : null}
                    </span>
                  ) : <div className="slotActions">
                    <button
                      className="slotAction slotAction-share"
                      type="button"
                      onClick={() => shareSlot(club, slot, slotDate, bookingUrl, courtNames, {
                        title: t("share.title"),
                        subtitle: t("share.subtitle", { count: 1 }),
                        availabilityNote: t("share.availabilityNote")
                      })}
                    >
                      {t("actions.share")}
                      <Share2 size={13} />
                    </button>
                    <a
                      className="slotAction slotAction-book"
                      href={bookingUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={t("actions.openBookingSystem")}
                      onClick={() => captureBookingSystemOpened(club, "club_detail_slot", slotDate, slot)}
                    >
                      {t("actions.book")}
                      <ExternalLink size={13} />
                    </a>
                  </div>}
                </div>
              );
            })}
          </div>
        ) : availabilityUnavailable ? (
          <div className="availabilityWarning" role="status">
            <TriangleAlert size={22} />
            <div>
              <strong>{t("availability.notLoaded")}</strong>
              <p>
                {unavailableReason ?? t("availability.unavailableReason")} {t("availability.unavailableSuffix")}
              </p>
              {directBookingUrl ? (
                <a
                  href={directBookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => captureBookingSystemOpened(club, "availability_unavailable", availability?.date ?? today)}
                >
                  {t("actions.openBookingSystem")}
                  <ExternalLink size={14} />
                </a>
              ) : null}
            </div>
          </div>
        ) : (
          <EmptyState title={t("club.noSlotsTitle")}>{t("club.noSlotsBody")}</EmptyState>
        )}
      </Card>
      {i18n.language === "cz" ? <ClubEditorial slug={club.slug} /> : <ClubBookingNotes slug={club.slug} language={i18n.language as LanguageCode} />}
    </>
  );
}

function SlotListSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="slotList" aria-label={t("club.availableTimes")}>
      {Array.from({ length: 6 }, (_, index) => (
        <div className="slot slotSkeleton" key={index}>
          <div>
            <Skeleton className="lineSkeleton short" />
            <Skeleton className="lineSkeleton" />
          </div>
          <Skeleton className="pillSkeleton" />
        </div>
      ))}
    </div>
  );
}

function ClubDetailSkeleton() {
  const { t } = useTranslation();

  return (
    <>
      <Card className="clubDetail detailSkeleton" aria-label={t("availability.notLoaded")}>
        <Skeleton className="detailImageSkeleton" />
        <div className="clubDetailBody">
          <div className="detailSkeletonStack">
            <Skeleton className="pillSkeleton" />
            <Skeleton className="lineSkeleton titleSkeleton" />
            <Skeleton className="lineSkeleton wide" />
          </div>
          <div className="detailStats">
            <Skeleton className="pillSkeleton" />
            <Skeleton className="pillSkeleton widePill" />
          </div>
        </div>
      </Card>

      <Card className="slotPanel">
        <div className="panelHeader">
          <div className="detailSkeletonStack">
            <Skeleton className="pillSkeleton" />
            <Skeleton className="lineSkeleton short" />
          </div>
        </div>
        <SlotListSkeleton />
      </Card>
    </>
  );
}

function FreshnessBadge({ availability }: { availability?: AvailabilityResult }) {
  const { t } = useTranslation();

  if (!availability) {
    return null;
  }

  const checkedAt = availability.cache?.cachedAt ?? availability.fetchedAt;

  return (
    <span className="freshnessBadge">
      {t("availability.checked")} {formatCheckedTime(checkedAt)}
    </span>
  );
}

function captureBookingSystemOpened(club: Club, source: string, date: string, slot?: BookableSlot) {
  captureEvent("booking_system_opened", {
    club_slug: club.slug,
    date,
    source,
    page_path: window.location.pathname,
    page_type: window.location.pathname.includes("/clubs/") ? "club" : "search",
    ...(slot ? { court_count: slot.courts.length, slot_end: slot.end, slot_start: slot.start } : {})
  });
}

function shareSlotId(club: Club, date: string, slot: BookableSlot): string {
  return [club.slug, date, slot.start, slot.end, ...slot.courts].join("|");
}

function toShareableSlot(club: Club, date: string, slot: BookableSlot, language: LanguageCode, courtsNeeded?: number): ShareableSlot {
  return {
    id: shareSlotId(club, date, slot),
    clubName: club.name,
    date: formatShareDate(date, language),
    start: slot.start,
    end: slot.end,
    courtNames: formatCourtNames(courtsNeeded ? slot.courts.slice(0, courtsNeeded) : slot.courts),
    bookingUrl: slot.bookingUrl ?? club.bookingUrl(date),
    priceLabel: `${i18n.t("club.from")} ${formatCzkPerHour(lowestPrice(club.priceInfo))}`,
    multisportLabel: club.acceptsMultisport ? i18n.t("club.multisport") : undefined,
    courtTypeLabels: club.courtTypes.map((courtType) => i18n.t(`club.${courtType}`))
  };
}

async function shareSlot(
  club: Club,
  slot: BookableSlot,
  date: string,
  bookingUrl: string,
  courtNames: string[],
  copy: { title: string; subtitle: string; availabilityNote: string }
) {
  captureEvent("slot_shared", {
    club_slug: club.slug,
    court_count: courtNames.length,
    date,
    slot_end: slot.end,
    slot_start: slot.start
  });
  await shareSlotsAsImage([{
    id: shareSlotId(club, date, slot),
    clubName: club.name,
    date: formatShareDate(date, i18n.language as LanguageCode),
    start: slot.start,
    end: slot.end,
    courtNames,
    bookingUrl,
    priceLabel: `${i18n.t("club.from")} ${formatCzkPerHour(lowestPrice(club.priceInfo))}`,
    multisportLabel: club.acceptsMultisport ? i18n.t("club.multisport") : undefined,
    courtTypeLabels: club.courtTypes.map((courtType) => i18n.t(`club.${courtType}`))
  }], copy).catch(() => undefined);
}

function formatShareDate(date: string, language: LanguageCode): string {
  const locale = localeByLanguage[language] ?? "en";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    weekday: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${date}T12:00:00Z`));
}

function googleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

function geolocationErrorCode(error: unknown): number | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  return typeof error.code === "number" ? error.code : null;
}

function phoneHref(phone: string): string {
  const value = phone.replace(/[^\d+]/g, "");
  return /\d/.test(value) ? value : "";
}

function clubImageDimensions(club: Club): { height?: number; width?: number } {
  return CLUB_IMAGE_DIMENSIONS[club.slug] ?? {};
}

function optimizedClubImageSrcSet(club: Club): string {
  return [
    `${assetPath(`clubs/optimized/${club.slug}-640.webp`)} 640w`,
    `${assetPath(`clubs/optimized/${club.slug}-1200.webp`)} 1200w`
  ].join(", ");
}

function clubMatchesCourtType(club: Club, courtTypeFilter: CourtTypeFilter): boolean {
  return courtTypeFilter === "all" || club.courtTypes.includes(courtTypeFilter);
}

function clubCanMatchSearchWindow(club: Club, date: string, durationMinutes: number, timeWindow: TimeRange, now: Date): boolean {
  const openingRange = openingRangeForDate(club, date);
  if (!openingRange) return club.openingHours ? false : true;

  const earliestStart = Math.max(
    toMinutes(openingRange.start),
    toMinutes(timeWindow.start),
    toMinutes(defaultStartTimeForDate(date, now))
  );
  const latestEnd = Math.min(toMinutes(openingRange.end), toMinutes(timeWindow.end));

  return earliestStart + durationMinutes <= latestEnd;
}

function openingRangeForDate(club: Club, date: string): TimeRange | undefined {
  return club.openingHours?.[weekdayForDate(date)];
}

function effectiveTimeWindowForDate(
  date: string,
  customStartTime: string | null,
  customEndTime: string | null,
  now: Date
): TimeRange {
  const minimumStartTime = defaultStartTimeForDate(date, now);
  return {
    start: latestTime(customStartTime ?? minimumStartTime, minimumStartTime),
    end: customEndTime ?? TIME_PICKER_RANGE.end
  };
}

function formatCourtTypeSummary(club: Club): string {
  const indoorCount = club.courtTypes.includes("indoor") ? club.courtTypeLabel.match(/(\d+) indoor/)?.[1] : undefined;
  const outdoorCount = club.courtTypes.includes("outdoor") ? club.courtTypeLabel.match(/(\d+) outdoor/)?.[1] : undefined;
  const parts = [
    indoorCount ? `${indoorCount} ${i18n.t("club.indoor").toLocaleLowerCase()} ${i18n.t("club.court", { count: Number(indoorCount) })}` : null,
    outdoorCount ? `${outdoorCount} ${i18n.t("club.outdoor").toLocaleLowerCase()} ${i18n.t("club.court", { count: Number(outdoorCount) })}` : null,
    club.hasSinglesCourt ? i18n.t("club.singleCourtSummary") : null
  ].filter(Boolean);

  return parts.join(" + ");
}

function formatCourtNames(courts: string[]): string[] {
  return courts.map((court) => localizeCourtName(court, i18n.t("club.providerCourtPrefix")));
}

function renderPriceInfo(priceInfo: string) {
  const pricePattern = /(\d+(?:[-–]\d+)?\s*(?:Kč|CZK))/g;
  const exactPricePattern = /^\d+(?:[-–]\d+)?\s*(?:Kč|CZK)$/;
  return priceInfo.split(pricePattern).map((part, index) =>
    exactPricePattern.test(part) ? (
      <strong className="priceValue" key={`${part}-${index}`}>
        {part}
      </strong>
    ) : (
      <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>
    )
  );
}

function buildTrackedClubs(clubs: Club[]): TrackedClub[] {
  return clubs.map((club) => ({
    club,
    priceFrom: lowestPrice(club.priceInfo)
  }));
}

function storedSortPreference(storageKey: string): FindCourtSort {
  const storedValue = localStorage.getItem(storageKey);
  return FIND_COURT_SORT_VALUES.includes(storedValue as FindCourtSort)
    ? storedValue as FindCourtSort
    : "name";
}

function sortTrackedClubs(clubs: TrackedClub[], sort: FindCourtSort): TrackedClub[] {
  return [...clubs].sort((firstClub, secondClub) => {
    const nameComparison = firstClub.club.name.localeCompare(secondClub.club.name);

    if (sort === "priceAsc" || sort === "priceDesc") {
      const priceComparison = firstClub.priceFrom - secondClub.priceFrom;
      return (sort === "priceAsc" ? priceComparison : -priceComparison) || nameComparison;
    }

    if (sort === "multisport") {
      return Boolean(secondClub.club.acceptsMultisport) === Boolean(firstClub.club.acceptsMultisport)
        ? nameComparison
        : Number(Boolean(secondClub.club.acceptsMultisport)) - Number(Boolean(firstClub.club.acceptsMultisport));
    }

    if (sort === "indoor" || sort === "outdoor") {
      const firstHasType = firstClub.club.courtTypes.includes(sort);
      const secondHasType = secondClub.club.courtTypes.includes(sort);
      return firstHasType === secondHasType ? nameComparison : Number(secondHasType) - Number(firstHasType);
    }

    return nameComparison;
  });
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase();
}

function sortClubResults<T extends { club: Club }>(results: T[], sort: FindCourtSort, coordinates: Coordinates | null): T[] {
  return [...results].sort((firstResult, secondResult) => {
    const firstClub = firstResult.club;
    const secondClub = secondResult.club;
    const nameComparison = firstClub.name.localeCompare(secondClub.name);

    if (coordinates) {
      return distanceInKilometers(coordinates, firstClub.coordinates) -
        distanceInKilometers(coordinates, secondClub.coordinates) || nameComparison;
    }

    if (sort === "priceAsc" || sort === "priceDesc") {
      const priceComparison = lowestPrice(firstClub.priceInfo) - lowestPrice(secondClub.priceInfo);
      return (sort === "priceAsc" ? priceComparison : -priceComparison) || nameComparison;
    }

    if (sort === "multisport") {
      return Boolean(secondClub.acceptsMultisport) === Boolean(firstClub.acceptsMultisport)
        ? nameComparison
        : Number(Boolean(secondClub.acceptsMultisport)) - Number(Boolean(firstClub.acceptsMultisport));
    }

    if (sort === "indoor" || sort === "outdoor") {
      const firstHasType = firstClub.courtTypes.includes(sort);
      const secondHasType = secondClub.courtTypes.includes(sort);
      return firstHasType === secondHasType ? nameComparison : Number(secondHasType) - Number(firstHasType);
    }

    return nameComparison;
  });
}

function formatCzk(price: number): string {
  return Number.isFinite(price) ? `${price} Kč` : i18n.t("club.priceUnknown");
}

function formatCzkPerHour(price: number): string {
  return Number.isFinite(price) ? `${price} Kč/h` : i18n.t("club.priceUnknown");
}

function skySportCityTimelineUrl(date: string): string {
  const params = new URLSearchParams({
    "tc[0].s": "true",
    "_tc[0].s": "on",
    "_tc[1].s": "on",
    "_tc[2].s": "on",
    "_tc[3].s": "on",
    "_tc[4].s": "on",
    criteriaTimestamp: String(pragueLocalMidnightTimestamp(date))
  });

  return `https://rezervace.skysportcity.cz/timeline/day?${params.toString()}#timelineCalendar`;
}

function playtomicClubUrl(clubSlug: string, date: string): string {
  const params = new URLSearchParams({
    date,
    sport: "PADEL"
  });

  return `https://playtomic.com/clubs/${clubSlug}?${params.toString()}`;
}

function bookaballUrl(date: string): string {
  const params = new URLSearchParams({
    startDate: date
  });

  return `https://padeldzus.bookaball.com/cs/bookings/create?${params.toString()}`;
}

function padelosCompanyUrl(): string {
  return "https://player.padelos.co/company/217?clubIds=216927&locale=cs";
}

function reenioBookingUrl(date: string): string {
  return `https://areal-cisarska-louka.reenio.cz/cs/service/hriste-padel-48086/${date};viewMode=7-days`;
}

function rogerOnlineUrl(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const params = new URLSearchParams({
    rok: String(year),
    mesic: String(month),
    den: String(day),
    klub: "197",
    set: "3"
  });

  return `https://www.rogeronline.cz/v2/?${params.toString()}`;
}

function buildSeoMeta({
  date,
  language,
  page,
  selectedArticle,
  selectedEditorial,
  selectedClub
}: {
  date: string;
  language: LanguageCode;
  page: Page;
  selectedArticle: NewsArticle | null;
  selectedEditorial: Editorial | null;
  selectedClub: Club | null;
}): SeoMeta {
  const locale = localeByLanguage[language];
  const canonicalUrl = selectedEditorial ? absoluteSiteUrl(selectedEditorial.path) : canonicalUrlFor(page, selectedClub, language, selectedArticle);
  const alternateUrls = selectedEditorial?.czechOnly ? { cz: canonicalUrl } : Object.fromEntries(
    LANGUAGE_OPTIONS.map(({ code }) => [code, selectedEditorial ? absoluteSiteUrl(editorialPath(selectedEditorial.basePath, code)) : canonicalUrlFor(page, selectedClub, code, selectedArticle)])
  ) as Record<LanguageCode, string>;
  const imageUrl = selectedEditorial ? (editorialImage(selectedEditorial).src.endsWith(".svg") ? SOCIAL_IMAGE_URL : absoluteSiteUrl(editorialImage(selectedEditorial).src)) : selectedClub
    ? absoluteSiteUrl(selectedClub.imageUrl)
    : selectedArticle
      ? absoluteSiteUrl(selectedArticle.imageUrl)
      : SOCIAL_IMAGE_URL;
  const title = selectedEditorial ? `${selectedEditorial.title} | HLEDEJKURTY` : seoTitle(page, selectedClub, language, selectedArticle);
  const description = selectedEditorial ? selectedEditorial.description : seoDescription(page, selectedClub, language, selectedArticle);

  return {
    alternateUrls,
    canonicalUrl,
    description,
    imageUrl,
    jsonLd: buildStructuredData({ canonicalUrl, date, description, imageUrl, language, page, selectedArticle, selectedClub, selectedEditorial, title }),
    locale,
    openGraphType: selectedArticle || selectedEditorial?.kind === "article" ? "article" : "website",
    title
  };
}

function applySeoMeta(meta: SeoMeta) {
  document.title = meta.title;
  document.documentElement.lang = meta.locale;
  setCanonicalUrl(meta.canonicalUrl);
  setAlternateUrls(meta.alternateUrls);
  setMetaTag("name", "description", meta.description);
  setMetaTag("name", "robots", isIndexablePath(window.location.pathname) ? "index,follow" : "noindex,follow");
  setMetaTag("property", "og:site_name", "HLEDEJKURTY");
  setMetaTag("property", "og:type", meta.openGraphType);
  setMetaTag("property", "og:title", meta.title);
  setMetaTag("property", "og:description", meta.description);
  setMetaTag("property", "og:url", meta.canonicalUrl);
  setMetaTag("property", "og:image", meta.imageUrl);
  setMetaTag("property", "og:image:alt", meta.title);
  setMetaTag("name", "twitter:image:alt", meta.title);
  setMetaTag("property", "og:locale", openGraphLocale(meta.locale));
  setMetaTag("name", "twitter:card", "summary_large_image");
  setMetaTag("name", "twitter:title", meta.title);
  setMetaTag("name", "twitter:description", meta.description);
  setMetaTag("name", "twitter:image", meta.imageUrl);
  setStructuredData(meta.jsonLd);
}

function seoTitle(page: Page, selectedClub: Club | null, language: LanguageCode, selectedArticle: NewsArticle | null): string {
  if (selectedClub) {
    if (language === "cz") return `${selectedClub.name} – ${selectedClub.locality}: ceník a rezervace | HLEDEJKURTY`;
    if (language === "ua") return `${selectedClub.name} – ${selectedClub.locality}: падел | HLEDEJKURTY`;
    return `${selectedClub.name} – ${selectedClub.locality}: padel | HLEDEJKURTY`;
  }

  if (page === "allClubs") {
    if (language === "cz") return "Padelové kluby v Praze | HLEDEJKURTY";
    if (language === "ua") return "Падел-клуби у Празі | HLEDEJKURTY";
    return "Padel clubs in Prague | HLEDEJKURTY";
  }

  if (page === "news") {
    if (selectedArticle) return `${localizedNewsArticle(selectedArticle, language).title} | HLEDEJKURTY`;
    if (language === "cz") return "Články o padelu: tipy a kluby v Praze | HLEDEJKURTY";
    if (language === "ua") return "Статті про падел: поради та клуби Праги | HLEDEJKURTY";
    return "Padel blog: guides and clubs in Prague | HLEDEJKURTY";
  }

  if (page === "about") {
    if (language === "cz") return "O vyhledávači padelových kurtů | HLEDEJKURTY";
    if (language === "ua") return "Про пошук падел-кортів | HLEDEJKURTY";
    return "About the Prague padel court finder | HLEDEJKURTY";
  }

  if (page === "privacy") return `${i18n.t("legal.privacyTitle", { lng: language })} | HLEDEJKURTY`;
  if (page === "terms") return `${i18n.t("legal.termsTitle", { lng: language })} | HLEDEJKURTY`;
  if (page === "cookies") return `${i18n.t("legal.cookiesTitle", { lng: language })} | HLEDEJKURTY`;

  if (language === "cz") return "Volné padelové kurty Praha na jednom místě | HLEDEJKURTY";
  if (language === "ua") return "Вільні падел-корти Праги в одному місці | HLEDEJKURTY";
  return "Available padel courts in Prague | HLEDEJKURTY";
}

function seoDescription(page: Page, selectedClub: Club | null, language: LanguageCode, selectedArticle: NewsArticle | null): string {
  if (selectedClub) return clubSearchDescription(selectedClub, language);

  if (page === "allClubs") {
    if (language === "cz") {
      return "Seznam padelových klubů v Praze s adresami, cenami, typy kurtů, podporou Multisport a odkazy na oficiální rezervace.";
    }
    if (language === "ua") {
      return "Список падел-клубів у Празі з адресами, цінами, типами кортів, Multisport і посиланнями на офіційне бронювання.";
    }
    return "Browse Prague padel clubs with addresses, prices, court types, Multisport support, and official booking links.";
  }

  if (page === "news") {
    if (selectedArticle) return localizedNewsArticle(selectedArticle, language).excerpt;
    if (language === "cz") return "Průvodci po padelových klubech, výběry nejlepších kurtů, tipy pro hráče, Multisport a novinky z padelové komunity v Praze.";
    if (language === "ua") return "Гайди по падел-клубах, добірки найкращих кортів, поради гравцям, Multisport та історії падел-спільноти Праги.";
    return "Padel club guides, indoor-court roundups, player tips, Multisport comparisons, and stories from Prague's padel community.";
  }

  if (page === "about") return i18n.t("about.body", { lng: language });
  if (page === "privacy") return i18n.t("legal.privacyIntro", { lng: language });
  if (page === "terms") return i18n.t("legal.termsIntro", { lng: language });
  if (page === "cookies") return i18n.t("legal.cookiesIntro", { lng: language });

  if (language === "cz") {
    return "Najděte volné padelové kurty v Praze na jednom místě. Porovnejte dostupnost, ceny, typ kurtu a Multisport a rezervujte přímo u klubu.";
  }
  if (language === "ua") {
    return "Знайдіть вільні падел-корти Праги в одному місці. Порівнюйте доступність, ціни, типи кортів і Multisport та бронюйте у клубі.";
  }
  return DEFAULT_META_DESCRIPTION;
}

function buildStructuredData({
  canonicalUrl,
  date,
  description,
  imageUrl,
  language,
  page,
  selectedArticle,
  selectedEditorial,
  selectedClub,
  title
}: {
  canonicalUrl: string;
  date: string;
  description: string;
  imageUrl: string;
  language: LanguageCode;
  page: Page;
  selectedArticle: NewsArticle | null;
  selectedEditorial: Editorial | null;
  selectedClub: Club | null;
  title: string;
}): Record<string, unknown> {
  const graph: Record<string, unknown>[] = [
    {
      "@id": `${SITE_ORIGIN}/#website`,
      "@type": "WebSite",
      description: DEFAULT_META_DESCRIPTION,
      inLanguage: localeByLanguage[language],
      name: "HLEDEJKURTY",
      url: SITE_ORIGIN
    },
    {
      "@id": `${SITE_ORIGIN}/#webapp`,
      "@type": "WebApplication",
      applicationCategory: "SportsApplication",
      description: DEFAULT_META_DESCRIPTION,
      image: SOCIAL_IMAGE_URL,
      inLanguage: ["en", "cs", "uk"],
      name: "HLEDEJKURTY",
      operatingSystem: "Web",
      url: SITE_ORIGIN
    },
    {
      "@id": `${canonicalUrl}#webpage`,
      "@type": "WebPage",
      description,
      image: imageUrl,
      inLanguage: localeByLanguage[language],
      isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
      name: title,
      url: canonicalUrl
    }
  ];

  graph.push({ "@type": "Organization", "@id": `${SITE_ORIGIN}/#organization`, name: "HLEDEJKURTY", alternateName: "HLEDEJKURTY – padel Praha", url: SITE_ORIGIN, logo: `${SITE_ORIGIN}/logo-256.webp` });

  if (selectedClub) {
    graph.push(buildClubStructuredData(selectedClub, date, canonicalUrl));
    graph.push(buildBreadcrumbStructuredData([
      { name: "HLEDEJKURTY", url: canonicalUrlFor("clubs", null, language) },
      { name: i18n.t("nav.allClubs", { lng: language }), url: canonicalUrlFor("allClubs", null, language) },
      { name: selectedClub.name, url: canonicalUrl }
    ]));
  } else if (selectedArticle) {
    const article = localizedNewsArticle(selectedArticle, language);
    graph[2] = {
      ...graph[2],
      "@type": "BlogPosting",
      author: { "@type": "Organization", name: "Redakce HLEDEJKURTY", url: `${SITE_ORIGIN}/about/` },
      dateModified: selectedArticle.modifiedAt,
      datePublished: selectedArticle.publishedAt,
      headline: article.title,
      mainEntityOfPage: canonicalUrl,
      publisher: {
        "@type": "Organization",
        logo: { "@type": "ImageObject", url: SOCIAL_IMAGE_URL },
        name: "HLEDEJKURTY"
      }
    };
    graph.push(buildBreadcrumbStructuredData([
      { name: "HLEDEJKURTY", url: canonicalUrlFor("clubs", null, language) },
      { name: i18n.t("nav.news", { lng: language }), url: new URL(newsPath(language), SITE_ORIGIN).toString() },
      { name: article.title, url: canonicalUrl }
    ]));
  } else if (selectedEditorial) {
    if (selectedEditorial.kind === "article") {
      Object.assign(graph[2], {
        "@type": "BlogPosting", headline: selectedEditorial.title,
        datePublished: selectedEditorial.publishedAt ?? EDITORIAL_DATE, dateModified: selectedEditorial.publishedAt ?? EDITORIAL_MODIFIED_DATE,
        author: { "@type": "Organization", name: "Redakce HLEDEJKURTY", url: `${SITE_ORIGIN}/about/` },
        publisher: { "@id": `${SITE_ORIGIN}/#organization` }, mainEntityOfPage: canonicalUrl
      });
    }
    if (selectedEditorial.kind !== "article") graph.push({ "@type": "ItemList", itemListElement: editorialClubs(selectedEditorial).map((club, index) => ({ "@type": "ListItem", position: index + 1, name: club.name, url: absoluteSiteUrl(clubHref(club.slug, language)) })) });
    graph.push(buildBreadcrumbStructuredData([
      { name: "HLEDEJKURTY", url: canonicalUrlFor("clubs", null, language) },
      ...(selectedEditorial.kind === "article" ? [{ name: i18n.t("nav.news", { lng: language }), url: absoluteSiteUrl(newsPath(language)) }] : []),
      { name: selectedEditorial.title, url: canonicalUrl }
    ]));
  } else if (page === "about") {
    graph.push(buildBreadcrumbStructuredData([{ name: "HLEDEJKURTY", url: canonicalUrlFor("clubs", null, language) }, { name: title.replace(" | HLEDEJKURTY", ""), url: canonicalUrl }]));
  } else if (page === "allClubs" || page === "clubs") {
    graph.push(buildClubItemListStructuredData(CLUBS, language));
  } else {
    graph.push(buildBreadcrumbStructuredData([{ name: "HLEDEJKURTY", url: canonicalUrlFor("clubs", null, language) }, { name: title.replace(" | HLEDEJKURTY", ""), url: canonicalUrl }]));
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph
  };
}

function buildClubItemListStructuredData(clubs: Club[], language: LanguageCode): Record<string, unknown> {
  return {
    "@id": `${canonicalUrlFor("allClubs", null, language)}#itemlist`,
    "@type": "ItemList",
    itemListElement: clubs.map((club, index) => ({
      "@type": "ListItem",
      item: {
        "@id": `${canonicalUrlFor("clubs", club, language)}#club`,
        name: club.name,
        url: canonicalUrlFor("clubs", club, language)
      },
      position: index + 1
    })),
    name: "Padel clubs in Prague"
  };
}

function buildClubStructuredData(club: Club, date: string, canonicalUrl: string): Record<string, unknown> {
  const telephone = phoneHref(club.phone);
  return {
    "@id": `${canonicalUrl}#club`,
    "@type": "SportsActivityLocation",
    address: {
      "@type": "PostalAddress",
      addressCountry: "CZ",
      streetAddress: club.address
    },
    amenityFeature: club.courtTypes.map((courtType) => ({
      "@type": "LocationFeatureSpecification",
      name: courtType === "indoor" ? "Indoor padel courts" : "Outdoor padel courts",
      value: true
    })),
    image: absoluteSiteUrl(club.imageUrl),
    name: club.name,
    priceRange: Number.isFinite(lowestPrice(club.priceInfo)) ? formatCzkPerHour(lowestPrice(club.priceInfo)) : undefined,
    sport: "Padel",
    telephone: telephone || undefined,
    url: canonicalUrl,
    potentialAction: {
      "@type": "ReserveAction",
      target: club.bookingUrl(date)
    }
  };
}

function buildBreadcrumbStructuredData(items: Array<{ name: string; url: string }>): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      item: item.url,
      name: item.name,
      position: index + 1
    }))
  };
}

function canonicalUrlFor(page: Page, club: Club | null, language: LanguageCode, article: NewsArticle | null = null): string {
  return new URL(pathForRoute(page, club?.slug ?? null, language, article?.slug ?? null), SITE_ORIGIN).toString();
}

function absoluteSiteUrl(path: string): string {
  return new URL(path, SITE_ORIGIN).toString();
}

function setCanonicalUrl(url: string) {
  let element = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!element) {
    element = document.createElement("link");
    element.rel = "canonical";
    document.head.append(element);
  }
  element.href = url;
}

function setAlternateUrls(urls: Partial<Record<LanguageCode, string>>) {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((element) => element.remove());
  const values: Array<[string, string | undefined]> = [
    ["cs", urls.cz],
    ["en", urls.en],
    ["uk", urls.ua],
    ["x-default", urls.cz]
  ];
  for (const [hreflang, href] of values) {
    if (!href) continue;
    const element = document.createElement("link");
    element.rel = "alternate";
    element.hreflang = hreflang;
    element.href = href;
    document.head.append(element);
  }
}

function setMetaTag(attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

function setStructuredData(data: Record<string, unknown>) {
  let element = document.getElementById("seo-structured-data") as HTMLScriptElement | null;
  if (!element) {
    element = document.createElement("script");
    element.id = "seo-structured-data";
    element.type = "application/ld+json";
    document.head.append(element);
  }
  element.textContent = JSON.stringify(data);
}

function openGraphLocale(locale: string): string {
  if (locale === "cs") return "cs_CZ";
  if (locale === "uk") return "uk_UA";
  return "en_US";
}

function clubsHref(language: LanguageCode = languageFromPathname(window.location.pathname)): string {
  return pathForRoute("clubs", null, language);
}

function clubHref(clubSlug: string, language: LanguageCode = languageFromPathname(window.location.pathname)): string {
  return pathForRoute("clubs", clubSlug, language);
}

function allClubsHref(language: LanguageCode = languageFromPathname(window.location.pathname)): string {
  return pathForRoute("allClubs", null, language);
}

function assetPath(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;
}

function aboutHref(language: LanguageCode = languageFromPathname(window.location.pathname)): string {
  return pathForRoute("about", null, language);
}

function legalHref(page: "privacy" | "terms" | "cookies", language: LanguageCode = languageFromPathname(window.location.pathname)): string {
  return pathForRoute(page, null, language);
}

function isIndexablePath(pathname: string): boolean {
  if (pathname !== "/" && !pathname.endsWith("/")) return false;
  if (EDITORIAL_PAGES.some(page => page.path === pathname)) return true;

  let segments: string[];
  try {
    segments = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return false;
  }

  if (segments[0] === "en" || segments[0] === "ua") segments.shift();
  if (segments.length === 0) return true;
  if (segments.length === 1) {
    return ["clubs", "blog", "about", "privacy-policy", "terms-of-use", "cookie-policy"].includes(segments[0]);
  }
  if (segments.length !== 2) return false;
  if (segments[0] === "clubs") return CLUBS.some((club) => club.slug === segments[1]);
  if (segments[0] === "blog") return Boolean(newsArticle(segments[1]));
  return false;
}

function routeFromLocation(pathname: string, params: URLSearchParams): { page: Page; clubSlug: string | null; articleSlug: string | null; language: LanguageCode; editorialPath?: string } {
  const language = languageFromPathname(pathname);
  const editorial = EDITORIAL_PAGES.find(page => page.path === pathname);
  if (editorial) return { page: "editorial", editorialPath: editorial.basePath, clubSlug: null, articleSlug: null, language };
  const segments = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (segments[0] === "en" || segments[0] === "ua") segments.shift();
  if (segments[0] === "clubs" && segments[1]) return { page: "clubs", clubSlug: segments[1], articleSlug: null, language };
  if (segments[0] === "clubs") return { page: "allClubs", clubSlug: null, articleSlug: null, language };
  if (segments[0] === "blog") return { page: "news", clubSlug: null, articleSlug: segments[1] ?? null, language };
  if (segments[0] === "about") return { page: "about", clubSlug: null, articleSlug: null, language };
  if (segments[0] === "privacy-policy") return { page: "privacy", clubSlug: null, articleSlug: null, language };
  if (segments[0] === "terms-of-use") return { page: "terms", clubSlug: null, articleSlug: null, language };
  if (segments[0] === "cookie-policy") return { page: "cookies", clubSlug: null, articleSlug: null, language };

  const page = pageFromParam(params.get("page"));
  return { page, clubSlug: page === "clubs" ? params.get("club") : null, articleSlug: null, language };
}

function pageFromParam(page: string | null): Page {
  if (page === "about") return "about";
  if (page === "news") return "news";
  if (page === "all-clubs" || page === "courts") return "allClubs";
  if (page === "privacy" || page === "privacy-policy") return "privacy";
  if (page === "terms" || page === "terms-of-use") return "terms";
  if (page === "cookies" || page === "cookie-policy") return "cookies";
  return "clubs";
}

function pathForRoute(page: Page, clubSlug: string | null, language: LanguageCode = languageFromPathname(window.location.pathname), articleSlug: string | null = null): string {
  const prefix = language === "en" ? "/en" : language === "ua" ? "/ua" : "";
  if (clubSlug) return `${prefix}/clubs/${encodeURIComponent(clubSlug)}/`;
  if (page === "allClubs") return `${prefix}/clubs/`;
  if (page === "news") return articleSlug ? `${prefix}/blog/${encodeURIComponent(articleSlug)}/` : `${prefix}/blog/`;
  if (page === "about") return `${prefix}/about/`;
  if (page === "privacy") return `${prefix}/privacy-policy/`;
  if (page === "terms") return `${prefix}/terms-of-use/`;
  if (page === "cookies") return `${prefix}/cookie-policy/`;
  return `${prefix}/`;
}

function localizedPageUrl(page: Page, clubSlug: string | null, articleSlug: string | null, language: LanguageCode, date: string | null): string {
  const params = new URLSearchParams();
  if (page === "clubs" && date) params.set("date", date);
  const query = params.size > 0 ? `?${params.toString()}` : "";
  return `${pathForRoute(page, clubSlug, language, articleSlug)}${query}`;
}

function selectableDate(date: string | null | undefined, currentDate: string): string {
  if (!date || date < currentDate) return currentDate;
  const maximumDate = addDaysToDateInput(currentDate, MAX_SEARCH_DAYS_AHEAD);
  if (date > maximumDate) return maximumDate;
  return date;
}

function formatSelectedDateLabel(date: string, currentDate: string, language: LanguageCode): string {
  if (date === currentDate) {
    return i18n.t("date.today", { date: formatDateLabel(date, language) });
  }

  if (date === addDaysToDateInput(currentDate, 1)) {
    return i18n.t("date.tomorrow", { date: formatDateLabel(date, language) });
  }

  return formatDateLabel(date, language);
}

function formatDateLabel(date: string, language: LanguageCode): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(localeByLanguage[language], {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Prague",
    weekday: "short"
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function formatMonthLabel(month: string, language: LanguageCode): string {
  const [year, monthIndex] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(localeByLanguage[language], {
    month: "long",
    timeZone: "Europe/Prague",
    year: "numeric"
  }).format(new Date(Date.UTC(year, monthIndex - 1, 1, 12)));
}

function buildCalendarDays(month: string): Array<string | null> {
  const [year, monthIndex] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthIndex - 1, 1, 12));
  const leadingEmptyDays = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex, 0, 12)).getUTCDate();
  const days: Array<string | null> = Array.from({ length: leadingEmptyDays }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    days.push(dateInputValue(year, monthIndex, day));
  }

  return days;
}

function addDaysToDateInput(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + days, 12));
  return nextDate.toISOString().slice(0, 10);
}

function nextSaturdayDateInput(date: string): string {
  const weekday = weekdayForDate(date);
  return addDaysToDateInput(date, (6 - weekday + 7) % 7);
}

function addMonthsToMonthInput(month: string, months: number): string {
  const [year, monthIndex] = month.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(year, monthIndex - 1 + months, 1, 12));
  return nextMonth.toISOString().slice(0, 7);
}

function monthInputValue(date: string): string {
  return date.slice(0, 7);
}

function monthEndDate(month: string): string {
  const [year, monthIndex] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthIndex, 0, 12)).getUTCDate();
  return dateInputValue(year, monthIndex, lastDay);
}

function dateInputValue(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function weekdayForDate(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
}

function writeUrl({
  articleSlug = null,
  date,
  clubSlug,
  mode,
  multisport = false,
  page = "clubs"
}: {
  articleSlug?: string | null;
  date: string;
  clubSlug: string | null;
  mode: "push" | "replace";
  multisport?: boolean;
  page?: Page;
}) {
  const params = new URLSearchParams();
  if (page === "clubs") {
    params.set("date", date);
    if (multisport) params.set("multisport", "1");
  }
  const query = params.size > 0 ? `?${params.toString()}` : "";
  window.history[mode === "push" ? "pushState" : "replaceState"](
    null,
    "",
    `${pathForRoute(page, clubSlug, languageFromPathname(window.location.pathname), articleSlug)}${query}`
  );
}

function nextTimeOption(time: string, options: string[]): string | undefined {
  return options.find((option) => toComparableTime(option) > toComparableTime(time));
}

function previousTimeOption(time: string, options: string[]): string | undefined {
  return [...options].reverse().find((option) => toComparableTime(option) < toComparableTime(time));
}

function toComparableTime(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function latestTime(firstTime: string, secondTime: string): string {
  return toComparableTime(firstTime) >= toComparableTime(secondTime) ? firstTime : secondTime;
}

function defaultStartTimeForDate(date: string, now: Date): string {
  if (pragueDateInputValue(now) !== date) return TIME_PICKER_RANGE.start;

  const currentMinutes = pragueTimeInMinutes(now);
  const roundedMinutes = Math.ceil(currentMinutes / 30) * 30;
  const latestSelectableMinutes = toMinutes(TIME_PICKER_RANGE.end);
  return minutesToTimeInput(Math.min(roundedMinutes, latestSelectableMinutes));
}

function minutesToTimeInput(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatCheckedTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return i18n.t("availability.recent");
  }

  return new Intl.DateTimeFormat(localeByLanguage[i18n.language as LanguageCode] ?? "en", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Prague"
  }).format(date);
}

function pragueDateInputValue(date: Date): string {
  const parts = new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Prague",
    year: "numeric"
  }).formatToParts(date);

  const valueByType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${valueByType.year}-${valueByType.month}-${valueByType.day}`;
}

function pragueTimeInMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Prague"
  }).formatToParts(date);

  const valueByType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(valueByType.hour) * 60 + Number(valueByType.minute) + Number(valueByType.second) / 60;
}

function pragueLocalMidnightTimestamp(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12));
  const offsetMinutes = pragueOffsetMinutes(noonUtc);
  return Date.UTC(year, month - 1, day) - offsetMinutes * 60_000;
}

function pragueOffsetMinutes(date: Date): number {
  const timeZoneName = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Prague",
    timeZoneName: "shortOffset"
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;

  const match = timeZoneName?.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/);
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  return hours * 60 + Math.sign(hours) * minutes;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);
