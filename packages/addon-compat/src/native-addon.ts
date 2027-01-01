import type { IAddon, INativeAddonHost } from "@solidora/web-page";
import { createCompatDocument, type ITranslation } from "./document.ts";
import { callListener } from "./events.ts";
import type { WithCompatApi } from "./types.ts";

/** The elements and the events of core's document are the browser's own: the code gets them. */
const AS_THEY_ARE: ITranslation = {
  of: (dom) => dom as unknown as Element,
  events: {
    send(event, listener) {
      callListener(listener, event as unknown as Event);
    },
  },
};

/**
 * Adds `page.compat.document` to a native page: it finds, creates and listens with core, and gives
 * the browser's own elements and events.
 * @returns The addon, for `use()`.
 */
export const addon = (): IAddon<WithCompatApi, INativeAddonHost> => ({
  name: "compat",
  attach: (host) => ({ compat: { document: createCompatDocument(host, AS_THEY_ARE) } }),
});
