import type { IDomDocument, IDomElement } from "./dom.ts";
import type { IWebPageProvider } from "./types.ts";

/**
 * What an addon gets of a provider. `mode` says which builder made it: `"native"` or `"manual"`.
 */
export interface IAddonHost {
  readonly mode: "native" | "manual";
  /** The page that the addon adds to. */
  readonly page: IWebPageProvider;
  /**
   * The document that the page is built on: the browser's own one in native mode, and one in memory in
   * manual mode, which only has what this type says.
   */
  readonly document: IDomDocument;
  /**
   * Whether `dom` is in a version that `prepareSwap()` made and that isn't shown yet, or that was just
   * replaced: `page.getAll()` leaves it out, and so should an addon.
   */
  readonly isWaiting: (dom: IDomElement) => boolean;
}

/** {@link IAddonHost} of a native provider. */
export interface INativeAddonHost extends IAddonHost {
  readonly mode: "native";
}

/**
 * Adds something to a provider. `THost` says for which modes it is: by default, for all of them.
 * With {@link INativeAddonHost} or `IManualAddonHost`, the other builder doesn't take it.
 */
export interface IAddon<TSurface extends object, THost extends IAddonHost = IAddonHost> {
  /** Names the addon in errors. A provider can't use two addons of the same name. */
  readonly name: string;
  /**
   * Runs once for each provider, when its initial body is there. The members of what it returns
   * become members of the provider, which must not have them yet.
   */
  attach(host: THost): TSurface;
}

/**
 * A copy of `addons` with `addon` too.
 * @throws {TypeError} If `addon` is a function: the one that makes the addon wasn't called.
 * @throws {Error} If there is one of the same name.
 */
export function withAddon<THost extends IAddonHost>(
  addons: readonly IAddon<object, THost>[],
  addon: IAddon<object, THost>,
): readonly IAddon<object, THost>[] {
  if (typeof addon === "function") {
    throw new TypeError("use() takes an addon: call the function that makes it, e.g. use(addon())");
  }
  if (addons.some(({ name }) => name === addon.name)) {
    throw new Error(`The addon "${addon.name}" is already used`);
  }
  return [...addons, addon];
}

/**
 * Adds to the page of `host` what each addon has for it, in order.
 * @throws {Error} If the page already has one of the members.
 */
export function attachAddons<THost extends IAddonHost>(
  host: THost,
  addons: readonly IAddon<object, THost>[],
): void {
  for (const addon of addons) {
    for (const [member, value] of Object.entries(addon.attach(host))) {
      if (member in host.page) {
        throw new Error(`The addon "${addon.name}" adds "${member}", which the page already has`);
      }
      Object.defineProperty(host.page, member, { value, enumerable: true });
    }
  }
}
