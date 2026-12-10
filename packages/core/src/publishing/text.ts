import { PLATFORMS, type PlatformId, type PostVariants } from "../domain";

export const URL_RE = /\bhttps?:\/\/[^\s<>"'）)]+[^\s<>"'）).,!?;:]/gi;
export const HASHTAG_RE = /(^|[^\p{L}\p{N}_&/#])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu;
export const MENTION_RE = /(^|[^\p{L}\p{N}_@])@([A-Za-z0-9_](?:[A-Za-z0-9_.-]*[A-Za-z0-9_])?)/gu;

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

export function graphemes(text: string): string[] {
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}

export function hashtagsIn(text: string): string[] {
  return Array.from(text.matchAll(HASHTAG_RE), (m) => m[2].toLowerCase());
}

/** Same normalization the posts repo applies: no leading #, no spaces. */
export const normalizeHashtag = (tag: string) => tag.trim().replace(/^#+/, "").replace(/\s+/g, "");

const X_LIGHT_RANGES: [number, number][] = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];
const URL_WEIGHT = 23;

function xWeight(grapheme: string) {
  const code = grapheme.codePointAt(0) ?? 0;
  const light = X_LIGHT_RANGES.some(([a, b]) => code >= a && code <= b) && !/\p{Extended_Pictographic}/u.test(grapheme);
  return light ? 1 : 2;
}

function withoutUrls(text: string) {
  let urls = 0;
  const rest = text.replace(URL_RE, () => {
    urls += 1;
    return "";
  });
  return { urls, rest };
}

/** Length as each network counts it: X weighs CJK/emoji double and links as 23, Mastodon counts links as 23. */
export function measureText(text: string, platform: PlatformId): number {
  if (platform === "x") {
    const { urls, rest } = withoutUrls(text);
    return urls * URL_WEIGHT + graphemes(rest).reduce((sum, g) => sum + xWeight(g), 0);
  }
  if (platform === "mastodon") {
    const { urls, rest } = withoutUrls(text);
    return urls * URL_WEIGHT + graphemes(rest).length;
  }
  return graphemes(text).length;
}

export function textLimit(platform: PlatformId, mediaCount = 1) {
  if (platform === "telegram" && mediaCount === 0) return 4096;
  return PLATFORMS[platform].charLimit;
}

export type TextCheck = { length: number; limit: number; ok: boolean; hashtags: number; hashtagLimit: number };

export function checkText(text: string, platform: PlatformId, mediaCount = 1): TextCheck {
  const length = measureText(text, platform);
  const limit = textLimit(platform, mediaCount);
  return { length, limit, ok: length <= limit && text.trim().length > 0, hashtags: hashtagsIn(text).length, hashtagLimit: PLATFORMS[platform].hashtagLimit };
}

export type ComposableTextPost = { caption: string; variants: PostVariants; hashtags: string[] };

/** The exact text that goes out: the platform variant (or base caption) plus hashtags that aren't already in it. */
export function composeText(post: ComposableTextPost, platform: PlatformId): string {
  const body = (post.variants[platform]?.caption ?? "").trim() || post.caption.trim();
  const present = new Set(hashtagsIn(body));
  const room = Math.max(0, PLATFORMS[platform].hashtagLimit - present.size);
  const extra = [...new Set(post.hashtags.map(normalizeHashtag).filter(Boolean))]
    .filter((tag) => !present.has(tag.toLowerCase()))
    .slice(0, room)
    .map((tag) => `#${tag}`);
  return extra.length ? `${body}${body ? "\n\n" : ""}${extra.join(" ")}` : body;
}

export type TextProblem = { platform: PlatformId; message: string };

export function validatePostText(post: ComposableTextPost & { platforms: PlatformId[] }, mediaCount: number): TextProblem[] {
  const problems: TextProblem[] = [];
  for (const platform of post.platforms) {
    const text = composeText(post, platform);
    const check = checkText(text, platform, mediaCount);
    const label = PLATFORMS[platform].label;
    if (!text.trim() && mediaCount === 0) problems.push({ platform, message: `${label}: the post is empty.` });
    else if (check.length > check.limit) problems.push({ platform, message: `${label}: ${check.length}/${check.limit} characters — shorten it by ${check.length - check.limit}.` });
  }
  return problems;
}
