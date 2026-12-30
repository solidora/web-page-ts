import type { InitialBody } from "./content-types.ts";
import type { INativeDocument } from "./native-dom.ts";
import { NativeStage } from "./native-stage.ts";
import { type NewContent, readInitialBody } from "./new-elements.ts";
import { createPage } from "./page.ts";
import type { IWebPageProvider } from "./types.ts";
import { configureWith } from "./validation.ts";

/** What a native page is at first. */
export interface INativeWebPageOptions {
  /**
   * What the body contains at first: it replaces everything that is there, when the provider is
   * created, e.g. `withInitialBody([{ kind: "button", attributes: { id: "save" } }])`, or with a
   * function, `withInitialBody((body) => body.with("button", { id: "save" }))`. Default: the body
   * stays as it is.
   * @throws {TypeError} If any of it is wrong, or two elements have the same id.
   */
  withInitialBody(initial: InitialBody): INativeWebPageOptions;
}

/** Builds a native provider. */
export interface INativeWebPageProviderBuilder {
  /**
   * Builds the provider. Every one gives the same page, and an initial body replaces its content each
   * time.
   * @throws {TypeError} If there is no page, as on a server, or if a "select" of the initial body has
   * no option for its value.
   * @throws {Error} If there is an initial body, but the page has no body yet.
   */
  create(): IWebPageProvider;
}

/** Starts building a provider: pick the mode first. */
export interface IWebPageProviderBuilder {
  /**
   * The page that the code runs in, through `document`. `configure` declares what it is at first, and
   * it stays as it is otherwise.
   * @throws {TypeError} If `configure` is not a function returning the options it was given.
   */
  asNative(
    configure?: (native: INativeWebPageOptions) => INativeWebPageOptions,
  ): INativeWebPageProviderBuilder;
}

/** What the browser gives. */
interface IBrowserGlobals {
  readonly document?: INativeDocument;
  readonly navigator?: { readonly platform?: string };
}

const isApple = (platform = ""): boolean => /^(Mac|iPhone|iPad|iPod)/.test(platform);

class NativeOptions implements INativeWebPageOptions {
  initialBody: NewContent | undefined;

  withInitialBody(initial: unknown): this {
    this.initialBody = readInitialBody(initial);
    return this;
  }
}

function createNativePage(initialBody: NewContent | undefined): IWebPageProvider {
  const { document, navigator } = globalThis as unknown as IBrowserGlobals;
  if (document === undefined) {
    throw new TypeError(
      "There is no page here: the native provider needs a browser. In tests, use @solidora/web-page/deterministic",
    );
  }
  return createPage(document, {
    isMac: isApple(navigator?.platform),
    stage: new NativeStage(document),
    initialBody,
  });
}

/**
 * Starts building the provider of the page that the code runs in:
 * `createWebPageProvider().asNative().create()`.
 */
export function createWebPageProvider(): IWebPageProviderBuilder {
  return {
    asNative(configure = (native) => native) {
      const example = '(native) => native.withInitialBody([{ kind: "button" }])';
      // Read now: these options may still change.
      const { initialBody } = configureWith("asNative()", configure, new NativeOptions(), example);
      return { create: () => createNativePage(initialBody) };
    },
  };
}
