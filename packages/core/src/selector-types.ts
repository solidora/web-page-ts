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

/** What comes before the id and the classes of a part. */
type KindNameOf<S extends string> = S extends `${infer Name}#${string}`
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

type IsPart<S extends string> =
  KindNameOf<S> extends infer Kind extends ElementKind
    ? S extends `${Kind}${infer Details}`
      ? AreDetails<Details>
      : false
    : false;

type IsSelector<S extends string> = S extends `${infer First} > ${infer Others}`
  ? IsSelector<First> extends true
    ? IsSelector<Others>
    : false
  : S extends `${infer First} ${infer Others}`
    ? IsPart<First> extends true
      ? IsSelector<Others>
      : false
    : IsPart<S>;

type LastPartOf<S extends string> = S extends `${string} ${infer Others}` ? LastPartOf<Others> : S;

/**
 * `S` itself when it is one of the CSS selectors that a page knows, e.g. `"ul#tasks > li.done"`.
 * Anything else is an error of TypeScript that shows it.
 *
 * Each part is a kind, then an id and classes if needed. A space means "inside", and `" > "`
 * "directly inside".
 */
export type ElementSelector<S extends string> =
  IsSelector<S> extends true ? S : `Not a selector such as "ul#tasks > li.done": ${S}`;

/**
 * `S` itself when it is a kind and an id, e.g. `"input#name"`. Anything else is an error of
 * TypeScript that shows it.
 */
export type ElementIdSelector<S extends string> = S extends `${ElementKind}#${infer Id}`
  ? IsName<Id> extends true
    ? S
    : `Not a kind and an id such as "input#name": ${S}`
  : `Not a kind and an id such as "input#name": ${S}`;

/** The kind of what a selector finds: that of its last part. */
export type SelectedKind<S extends string> =
  KindNameOf<LastPartOf<S>> extends infer Kind extends ElementKind ? Kind : never;
