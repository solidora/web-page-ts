import type { IDomElement } from "@solidora/web-page";
import { withGaps } from "./gap.ts";

const wordsOf = (text: string): readonly string[] =>
  Array.from(new Set(text.split(/\s+/).filter((word) => word !== "")));

/** @throws {DOMException} As the DOM does, if `name` isn't the name of a class. */
function assertIsClass(name: string): void {
  if (name === "") throw new DOMException("The name of a class can't be empty", "SyntaxError");
  if (/\s/.test(name)) {
    throw new DOMException(
      `"${name}" has a space: give one class at a time`,
      "InvalidCharacterError",
    );
  }
}

type Supported = Pick<
  DOMTokenList,
  "add" | "contains" | "forEach" | "item" | "length" | "remove" | "replace" | "toggle" | "value"
>;

/** `classList`, on the attribute "class" of an element. */
export class ClassList implements Supported {
  readonly #dom: IDomElement;
  /** The list as the code knows it. */
  readonly #known: object = withGaps(this, "a DOMTokenList");

  constructor(dom: IDomElement) {
    this.#dom = dom;
  }

  /** `classList`, for the code. */
  static of(dom: IDomElement): object {
    return new ClassList(dom).#known;
  }

  get value(): string {
    return this.#dom.getAttribute("class") ?? "";
  }

  set value(value: string) {
    this.#dom.setAttribute("class", value);
  }

  get #names(): readonly string[] {
    return wordsOf(this.value);
  }

  #write(names: readonly string[]): void {
    // As in the DOM, taking a class away from an element without any doesn't add the attribute.
    if (names.length > 0 || this.#dom.getAttribute("class") !== null) {
      this.value = wordsOf(names.join(" ")).join(" ");
    }
  }

  get length(): number {
    return this.#names.length;
  }

  item(index: number): string | null {
    return this.#names[index] ?? null;
  }

  contains(name: string): boolean {
    return this.#names.includes(name);
  }

  add(...names: readonly string[]): void {
    names.forEach(assertIsClass);
    this.#write([...this.#names, ...names]);
  }

  remove(...names: readonly string[]): void {
    names.forEach(assertIsClass);
    this.#write(this.#names.filter((name) => !names.includes(name)));
  }

  toggle(name: string, isWanted: boolean = !this.contains(name)): boolean {
    assertIsClass(name);
    if (isWanted !== this.contains(name)) this[isWanted ? "add" : "remove"](name);
    return isWanted;
  }

  replace(name: string, next: string): boolean {
    [name, next].forEach(assertIsClass);
    if (!this.contains(name)) return false;
    this.#write(this.#names.map((one) => (one === name ? next : one)));
    return true;
  }

  forEach(callback: (name: string, index: number, list: DOMTokenList) => void): void {
    this.#names.forEach((name, index) => callback(name, index, this.#known as DOMTokenList));
  }

  [Symbol.iterator](): IterableIterator<string> {
    return this.#names[Symbol.iterator]() as IterableIterator<string>;
  }

  toString(): string {
    return this.value;
  }
}
