/** What an input can be. "checkbox" and "radio" are kinds of their own. */
export const INPUT_TYPES = [
  "text",
  "search",
  "tel",
  "url",
  "email",
  "password",
  "number",
  "range",
  "date",
  "month",
  "week",
  "time",
  "datetime-local",
  "color",
  "file",
  "hidden",
  "submit",
  "image",
  "reset",
  "button",
] as const;

/** What an input can be. "checkbox" and "radio" are kinds of their own. */
export type InputType = (typeof INPUT_TYPES)[number];

export const isInputType = (type: unknown): type is InputType =>
  INPUT_TYPES.includes(type as InputType);

/** A day, e.g. `"2030-01-31"`. */
export type DateText = `${number}-${number}-${number}`;

/** A month, e.g. `"2030-01"`. */
export type MonthText = `${number}-${number}`;

/** A week, e.g. `"2030-W05"`. */
export type WeekText = `${number}-W${number}`;

/** A time, e.g. `"08:30"`, or `"08:30:15"` with seconds. */
export type TimeText = `${number}:${number}` | `${number}:${number}:${number}`;

/** A day and a time, e.g. `"2030-01-31T08:30"`. */
export type DateTimeText = `${DateText}T${TimeText}`;

export interface ILimits {
  readonly number: number;
  readonly range: number;
  readonly date: DateText;
  readonly month: MonthText;
  readonly week: WeekText;
  readonly time: TimeText;
  readonly "datetime-local": DateTimeText;
}

/** The lowest or the highest value of an input: a number, or the text of a date. */
export type InputLimit<TType extends InputType = InputType> = TType extends keyof ILimits
  ? ILimits[TType]
  : ILimits[keyof ILimits];

/** The value of an input: a text, but for the type "number". */
export type InputValue<TType extends InputType = InputType> = TType extends "number"
  ? number | undefined
  : string;
