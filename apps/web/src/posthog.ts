import type { PostHog, Properties } from "posthog-js/dist/module.slim.no-external";
import {
  clearLegacyPosthogStorage,
  readAnalyticsConsent,
  writeAnalyticsConsent,
  type AnalyticsConsent
} from "./analytics-consent";

const posthogKey = import.meta.env.VITE_POSTHOG_KEY;
const posthogHost = import.meta.env.VITE_POSTHOG_HOST ?? "https://eu.i.posthog.com";
const isConfigured = typeof posthogKey === "string" && posthogKey.length > 0 && !shouldSkipAnalytics();
let posthogClientPromise: Promise<PostHog | undefined> | undefined;
clearLegacyPosthogStorage();
let analyticsConsent = readAnalyticsConsent();
let consentVersion = 0;

function getPosthogClient(): Promise<PostHog | undefined> | undefined {
  if (!isConfigured || analyticsConsent !== "granted") return undefined;

  posthogClientPromise ??= Promise.all([
    import("posthog-js/dist/module.slim.no-external"),
    import("posthog-js/dist/extension-bundles"),
    import("posthog-js/dist/web-vitals")
  ])
    .then(([{ default: posthog }, { AnalyticsExtensions }]) => {
      if (!isAnalyticsEnabled()) {
        posthogClientPromise = undefined;
        return undefined;
      }

      posthog.init(posthogKey, {
        __extensionClasses: { webVitalsAutocapture: AnalyticsExtensions.webVitalsAutocapture },
        advanced_disable_feature_flags: true,
        advanced_disable_feature_flags_on_first_load: true,
        advanced_disable_flags: true,
        api_host: posthogHost,
        autocapture: false,
        before_send: (event) => isAnalyticsEnabled() ? event : null,
        capture_dead_clicks: false,
        capture_exceptions: false,
        capture_heatmaps: false,
        capture_pageleave: true,
        capture_pageview: false,
        capture_performance: { web_vitals: true },
        disable_external_dependency_loading: true,
        disable_session_recording: true,
        disable_surveys: true,
        disable_surveys_automatic_display: true,
        mask_all_element_attributes: true,
        mask_all_text: true,
        persistence: "memory",
        person_profiles: "never",
        respect_dnt: true
      });

      return posthog;
    })
    .catch(() => {
      posthogClientPromise = undefined;
      return undefined;
    });

  return posthogClientPromise;
}

function shouldSkipAnalytics(): boolean {
  if (typeof navigator === "undefined") return true;

  const userAgent = navigator.userAgent.toLowerCase();
  const legacyDoNotTrack = (window as Window & { doNotTrack?: string }).doNotTrack;
  const doNotTrack = navigator.doNotTrack === "1" || legacyDoNotTrack === "1";
  const isBotOrAudit =
    /chrome-lighthouse|lighthouse|pagespeed|headlesschrome|googlebot|bingbot|duckduckbot|yandexbot|ahrefsbot|semrushbot|siteauditbot/.test(
      userAgent
    );

  return doNotTrack || isBotOrAudit;
}

if (!isConfigured && import.meta.env.DEV) {
  console.info("PostHog is disabled. Set VITE_POSTHOG_KEY to enable analytics.");
}

export function captureEvent(name: string, properties?: Properties): void {
  if (!isAnalyticsEnabled()) return;
  const version = consentVersion;
  void getPosthogClient()?.then((posthog) => {
    if (version === consentVersion && isAnalyticsEnabled()) posthog?.capture(name, properties);
  });
}

export function capturePageView(properties?: Properties): void {
  captureEvent("$pageview", { $current_url: window.location.href, ...properties });
}

export function isAnalyticsEnabled(): boolean {
  return isConfigured && analyticsConsent === "granted";
}

export function isAnalyticsAvailable(): boolean {
  return isConfigured;
}

export function setAnalyticsConsent(consent: AnalyticsConsent): void {
  if (analyticsConsent !== consent) consentVersion += 1;
  analyticsConsent = consent;
  writeAnalyticsConsent(consent);

  if (consent === "granted") {
    return;
  }

  void posthogClientPromise?.then((posthog) => posthog?.reset(true));
}
