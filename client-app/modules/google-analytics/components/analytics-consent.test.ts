import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import AnalyticsConsent from "./analytics-consent.vue";
import VcButton from "@/ui-kit/components/molecules/button/vc-button.vue";
import VcWidget from "@/ui-kit/components/organisms/widget/vc-widget.vue";

const PANEL = '[data-test-id="analytics-consent-section"]';
const SETTINGS = '[data-test-id="analytics-settings-button"]';
const CLOSE = '[data-test-id="analytics-close-button"]';
const ALLOW = '[data-test-id="analytics-allow-button"]';
const DECLINE = '[data-test-id="analytics-decline-button"]';

function mountConsent(choice: boolean | null) {
  return mount(AnalyticsConsent, {
    attachTo: document.body,
    props: { choice },
    global: {
      components: { VcButton, VcWidget },
      stubs: { VcIcon: true, VcLink: true, VcShape: true },
      mocks: { $t: (key: string) => key },
    },
  });
}

describe("Analytics consent", () => {
  it("lets shoppers dismiss and reopen the prompt without consenting", async () => {
    const wrapper = mountConsent(null);
    await wrapper.get(CLOSE).trigger("click");
    expect(document.activeElement).toBe(wrapper.get(SETTINGS).element);
    await wrapper.get(SETTINGS).trigger("click");
    expect(document.activeElement).toBe(wrapper.get(CLOSE).element);
    await wrapper.get(CLOSE).trigger("keydown", { key: "Escape" });
    expect(wrapper.find(PANEL).exists()).toBe(false);
    expect(wrapper.emitted("change")).toBeUndefined();
    wrapper.unmount();
  });

  it.each([true, false])("allows a choice of %s and a subsequent change", async (allowed) => {
    const wrapper = mountConsent(null);
    await wrapper.get(allowed ? ALLOW : DECLINE).trigger("click");
    expect(wrapper.emitted("change")).toEqual([[allowed]]);
    await wrapper.setProps({ choice: allowed });
    expect(wrapper.find(PANEL).exists()).toBe(false);
    await wrapper.get(SETTINGS).trigger("click");
    await wrapper.get(allowed ? DECLINE : ALLOW).trigger("click");
    expect(wrapper.emitted("change")).toEqual([[allowed], [!allowed]]);
    wrapper.unmount();
  });

  it.each([true, false])("keeps a stored choice of %s until cleared externally", async (choice) => {
    const wrapper = mountConsent(choice);
    expect(wrapper.find(PANEL).exists()).toBe(false);
    await wrapper.setProps({ choice: null });
    expect(wrapper.find(PANEL).exists()).toBe(true);
    expect(wrapper.emitted("change")).toBeUndefined();
    wrapper.unmount();
  });
});
