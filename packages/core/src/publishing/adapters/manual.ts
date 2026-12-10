import { z } from "zod";
import type { AdapterImpl } from "../types";

const schema = z.object({});

/** Nothing leaves Riavelon: the publisher drops the final text and media in the owner's Inbox. */
export const manual: AdapterImpl<typeof schema> = {
  schema,
  async verify() {
    return { handle: "Posted by you", name: "Manual hand-off" };
  },
  async publish() {
    return { manual: true };
  },
};
