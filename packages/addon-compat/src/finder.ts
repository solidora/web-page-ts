import type { IDomElement } from "@solidora/web-page";
import { ClassList } from "./class-list.ts";
import { collectionOf, nodeListOf } from "./lists.ts";
import { readSelector } from "./selector.ts";

/** Gives the element of the code for one of core's document: the same one each time. */
export type OfElement = (dom: IDomElement) => Element;

/** Everything that `root` contains, in page order. */
export const inside = (root: Pick<IDomElement, "getElementsByTagName">): readonly IDomElement[] =>
  Array.from(root.getElementsByTagName("*"));

/** What finds elements, in an element or in the document. */
export class Finder {
  readonly #root: Pick<IDomElement, "getElementsByTagName">;
  readonly #of: OfElement;
  readonly #scope: IDomElement | undefined;

  constructor(root: Pick<IDomElement, "getElementsByTagName">, of: OfElement, scope?: IDomElement) {
    this.#root = root;
    this.#of = of;
    this.#scope = scope;
  }

  #all(selector: string): readonly Element[] {
    const isWanted = readSelector(selector);
    return inside(this.#root)
      .filter((dom) => isWanted(dom, this.#scope))
      .map(this.#of);
  }

  querySelector(selector: string): Element | null {
    return this.#all(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): object {
    return nodeListOf(this.#all(selector));
  }

  getElementsByTagName(name: string): object {
    const wanted = name.toLowerCase();
    return collectionOf(() => Array.from(this.#root.getElementsByTagName(wanted), this.#of));
  }

  getElementsByClassName(names: string): object {
    const wanted = names.split(/\s+/).filter((name) => name !== "");
    const isWanted = (dom: IDomElement): boolean => {
      const classes = new ClassList(dom);
      return wanted.length > 0 && wanted.every((name) => classes.contains(name));
    };
    return collectionOf(() => inside(this.#root).filter(isWanted).map(this.#of));
  }
}
