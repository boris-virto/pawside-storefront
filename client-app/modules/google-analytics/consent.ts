import { useScriptTag, useStorage } from "@vueuse/core";
import { computed, defineComponent, h, onScopeDispose, watch } from "vue";
import { useAnalytics } from "@/core/composables/useAnalytics";
import { globals } from "@/core/globals";
import { Logger } from "@/core/utilities/logger";
import { loadModuleLocale } from "@/modules/utils";
import { useUser } from "@/shared/account";
import { useExtensionRegistry } from "@/shared/common/composables/extensionRegistry/useExtensionRegistry";
import AnalyticsConsent from "./components/analytics-consent.vue";
import { events } from "./events";
import { sendPendingLogin } from "./pending-login";
import { getPageProperties } from "./privacy";
import { initializeDataLayer } from "./utils";
import type { TrackerType } from "@/core/types/analytics";

const STORAGE_KEY = "pawside.analytics.v1";
const COOKIE_LIFETIME_SECONDS = 180 * 24 * 60 * 60;
const DENIED = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
} as const;

function clearCookies(trackId: string): void {
  const stream = /^G-([A-Z0-9]+)$/.exec(trackId)?.[1];
  if (!stream) {
    return;
  }
  for (const name of ["_ga", `_ga_${stream}`]) {
    document.cookie = `${name}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
    document.cookie = `${name}=; Domain=${location.hostname}; Path=/; Max-Age=0; Secure; SameSite=Lax`;
  }
}

export function useAnalyticsConsent(trackId: string) {
  const choice = useStorage<string | null>(STORAGE_KEY, null, undefined, {
    writeDefaults: false,
    flush: "sync",
  });
  const decision = computed<boolean | null>(() =>
    choice.value === "granted" || choice.value === "denied" ? choice.value === "granted" : null,
  );
  const { load } = useScriptTag(`https://www.googletagmanager.com/gtag/js?id=${trackId}`, undefined, {
    manual: true,
    referrerPolicy: "no-referrer",
  });
  const tracker: TrackerType = { meta: { name: "google-analytics" }, events: {} };
  const { addTracker } = useAnalytics();
  const { isAuthenticated } = useUser();
  let initialized = false;
  let previousPage: string | undefined;
  const disableKey = `ga-disable-${trackId}`;

  function pageView(): void {
    const page = getPageProperties(globals.router.currentRoute.value.name, previousPage);
    window.gtag("set", page);
    window.gtag("event", "page_view", page);
    previousPage = page.page_location;
  }

  function enable(): void {
    Reflect.set(window, disableKey, false);
    if (!initialized) {
      initializeDataLayer();
      window.gtag("consent", "default", DENIED);
      window.gtag("js", new Date());
      addTracker(tracker);
    }
    window.gtag("consent", "update", { ...DENIED, analytics_storage: "granted" });
    tracker.events = events;
    if (!initialized) {
      window.gtag("set", getPageProperties(globals.router.currentRoute.value.name));
      window.gtag("config", trackId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_domain: "none",
        cookie_flags: "SameSite=Lax;Secure",
        cookie_expires: COOKIE_LIFETIME_SECONDS,
        cookie_update: false,
        currency: globals.currencyCode,
        language: globals.cultureName,
      });
      initialized = true;
      void load().catch(() => Logger.warn("[GA] Tag unavailable"));
    }
    pageView();
    sendPendingLogin(isAuthenticated.value);
  }

  function disable(): void {
    Reflect.set(window, disableKey, true);
    if (initialized) {
      tracker.events = {};
      window.gtag("consent", "update", DENIED);
      sendPendingLogin(false);
      previousPage = undefined;
    }
    clearCookies(trackId);
  }

  const stop = globals.router.afterEach((to, from, failure) => {
    if (!failure && choice.value === "granted" && to.fullPath !== from.fullPath) {
      pageView();
    }
  });
  onScopeDispose(stop);

  watch(
    choice,
    (value) => {
      if (value === "granted") {
        enable();
      } else {
        disable();
      }
    },
    { immediate: true, flush: "sync" },
  );

  function change(allowed: boolean): void {
    choice.value = allowed ? "granted" : "denied";
  }

  return () =>
    h(AnalyticsConsent, {
      choice: decision.value,
      onChange: change,
    });
}

export async function registerConsent(trackId: string): Promise<void> {
  await loadModuleLocale(globals.i18n, "google-analytics");
  useExtensionRegistry().register("appOverlay", "analytics-consent", {
    component: defineComponent({
      name: "AnalyticsConsentHost",
      setup: () => useAnalyticsConsent(trackId),
    }),
  });
}
