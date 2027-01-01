/** What the addon doesn't have yet: it says so, rather than being silently `undefined`. */
export const missing = (what: string): Error =>
  new Error(`${what} isn't available yet: see the README of @solidora/web-page-addon-compat`);

/** What `await`, test runners and `JSON.stringify()` look for on any object. */
const ASKED_OF_ALL: ReadonlySet<unknown> = new Set(["then", "toJSON", "asymmetricMatch"]);

/** Whether `name` can be a member of the DOM. */
const isDomName = (name: PropertyKey): name is string =>
  typeof name === "string" && /^[a-z][A-Za-z0-9]*$/.test(name) && !ASKED_OF_ALL.has(name);

/**
 * `target` for the code: a member that it doesn't have throws, and its methods can be called.
 * @param owner What has the members, for the error, e.g. `"a <li>"`.
 */
export function withGaps<T extends object>(target: T, owner: string): T {
  return new Proxy(target, {
    get(it, name) {
      if (!(name in it) && isDomName(name)) throw missing(`"${name}" of ${owner}`);
      const value: unknown = Reflect.get(it, name, it);
      // The private members of `it` are not there on the proxy.
      return typeof value === "function" ? (value.bind(it) as unknown) : value;
    },
    set(it, name, value) {
      if (!(name in it)) throw missing(`Setting "${String(name)}" of ${owner}`);
      return Reflect.set(it, name, value, it);
    },
  });
}
