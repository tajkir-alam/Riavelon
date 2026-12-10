import type { DesignElement } from "../types";
import { brandMark, by, decor, documentOf, ellipse, eyebrow, headline, linear, photo, pill, radial, rect, stack, svg, text, textHeight } from "./kit";
import { defineTemplate } from "./types";

export const weAreHiring = defineTemplate({
  id: "we-are-hiring",
  name: "We're Hiring",
  description: "Recruiting post with an echoing headline, role, perks and how to apply.",
  category: "hiring",
  slots: [
    { key: "headline", label: "Headline", kind: "text", default: "We're hiring", required: true, maxLength: 24 },
    { key: "role", label: "Role", kind: "text", default: "Senior Product Designer", maxLength: 60, multiline: true },
    { key: "perks", label: "Perks", kind: "text", default: "Remote · Full-time · Competitive salary", maxLength: 100, multiline: true },
    { key: "cta", label: "How to apply", kind: "text", default: "Apply at yourbrand.com/careers", maxLength: 48 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const width = by(f, { square: W - 2 * P, landscape: W * 0.68 });
    const fs = by(f, { square: 11, story: 13, landscape: 11 }) * u;
    const region = { x: P, y: P + 10 * u, w: width, h: H - 2 * P - 10 * u };
    const heights = [
      textHeight(s.headline, { fontSize: fs, width, lineHeight: 1.02, uppercase: true, maxLines: 2 }),
      textHeight(s.role, { fontSize: 5.6 * u, width, lineHeight: 1.1, maxLines: 3 }),
      textHeight(s.perks, { fontSize: 3.4 * u, width, lineHeight: 1.4, maxLines: 3 }),
      7 * u,
    ];
    const [headB, roleB, perksB, ctaB] = stack(region, heights, 3 * u, "end");
    const echoes = Math.max(0, Math.min(4, Math.floor((headB.y - P - 8 * u) / headB.h)));
    const echo: DesignElement[] = Array.from({ length: echoes }, (_, i) => ({
      ...headline({ ...headB, y: headB.y - (i + 1) * headB.h }, s.headline, { fontSize: fs, uppercase: true, fill: "transparent", stroke: "$primary", strokeWidth: 0.25 * u, slot: "headline", name: `Echo ${i + 1}`, verticalAlign: "bottom" }),
      opacity: 0.55 - i * 0.13,
    }));
    return documentOf(f, "$dark", [
      ellipse({ x: W * 0.4, y: H * 0.3, w: Math.max(W, H), h: Math.max(W, H) }, radial("$primary@0.4", "$primary@0"), { name: "Glow" }),
      brandMark(kit, { x: P, y: P, w: 32 * u, h: 5.4 * u }, "$light"),
      echo,
      headline(headB, s.headline, { fontSize: fs, uppercase: true, slot: "headline", verticalAlign: "bottom" }),
      headline(roleB, s.role, { fontSize: 5.6 * u, fontWeight: 700, fill: "$accent", lineHeight: 1.1, slot: "role", name: "Role", verticalAlign: "top" }),
      text(perksB, s.perks, { fontSize: 3.4 * u, fill: "$light@0.78", lineHeight: 1.4, slot: "perks", name: "Perks", verticalAlign: "top" }),
      pill({ x: ctaB.x, y: ctaB.y, h: ctaB.h, maxW: width }, s.cta, { fill: linear(0, "$primary", "$accent"), color: "$light", uppercase: false, slot: "cta", name: "How to apply" }),
    ]);
  },
});

export const minimalPhoto = defineTemplate({
  id: "minimal-photo",
  name: "Minimal Photo",
  description: "Gallery-style photo with a quiet caption. Lets the picture do the talking.",
  category: "photo",
  slots: [
    { key: "photo", label: "Photo", kind: "image", default: "", required: true },
    { key: "label", label: "Label", kind: "text", default: "Behind the scenes", maxLength: 32 },
    { key: "caption", label: "Caption", kind: "text", default: "Slow mornings at the studio", maxLength: 80, multiline: true },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    if (f.layout === "landscape") {
      const photoBox = { x: W * 0.42, y: P, w: W * 0.58 - P, h: H - 2 * P };
      const colW = W * 0.42 - 2 * P;
      const [brandB, labelB, captionB] = stack({ x: P, y: P, w: colW, h: H - 2 * P }, [5 * u, 4 * u, textHeight(s.caption, { fontSize: 6 * u, width: colW, lineHeight: 1.12, maxLines: 5 })], 3 * u, "center");
      return documentOf(f, "$light", [
        photo(photoBox, s.photo, "photo", { radius: 2 * u }),
        brandMark(kit, { ...brandB, w: Math.min(brandB.w, 30 * u) }, "$dark"),
        eyebrow(labelB, s.label, { fontSize: 2.8 * u, fill: "$primary", slot: "label", name: "Label" }),
        headline(captionB, s.caption, { fontSize: 6 * u, fontWeight: 600, fill: "$dark", lineHeight: 1.12, slot: "caption", name: "Caption", verticalAlign: "top" }),
      ]);
    }
    const photoH = H * by(f, { square: 0.7, portrait: 0.72, story: 0.74, landscape: 0 });
    const photoBox = { x: P, y: P, w: W - 2 * P, h: photoH };
    const below = { x: P, y: P + photoH + 3.5 * u, w: W - 2 * P, h: H - 2 * P - photoH - 3.5 * u };
    const [labelB, captionB] = stack({ ...below, w: below.w * 0.66 }, [3.6 * u, 12 * u], 1.6 * u, "start");
    return documentOf(f, "$light", [
      photo(photoBox, s.photo, "photo", { radius: 2 * u }),
      eyebrow(labelB, s.label, { fontSize: 2.6 * u, fill: "$primary", slot: "label", name: "Label" }),
      headline(captionB, s.caption, { fontSize: 5 * u, fontWeight: 600, fill: "$dark", lineHeight: 1.12, slot: "caption", name: "Caption", verticalAlign: "top" }),
      brandMark(kit, { x: W - P - 26 * u, y: below.y, w: 26 * u, h: 4.6 * u }, "$dark", "right"),
    ]);
  },
});

export const seasonalGreeting = defineTemplate({
  id: "seasonal-greeting",
  name: "Seasonal Greeting",
  description: "Festive greeting with confetti for holidays, anniversaries and celebrations.",
  category: "holiday",
  slots: [
    { key: "greeting", label: "Greeting", kind: "text", default: "Happy Holidays", required: true, maxLength: 36, multiline: true },
    { key: "message", label: "Message", kind: "text", default: "Thank you for an incredible year. We can't wait to see you in the next one.", maxLength: 160, multiline: true },
    { key: "signature", label: "Signature", kind: "text", default: "", maxLength: 48, hint: "Leave empty to sign with your business name." },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const signature = s.signature.trim() || `— The ${kit.businessName.trim() || "whole"} team`;
    const band = H * by(f, { square: 0.28, story: 0.24, landscape: 0.3 });
    const width = by(f, { square: W - 2 * P, landscape: W * 0.7 });
    const greetSize = by(f, { square: 11, story: 13, landscape: 10 }) * u;
    const greetH = textHeight(s.greeting, { fontSize: greetSize * 1.1, width, lineHeight: 1.2, maxLines: 3 });
    const [greetB, msgB, sigB] = stack({ x: (W - width) / 2, y: band * 0.75, w: width, h: H - band * 1.5 }, [greetH, textHeight(s.message, { fontSize: 3.6 * u, width, lineHeight: 1.45, maxLines: 4 }), 7 * u], 3 * u, "center");
    const colors = ["$accent", "$secondary", "$light", "#FFD166"];
    return documentOf(f, radial("$primary", "$dark"), [
      svg({ x: 0, y: 0, w: W, h: band }, decor.confetti(11, colors, W / band), "Confetti"),
      svg({ x: 0, y: H - band, w: W, h: band }, decor.confetti(29, colors, W / band), "Confetti"),
      { ...svg({ x: greetB.x + greetB.w * 0.08, y: greetB.y - 4 * u, w: 6 * u, h: 6 * u }, decor.sparkle("#FFD166")), opacity: 0.9 },
      headline(greetB, s.greeting, { fontFamily: "Pacifico", fontWeight: 400, fontSize: greetSize, align: "center", lineHeight: 1.2, letterSpacing: 0, slot: "greeting", name: "Greeting", shadow: { color: "$dark@0.35", blur: 3 * u, x: 0, y: 0.6 * u } }),
      text(msgB, s.message, { fontSize: 3.6 * u, fill: "$light@0.88", align: "center", lineHeight: 1.45, slot: "message", name: "Message", verticalAlign: "top" }),
      text(sigB, signature, { fontFamily: "Caveat", fontSize: 5 * u, fontWeight: 600, fill: "#FFD166", align: "center", slot: "signature", name: "Signature" }),
    ]);
  },
});

export const boldThumbnail = defineTemplate({
  id: "bold-thumbnail",
  name: "Bold Thumbnail",
  description: "High-contrast cover with a tilted kicker, made for YouTube and Reels covers.",
  category: "thumbnail",
  slots: [
    { key: "photo", label: "Photo", kind: "image", default: "" },
    { key: "kicker", label: "Kicker", kind: "text", default: "New", maxLength: 16 },
    { key: "headline", label: "Headline", kind: "text", default: "How we doubled our reach in 30 days", required: true, maxLength: 60, multiline: true },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const photoBox = landscape ? { x: W * 0.44, y: 0, w: W * 0.56, h: H } : { x: 0, y: 0, w: W, h: H * 0.56 };
    const fade = landscape
      ? rect({ x: W * 0.44, y: 0, w: W * 0.3, h: H }, linear(0, "$dark", "$dark@0"), { name: "Fade" })
      : rect({ x: 0, y: H * 0.3, w: W, h: H * 0.26 + 1 }, linear(90, "$dark@0", "$dark"), { name: "Fade" });
    const region = landscape ? { x: P, y: P, w: W * 0.5 - P, h: H - 2 * P } : { x: P, y: H * 0.5, w: W - 2 * P, h: H * 0.5 - P };
    const [kickB, headB, arrowB] = stack(region, [7 * u, by(f, { square: 30, story: 44, landscape: 50 }) * u, 6 * u], 3 * u, "center");
    const kicker = pill({ x: kickB.x, y: kickB.y, h: kickB.h }, s.kicker, { fill: "$accent", color: "$dark", slot: "kicker", name: "Kicker", letterSpacing: 0.08 }).map((el) => ({ ...el, rotation: -4 }));
    return documentOf(f, "$dark", [
      photo(photoBox, s.photo, "photo", { placeholder: linear(135, "$primary", "$secondary") }),
      fade,
      kicker,
      headline(headB, s.headline, { fontSize: by(f, { square: 9.5, story: 11, landscape: 11 }) * u, uppercase: true, lineHeight: 0.98, slot: "headline", shadow: { color: "$dark@0.6", blur: 3 * u, x: 0, y: 0.6 * u } }),
      svg({ x: arrowB.x, y: arrowB.y + arrowB.h * 0.1, w: arrowB.h * 2, h: arrowB.h * 0.8 }, decor.arrow("$accent"), "Arrow"),
      brandMark(kit, landscape ? { x: W - P - 26 * u, y: H - P - 5 * u, w: 26 * u, h: 5 * u } : { x: P, y: P, w: 30 * u, h: 5 * u }, "$light", landscape ? "right" : "left"),
      rect({ x: 0, y: H - 1.2 * u, w: W, h: 1.2 * u }, linear(0, "$primary", "$accent"), { name: "Bar" }),
    ]);
  },
});
