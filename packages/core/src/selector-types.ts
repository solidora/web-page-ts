import type { ElementKind } from "./types.ts";

/** What CSS gives a meaning to, and thus can't be written as is in an id or a class. */
type Reserved =
  | (" " | "\t" | "\n" | "!" | '"' | "#" | "$" | "%" | "&" | "'" | "(" | ")" | "*" | "+" | ",")
  | ("." | "/" | ":" | ";" | "<" | "=" | ">" | "?" | "@" | "[" | "\\" | "]" | "^" | "`")
  | ("{" | "|" | "}" | "~");

/** What a name of CSS can't start with. */
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

type IsName<S extends string> = S extends
  | ("" | "-")
  | `${"" | "-"}${Digit}${string}`
  | `${string}${Reserved}${string}`
  ? false
  : true;

/** Whether `S` is `"done"`, or several: `"done.late"`. */
type AreNames<S extends string> = S extends `${infer First}.${infer Others}`
  ? IsName<First> extends true
    ? AreNames<Others>
    : false
  : IsName<S>;

/** `S` with nothing between its quotes, as a value can contain what separates the parts. */
type WithoutValues<S extends string> = S extends `${infer Before}="${infer Value}"${infer After}`
  ? Value extends `${string}${"\\" | "\n"}${string}`
    ? "\\"
    : `${Before}=""${WithoutValues<After>}`
  : S;

/** What comes before the id, the classes and the attributes of a part. */
type KindNameOf<S extends string> = S extends `${infer Name}${":" | "["}${string}`
  ? KindNameOf<Name>
  : S extends `${infer Name}#${string}`
    ? KindNameOf<Name>
    : S extends `${infer Name}.${string}`
      ? Name
      : S;

/** Whether `S` is what may follow a kind: `""`, `"#tasks"`, `".done"`, `"#tasks.done"`... */
type AreDetails<S extends string> = S extends ""
  ? true
  : S extends `#${infer Id}.${infer Classes}`
    ? IsName<Id> extends true
      ? AreNames<Classes>
      : false
    : S extends `#${infer Id}`
      ? IsName<Id>
      : S extends `.${infer Classes}`
        ? AreNames<Classes>
        : false;

/** Whether `S` is `"required"`, `"target=\"\""`, or has `^=`, `$=` or `*=` instead. */
type IsAttribute<S extends string> = S extends `${infer Name}${"^" | "$" | "*"}=""`
  ? IsName<Name>
  : S extends `${infer Name}=""`
    ? IsName<Name>
    : IsName<S>;

/** Whether `S` is what may follow the first `[`: `"required]"`, `"required][target=\"\"]"`... */
type AreAttributes<S extends string> = S extends `${infer First}][${infer Others}`
  ? IsAttribute<First> extends true
    ? AreAttributes<Others>
    : false
  : S extends `${infer Only}]`
    ? IsAttribute<Only>
    : false;

/** Whether `S` is what `:not()` takes: `".done"` or `"[required]"`. */
type IsExcludable<S extends string> = S extends `.${infer Class}`
  ? IsName<Class>
  : S extends `[${infer Attribute}]`
    ? IsAttribute<Attribute>
    : false;

/** Whether `S` is what may follow the first `:not(`: `".done)"`, `".done):not([required])"`... */
type AreExclusions<S extends string> = S extends `${infer First}):not(${infer Others}`
  ? IsExcludable<First> extends true
    ? AreExclusions<Others>
    : false
  : S extends `${infer Only})`
    ? IsExcludable<Only>
    : false;

/** Whether `S` is a kind, and an id, classes and attributes if needed. */
type IsPlainPart<S extends string> = S extends `${infer Start}[${infer Attributes}`
  ? AreAttributes<Attributes> extends true
    ? IsPlainPart<Start>
    : false
  : KindNameOf<S> extends infer Kind extends ElementKind
    ? S extends `${Kind}${infer Details}`
      ? AreDetails<Details>
      : false
    : false;

type IsPart<S extends string> = S extends `${infer Start}:not(${infer Exclusions}`
  ? AreExclusions<Exclusions> extends true
    ? IsPlainPart<Start>
    : false
  : IsPlainPart<S>;

/** Whether each part of `S` is right. All of them have a kind, so any separator can come next. */
type AreParts<S extends string> = S extends `${infer First}${", " | " > "}${infer Others}`
  ? AreParts<First> extends true
    ? AreParts<Others>
    : false
  : S extends `${infer First} ${infer Others}`
    ? IsPart<First> extends true
      ? AreParts<Others>
      : false
    : IsPart<S>;

type LastPartOf<S extends string> = S extends `${string} ${infer Others}` ? LastPartOf<Others> : S;

/** The kind of the last part of each selector of a list. */
type LastKindsOf<S extends string> = S extends `${infer First}, ${infer Others}`
  ? KindNameOf<LastPartOf<First>> | LastKindsOf<Others>
  : KindNameOf<LastPartOf<S>>;

/**
 * `S` itself when it is one of the CSS selectors that a page knows, e.g. `"ul#tasks > li.done"`.
 * Anything else is an error of TypeScript that shows it.
 *
 * Each part is a kind, then an id, classes, attributes and `:not()` if needed, in this order. A space means
 * "inside", `" > "` "directly inside", and `", "` separates several selectors.
 */
export type ElementSelector<S extends string> =
  AreParts<WithoutValues<S>> extends true ? S : `Not a selector such as "ul#tasks > li.done": ${S}`;

/**
 * `S` itself when it is a kind and an id, e.g. `"input#name"`. Anything else is an error of
 * TypeScript that shows it.
 */
export type ElementIdSelector<S extends string> = S extends `${ElementKind}#${infer Id}`
  ? IsName<Id> extends true
    ? S
    : `Not a kind and an id such as "input#name": ${S}`
  : `Not a kind and an id such as "input#name": ${S}`;

/** The kind of what a selector finds: that of its last part. A list can find several kinds. */
export type SelectedKind<S extends string> = Extract<LastKindsOf<WithoutValues<S>>, ElementKind>;
