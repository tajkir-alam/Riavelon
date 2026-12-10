import type { z } from "zod";
import type { PlatformId } from "../domain";
import type { AdapterInfo } from "./catalog";

export type PublishMedia = {
  id: string;
  kind: "image" | "video";
  mime: string;
  name: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  /** Time-limited URL third parties can download (Instagram, Threads, webhooks). */
  url(): Promise<string>;
  bytes(): Promise<Buffer>;
};

export type PublishContext<C> = {
  credentials: C;
  text: string;
  media: PublishMedia[];
  platform: PlatformId;
  handle: string;
  post: { id: string; title: string; hashtags: string[] };
  /** Stable per post+channel so retried requests don't double-post where the API supports it. */
  idempotencyKey: string;
  signal?: AbortSignal;
};

export type PublishOutcome = { url?: string; externalId?: string; manual?: boolean };
export type VerifyOutcome = { handle: string; name?: string };

export type ChannelAdapter = AdapterInfo & {
  verify(credentials: Record<string, string>, signal?: AbortSignal): Promise<VerifyOutcome>;
  publish(ctx: PublishContext<Record<string, string>>): Promise<PublishOutcome>;
};

export type AdapterImpl<S extends z.ZodType<Record<string, string>>> = {
  schema: S;
  verify(credentials: z.infer<S>, signal?: AbortSignal): Promise<VerifyOutcome>;
  publish(ctx: PublishContext<z.infer<S>>): Promise<PublishOutcome>;
};
