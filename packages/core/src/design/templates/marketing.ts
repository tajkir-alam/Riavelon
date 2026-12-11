import { brandMark, by, decor, documentOf, ellipse, eyebrow, headline, linear, photo, pill, radial, rect, stack, svg, text, textHeight } from "./kit";
import { defineTemplate } from "./types";

export const boldAnnouncement = defineTemplate({
  id: "bold-announcement",
  name: "Bold Announcement",
  description: "Dark, glowing statement layout for news, updates and big reveals.",
  category: "announcement",
  slots: [
    { key: "eyebrow", label: "Label", kind: "text", default: "Big news", maxLength: 28 },
    { key: "headline", label: "Headline", kind: "text", default: "Something new is coming your way", required: true, maxLength: 80, multiline: true },
    { key: "body", label: "Supporting line", kind: "text", default: "We have been working on this for months and we cannot wait for you to see it.", maxLength: 180, multiline: true },
    { key: "cta", label: "Call to action", kind: "text", default: "Learn more →", maxLength: 32 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const big = Math.max(W, H);
    const size = by(f, { square: { head: 10.5, body: 3.6 }, story: { head: 12, body: 4 }, landscape: { head: 10, body: 3.4 } });
    const width = by(f, { square: W - 2 * P, landscape: (W - 2 * P) * 0.66 });
    const top = P + 13 * u;
    const [eyeB, headB, bodyB, ctaB] = stack(
      { x: P, y: top, w: width, h: H - top - P },
      [5.6 * u, textHeight(s.headline, { fontSize: size.head * u, width, lineHeight: 1.02, maxLines: 4 }), textHeight(s.body, { fontSize: size.body * u, width, lineHeight: 1.4, maxLines: 5 }), 5 * u],
      3 * u,
      by(f, { square: "end", story: "center", landscape: "end" }),
    );
    return documentOf(f, "$dark", [
      ellipse({ x: W * 0.35, y: -big * 0.4, w: big * 0.95, h: big * 0.95 }, radial("$primary@0.6", "$primary@0"), { name: "Glow" }),
      ellipse({ x: -big * 0.4, y: H - big * 0.5, w: big * 0.9, h: big * 0.9 }, radial("$accent@0.35", "$accent@0"), { name: "Glow" }),
      { ...svg({ x: W - P - 24 * u, y: P, w: 24 * u, h: 24 * u }, decor.dots(8, 8, "$light")), opacity: 0.22 },
      brandMark(kit, { x: P, y: P, w: 36 * u, h: 6 * u }, "$light"),
      pill({ x: eyeB.x, y: eyeB.y, h: eyeB.h, maxW: width }, s.eyebrow, { fill: "$primary@0.22", color: "$light", stroke: "$primary@0.7", strokeWidth: 0.25 * u, slot: "eyebrow", name: "Label" }),
      headline(headB, s.headline, { fontSize: size.head * u, slot: "headline", verticalAlign: "bottom" }),
      text(bodyB, s.body, { fontSize: size.body * u, fill: "$light@0.72", lineHeight: 1.4, slot: "body", name: "Body", verticalAlign: "top" }),
      text(ctaB, s.cta, { fontSize: 3.4 * u, fontWeight: 700, fill: "$accent", slot: "cta", name: "Call to action" }),
      rect({ x: 0, y: H - 1.1 * u, w: W, h: 1.1 * u }, linear(0, "$primary", "$accent", "$secondary"), { name: "Aurora bar" }),
    ]);
  },
});

export const flashSale = defineTemplate({
  id: "flash-sale",
  name: "Flash Sale",
  description: "Loud discount layout with a product photo, offer, deadline and promo code.",
  category: "promo",
  slots: [
    { key: "eyebrow", label: "Label", kind: "text", default: "Limited time", maxLength: 24 },
    { key: "discount", label: "Offer", kind: "text", default: "40% off", required: true, maxLength: 14 },
    { key: "headline", label: "Headline", kind: "text", default: "The weekend flash sale", maxLength: 60, multiline: true },
    { key: "details", label: "Details", kind: "text", default: "On everything in store. Ends Sunday at midnight.", maxLength: 120, multiline: true },
    { key: "code", label: "Promo code", kind: "text", default: "WEEKEND40", maxLength: 16 },
    { key: "photo", label: "Product photo", kind: "image", default: "" },
    { key: "background", label: "Background", kind: "color", default: "$primary" },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const story = f.layout === "story";
    const landscape = f.layout === "landscape";
    const d = W * by(f, { square: 0.56, portrait: 0.62, landscape: 0 });
    const photoBox = story ? { x: 0, y: 0, w: W, h: H * 0.44 } : landscape ? { x: W * 0.56, y: 0, w: W * 0.44, h: H } : { x: W - d * 0.72, y: H - d * 0.72, w: d, h: d };
    const region = story
      ? { x: P, y: H * 0.44 + 6 * u, w: W - 2 * P, h: H * 0.56 - 6 * u - P }
      : landscape
        ? { x: P, y: P, w: W * 0.5 - P, h: H - 2 * P }
        : { x: P, y: P + 10 * u, w: W * 0.54 - P, h: H - 2 * P - 10 * u };
    const fs = by(f, { square: 14, story: 16, landscape: 13 }) * u;
    const heights = [
      4 * u,
      textHeight(s.discount, { fontSize: fs, width: region.w, lineHeight: 0.9, uppercase: true, maxLines: 3 }),
      textHeight(s.headline, { fontSize: 5.6 * u, width: region.w, lineHeight: 1.05, maxLines: 3 }),
      textHeight(s.details, { fontSize: 3.2 * u, width: region.w, lineHeight: 1.4, maxLines: 4 }),
      7 * u,
    ];
    const [eyeB, discB, headB, detB, codeB] = stack(region, heights, 2.6 * u, landscape || story ? "center" : "start");
    const codeLabelW = 15 * u;
    return documentOf(f, s.background, [
      !story && !landscape && ellipse({ x: photoBox.x - 4 * u, y: photoBox.y - 4 * u, w: d + 8 * u, h: d + 8 * u }, "transparent", { stroke: "$light@0.4", strokeWidth: 0.3 * u, name: "Ring" }),
      photo(photoBox, s.photo, "photo", story || landscape ? {} : { radius: d / 2, stroke: "$light", strokeWidth: 1.2 * u, placeholder: linear(135, "$accent", "$secondary") }),
      story && rect({ x: 0, y: H * 0.44 - 0.8 * u, w: W, h: 1.6 * u }, "$dark", { name: "Divider" }),
      brandMark(kit, { x: P, y: P, w: 32 * u, h: 5.4 * u }, story ? "$light" : "$light"),
      eyebrow(eyeB, s.eyebrow, { fontSize: 3 * u, fill: "$light@0.85", slot: "eyebrow" }),
      { ...svg({ x: region.x + region.w - 8 * u, y: eyeB.y - u, w: 7 * u, h: 7 * u }, decor.sparkle("$light")), opacity: 0.9 },
      headline(discB, s.discount, { fontSize: fs, lineHeight: 0.9, uppercase: true, slot: "discount", name: "Offer", verticalAlign: "top" }),
      headline(headB, s.headline, { fontSize: 5.6 * u, fontWeight: 700, lineHeight: 1.05, slot: "headline", verticalAlign: "top" }),
      text(detB, s.details, { fontSize: 3.2 * u, fill: "$light@0.82", lineHeight: 1.4, slot: "details", name: "Details", verticalAlign: "top" }),
      Boolean(s.code.trim()) && text({ x: codeB.x, y: codeB.y, w: codeLabelW, h: codeB.h }, "Use code", { fontSize: 2.8 * u, fontWeight: 600, fill: "$light@0.85", uppercase: true, letterSpacing: 0.12, name: "Code label" }),
      pill({ x: codeB.x + codeLabelW, y: codeB.y, h: codeB.h, maxW: region.w - codeLabelW }, s.code, { fill: "$dark", color: "$light", slot: "code", letterSpacing: 0.2, name: "Promo code" }),
    ]);
  },
});

export const launchDay = defineTemplate({
  id: "launch-day",
  name: "Launch Day",
  description: "Vibrant aurora gradient for launches, releases and openings.",
  category: "launch",
  slots: [
    { key: "status", label: "Status", kind: "text", default: "Now live", maxLength: 20 },
    { key: "product", label: "What is launching", kind: "text", default: "Introducing Version 2", required: true, maxLength: 48, multiline: true },
    { key: "tagline", label: "Tagline", kind: "text", default: "Everything you loved, now twice as fast and beautifully simple.", maxLength: 120, multiline: true },
    { key: "url", label: "Link", kind: "text", default: "yourbrand.com/launch", maxLength: 40 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const big = Math.max(W, H) * 1.15;
    const fs = by(f, { square: 12.5, story: 14, landscape: 11 }) * u;
    const region = { x: P, y: P + 10 * u, w: W - 2 * P, h: H - 2 * P - 10 * u };
    const textW = by(f, { square: region.w, landscape: region.w * 0.8 });
    const heights = [6 * u, textHeight(s.product, { fontSize: fs, width: textW, lineHeight: 1.02, maxLines: 3 }), textHeight(s.tagline, { fontSize: 3.8 * u, width: textW, lineHeight: 1.4, maxLines: 4 }), 6.4 * u];
    const [statusB, productB, tagB, urlB] = stack({ ...region, x: (W - textW) / 2, w: textW }, heights, 3.4 * u, "center");
    return documentOf(f, linear(135, "$primary", "$accent", "$secondary"), [
      { ...svg({ x: (W - big) / 2, y: (H - big) / 2, w: big, h: big }, decor.rings(7, "$light", 1.2), "Rings"), opacity: 0.22 },
      ellipse({ x: -W * 0.2, y: -H * 0.25, w: W * 0.8, h: W * 0.8 }, radial("$light@0.28", "$light@0"), { name: "Glow" }),
      { ...svg({ x: W * 0.82, y: H * 0.16, w: 6 * u, h: 6 * u }, decor.sparkle("$light")), opacity: 0.85 },
      { ...svg({ x: W * 0.12, y: H * 0.78, w: 4.4 * u, h: 4.4 * u }, decor.sparkle("$light")), opacity: 0.7 },
      brandMark(kit, { x: W / 2 - 20 * u, y: P, w: 40 * u, h: 5.6 * u }, "$light", "center"),
      pill({ x: W / 2, y: statusB.y, h: statusB.h, align: "center" }, s.status, { fill: "$light", color: "$dark", slot: "status", name: "Status" }),
      headline(productB, s.product, { fontSize: fs, align: "center", fill: "$light", slot: "product", name: "Product", shadow: { color: "$dark@0.25", blur: 4 * u, x: 0, y: u } }),
      text(tagB, s.tagline, { fontSize: 3.8 * u, fill: "$light@0.92", align: "center", lineHeight: 1.4, slot: "tagline", name: "Tagline", verticalAlign: "top" }),
      pill({ x: W / 2, y: urlB.y, h: urlB.h, align: "center", maxW: textW }, s.url, { fill: "$light@0.14", color: "$light", stroke: "$light@0.6", strokeWidth: 0.25 * u, uppercase: false, fontWeight: 600, slot: "url", name: "Link" }),
    ]);
  },
});

export const productSpotlight = defineTemplate({
  id: "product-spotlight",
  name: "Product Spotlight",
  description: "Clean, light showcase for a single product with price and call to action.",
  category: "product",
  slots: [
    { key: "photo", label: "Product photo", kind: "image", default: "" },
    { key: "badge", label: "Badge", kind: "text", default: "New", maxLength: 16 },
    { key: "name", label: "Product name", kind: "text", default: "The Everyday Tote", required: true, maxLength: 48, multiline: true },
    { key: "price", label: "Price", kind: "text", default: "$49", maxLength: 14 },
    { key: "description", label: "Description", kind: "text", default: "Hand-stitched canvas, built to carry your whole day.", maxLength: 140, multiline: true },
    { key: "cta", label: "Call to action", kind: "text", default: "Shop now", maxLength: 24 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const shadow = { color: "$dark@0.18", blur: 5 * u, x: 0, y: 1.6 * u };
    const decoration = [
      ellipse({ x: W * 0.4, y: -H * 0.2, w: Math.max(W, H) * 0.8, h: Math.max(W, H) * 0.8 }, "$primary@0.1", { name: "Blob" }),
      { ...svg({ x: P - 2 * u, y: H - P - 16 * u, w: 16 * u, h: 16 * u }, decor.dots(6, 6, "$dark")), opacity: 0.12 },
    ];

    if (landscape) {
      const photoBox = { x: P, y: P, w: W * 0.48 - P, h: H - 2 * P };
      const region = { x: W * 0.54, y: P, w: W * 0.46 - P, h: H - 2 * P };
      const nameH = textHeight(s.name, { fontSize: 8 * u, width: region.w, lineHeight: 1.02, maxLines: 3 });
      const descH = textHeight(s.description, { fontSize: 3.2 * u, width: region.w, lineHeight: 1.45, maxLines: 5 });
      const [brandB, badgeB, nameB, priceB, descB, ctaB] = stack(region, [4.6 * u, 5.4 * u, nameH, 9 * u, descH, 6.4 * u], 2.6 * u, "center");
      return documentOf(f, "$light", [
        decoration,
        photo(photoBox, s.photo, "photo", { radius: 3 * u, shadow }),
        brandMark(kit, { ...brandB, w: Math.min(brandB.w, 30 * u) }, "$dark"),
        pill({ x: badgeB.x, y: badgeB.y, h: badgeB.h }, s.badge, { fill: "$accent", color: "$dark", slot: "badge", name: "Badge" }),
        headline(nameB, s.name, { fontSize: 8 * u, fill: "$dark", slot: "name", name: "Product name", verticalAlign: "bottom" }),
        headline(priceB, s.price, { fontSize: 7 * u, fill: "$primary", slot: "price", name: "Price", verticalAlign: "top" }),
        text(descB, s.description, { fontSize: 3.2 * u, fill: "$dark@0.7", lineHeight: 1.45, slot: "description", name: "Description", verticalAlign: "top" }),
        pill({ x: ctaB.x, y: ctaB.y, h: ctaB.h }, s.cta, { fill: "$dark", color: "$light", uppercase: false, slot: "cta", name: "Call to action" }),
      ]);
    }

    const story = f.layout === "story";
    const top = story ? P + 10 * u : P;
    const photoH = H * by(f, { square: 0.56, portrait: 0.58, story: 0.52, landscape: 0 });
    const photoBox = { x: P, y: top, w: W - 2 * P, h: photoH };
    const region = { x: P, y: top + photoH + 4 * u, w: W - 2 * P, h: H - top - photoH - 4 * u - P };
    const [rowB, descB, ctaB] = stack(region, [9 * u, 9 * u, 6.4 * u], 2.4 * u, story ? "center" : "start");
    return documentOf(f, "$light", [
      decoration,
      story && brandMark(kit, { x: P, y: P, w: 34 * u, h: 5.6 * u }, "$dark"),
      photo(photoBox, s.photo, "photo", { radius: 3 * u, shadow }),
      pill({ x: P + 3 * u, y: top + 3 * u, h: 5.4 * u }, s.badge, { fill: "$accent", color: "$dark", slot: "badge", name: "Badge" }),
      headline({ ...rowB, w: rowB.w * 0.68 }, s.name, { fontSize: 6.6 * u, fill: "$dark", slot: "name", name: "Product name" }),
      headline({ x: rowB.x + rowB.w * 0.7, y: rowB.y, w: rowB.w * 0.3, h: rowB.h }, s.price, { fontSize: 7.4 * u, fill: "$primary", align: "right", slot: "price", name: "Price" }),
      text(descB, s.description, { fontSize: 3.2 * u, fill: "$dark@0.7", lineHeight: 1.45, slot: "description", name: "Description", verticalAlign: "top" }),
      pill({ x: ctaB.x, y: ctaB.y, h: ctaB.h }, s.cta, { fill: "$dark", color: "$light", uppercase: false, slot: "cta", name: "Call to action" }),
      !story && brandMark(kit, { x: W - P - 30 * u, y: ctaB.y + ctaB.h * 0.1, w: 30 * u, h: ctaB.h * 0.8 }, "$dark", "right"),
    ]);
  },
});

export const eventPoster = defineTemplate({
  id: "event-poster",
  name: "Event Poster",
  description: "Full-bleed photo poster with a date block, venue details and RSVP button.",
  category: "event",
  slots: [
    { key: "photo", label: "Background photo", kind: "image", default: "" },
    { key: "day", label: "Day", kind: "text", default: "18", maxLength: 3 },
    { key: "month", label: "Month", kind: "text", default: "Oct", maxLength: 5 },
    { key: "title", label: "Event name", kind: "text", default: "Summer Rooftop Social", required: true, maxLength: 60, multiline: true },
    { key: "details", label: "Time & place", kind: "text", default: "7:00 PM · The Garden Terrace", maxLength: 80, multiline: true },
    { key: "cta", label: "Call to action", kind: "text", default: "Reserve your spot", maxLength: 28 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const overlay = landscape
      ? linear(0, "$dark@0.94", "$dark@0.6", "$dark@0.05")
      : linear(90, "$dark@0.2", "$dark@0.35", "$dark@0.94");
    const dateW = 15 * u;
    const dateH = 17 * u;
    const region = landscape ? { x: P, y: P + 9 * u, w: W * 0.52, h: H - 2 * P - 9 * u } : { x: P, y: P + dateH + 4 * u, w: W - 2 * P, h: H - 2 * P - dateH - 4 * u };
    const titleSize = by(f, { square: 9.5, story: 11, landscape: 9 }) * u;
    const titleH = textHeight(s.title, { fontSize: titleSize, width: region.w, lineHeight: 1.02, maxLines: 4 });
    const [dateSlot, titleB, detB, ctaB] = landscape
      ? stack(region, [dateH, titleH, 7 * u, 7 * u], 3 * u, "center")
      : [{ x: W - P - dateW, y: P, w: dateW, h: dateH }, ...stack(region, [titleH, 7 * u, 7 * u], 3 * u, "end")];
    const dateB = { x: dateSlot.x, y: dateSlot.y, w: dateW, h: dateH };
    return documentOf(f, "$dark", [
      photo({ x: 0, y: 0, w: W, h: H }, s.photo, "photo", { placeholder: linear(150, "$primary", "$accent", "$dark") }),
      rect({ x: 0, y: 0, w: W, h: H }, overlay, { name: "Shade" }),
      brandMark(kit, { x: P, y: P, w: 34 * u, h: 5.6 * u }, "$light"),
      rect(dateB, "$primary", { radius: 2.4 * u, name: "Date block", shadow: { color: "$dark@0.35", blur: 4 * u, x: 0, y: u } }),
      headline({ x: dateB.x, y: dateB.y + dateH * 0.1, w: dateW, h: dateH * 0.58 }, s.day, { fontSize: 9 * u, align: "center", fill: "$light", slot: "day", name: "Day" }),
      eyebrow({ x: dateB.x, y: dateB.y + dateH * 0.66, w: dateW, h: dateH * 0.22 }, s.month, { fontSize: 3 * u, align: "center", fill: "$light", fontWeight: 700, slot: "month", name: "Month" }),
      headline(titleB, s.title, { fontSize: titleSize, slot: "title", name: "Event name", verticalAlign: "bottom" }),
      rect({ x: detB.x, y: detB.y + detB.h * 0.2, w: 0.6 * u, h: detB.h * 0.6 }, "$accent", { name: "Accent line" }),
      text({ ...detB, x: detB.x + 2.6 * u, w: detB.w - 2.6 * u }, s.details, { fontSize: 3.6 * u, fontWeight: 500, fill: "$light@0.9", slot: "details", name: "Details" }),
      pill({ x: ctaB.x, y: ctaB.y, h: ctaB.h }, s.cta, { fill: "$light", color: "$dark", uppercase: false, slot: "cta", name: "Call to action" }),
    ]);
  },
});
