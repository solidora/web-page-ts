import type { IAttributeType } from "./attribute-type.ts";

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
  expected: listOf([true, false, ...choices, undefined]),
  accepts: (value) =>
    value === undefined || typeof value === "boolean" || choices.includes(value as T),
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

/** Letters that are not the same in upper case. */
export const exactChoice = <T extends string>(
  ...choices: readonly T[]
): IAttributeType<T | undefined> => ({
  ...choice(...choices),
  read: (text) => choices.find((one) => one === text),
});

export const TEXT: IAttributeType<string> = {
  expected: "a string or undefined",
  accepts: (value) => value === undefined || typeof value === "string",
  read: (text) => text ?? "",
};
