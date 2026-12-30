import type { IElement } from "../src/index.ts";
import type { IDomElement } from "../src/dom.ts";
import { readAttribute, writeAttribute } from "../src/held-attributes.ts";
import { origins } from "../src/origins.ts";

const domOf = (element: Pick<IElement, "prepareSwap">): IDomElement => origins.get(element)!.dom;

/** The text of an attribute, as HTML has it, or `undefined`. */
export const attributeOf = (
  element: Pick<IElement, "prepareSwap">,
  name: string,
): string | undefined => readAttribute(domOf(element), name) ?? undefined;

/** Writes an attribute as HTML would, or removes it with `undefined`. */
export const setAttribute = (
  element: Pick<IElement, "prepareSwap">,
  name: string,
  value: string | undefined,
): void => writeAttribute(domOf(element), name, value ?? null);
