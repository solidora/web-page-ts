/** How a property reads its attribute, and what it can be set to. */
export interface IAttributeType<T> {
  /** For the message of an error, after "must be". */
  readonly expected: string;
  readonly accepts: (value: unknown) => boolean;
  /** What a missing attribute is: `null`, as in the DOM. */
  readonly read: (text: string | null) => T;
  /** What to write for a value that it accepts, when it isn't its text. `undefined` removes. */
  readonly write?: (value: unknown) => string | undefined;
}

const listOf = (values: readonly unknown[]): string =>
  `one of ${values.map((value) => JSON.stringify(value) ?? "undefined").join(", ")}`;

/** The choice that the text is, in any case. */
const findIn = <T extends string>(choices: readonly T[], text: string | null): T | undefined =>
  choices.find((one) => one === text?.toLowerCase());

/** Some texts, or nothing. */
export const optional = <T extends string>(
  choices: readonly T[],
  expected: string = listOf([...choices, undefined]),
): IAttributeType<T | undefined> => ({
  expected,
  accepts: (value) => value === undefined || choices.includes(value as T),
  read: (text) => findIn(choices, text),
});

export const choice = <T extends string>(...choices: readonly T[]): IAttributeType<T | undefined> =>
  optional(choices);

/** Some texts, and the one that a missing or a wrong attribute stands for. */
export const choiceOr = <T extends string, TDefault extends T>(
  byDefault: TDefault,
  ...choices: readonly T[]
): IAttributeType<T> => ({
  expected: listOf(choices),
  accepts: (value) => choices.includes(value as T),
  read: (text) => findIn(choices, text) ?? byDefault,
});

/** What is `true` when the attribute is there, whatever its text. */
export const FLAG: IAttributeType<boolean> = {
  expected: "a boolean",
  accepts: () => true,
  read: (text) => text !== null,
  write: (isSet) => (isSet ? "" : undefined),
};

/** What has "true" and "false", or other choices. */
export const flag = <T extends string>(...choices: readonly T[]): IAttributeType<boolean | T> => ({
  expected: listOf([true, false, ...choices]),
  accepts: (value) => typeof value === "boolean" || choices.includes(value as T),
  read: (text) => findIn(["true"], text) !== undefined || (findIn(choices, text) ?? false),
});

export const BOOLEAN: IAttributeType<boolean> = flag<never>();

/** A flag for which the standard says that an unknown value is `true`. */
export const openFlag = <T extends string>(
  ...choices: readonly T[]
): IAttributeType<boolean | T> => ({
  ...flag(...choices),
  read: (text) =>
    findIn(["", "false", "undefined"], text ?? "") === undefined && (findIn(choices, text) ?? true),
});

/** A boolean that depends on something else when it is missing, with its own texts. */
export const optionalFlag = <T extends string>(
  values: Readonly<Record<string, boolean | T>>,
): IAttributeType<boolean | T | undefined> => {
  const texts = Object.keys(values).filter((text) => text !== "");
  const textOf = (value: unknown): string | undefined =>
    texts.find((text) => values[text] === value);
  return {
    expected: listOf([...texts.map((text) => values[text]), undefined]),
    accepts: (value) => value === undefined || textOf(value) !== undefined,
    read: (text) => values[findIn(Object.keys(values), text) ?? "missing"],
    write: textOf,
  };
};

/** As HTML writes a number: `Number()` also reads "", "0x10", "+5" and "5.". */
const NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;

const numberOf = (text: string | null): number => {
  const trimmed = text?.trim() ?? "";
  return NUMBER.test(trimmed) ? Number(trimmed) : Number.NaN;
};

const number = (
  expected: string,
  isValid: (value: unknown) => boolean,
): IAttributeType<number | undefined> => ({
  expected: `${expected} or undefined`,
  accepts: (value) => value === undefined || isValid(value),
  read: (text) => {
    const value = numberOf(text);
    return isValid(value) ? value : undefined;
  },
});

export const ANY_NUMBER: IAttributeType<number | undefined> = number("a number", Number.isFinite);
export const WHOLE_NUMBER: IAttributeType<number | undefined> = number(
  "a whole number",
  Number.isInteger,
);

const isStep = (value: unknown): boolean => Number.isFinite(value) && (value as number) > 0;

/** What the values of a field are multiples of. */
export const STEP: IAttributeType<number | "any" | undefined> = {
  expected: 'a number over 0, "any" or undefined',
  accepts: (value) => value === undefined || value === "any" || isStep(value),
  read: (text) => {
    const value = numberOf(text);
    return isStep(value) ? value : findIn<"any">(["any"], text);
  },
};

export const TEXT: IAttributeType<string> = {
  expected: "a string",
  accepts: (value) => typeof value === "string",
  read: (text) => text ?? "",
};
