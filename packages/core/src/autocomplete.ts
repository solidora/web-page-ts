import type { IAttributeType } from "./attribute-types.ts";

/** What a browser can fill a field with. */
const FIELDS = [
  "name",
  "honorific-prefix",
  "given-name",
  "additional-name",
  "family-name",
  "honorific-suffix",
  "nickname",
  "username",
  "new-password",
  "current-password",
  "one-time-code",
  "organization-title",
  "organization",
  "street-address",
  "address-line1",
  "address-line2",
  "address-line3",
  "address-level4",
  "address-level3",
  "address-level2",
  "address-level1",
  "country",
  "country-name",
  "postal-code",
  "cc-name",
  "cc-given-name",
  "cc-additional-name",
  "cc-family-name",
  "cc-number",
  "cc-exp",
  "cc-exp-month",
  "cc-exp-year",
  "cc-csc",
  "cc-type",
  "transaction-currency",
  "transaction-amount",
  "language",
  "bday",
  "bday-day",
  "bday-month",
  "bday-year",
  "sex",
  "url",
  "photo",
] as const;

/** The same, for what can be at home, at work... */
const CONTACT_FIELDS = [
  "tel",
  "tel-country-code",
  "tel-national",
  "tel-area-code",
  "tel-local",
  "tel-local-prefix",
  "tel-local-suffix",
  "tel-extension",
  "email",
  "impp",
] as const;

const PLACES = ["home", "work", "mobile", "fax", "pager"] as const;

type ContactField = (typeof CONTACT_FIELDS)[number];

/**
 * What a browser can fill a field with, e.g. `"email"`, `"work email"` or `"shipping postal-code"`.
 * `"off"` asks it not to.
 */
export type Autocomplete =
  | "on"
  | "off"
  | `${"" | "shipping " | "billing "}${
      | (typeof FIELDS)[number]
      | ContactField
      | `${(typeof PLACES)[number]} ${ContactField}`}`;

const AUTOCOMPLETE = new RegExp(
  `^(?:on|off|(?:(?:shipping|billing) )?(?:${FIELDS.join("|")}|(?:(?:${PLACES.join("|")}) )?(?:${CONTACT_FIELDS.join("|")})))$`,
);

export const AUTOCOMPLETE_TYPE: IAttributeType<Autocomplete | undefined> = {
  expected: 'what a browser can fill a field with, e.g. "email" or "off", or undefined',
  accepts: (value) =>
    value === undefined || (typeof value === "string" && AUTOCOMPLETE.test(value)),
  read: (text) => {
    const words = text?.trim().toLowerCase().replaceAll(/\s+/g, " ") ?? "";
    return AUTOCOMPLETE.test(words) ? (words as Autocomplete) : undefined;
  },
};
