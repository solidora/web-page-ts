import { createInitialElements, type IInitialElements, readElements } from "./initial-elements.ts";
import { createMemoryStage, MemoryDocument } from "./memory-document.ts";
import type { MemoryElement } from "./memory-element.ts";
import { MemoryUser } from "./memory-user.ts";
import { WebPage } from "./page.ts";
import type { IManualWebPageProvider } from "./user-types.ts";
import { configureWith, describe } from "./validation.ts";

/** Which keyboard the user has: on `"mac"`, `ControlOrMeta` is Command, and Control on `"pc"`. */
export type Keyboard = "pc" | "mac";

/** What a manual page is at first. For each method, the last call wins. */
export interface IManualWebPageOptions {
  /**
   * What the body contains at first, which the code can change afterwards, e.g.
   * `withInitialBody((body) => body.withElement("button", { id: "save" }))`. Default: nothing.
   * @throws {TypeError} If `configure` is not a function returning what it was given.
   */
  withInitialBody(configure: (body: IInitialElements) => IInitialElements): IManualWebPageOptions;
  /**
   * The keyboard of the user, whatever the computer that runs the test. Default: `"pc"`.
   * @throws {TypeError} If `keyboard` is not one.
   */
  withKeyboard(keyboard: Keyboard): IManualWebPageOptions;
}

/** Builds a manual provider. */
export interface IManualWebPageProviderBuilder {
  /**
   * Builds the provider of a new page, which shares nothing with the others.
   * @throws {TypeError} If two elements have the same id, or a "select" has no option for its value.
   */
  create(): IManualWebPageProvider;
}

/** Starts building a deterministic provider: pick the mode first. */
export interface IDeterministicWebPageProviderBuilder {
  /**
   * A page in memory, whose user is the test: `page.user` and the `user` of each element.
   * `configure` declares what it is at first, and it is empty otherwise.
   * @throws {TypeError} If `configure` is not a function returning the options it was given.
   */
  asManual(
    configure?: (manual: IManualWebPageOptions) => IManualWebPageOptions,
  ): IManualWebPageProviderBuilder;
}

class ManualOptions implements IManualWebPageOptions {
  elements: ReturnType<typeof readElements> = [];
  keyboard: Keyboard = "pc";

  withInitialBody(configure: unknown): this {
    const example = '(body) => body.withElement("button", { id: "save" })';
    this.elements = readElements("withInitialBody()", configure, example);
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

function createManualPage({ elements, keyboard }: ManualOptions): IManualWebPageProvider {
  const document = new MemoryDocument();
  createInitialElements(document, document.body, elements);
  const isMac = keyboard === "mac";
  const user = new MemoryUser(document, isMac);
  const page = new WebPage(document, {
    isMac,
    stage: createMemoryStage(document),
    complete: (element, dom) =>
      Object.defineProperty(element, "user", { value: user.of(dom as MemoryElement) }),
  });
  Object.defineProperty(page, "user", { value: user.ofPage });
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
      const { elements, keyboard } = configureWith(
        "asManual()",
        configure,
        new ManualOptions(),
        example,
      );
      // A copy: these options may still change.
      const options = Object.assign(new ManualOptions(), { elements, keyboard });
      return { create: () => createManualPage(options) };
    },
  };
}
