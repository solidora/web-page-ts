import { createWebPageProvider } from "@solidora/web-page";
import { createWebPageProvider as createDeterministic } from "@solidora/web-page/deterministic";
import { afterAll, expect, it } from "vite-plus/test";
// @ts-expect-error: @types/jsdom isn't there.
import { JSDOM } from "jsdom";
import { addon as memoryAddon } from "../src/deterministic.ts";
import { addon as nativeAddon } from "../src/index.ts";
import { BODY, SCENARIOS } from "./scenarios.ts";

type Scenario = (typeof SCENARIOS)[string];

/** What a browser's page gives, with its own `document`, or with the one of the addon on it. */
function runNative(scenario: Scenario, isCompat: boolean): unknown {
  const { window } = new JSDOM("<!doctype html><body></body>") as {
    window: Window & typeof globalThis;
  };
  const { document } = window;
  // jsdom only takes its own signals.
  const { AbortController, AbortSignal } = window;
  Object.assign(globalThis, { document, AbortController, AbortSignal });
  const { compat } = createWebPageProvider()
    .use(nativeAddon())
    .asNative((native) => native.withInitialBody(BODY))
    .create();
  return scenario(isCompat ? compat.document : document, {
    click: (id) => document.getElementById(id)!.click(),
    press: (key) =>
      void document.body.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })),
  });
}

function runInMemory(scenario: Scenario): unknown {
  const page = createDeterministic()
    .use(memoryAddon())
    .asManual((manual) => manual.withInitialBody(BODY))
    .create();
  return scenario(page.compat.document, {
    click: (id) =>
      void page.body
        .getAll("li")
        .find((one) => one.id === id)!
        .actor.perform({ action: "click" }),
    press: (key) => void page.actor.perform({ action: "press", with: key as "Enter" }),
  });
}

afterAll(() => {
  Reflect.deleteProperty(globalThis, "document");
});

it.each(Object.entries(SCENARIOS))("%s, as the DOM does", (_, scenario) => {
  const expected = runNative(scenario, false);
  expect(runNative(scenario, true)).toEqual(expected);
  expect(runInMemory(scenario)).toEqual(expected);
});
