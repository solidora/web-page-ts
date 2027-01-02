// @ts-expect-error: it has no types, and @types/jsdom needs the DOM's, which the sources can't use.
import { JSDOM } from "jsdom";

/** What the tests use of a browser's window. */
export interface ITestWindow {
  readonly document: {
    readonly documentElement: ITestNode;
    readonly body: { innerHTML: string };
    getElementById(id: string): ITestNode;
    createElement(name: string): ITestNode;
    createElementNS(namespace: string, name: string): ITestNode;
    getSelection(): {
      toString: () => string;
      selectAllChildren(node: ITestNode): void;
      removeAllRanges(): void;
    };
    dispatchEvent(event: unknown): boolean;
  };
  dispatchEvent(event: unknown): boolean;
  innerWidth: number;
  readonly Event: new (type: string, init?: object) => unknown;
  readonly KeyboardEvent: new (type: string, init?: object) => unknown;
  readonly PointerEvent: new (type: string, init?: object) => unknown;
}

interface ITestNode {
  id: string;
  type: string;
  readonly lastChild: ITestNode;
  append(...children: unknown[]): void;
  dispatchEvent(event: unknown): boolean;
  setAttribute(name: string, value: string): void;
}

/** A browser's window with this body, whose `document` becomes the global one. */
export function openWindow(html: string): ITestWindow {
  const { window } = new JSDOM(`<!doctype html><body>${html}</body>`) as { window: ITestWindow };
  Object.assign(globalThis, { document: window.document });
  return window;
}

/** Leaves the global object as it is on a server. */
export function closeWindow(): void {
  Reflect.deleteProperty(globalThis, "document");
}
