/**
 * Deterministic web page providers: a page in memory with the elements that a test declares, and
 * whose user is the test.
 * @module
 */
export { createDeterministicWebPageProvider as createWebPageProvider } from "./deterministic-builder.ts";
export type {
  IDeterministicWebPageProviderBuilder,
  IManualWebPageOptions,
  IManualWebPageProviderBuilder,
  Keyboard,
} from "./deterministic-builder.ts";
export type { ElementOptions, IInitialElements } from "./initial-elements.ts";
export type * from "./user-types.ts";
export * from "./common.ts";
