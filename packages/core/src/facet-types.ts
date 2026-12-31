import type { CustomAttributeName, CustomAttributes } from "./content-types.ts";
import type { CssName } from "./css-names.ts";

/** The classes of an element. Each method throws a `TypeError` for a class with a space. */
export interface IClasses {
  readonly add: (...names: readonly string[]) => void;
  readonly remove: (...names: readonly string[]) => void;
  /**
   * Adds the class if it is missing, removes it otherwise. `force` says which one to do. Gives
   * whether the element now has it.
   */
  readonly toggle: (name: string, force?: boolean) => boolean;
  readonly has: (name: string) => boolean;
  /** Each class once, in order. */
  readonly getAll: () => readonly string[];
  readonly clear: () => void;
}

/** Values with a name. */
interface INamedValues<TName extends string, TValues> {
  /**
   * Sets each of `values`, and keeps the others. One that is `undefined` is left out.
   * @throws {TypeError} If a name or a value is wrong.
   */
  readonly set: (values: TValues) => void;
  /**
   * The value with this name.
   * @throws {Error} If it is missing: see `getOrNone` and `has`.
   */
  readonly get: (name: TName) => string;
  /** The value with this name, or `undefined`. */
  readonly getOrNone: (name: TName) => string | undefined;
  readonly has: (name: TName) => boolean;
  /** Every value by its name, as `set` takes them. */
  readonly getAll: () => { readonly [N in TName]?: string };
  readonly remove: (...names: readonly TName[]) => void;
  readonly clear: () => void;
}

/**
 * The styles of an element itself, by their name in CSS, e.g.
 * `style.set({ "background-color": "red", "--size": "2px" })`. Those of the style sheets are not
 * here. A browser ignores a wrong value.
 */
export interface IStyle extends INamedValues<
  CssName,
  { readonly [N in CssName]?: string | undefined }
> {}

/**
 * The attributes of yours, whose name has a dash, e.g. `attributes.set({ "data-task": 3 })`. Those of
 * HTML are properties of the element, and those of ARIA are in `aria`.
 */
export interface ICustomAttributes extends INamedValues<CustomAttributeName, CustomAttributes> {}
