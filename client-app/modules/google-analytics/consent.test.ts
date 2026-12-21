import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import type { TrackerType } from "@/core/types/analytics";

const mocks = vi.hoisted(() => ({
  load: vi.fn(async () => true),
  addTracker: vi.fn<(tracker: TrackerType) => void>(),
  afterEach: vi.fn(),
  stop: vi.fn(),
  register: vi.fn(),
  route: { name: "Cart" },
}));

vi.mock("@vueuse/core", async (original) => ({
  ...(await original<typeof import("@vueuse/core")>()),
  useScriptTag: (_url: string, _callback: unknown, options: { manual: boolean }) => {
    expect(options.manual).toBe(true);
    return { load: mocks.load };
  },
}));
vi.mock("@/modules/utils", () => ({ loadModuleLocale: vi.fn() }));
vi.mock("@/core/globals", () => ({
  globals: {
    router: { currentRoute: { value: mocks.route }, afterEach: mocks.afterEach },
    currencyCode: "RSD",
    storeId: "pawside",
    cultureName: "sr-Latn-RS",
  },
}));
vi.mock("@/core/composables/useAnalytics", () => ({ useAnalytics: () => ({ addTracker: mocks.addTracker }) }));
vi.mock("@/shared/account", () => ({ useUser: () => ({ isAuthenticated: { value: true } }) }));
vi.mock("@/shared/common/composables/extensionRegistry/useExtensionRegistry", () => ({
  useExtensionRegistry: () => ({ register: mocks.register }),
}));
vi.mock("./events", () => ({ events: { viewItem: vi.fn() } }));
vi.mock("./components/analytics-consent.vue", () => ({
  default: { name: "ConsentForm", props: ["choice"], emits: ["change"], template: "<div/>" },
}));

const { useAnalyticsConsent } = await import("./consent");
const consentKey = "pawside.analytics.v1";
const id = "G-TEST";
const disabled = `ga-disable-${id}`;

function start() {
  const host = mount(defineComponent({ setup: () => useAnalyticsConsent(id) }));
  const form = host.getComponent({ name: "ConsentForm" });
  return { host, form, change: (allow: boolean) => form.vm.$emit("change", allow) };
}

function commands() {
  return window.dataLayer.map((value) => Array.from(value as ArrayLike<unknown>));
}

describe("Pawside analytics consent", () => {
  beforeEach(() => {
    window.dataLayer = [];
    mocks.afterEach.mockReturnValue(mocks.stop);
    mocks.route.name = "Cart";
    localStorage.clear();
  });
  afterEach(() => {
    Reflect.deleteProperty(window, disabled);
    Reflect.deleteProperty(window, "gtag");
    vi.clearAllMocks();
  });

  it.each([null, "denied", "invalid"])("never loads a tag or tracks with %s", (stored) => {
    if (stored) {
      localStorage.setItem(consentKey, stored);
    }
    const { host, change } = start();
    change(false);
    expect(localStorage.getItem(consentKey)).toBe("denied");
    expect(mocks.load).not.toHaveBeenCalled();
    expect(mocks.addTracker).not.toHaveBeenCalled();
    expect(commands()).toHaveLength(0);
    host.unmount();
    expect(mocks.stop).toHaveBeenCalledOnce();
  });

  it("starts only after opt-in, sends one view per navigation and stops on withdrawal", async () => {
    const { host, form, change } = start();
    expect(form.props("choice")).toBeNull();
    change(true);
    await nextTick();
    expect(form.props("choice")).toBe(true);
    expect(localStorage.getItem(consentKey)).toBe("granted");
    expect(mocks.load).toHaveBeenCalledOnce();
    expect(commands()[0]).toEqual(["consent", "default", expect.objectContaining({ analytics_storage: "denied" })]);
    expect(commands()[2]).toEqual([
      "consent",
      "update",
      expect.objectContaining({
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      }),
    ]);
    const config = commands().find(([command]) => command === "config");
    expect(config?.[1]).toBe(id);
    expect(config?.[2]).toMatchObject({ currency: "RSD", send_page_view: false, allow_google_signals: false });
    expect(JSON.stringify(commands())).not.toMatch(/user_id|contact_id|organization_id|user_properties/);
    const views = () => commands().filter(([command, name]) => command === "event" && name === "page_view");
    expect(views()).toHaveLength(1);
    mocks.route.name = "Search";
    const navigate = mocks.afterEach.mock.calls[0][0];
    navigate({ fullPath: "/search?q=private" }, { fullPath: "/cart" });
    navigate({ fullPath: "/search?q=private" }, { fullPath: "/search?q=private" });
    navigate({ fullPath: "/checkout" }, { fullPath: "/search" }, new Error("navigation cancelled"));
    expect(views()).toHaveLength(2);
    expect(views()[1][2]).toMatchObject({
      page_location: location.origin + "/search",
      page_referrer: location.origin + "/cart",
    });
    change(false);
    await nextTick();
    expect(Reflect.get(window, disabled)).toBe(true);
    expect(mocks.addTracker.mock.calls[0][0].events).toEqual({});
    navigate({ fullPath: "/checkout" }, { fullPath: "/search" });
    expect(views()).toHaveLength(2);
    change(true);
    expect(Reflect.get(window, disabled)).toBe(false);
    expect(mocks.addTracker).toHaveBeenCalledOnce();
    expect(mocks.load).toHaveBeenCalledOnce();
    expect(views()).toHaveLength(3);
    host.unmount();
  });

  it("honors a previous grant and revocation from another tab", async () => {
    localStorage.setItem(consentKey, "granted");
    const { host } = start();
    expect(mocks.load).toHaveBeenCalledOnce();
    await nextTick();
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: consentKey,
        storageArea: localStorage,
        oldValue: "granted",
        newValue: "denied",
      }),
    );
    expect(Reflect.get(window, disabled)).toBe(true);
    host.unmount();
  });
});
