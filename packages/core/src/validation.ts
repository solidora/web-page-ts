export const describe = (value: unknown): string =>
  typeof value === "string" ? JSON.stringify(value) : String(value);

/** @throws {TypeError} If `value` is not a string, or is empty. */
export function assertName(what: string, value: unknown): asserts value is string {
  if (typeof value !== "string" || value === "") {
    throw new TypeError(`${what} must be a string that isn't empty, not ${describe(value)}`);
  }
}

/** @throws {TypeError} If `value` is not a string. */
export function assertString(what: string, value: unknown): asserts value is string {
  if (typeof value !== "string") {
    throw new TypeError(`${what} must be a string, not ${describe(value)}`);
  }
}

/** @throws {TypeError} If `value` is not an object. */
export function assertObject(what: string, value: unknown): asserts value is object {
  if (typeof value !== "object" || value === null) {
    throw new TypeError(`${what} must be an object, not ${describe(value)}`);
  }
}

/** @throws {TypeError} If `value` is not the name of a class. */
export function assertClassName(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^\S+$/.test(value)) {
    throw new TypeError(`A class must be a string without spaces, not ${describe(value)}`);
  }
}

/** @throws {TypeError} If `value` is not a function. */
export function assertFunction(what: string, value: unknown): void {
  if (typeof value !== "function") {
    throw new TypeError(`${what} must be a function, not ${describe(value)}`);
  }
}

/**
 * Runs the function given to `method` on `options`, which it must return.
 * @throws {TypeError} If `configure` is not a function, or returns something else.
 */
export function configureWith<T extends object>(
  method: string,
  configure: unknown,
  options: T,
  example: string,
): T {
  if (typeof configure !== "function") {
    throw new TypeError(`${method} takes a function, e.g. ${example}`);
  }
  if (configure(options) !== options) {
    throw new TypeError(
      `${method} needs its function to return what it was given, e.g. ${example}`,
    );
  }
  return options;
}
