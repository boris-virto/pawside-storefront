import { ROUTES } from "@/router/routes/constants";

const PAGE_PATHS = new Map<string, string>([
  [ROUTES.CATALOG.NAME, ROUTES.CATALOG.PATH],
  [ROUTES.SEARCH.NAME, ROUTES.SEARCH.PATH],
  [ROUTES.CART.NAME, ROUTES.CART.PATH],
  [ROUTES.CART_ID.NAME, ROUTES.CART.PATH],
  [ROUTES.SIGN_IN.NAME, ROUTES.SIGN_IN.PATH],
  ["SignUp", "/sign-up"],
  ["Category", "/category"],
  ["Product", "/product"],
  ["Checkout", "/checkout"],
  ["Shipping", "/checkout/shipping"],
  ["Billing", "/checkout/billing"],
  ["Review", "/checkout/review"],
  ["CheckoutPayment", "/checkout/payment"],
  ["CheckoutCompleted", "/checkout/completed"],
  ["CheckoutPaymentResult", "/checkout/payment/result"],
]);
const SAFE_PATHS = new Set([...PAGE_PATHS.values(), "/", "/content", "/other"]);
const REFERRERS = new Set([
  "google.com",
  "google.rs",
  "bing.com",
  "duckduckgo.com",
  "yandex.com",
  "yandex.ru",
  "facebook.com",
  "m.facebook.com",
  "l.facebook.com",
  "instagram.com",
  "l.instagram.com",
  "tiktok.com",
  "youtube.com",
  "t.co",
  "t.me",
]);
const SOURCES = new Set(["google", "bing", "facebook", "instagram", "tiktok", "youtube", "telegram", "newsletter"]);
const MEDIUMS = new Set(["organic", "cpc", "ppc", "email", "social", "paid_social", "referral", "display"]);

function safeReferrer(referrer: string): string {
  if (!URL.canParse?.(referrer)) {
    return "";
  }
  const url = new URL(referrer);
  if (url.origin === location.origin) {
    return SAFE_PATHS.has(url.pathname) ? url.origin + url.pathname : "";
  }
  const host = url.hostname.replace(/^www\./, "");
  return url.protocol === "https:" && REFERRERS.has(host) ? `https://${url.hostname}/` : "";
}

function pagePath(routeName: unknown): string {
  if (typeof routeName === "string") {
    const route = PAGE_PATHS.get(routeName);
    if (route) {
      return route;
    }
  }
  if (/^\/(?:(?:en|ru|sr)\/?)?$/.test(location.pathname)) {
    return "/";
  }
  return routeName === ROUTES.MATCHER.NAME ? "/content" : "/other";
}

// Routes may contain customer IDs or reset tokens. Even document titles can include a shopper's search.
export function getPageProperties(routeName?: unknown, referrer = document.referrer) {
  const url = new URL(pagePath(routeName), location.origin);
  const params = new URLSearchParams(location.search);
  const source = params.get("utm_source")?.toLowerCase();
  const medium = params.get("utm_medium")?.toLowerCase();
  if (source && SOURCES.has(source)) {
    url.searchParams.set("utm_source", source);
  }
  if (medium && MEDIUMS.has(medium)) {
    url.searchParams.set("utm_medium", medium);
  }
  return {
    page_location: url.href,
    page_title: url.pathname === "/" ? "Home" : url.pathname.slice(1),
    page_referrer: safeReferrer(referrer),
  };
}

const LOGIN_METHODS = new Set(["password", "otp", "external", "form"]);
const LIST_IDS = new Set([
  "cart",
  "wishlist",
  "saved_for_later",
  "search_bar",
  "variations",
  "related_products",
  "favorite_products",
  "products_carousel",
  "products_block",
  "custom_section_products",
  "recently_browsed_products",
]);
const NUMERIC_FIELDS = [
  "value",
  "shipping",
  "tax",
  "items_count",
  "results_count",
  "results_page",
  "new_quantity",
  "previous_quantity",
];

export function safeLoginMethod(method: string): string {
  return LOGIN_METHODS.has(method) ? method : "other";
}

function listId(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  if (LIST_IDS.has(value)) {
    return value;
  }
  return /^(category|search_results|recommended_products)_/.exec(value)?.[1];
}

function safeId(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-z0-9_-]{1,100}$/i.test(value) ? value : undefined;
}

function safeCurrency(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : undefined;
}

function safeItem(item: Gtag.Item): Gtag.Item {
  return {
    item_id: safeId(item.item_id),
    item_list_id: listId(item.item_list_id),
    currency: safeCurrency(item.currency),
    index: typeof item.index === "number" ? item.index : undefined,
    price: typeof item.price === "number" ? item.price : undefined,
    discount: typeof item.discount === "number" ? item.discount : undefined,
    quantity: typeof item.quantity === "number" ? item.quantity : undefined,
  };
}

// Only forward known fields. List names can include search terms, and cart lines can include personal engraving.
export function getEventProperties(event: string, params: Gtag.EventParams & Record<string, unknown> = {}) {
  const result: Record<string, unknown> = {};
  for (const key of NUMERIC_FIELDS) {
    if (Number.isFinite(params[key])) {
      result[key] = params[key];
    }
  }
  if (params.currency) {
    result.currency = safeCurrency(params.currency);
  }
  if (Array.isArray(params.items)) {
    result.items = params.items.map(safeItem).filter((item) => item.item_id);
  }
  if (event === "select_item" || event === "view_item_list") {
    result.item_list_id = listId(params.item_list_id);
  }
  if (event === "update_cart_item") {
    result.item_id = safeId(params.item_id);
  }
  if (event === "place_order" || event === "purchase") {
    result.transaction_id = safeId(params.transaction_id);
  }
  if (event === "search" || event === "view_search_results") {
    result.search_term = "redacted";
  }
  if (event === "login" || event === "sign_up") {
    result.method = safeLoginMethod(params.method ?? "");
    result.success = params.success === true;
  }
  return result;
}
