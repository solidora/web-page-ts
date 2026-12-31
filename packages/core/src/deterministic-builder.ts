import type { InitialBody } from "./content-types.ts";
import { createMemoryStage, MemoryDocument } from "./memory-document.ts";
import { originOf } from "./element.ts";
import { MemoryActor } from "./memory-actor.ts";
import { type NewContent, readInitialBody } from "./new-elements.ts";
import { createPage } from "./page.ts";
import type { ElementActor, IManualWebPageProvider } from "./actor-types.ts";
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

/** Builds a manual provider. */
export interface IManualWebPageProviderBuilder {
  /**
   * Builds the provider of a new page, which shares nothing with the others.
   * @throws {TypeError} If a "select" of the initial body has no option for its value.
   */
  create(): IManualWebPageProvider;
}

/** Starts building a deterministic provider: pick the mode first. */
export interface IDeterministicWebPageProviderBuilder {
  /**
   * A page in memory, whose actor is the test: `page.actor` and the `actor` of each element.
   * `configure` declares what it is at first, and it is empty otherwise.
   * @throws {TypeError} If `configure` is not a function returning the options it was given.
   */
  asManual(
    configure?: (manual: IManualWebPageOptions) => IManualWebPageOptions,
  ): IManualWebPageProviderBuilder;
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

function createManualPage({ initialBody, keyboard }: ManualOptions): IManualWebPageProvider {
  const document = new MemoryDocument();
  const isMac = keyboard === "mac";
  const actor = new MemoryActor(document, isMac);
  const actors = new WeakMap<object, ElementActor>();
  // One for all the elements, whose actor is made when it is needed: a test acts on few of them.
  const ofElement: PropertyDescriptor = {
    get(this: object) {
      const known = actors.get(this) ?? actor.of(originOf(this)!.dom);
      actors.set(this, known);
      return known;
    },
  };
  const page = createPage(document, {
    isMac,
    stage: createMemoryStage(document),
    initialBody,
    complete: (element) => Object.defineProperty(element, "actor", ofElement),
  });
  Object.defineProperty(page, "actor", { value: actor.ofPage });
  return page as unknown as IManualWebPageProvider;
}

/**
 * Starts building the provider of a page in memory, for tests:
 * `createWebPageProvider().asManual().create()`.
 */
export function createDeterministicWebPageProvider(): IDeterministicWebPageProviderBuilder {
  return {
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
      return { create: () => createManualPage(options) };
    },
  };
}
