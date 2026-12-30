/**
 * Deterministic web page providers: a page in memory with the elements that a test declares, and
 * whose actor is the test.
 * @module
 */
export { createDeterministicWebPageProvider as createWebPageProvider } from "./deterministic-builder.ts";
export type {
  IDeterministicWebPageProviderBuilder,
  IManualWebPageOptions,
  IManualWebPageProviderBuilder,
  Keyboard,
} from "./deterministic-builder.ts";
export type * from "./actor-types.ts";
export * from "./common.ts";
