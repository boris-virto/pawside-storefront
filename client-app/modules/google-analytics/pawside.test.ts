/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://shop.pawside.online/" }
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  globals: { storeId: "pawside" },
  settings: { trackId: "G-TEST", isEnabled: true, gtmContainerId: "" },
  consent: vi.fn(),
  tag: vi.fn(),
}));

vi.mock("@/core/globals", () => ({ globals: state.globals }));
vi.mock("@/core/composables", () => ({ useCurrency: () => ({}) }));
vi.mock("@/core/composables/useModuleSettings", () => ({
  useModuleSettings: () => ({ getModuleSettings: () => state.settings, hasModuleSettings: { value: true } }),
}));
vi.mock("@/shared/account", () => ({ useUser: () => ({}) }));
vi.mock("./consent", () => ({ registerConsent: state.consent }));
vi.mock("./utils", () => ({ initializeDataLayer: state.tag }));

const { init } = await import("./index");

describe("Pawside analytics store isolation", () => {
  beforeEach(() => {
    state.globals.storeId = "pawside";
    state.settings = { trackId: "G-TEST", isEnabled: true, gtmContainerId: "" };
    vi.clearAllMocks();
  });

  it("registers the consent UI without starting upstream GA or GTM", async () => {
    await init();
    expect(state.consent).toHaveBeenCalledWith("G-TEST");
    expect(state.tag).not.toHaveBeenCalled();
  });

  it.each([
    ["pawside-demo", "G-TEST", true, ""],
    ["other", "G-TEST", true, ""],
    ["pawside", "G-TEST", false, ""],
    ["pawside", "G-TEST", true, "GTM-TEST"],
    ["pawside", "G-TEST&x", true, ""],
    ["pawside", "", true, ""],
  ] as const)("blocks an unsafe configuration %s %s %s %s", async (storeId, trackId, isEnabled, gtmContainerId) => {
    state.globals.storeId = storeId;
    state.settings = { trackId, isEnabled, gtmContainerId };
    await init();
    expect(state.consent).not.toHaveBeenCalled();
    expect(state.tag).not.toHaveBeenCalled();
  });
});
