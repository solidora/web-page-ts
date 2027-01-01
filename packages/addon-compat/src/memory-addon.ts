import type { IAddon, IDomElement } from "@solidora/web-page";
import type { IManualAddonHost } from "@solidora/web-page/deterministic";
import { createCompatDocument } from "./document.ts";
import { createCompatElement, type ICompatContext } from "./element.ts";
import { CompatEvents, Listeners } from "./events.ts";
import type { WithCompatApi } from "./types.ts";

/** Keeps what is made for a key, to give the same one each time. */
function keep<K extends object, V>(make: (key: K) => V): (key: K) => V {
  const known = new WeakMap<K, V>();
  return (key) => {
    const value = known.get(key) ?? make(key);
    known.set(key, value);
    return value;
  };
}

/** The document of a page in memory, whose elements are ours: there is no browser to give its own. */
function createMemoryDocument(host: IManualAddonHost): Document {
  const doms = new WeakMap<object, IDomElement>();
  const of = keep((one: IDomElement) => {
    const element = createCompatElement(one, context);
    doms.set(element, one);
    return element;
  });
  const events = new CompatEvents((target) =>
    target === host.document ? document : of(target as IDomElement),
  );
  const document = createCompatDocument(host, { of, events });
  const context: ICompatContext = {
    document,
    of,
    domOf(element) {
      const known = doms.get(element as object);
      if (known !== undefined) return known;
      throw new TypeError(
        "In tests, this takes an element or a text of page.compat.document, and nothing else",
      );
    },
    listenersOf: keep((one: IDomElement) => new Listeners(one, events)),
  };
  return document;
}

/**
 * Adds `page.compat.document` to a manual page: a document in memory, with the DOM's names.
 * @returns The addon, for `use()`.
 */
export const addon = (): IAddon<WithCompatApi, IManualAddonHost> => ({
  name: "compat",
  attach: (host) => ({ compat: { document: createMemoryDocument(host) } }),
});
