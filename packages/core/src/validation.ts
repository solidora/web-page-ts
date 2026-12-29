export const describe = (value: unknown): string =>
  typeof value === "string" ? JSON.stringify(value) : String(value);

/** @throws {TypeError} Unless `isValid`: `what` must be `expected`, not `value`. */
function check(isValid: boolean, what: string, expected: string, value: unknown): void {
  if (!isValid) throw new TypeError(`${what} must be ${expected}, not ${describe(value)}`);
}

/** @throws {TypeError} If `value` is not a string, or is empty. */
export function assertName(what: string, value: unknown): asserts value is string {
  check(typeof value === "string" && value !== "", what, "a string that isn't empty", value);
}

/** @throws {TypeError} If `value` is not a string. */
export function assertString(what: string, value: unknown): asserts value is string {
  check(typeof value === "string", what, "a string", value);
}

/** @throws {TypeError} If `value` is not an object. */
export function assertObject(what: string, value: unknown): asserts value is object {
  check(typeof value === "object" && value !== null, what, "an object", value);
}

/** @throws {TypeError} If `value` is not the name of a class. */
export function assertClassName(value: unknown): asserts value is string {
  const isValid = typeof value === "string" && /^\S+$/.test(value);
  check(isValid, "A class", "a string without spaces", value);
}

/** @throws {TypeError} If `value` is not a function. */
export function assertFunction(what: string, value: unknown): void {
  check(typeof value === "function", what, "a function", value);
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
