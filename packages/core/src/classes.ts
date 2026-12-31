import type { IDomElement } from "./dom.ts";
import type { IClasses } from "./facet-types.ts";
import { assertClassName } from "./validation.ts";

/** The classes that `dom` has now. */
export const readClasses = (dom: IDomElement): Set<string> =>
  new Set((dom.getAttribute("class") ?? "").split(/\s+/).filter((name) => name !== ""));

/** The classes of `dom`, always read from its "class" attribute. */
export function createClasses(dom: IDomElement): IClasses {
  const change = (names: readonly string[], apply: (all: Set<string>, name: string) => void) => {
    names.forEach(assertClassName);
    const all = readClasses(dom);
    for (const name of names) apply(all, name);
    if (all.size > 0 || dom.getAttribute("class") !== null) {
      dom.setAttribute("class", [...all].join(" "));
    }
  };
  const has = (name: string): boolean => readClasses(dom).has(name);
  const add = (...names: readonly string[]): void => change(names, (all, name) => all.add(name));
  const remove = (...names: readonly string[]): void =>
    change(names, (all, name) => all.delete(name));
  return Object.freeze({
    add,
    remove,
    has,
    toggle: (name: string, force = !has(name)): boolean => {
      (force ? add : remove)(name);
      return force;
    },
    getAll: () => [...readClasses(dom)],
    clear: () => dom.removeAttribute("class"),
  });
}
