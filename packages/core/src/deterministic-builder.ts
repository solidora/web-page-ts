import { attachAddons, type IAddon, withAddon } from "./addon.ts";
import type { InitialBody } from "./content-types.ts";
import { createMemoryStage, MemoryDocument } from "./memory-document.ts";
import { originOf } from "./element.ts";
import { MemoryActor } from "./memory-actor.ts";
import { MemoryView } from "./memory-view.ts";
import { type NewContent, readInitialBody } from "./new-elements.ts";
import { createPage } from "./page.ts";
import type { ElementActor, IManualAddonHost, IManualWebPageProvider } from "./actor-types.ts";
import { configureWith, describe } from "./validation.ts";

/** Which keyboard the actor has: on `"mac"`, `ControlOrMeta` is Command, and Control on `"pc"`. */
export type Keyboard = "pc" | "mac";

/** What a manual page is at first. For each method, the last call wins. */
export interface IManualWebPageOptions {
  /**
   * What the body contains at first, which the code can change afterwards, e.g.
   * `withInitialBody([{ kind: "button", attributes: { id: "save" } }])`, or with a function,
   * `withInitialBody((body) => body.with("button", { id: "save" }))`. Default: nothing. The listeners
   * of these elements are there too: the pages that a builder creates share their functions.
   * @throws {TypeError} If any of it is wrong, or two elements have the same id.
   */
  withInitialBody(initial: InitialBody): IManualWebPageOptions;
  /**
   * The keyboard of the actor, whatever the computer that runs the test. Default: `"pc"`.
   * @throws {TypeError} If `keyboard` is not one.
   */
  withKeyboard(keyboard: Keyboard): IManualWebPageOptions;
}

/** Builds a manual provider. `TAdded` is what its addons add to it. */
export interface IManualWebPageProviderBuilder<TAdded = unknown> {
  /**
   * Builds the provider of a new page, which shares nothing with the others.
   * @throws {TypeError} If a "select" of the initial body has no option for its value.
   * @throws {Error} If an addon adds what the page already has.
   */
  create(): IManualWebPageProvider & TAdded;
}

/** Starts building a deterministic provider: add the addons, if any, then pick the mode. */
export interface IDeterministicWebPageProviderBuilder<TAdded = unknown> {
  /**
   * Adds an addon to the providers, e.g. `use(addon())`.
   * @returns A new builder: this one stays as it is.
   * @throws {TypeError} If it is the function that makes the addon, which has to be called.
   * @throws {Error} If an addon of the same name is already used.
   */
  use<TSurface extends object>(
    addon: IAddon<TSurface, IManualAddonHost>,
  ): IDeterministicWebPageProviderBuilder<TAdded & TSurface>;
  /**
   * A page in memory, whose actor is the test: `page.actor` and the `actor` of each element.
   * `configure` declares what it is at first, and it is empty otherwise.
   * @throws {TypeError} If `configure` is not a function returning the options it was given.
   */
  asManual(
    configure?: (manual: IManualWebPageOptions) => IManualWebPageOptions,
  ): IManualWebPageProviderBuilder<TAdded>;
}

class ManualOptions implements IManualWebPageOptions {
  initialBody: NewContent | undefined;
  keyboard: Keyboard = "pc";

  withInitialBody(initial: unknown): this {
    this.initialBody = readInitialBody(initial);
    return this;
  }

  withKeyboard(keyboard: Keyboard): this {
    if (keyboard !== "pc" && keyboard !== "mac") {
      throw new TypeError(`The keyboard must be "pc" or "mac", not ${describe(keyboard)}`);
    }
    this.keyboard = keyboard;
    return this;
  }
}

type ManualAddons = readonly IAddon<object, IManualAddonHost>[];

function createManualPage(
  { initialBody, keyboard }: ManualOptions,
  addons: ManualAddons,
): IManualWebPageProvider {
  const document = new MemoryDocument();
  const view = new MemoryView(document);
  const isMac = keyboard === "mac";
  const actor = new MemoryActor(document, view, isMac);
  const actors = new WeakMap<object, ElementActor>();
  // One for all the elements, whose actor is made when it is needed: a test acts on few of them.
  const ofElement: PropertyDescriptor = {
    get(this: object) {
      const known = actors.get(this) ?? actor.of(originOf(this)!.dom);
      actors.set(this, known);
      return known;
    },
  };
  const created = createPage(document, {
    isMac,
    stage: createMemoryStage(document),
    view,
    initialBody,
    complete: (element) => Object.defineProperty(element, "actor", ofElement),
  });
  Object.defineProperty(created.page, "actor", { value: actor.ofPage });
  const page = created.page as unknown as IManualWebPageProvider;
  attachAddons({ ...created, mode: "manual", page }, addons);
  return page;
}

const builderWith = (addons: ManualAddons): IDeterministicWebPageProviderBuilder<never> => ({
  use: (addon: ManualAddons[number]) => builderWith(withAddon(addons, addon)),
  asManual(configure = (manual) => manual) {
    const example = '(manual) => manual.withKeyboard("mac")';
    const { initialBody, keyboard } = configureWith(
      "asManual()",
      configure,
      new ManualOptions(),
      example,
    );
    // A copy: these options may still change.
    const options = Object.assign(new ManualOptions(), { initialBody, keyboard });
    return { create: () => createManualPage(options, addons) as never };
  },
});

/**
 * Starts building the provider of a page in memory, for tests:
 * `createWebPageProvider().asManual().create()`.
 */
export function createDeterministicWebPageProvider(): IDeterministicWebPageProviderBuilder {
  return builderWith([]);
}
