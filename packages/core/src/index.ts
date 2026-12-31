/**
 * Native web page providers: the page that the code runs in, through the browser's `document`.
 * @module
 */
export type { INativeAddonHost } from "./addon.ts";
export { createWebPageProvider } from "./native-builder.ts";
export type {
  INativeWebPageOptions,
  INativeWebPageProviderBuilder,
  IWebPageProviderBuilder,
} from "./native-builder.ts";
export * from "./common.ts";
