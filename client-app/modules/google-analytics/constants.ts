export const DEBUG_PREFIX = "[GA]";

export const MODULE_ID = "VirtoCommerce.GoogleEcommerceAnalytics";
export const PAWSIDE_STORE_ID = "pawside";
export const PAWSIDE_HOST = "shop.pawside.online";

export const GOOGLE_ANALYTICS_SETTINGS_MAPPING = {
  "GoogleAnalytics4.MeasurementId": "trackId",
  "GoogleAnalytics4.EnableTracking": "isEnabled",
  "GoogleAnalytics4.GtmContainerId": "gtmContainerId",
} as const;

export const canUseDOM = !!(typeof window !== "undefined" && window.document?.createElement);
