import type { PostHogConfig } from "posthog-js/dist/module.slim.no-external";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  init: vi.fn<(key: string, config: Partial<PostHogConfig>) => void>(),
  capture: vi.fn(),
  reset: vi.fn()
}));

vi.mock("posthog-js/dist/module.slim.no-external", () => ({ default: sdk }));
vi.mock("posthog-js/dist/extension-bundles", () => ({
  AnalyticsExtensions: { webVitalsAutocapture: vi.fn() }
}));
vi.mock("posthog-js/dist/web-vitals", () => ({}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VITE_POSTHOG_KEY", "test-key");
  vi.stubGlobal("navigator", { userAgent: "Test Browser" });
  vi.stubGlobal("window", { location: { href: "https://hledejkurty.cz/?utm_source=test" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("loads analytics only after consent and drops SDK events after withdrawal", async () => {
  const { capturePageView, setAnalyticsConsent } = await import("./posthog");
  capturePageView();
  await vi.dynamicImportSettled();
  expect(sdk.init).not.toHaveBeenCalled();

  setAnalyticsConsent("granted");
  capturePageView();
  window.location.href = "https://hledejkurty.cz/clubs";
  await vi.dynamicImportSettled();
  const config = sdk.init.mock.calls[0][1];
  expect(config).toMatchObject({
    capture_pageleave: true,
    capture_pageview: false,
    capture_performance: { web_vitals: true },
    persistence: "memory"
  });
  expect(sdk.capture.mock.calls).toEqual([["$pageview", {
    $current_url: "https://hledejkurty.cz/?utm_source=test"
  }]]);

  const event = { event: "$pageleave", uuid: "test-event-id", properties: {} };
  const beforeSend = config.before_send;
  if (typeof beforeSend !== "function") throw new Error("Missing SDK consent check");
  expect(beforeSend(event)).toBe(event);
  setAnalyticsConsent("denied");
  expect(beforeSend(event)).toBeNull();
});

it("drops events queued before a withdrawal even if consent is granted again", async () => {
  const { captureEvent, setAnalyticsConsent } = await import("./posthog");
  setAnalyticsConsent("granted");
  captureEvent("old_event");
  setAnalyticsConsent("denied");
  setAnalyticsConsent("granted");
  captureEvent("new_event");
  await vi.dynamicImportSettled();
  expect(sdk.capture.mock.calls).toEqual([["new_event", undefined]]);
});
