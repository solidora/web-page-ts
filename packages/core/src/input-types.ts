import { ANY_NUMBER, type IAttributeType } from "./attribute-types.ts";
import type { IDomElement } from "./dom.ts";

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

interface ILimits {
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

const isLeap = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

function daysIn(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

const MONTH = /^(?!0+-)\d{4,}-(?:0[1-9]|1[0-2])$/;
const WEEK = /^(?!0+-)\d{4,}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/;

/** The day of the week of December 31: 0 is Sunday. */
const lastDayOf = (year: number): number =>
  (year + Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400)) % 7;

/** A year has a week 53 when it starts or ends on a Thursday. */
const hasWeek53 = (year: number): boolean => lastDayOf(year) === 4 || lastDayOf(year - 1) === 3;

const isWeek = (text: string): boolean =>
  WEEK.test(text) && (!text.endsWith("53") || hasWeek53(Number(text.split("-")[0])));

function isDate(text: string): boolean {
  const [, month, day] = /^(.*)-(\d\d)$/.exec(text) ?? [];
  if (month === undefined || !MONTH.test(month)) return false;
  const [years, months] = month.split("-");
  return day !== "00" && Number(day) <= daysIn(Number(years), Number(months));
}

function isDateTime(text: string): boolean {
  const [date, time, ...others] = text.split("T");
  return isDate(date) && time !== undefined && TIME.test(time) && others.length === 0;
}

const dateType = <T extends string>(
  expected: string,
  isValid: (text: string) => boolean,
): IAttributeType<T | undefined> => ({
  expected: `${expected} or undefined`,
  accepts: (value) => value === undefined || (typeof value === "string" && isValid(value)),
  read: (text) => (text !== null && isValid(text) ? (text as T) : undefined),
});

const DATES: {
  readonly [T in Exclude<keyof ILimits, "number" | "range">]: IAttributeType<
    ILimits[T] | undefined
  >;
} = {
  date: dateType('a date such as "2030-01-31"', isDate),
  month: dateType('a month such as "2030-01"', (text) => MONTH.test(text)),
  week: dateType('a week such as "2030-W05"', isWeek),
  time: dateType('a time such as "08:30"', (text) => TIME.test(text)),
  "datetime-local": dateType('a date and a time such as "2030-01-31T08:30"', isDateTime),
};

const ALL_LIMITS: readonly IAttributeType<InputLimit | undefined>[] = [
  ANY_NUMBER,
  ...Object.values(DATES),
];

/** For an input that isn't of a type with limits, or not yet. */
const ANY_LIMIT: IAttributeType<InputLimit | undefined> = {
  expected: 'a number, a date or a time such as "2030-01-31" or "08:30", or undefined',
  accepts: (value) => ALL_LIMITS.some(({ accepts }) => accepts(value)),
  read: (text) => ALL_LIMITS.map(({ read }) => read(text)).find((limit) => limit !== undefined),
};

const LIMITS: Readonly<Partial<Record<string, IAttributeType<InputLimit | undefined>>>> = {
  ...DATES,
  number: ANY_NUMBER,
  range: ANY_NUMBER,
};

/** What "min" and "max" are for this input: it depends on its type. */
export const limitOf = (dom: IDomElement): IAttributeType<InputLimit | undefined> =>
  LIMITS[dom.getAttribute("type")?.toLowerCase() ?? ""] ?? ANY_LIMIT;
