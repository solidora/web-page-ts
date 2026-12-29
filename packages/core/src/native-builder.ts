import type { INativeDocument } from "./native-dom.ts";
import { NativeStage } from "./native-stage.ts";
import { WebPage } from "./page.ts";
import type { IWebPageProvider } from "./types.ts";

/** Builds a native provider. */
export interface INativeWebPageProviderBuilder {
  /**
   * Builds the provider. Every one gives the same page.
   * @throws {TypeError} If there is no page, as on a server.
   */
  create(): IWebPageProvider;
}

/** Starts building a provider: pick the mode first. */
export interface IWebPageProviderBuilder {
  /** The page that the code runs in, through `document`. */
  asNative(): INativeWebPageProviderBuilder;
}

/** What the browser gives. */
interface IBrowserGlobals {
  readonly document?: INativeDocument;
  readonly navigator?: { readonly platform?: string };
}

const isApple = (platform = ""): boolean => /^(Mac|iPhone|iPad|iPod)/.test(platform);

/**
 * Starts building the provider of the page that the code runs in:
 * `createWebPageProvider().asNative().create()`.
 */
export function createWebPageProvider(): IWebPageProviderBuilder {
  return {
    asNative: () => ({
      create: () => {
        const { document, navigator } = globalThis as unknown as IBrowserGlobals;
        if (document === undefined) {
          throw new TypeError(
            "There is no page here: the native provider needs a browser. In tests, use @solidora/web-page/deterministic",
          );
        }
        return new WebPage(document, {
          isMac: isApple(navigator?.platform),
          stage: new NativeStage(document),
        });
      },
    }),
  };
}
