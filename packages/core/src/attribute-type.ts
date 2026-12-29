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
