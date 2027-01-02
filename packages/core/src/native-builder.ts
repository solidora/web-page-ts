import { attachAddons, type IAddon, type INativeAddonHost, withAddon } from "./addon.ts";
import type { InitialBody } from "./content-types.ts";
import type { INativeDocument } from "./native-dom.ts";
import { NativeStage } from "./native-stage.ts";
import { NativeView } from "./native-view.ts";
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

/** Builds a native provider. `TAdded` is what its addons add to it. */
export interface INativeWebPageProviderBuilder<TAdded = unknown> {
  /**
   * Builds the provider. Every one gives the same page, and an initial body replaces its content each
   * time.
   * @throws {TypeError} If there is no page, as on a server, or if a "select" of the initial body has
   * no option for its value.
   * @throws {Error} If there is an initial body, but the page has no body yet, or if an addon adds
   * what the page already has.
   */
  create(): IWebPageProvider & TAdded;
}

/** Starts building a provider: add the addons, if any, then pick the mode. */
export interface IWebPageProviderBuilder<TAdded = unknown> {
  /**
   * Adds an addon to the providers, e.g. `use(addon())`.
   * @returns A new builder: this one stays as it is.
   * @throws {TypeError} If it is the function that makes the addon, which has to be called.
   * @throws {Error} If an addon of the same name is already used.
   */
  use<TSurface extends object>(
    addon: IAddon<TSurface, INativeAddonHost>,
  ): IWebPageProviderBuilder<TAdded & TSurface>;
  /**
   * The page that the code runs in, through `document`. `configure` declares what it is at first, and
   * it stays as it is otherwise.
   * @throws {TypeError} If `configure` is not a function returning the options it was given.
   */
  asNative(
    configure?: (native: INativeWebPageOptions) => INativeWebPageOptions,
  ): INativeWebPageProviderBuilder<TAdded>;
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

type NativeAddons = readonly IAddon<object, INativeAddonHost>[];

function createNativePage(
  initialBody: NewContent | undefined,
  addons: NativeAddons,
): IWebPageProvider {
  const { document, navigator } = globalThis as unknown as IBrowserGlobals;
  if (document === undefined) {
    throw new TypeError(
      "There is no page here: the native provider needs a browser. In tests, use @solidora/web-page/deterministic",
    );
  }
  const created = createPage(document, {
    isMac: isApple(navigator?.platform),
    stage: new NativeStage(document),
    view: new NativeView(document),
    initialBody,
  });
  attachAddons({ ...created, mode: "native" }, addons);
  return created.page;
}

const builderWith = (addons: NativeAddons): IWebPageProviderBuilder<never> => ({
  use: (addon: NativeAddons[number]) => builderWith(withAddon(addons, addon)),
  asNative(configure = (native) => native) {
    const example = '(native) => native.withInitialBody([{ kind: "button" }])';
    // Read now: these options may still change.
    const { initialBody } = configureWith("asNative()", configure, new NativeOptions(), example);
    return { create: () => createNativePage(initialBody, addons) as never };
  },
});

/**
 * Starts building the provider of the page that the code runs in:
 * `createWebPageProvider().asNative().create()`.
 */
export function createWebPageProvider(): IWebPageProviderBuilder {
  return builderWith([]);
}
