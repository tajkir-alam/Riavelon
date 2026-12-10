import { describe, expect, it } from "vitest";
import { buildFacets } from "./adapters/bluesky";
import { escapeCommentary } from "./adapters/linkedin";
import { signWebhook, verifyWebhookSignature } from "./adapters/webhook";
import { oauthSignature } from "./adapters/x";
import { encodeChannelPlatform, parseChannelPlatform } from "./catalog";
import { checkText, composeText, hashtagsIn, measureText, validatePostText } from "./text";

const post = (caption: string, extra: Partial<Parameters<typeof composeText>[0]> = {}) => ({ caption, variants: {}, hashtags: [], ...extra });

describe("composeText", () => {
  it("prefers the platform variant over the base caption", () => {
    expect(composeText(post("Base", { variants: { x: { caption: "Short for X" } } }), "x")).toBe("Short for X");
    expect(composeText(post("Base", { variants: { x: { caption: "  " } } }), "x")).toBe("Base");
  });

  it("appends hashtags that are not already in the text, within the platform limit", () => {
    const p = post("Fresh bread at 7am #bakery", { hashtags: ["bakery", "#Morning", "local", "sourdough"] });
    expect(composeText(p, "x")).toBe("Fresh bread at 7am #bakery\n\n#Morning #local");
    expect(composeText(p, "instagram")).toBe("Fresh bread at 7am #bakery\n\n#Morning #local #sourdough");
    expect(composeText(p, "discord")).toBe("Fresh bread at 7am #bakery");
  });

  it("handles an empty caption with hashtags only", () => {
    expect(composeText(post("", { hashtags: ["one"] }), "instagram")).toBe("#one");
  });
});

describe("measureText", () => {
  it("counts links as 23 on X and Mastodon", () => {
    const text = "Read this https://example.com/a/very/long/path/that/keeps/going/on/and/on";
    expect(measureText(text, "x")).toBe("Read this ".length + 23);
    expect(measureText(text, "mastodon")).toBe("Read this ".length + 23);
    expect(measureText(text, "bluesky")).toBe(text.length);
  });

  it("weighs emoji and CJK double on X and counts graphemes elsewhere", () => {
    expect(measureText("hi 👋🏽", "x")).toBe(5);
    expect(measureText("こんにちは", "x")).toBe(10);
    expect(measureText("hi 👋🏽", "bluesky")).toBe(4);
  });

  it("flags text over the limit and allows longer Telegram messages without media", () => {
    const long = "a".repeat(281);
    expect(checkText(long, "x").ok).toBe(false);
    expect(checkText("a".repeat(2000), "telegram", 0).ok).toBe(true);
    expect(checkText("a".repeat(2000), "telegram", 1).ok).toBe(false);
  });
});

describe("validatePostText", () => {
  it("reports the overflow per platform", () => {
    const problems = validatePostText({ ...post("a".repeat(300)), platforms: ["x", "instagram"] }, 1);
    expect(problems).toEqual([{ platform: "x", message: "X: 300/280 characters — shorten it by 20." }]);
  });

  it("rejects empty posts without media", () => {
    expect(validatePostText({ ...post(""), platforms: ["bluesky"] }, 0)).toHaveLength(1);
    expect(validatePostText({ ...post(""), platforms: ["instagram"] }, 1)).toHaveLength(0);
  });
});

describe("hashtagsIn", () => {
  it("ignores anchors, numbers and html entities", () => {
    expect(hashtagsIn("#Launch day! Issue #42, see site.com/#faq &#39; #café")).toEqual(["launch", "café"]);
  });
});

describe("bluesky facets", () => {
  it("uses UTF-8 byte offsets", () => {
    const text = "Café ☕ https://riavelon.app #launch";
    const facets = buildFacets(text);
    const bytes = new TextEncoder().encode(text);
    const slice = (f: (typeof facets)[number]) => new TextDecoder().decode(bytes.slice(f.index.byteStart, f.index.byteEnd));
    expect(facets.map(slice)).toEqual(["https://riavelon.app", "#launch"]);
    expect(facets[1].features[0]).toEqual({ $type: "app.bsky.richtext.facet#tag", tag: "launch" });
  });
});

describe("linkedin commentary", () => {
  it("escapes reserved characters and keeps hashtags clickable", () => {
    expect(escapeCommentary("Big news (finally) #launch_day @team")).toBe("Big news \\(finally\\) {hashtag|\\#|launch_day} \\@team");
  });
});

describe("webhook signatures", () => {
  it("signs and verifies the timestamped body", () => {
    const header = signWebhook("super-secret-signing-key", '{"a":1}', 1_700_000_000);
    expect(header).toMatch(/^t=1700000000,v1=[0-9a-f]{64}$/);
    expect(verifyWebhookSignature("super-secret-signing-key", '{"a":1}', header, 300, 1_700_000_100)).toBe(true);
    expect(verifyWebhookSignature("super-secret-signing-key", '{"a":2}', header, 300, 1_700_000_100)).toBe(false);
    expect(verifyWebhookSignature("wrong-secret-signing-key", '{"a":1}', header, 300, 1_700_000_100)).toBe(false);
    expect(verifyWebhookSignature("super-secret-signing-key", '{"a":1}', header, 300, 1_700_001_000)).toBe(false);
  });
});

describe("x oauth 1.0a", () => {
  it("matches the reference signature from the X documentation", () => {
    const signature = oauthSignature({
      method: "POST",
      url: "https://api.twitter.com/1.1/statuses/update.json?include_entities=true",
      params: { status: "Hello Ladies + Gentlemen, a signed OAuth request!" },
      consumerKey: "xvz1evFS4wEEPTGEFPHBog",
      consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
      token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
      tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
      nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
      timestamp: 1318622958,
    });
    expect(signature).toBe("hCtSmYh+iHYCEqBWrE7C7hYmtUk=");
  });
});

describe("channel platform encoding", () => {
  it("round-trips native and generic adapters", () => {
    expect(encodeChannelPlatform("bluesky", "bluesky")).toBe("bluesky");
    expect(encodeChannelPlatform("webhook", "tiktok")).toBe("webhook:tiktok");
    expect(parseChannelPlatform("manual:tiktok")).toEqual({ adapter: "manual", platform: "tiktok" });
    expect(parseChannelPlatform("x")).toEqual({ adapter: "x", platform: "x" });
    expect(parseChannelPlatform("webhook")).toBeNull();
    expect(parseChannelPlatform("myspace")).toBeNull();
  });
});
