import type { IAttributeType } from "./attribute-type.ts";

/** As HTML writes a number: `Number()` also reads "", "0x10", "+5" and "5.". */
const NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;

/** `NaN` when it isn't one. */
export const numberOf = (text: string | null): number => {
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
