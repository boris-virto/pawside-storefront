import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPageProperties } from "./privacy";
import type { CustomerOrderType, Product } from "@/core/api/graphql/types";

vi.mock("@/core/globals", () => ({ globals: { storeId: "pawside", currencyCode: "RSD" } }));
vi.mock("@/core/composables/useCurrency", () => ({
  useCurrency: () => ({ currentCurrency: { value: { code: "RSD" } } }),
}));
vi.mock("@/core/composables/useThemeContext", () => ({ useThemeContext: () => ({ themeContext: { value: {} } }) }));

const { events } = await import("./events");
const { sendPendingLogin } = await import("./pending-login");
const { sendEvent } = await import("./utils");

describe("Pawside page properties", () => {
  const originalUrl = location.href;
  afterEach(() => {
    history.replaceState(null, "", originalUrl);
    vi.restoreAllMocks();
  });

  it("uses static route labels and known source and medium only", () => {
    history.replaceState(
      null,
      "",
      "/en/cart/private?utm_source=Google&utm_medium=cpc&utm_campaign=private&email=private#private",
    );
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.google.rs/search?q=private");
    expect(getPageProperties("CartId")).toEqual({
      page_location: `${location.origin}/cart?utm_source=google&utm_medium=cpc`,
      page_title: "cart",
      page_referrer: "https://www.google.rs/",
    });
  });

  it("keeps the previous SPA page without any query string", () => {
    history.replaceState(null, "", "/search?q=private&utm_source=private&utm_medium=private");
    expect(getPageProperties("Search", `${location.origin}/catalog?user=private`)).toEqual({
      page_location: `${location.origin}/search`,
      page_title: "search",
      page_referrer: `${location.origin}/catalog`,
    });
  });

  it.each(["https://www.google.com.private.example/", "not a url", `${location.origin}/account/private`])(
    "omits unrecognized referrer %s and arbitrary route names",
    (referrer) => {
      history.replaceState(null, "", "/account/confirmemail?code=private");
      expect(getPageProperties("private", referrer)).toEqual({
        page_location: `${location.origin}/other`,
        page_title: "other",
        page_referrer: "",
      });
    },
  );

  it("distinguishes the localized home page from SEO paths without sending arbitrary slugs", () => {
    history.replaceState(null, "", "/ru/");
    expect(getPageProperties("Matcher").page_location).toBe(`${location.origin}/`);
    history.replaceState(null, "", "/en/private");
    expect(getPageProperties("Matcher").page_location).toBe(`${location.origin}/content`);
  });
});

describe("Pawside GA4 dispatch", () => {
  const gtag = vi.fn();
  const product = { code: "tag01-04tgc", name: "private", price: { list: { amount: 450 } } } as Product;
  beforeEach(() => {
    vi.stubGlobal("gtag", gtag.mockReset());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it("omits search text and custom list labels even on nested item data", async () => {
    await events.search!("private", [product], 2);
    await events.viewSearchResults!("private", { visible_items: [product], results_count: 8, results_page: 2 });
    await events.viewItemList!([product], { item_list_id: "search_bar", item_list_name: "Search phrase 'private'" });
    await events.selectItem!(product, { item_list_id: "wishlist", item_list_name: "Wishlist private" });
    expect(gtag).toHaveBeenCalledWith("event", "search", { search_term: "redacted", items_count: 2 });
    expect(gtag).toHaveBeenCalledWith("event", "view_search_results", {
      search_term: "redacted",
      results_count: 8,
      results_page: 2,
    });
    expect(gtag.mock.calls[2][2].items[0]).toMatchObject({ item_id: product.code, item_list_id: "search_bar" });
    expect(gtag.mock.calls[3][2].item_list_id).toBe("wishlist");
    expect(JSON.stringify(gtag.mock.calls)).not.toContain("private");
  });

  it("keeps the configured price and quantity but drops the search term, path and free-form extensions", async () => {
    await events.addItemToCart!(product, 2, {
      source_route: "/private",
      search_term: "private",
      configuredPrice: { list: 450, actual: 400 },
      user_id: "private",
      engraving: "private",
    });
    expect(gtag).toHaveBeenCalledWith("event", "add_to_cart", {
      value: 800,
      currency: "RSD",
      items: [{ item_id: product.code, price: 450, quantity: 2, discount: 50 }],
    });
  });

  it.each(["placeOrder", "purchase"] as const)(
    "keeps %s transaction and SKU data without coupons or customizations",
    async (name) => {
      const order = {
        id: "order-1",
        currency: { code: "RSD" },
        subTotal: { amount: 400 },
        shippingTotal: { amount: 600 },
        taxTotal: { amount: 80 },
        coupons: ["private"],
        items: [
          {
            sku: product.code,
            name: "private",
            quantity: 1,
            price: { amount: 400 },
            configurationItems: [{ customText: "private" }],
          },
        ],
      } as unknown as CustomerOrderType;
      await events[name]!(order, { page_location: "/private" });
      expect(gtag.mock.calls[0][2]).toEqual({
        transaction_id: "order-1",
        currency: "RSD",
        value: 400,
        shipping: 600,
        tax: 80,
        items_count: 1,
        items: [{ item_id: product.code, price: 400, quantity: 1, index: 0 }],
      });
    },
  );

  it("does not pass errors or unrecognized login methods through session storage or Google", async () => {
    vi.useFakeTimers();
    await events.login!("private", { success: true, errors: "private" });
    expect(sessionStorage.getItem("vc-google-analytics-pending-login")).not.toContain("private");
    sendPendingLogin(true);
    await events.signUp!("form", { success: false, errors: "private" });
    expect(gtag).toHaveBeenCalledWith("event", "login", { success: true, method: "other" });
    expect(gtag).toHaveBeenCalledWith("event", "sign_up", { success: false, method: "form" });
  });

  it("drops unrecognized fields and malformed item values", () => {
    sendEvent("view_item_list", {
      items: [
        { item_id: "private@example.test" },
        { item_id: product.code, price: "private", item_list_id: "category_private_page_1" },
      ],
      item_list_id: "private",
      page_referrer: "/private",
      currency: "private",
      results_count: "private",
      user_properties: { contact_id: "private" },
    });
    expect(gtag.mock.calls[0][2]).toEqual({ items: [{ item_id: product.code, item_list_id: "category" }] });
  });
});
