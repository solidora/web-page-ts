import {
  createWebPageProvider as createDeterministic,
  type InitialContent,
} from "../src/deterministic.ts";
import { createWebPageProvider, type IWebPageProvider } from "../src/index.ts";
import { openWindow } from "./jsdom.ts";

/** Opens a page with this content: a browser's, then one in memory. */
export const BOTH_MODES: readonly (readonly [
  string,
  (content?: readonly InitialContent[]) => IWebPageProvider,
])[] = [
  [
    "native",
    (content = []) => {
      openWindow("<p>Loading</p>");
      return createWebPageProvider()
        .asNative((native) => native.withInitialBody(content))
        .create();
    },
  ],
  [
    "manual",
    (content = []) =>
      createDeterministic()
        .asManual((manual) => manual.withInitialBody(content))
        .create(),
  ],
];
