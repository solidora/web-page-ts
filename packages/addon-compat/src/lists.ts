import { withGaps } from "./gap.ts";

/** What the lists of the DOM have in common. */
class ItemList<T> {
  readonly #read: () => readonly T[];

  constructor(read: () => readonly T[]) {
    this.#read = read;
  }

  get length(): number {
    return this.#read().length;
  }

  item(index: number): T | null {
    return this.#read()[index] ?? null;
  }

  [Symbol.iterator](): IterableIterator<T> {
    return this.#read()[Symbol.iterator]() as IterableIterator<T>;
  }
}

/** `querySelectorAll()` gives one. */
class FixedList<T> extends ItemList<T> {
  readonly #items: readonly T[];
  readonly #known: () => object;

  /** @param known Gives the list as the code knows it. */
  constructor(items: readonly T[], known: () => object) {
    super(() => items);
    this.#items = items;
    this.#known = known;
  }

  forEach(callback: (item: T, index: number, list: unknown) => void, self?: unknown): void {
    this.#items.forEach((item, index) => callback.call(self, item, index, this.#known()));
  }

  entries(): IterableIterator<[number, T]> {
    return this.#items.entries();
  }

  keys(): IterableIterator<number> {
    return this.#items.keys();
  }

  values(): IterableIterator<T> {
    return this.#items.values() as IterableIterator<T>;
  }
}

/** Gives the items by their index too: `list[0]`. */
function withIndexes<T>(list: ItemList<T>, name: string): object {
  const isIndex = (key: PropertyKey): key is string => /^\d+$/.test(String(key));
  return new Proxy(withGaps(list, name), {
    get: (it, key) =>
      isIndex(key) ? (it.item(Number(key)) ?? undefined) : (Reflect.get(it, key, it) as unknown),
    has: (it, key) => (isIndex(key) ? Number(key) < it.length : key in it),
  });
}

/** A list that stays as it is. */
export function nodeListOf<T>(items: readonly T[]): object {
  const list: object = withIndexes(new FixedList(items, () => list), "a NodeList");
  return list;
}

/** A list that `read` gives again each time: it always has what the page has. */
export const collectionOf = <T>(read: () => readonly T[]): object =>
  withIndexes(new ItemList(read), "an HTMLCollection");
