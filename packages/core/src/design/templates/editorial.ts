import { brandMark, by, decor, documentOf, ellipse, eyebrow, full, headline, inset, linear, photo, pill, radial, rect, stack, svg, text, textHeight } from "./kit";
import { defineTemplate } from "./types";

export const statementQuote = defineTemplate({
  id: "statement-quote",
  name: "Statement Quote",
  description: "Editorial quote card with a large quotation mark and attribution.",
  category: "quote",
  slots: [
    { key: "quote", label: "Quote", kind: "text", default: "The best marketing doesn't feel like marketing.", required: true, maxLength: 220, multiline: true },
    { key: "author", label: "Author", kind: "text", default: "Tom Fishburne", maxLength: 40 },
    { key: "role", label: "Author role", kind: "text", default: "Founder, Marketoonist", maxLength: 60 },
    { key: "background", label: "Background", kind: "color", default: "$light" },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const markW = 14 * u;
    const region = landscape
      ? { x: P + markW + 5 * u, y: P, w: W - 2 * P - markW - 5 * u, h: H - 2 * P - 8 * u }
      : { x: P, y: P + markW, w: W - 2 * P, h: H - 2 * P - markW - 10 * u };
    const quoteSize = by(f, { square: 6.4, story: 7.4, landscape: 5.8 }) * u;
    const quoteH = textHeight(s.quote, { fontSize: quoteSize, width: region.w, lineHeight: 1.22, maxLines: 10 });
    const [quoteB, dividerB, authorB, roleB] = stack(region, [quoteH, 0.6 * u, 4.6 * u, 4 * u], 2.6 * u, "center");
    return documentOf(f, s.background, [
      ellipse({ x: W - Math.max(W, H) * 0.35, y: H - Math.max(W, H) * 0.35, w: Math.max(W, H) * 0.6, h: Math.max(W, H) * 0.6 }, "$primary@0.1", { name: "Blob" }),
      rect(inset(full(f), P * 0.45), "transparent", { stroke: "$dark@0.1", strokeWidth: 0.2 * u, radius: 2 * u, name: "Frame" }),
      svg({ x: P, y: P, w: markW, h: markW * 0.8 }, decor.quote("$primary"), "Quote mark"),
      headline(quoteB, s.quote, { fontSize: quoteSize, fontWeight: 600, fill: "$dark", lineHeight: 1.22, letterSpacing: -0.01, slot: "quote", name: "Quote", verticalAlign: "bottom" }),
      rect({ x: dividerB.x, y: dividerB.y, w: 10 * u, h: dividerB.h }, linear(0, "$primary", "$accent"), { name: "Divider" }),
      text(authorB, s.author, { fontSize: 3.6 * u, fontWeight: 700, fill: "$dark", slot: "author", name: "Author" }),
      text(roleB, s.role, { fontSize: 3 * u, fill: "$dark@0.6", slot: "role", name: "Role", verticalAlign: "top" }),
      brandMark(kit, { x: W - P - 28 * u, y: H - P - 5 * u, w: 28 * u, h: 5 * u }, "$dark", "right"),
    ]);
  },
});

export const tipsCover = defineTemplate({
  id: "tips-cover",
  name: "Carousel Cover",
  description: "Scroll-stopping first slide for a tips carousel or guide.",
  category: "tips",
  slots: [
    { key: "label", label: "Label", kind: "text", default: "Save this post", maxLength: 24 },
    { key: "number", label: "Big number", kind: "text", default: "05", maxLength: 3 },
    { key: "title", label: "Title", kind: "text", default: "Ways to grow your audience this month", required: true, maxLength: 70, multiline: true },
    { key: "subtitle", label: "Subtitle", kind: "text", default: "A quick guide for small brands", maxLength: 80 },
    { key: "cta", label: "Swipe hint", kind: "text", default: "Swipe to learn", maxLength: 24 },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const numberBox = landscape
      ? { x: W * 0.55, y: P, w: W * 0.45 - P, h: H - 2 * P }
      : { x: W * 0.3, y: H * by(f, { square: 0.44, story: 0.5, landscape: 0 }), w: W * 0.7 - P * 0.6, h: H * by(f, { square: 0.48, story: 0.4, landscape: 0 }) };
    const region = landscape
      ? { x: P, y: P + 10 * u, w: W * 0.55 - P, h: H - 2 * P - 20 * u }
      : { x: P, y: P + 10 * u, w: W - 2 * P, h: H * by(f, { square: 0.4, story: 0.42, landscape: 0 }) };
    const titleSize = by(f, { square: 9, story: 10.5, landscape: 8.5 }) * u;
    const titleH = textHeight(s.title, { fontSize: titleSize, width: region.w, lineHeight: 1.02, maxLines: 5 });
    const [labelB, titleB, subB] = stack(region, [5.4 * u, titleH, textHeight(s.subtitle, { fontSize: 3.6 * u, width: region.w, maxLines: 2 })], 3 * u, landscape ? "center" : "start");
    const ctaY = H - P - 5 * u;
    return documentOf(f, "$dark", [
      ellipse({ x: numberBox.x, y: numberBox.y - numberBox.h * 0.1, w: numberBox.w, h: numberBox.w }, radial("$primary@0.45", "$primary@0"), { name: "Glow" }),
      { ...svg({ x: W - P - 20 * u, y: P, w: 20 * u, h: 20 * u }, decor.dots(7, 7, "$light")), opacity: 0.2 },
      headline(numberBox, s.number, { fontSize: by(f, { square: 46, story: 52, landscape: 62 }) * u, fill: "transparent", stroke: "$primary", strokeWidth: 0.4 * u, align: "right", lineHeight: 0.9, slot: "number", name: "Big number", verticalAlign: "bottom" }),
      brandMark(kit, { x: P, y: P, w: 32 * u, h: 5.4 * u }, "$light"),
      pill({ x: labelB.x, y: labelB.y, h: labelB.h }, s.label, { fill: "$accent", color: "$dark", slot: "label", name: "Label" }),
      headline(titleB, s.title, { fontSize: titleSize, slot: "title", name: "Title", verticalAlign: "top" }),
      text(subB, s.subtitle, { fontSize: 3.6 * u, fill: "$light@0.7", slot: "subtitle", name: "Subtitle", verticalAlign: "top" }),
      text({ x: P, y: ctaY, w: 30 * u, h: 5 * u }, s.cta, { fontSize: 3.2 * u, fontWeight: 700, fill: "$accent", uppercase: true, letterSpacing: 0.12, slot: "cta", name: "Swipe hint" }),
      svg({ x: P + 31 * u, y: ctaY + 0.8 * u, w: 8.6 * u, h: 3.4 * u }, decor.arrow("$accent"), "Arrow"),
    ]);
  },
});

export const tipsList = defineTemplate({
  id: "tips-list",
  name: "Tips List",
  description: "Numbered list of three tips, ideal for value posts and carousel slides.",
  category: "tips",
  slots: [
    { key: "title", label: "Title", kind: "text", default: "3 habits of brands that grow", required: true, maxLength: 60, multiline: true },
    { key: "tip1", label: "Tip 1", kind: "text", default: "Post consistently, even when it feels quiet", maxLength: 90, multiline: true },
    { key: "tip2", label: "Tip 2", kind: "text", default: "Answer every comment within the first hour", maxLength: 90, multiline: true },
    { key: "tip3", label: "Tip 3", kind: "text", default: "Repurpose your best content every month", maxLength: 90, multiline: true },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const titleBox = landscape ? { x: P, y: P, w: W * 0.36, h: H - 2 * P - 9 * u } : { x: P, y: P, w: W - 2 * P, h: by(f, { square: 22, story: 30, landscape: 0 }) * u };
    const rowsRegion = landscape
      ? { x: W * 0.44, y: P, w: W * 0.56 - P, h: H - 2 * P }
      : { x: P, y: P + titleBox.h + 4 * u, w: W - 2 * P, h: H - 2 * P - titleBox.h - 13 * u };
    const rowH = by(f, { square: 17, story: 22, landscape: 24 }) * u;
    const rows = stack(rowsRegion, [rowH, rowH, rowH], 2 * u, "center");
    const tips = [s.tip1, s.tip2, s.tip3];
    return documentOf(f, "$light", [
      ellipse({ x: W - W * 0.35, y: -W * 0.25, w: W * 0.6, h: W * 0.6 }, radial("$accent@0.3", "$accent@0"), { name: "Glow" }),
      headline(titleBox, s.title, { fontSize: by(f, { square: 7.6, story: 9, landscape: 7.4 }) * u, fill: "$dark", slot: "title", name: "Title", verticalAlign: landscape ? "middle" : "bottom" }),
      rows.map((row, i) => {
        const d = Math.min(row.h * 0.62, 11 * u);
        const card = rect(row, "#ffffff", { radius: 2.6 * u, name: `Tip ${i + 1} card`, shadow: { color: "$dark@0.08", blur: 3 * u, x: 0, y: 0.6 * u } });
        const circle = ellipse({ x: row.x + 3 * u, y: row.y + (row.h - d) / 2, w: d, h: d }, linear(135, "$primary", "$accent"), { name: `Tip ${i + 1} badge` });
        const number = headline({ x: row.x + 3 * u, y: row.y + (row.h - d) / 2, w: d, h: d }, String(i + 1), { fontSize: d * 0.5, align: "center", fill: "$light", autoFit: false, name: `Tip ${i + 1} number` });
        const body = text({ x: row.x + d + 6 * u, y: row.y + 1.5 * u, w: row.w - d - 9 * u, h: row.h - 3 * u }, tips[i], { fontSize: 3.8 * u, fontWeight: 600, fill: "$dark", lineHeight: 1.3, slot: `tip${i + 1}`, name: `Tip ${i + 1}` });
        return [card, circle, number, body];
      }).flat(),
      brandMark(kit, landscape ? { x: P, y: H - P - 5 * u, w: 28 * u, h: 5 * u } : { x: P, y: H - P - 5 * u, w: 28 * u, h: 5 * u }, "$dark"),
    ]);
  },
});

export const testimonial = defineTemplate({
  id: "testimonial",
  name: "Customer Love",
  description: "Five-star review card with the customer's photo, name and role.",
  category: "testimonial",
  slots: [
    { key: "review", label: "Review", kind: "text", default: "Working with them felt effortless. Our bookings doubled in two months.", required: true, maxLength: 220, multiline: true },
    { key: "name", label: "Customer name", kind: "text", default: "Maya Chen", maxLength: 40 },
    { key: "role", label: "Customer role", kind: "text", default: "Owner, Bloom Studio", maxLength: 60 },
    { key: "avatar", label: "Customer photo", kind: "image", default: "" },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const cardH = by(f, { square: H - 2 * P - 9 * u, story: H * 0.62, landscape: H - 2 * P - 9 * u });
    const card = { x: P, y: f.layout === "story" ? (H - cardH) / 2 : P, w: W - 2 * P, h: cardH };
    const cp = by(f, { square: 6, landscape: 5 }) * u;
    const inner = inset(card, cp);
    const starsH = 4.4 * u;
    const avatar = 12 * u;
    const reviewH = inner.h - starsH - avatar - 8 * u;
    const [starsB, reviewB, footB] = stack(inner, [starsH, reviewH, avatar], 4 * u, "start");
    return documentOf(f, linear(135, "$primary", "$accent"), [
      { ...svg({ x: -10 * u, y: -10 * u, w: 50 * u, h: 50 * u }, decor.rings(5, "$light", 1.4), "Rings"), opacity: 0.25 },
      rect(card, "$light", { radius: 4 * u, name: "Card", shadow: { color: "$dark@0.28", blur: 8 * u, x: 0, y: 2 * u } }),
      svg({ x: card.x + card.w - cp - 16 * u, y: card.y + cp - 2 * u, w: 16 * u, h: 12.8 * u }, decor.quote("$primary@0.14"), "Quote mark"),
      svg({ x: starsB.x, y: starsB.y, w: starsH * 5.67, h: starsH }, decor.stars(5, "#FFB547"), "Stars"),
      headline(reviewB, s.review, { fontSize: by(f, { square: 5.6, story: 6.4, landscape: 5 }) * u, fontWeight: 600, fill: "$dark", lineHeight: 1.25, letterSpacing: -0.01, slot: "review", name: "Review" }),
      photo({ x: footB.x, y: footB.y, w: avatar, h: avatar }, s.avatar, "avatar", { radius: avatar / 2, placeholder: linear(135, "$primary", "$accent") }),
      text({ x: footB.x + avatar + 3 * u, y: footB.y + avatar * 0.08, w: footB.w - avatar - 3 * u, h: avatar * 0.46 }, s.name, { fontSize: 3.6 * u, fontWeight: 700, fill: "$dark", slot: "name", name: "Customer name", verticalAlign: "bottom" }),
      text({ x: footB.x + avatar + 3 * u, y: footB.y + avatar * 0.54, w: footB.w - avatar - 3 * u, h: avatar * 0.4 }, s.role, { fontSize: 3 * u, fill: "$dark@0.6", slot: "role", name: "Customer role", verticalAlign: "top" }),
      brandMark(kit, { x: W / 2 - 20 * u, y: f.layout === "story" ? H - P - 5 * u : H - P - 5 * u, w: 40 * u, h: 5 * u }, "$light", "center"),
    ]);
  },
});

export const bigStat = defineTemplate({
  id: "big-stat",
  name: "Big Number",
  description: "Milestones and results, led by one huge number.",
  category: "stat",
  slots: [
    { key: "stat", label: "Number", kind: "text", default: "10K+", required: true, maxLength: 10 },
    { key: "label", label: "What it counts", kind: "text", default: "happy customers", maxLength: 40 },
    { key: "context", label: "Context", kind: "text", default: "Thank you for growing with us. This is only the beginning.", maxLength: 140, multiline: true },
    { key: "background", label: "Background", kind: "color", default: "$primary" },
  ],
  layout(f, s, kit) {
    const { W, H, u, pad: P } = f;
    const landscape = f.layout === "landscape";
    const big = Math.max(W, H);
    const region = { x: P, y: P + 10 * u, w: landscape ? W * 0.62 : W - 2 * P, h: H - 2 * P - 10 * u };
    const fs = by(f, { square: 28, story: 32, landscape: 34 }) * u;
    const ctxW = Math.min(region.w, 70 * u);
    const [statB, labelB, lineB, ctxB] = stack(region, [fs * 1.05, 7 * u, 0.9 * u, textHeight(s.context, { fontSize: 3.4 * u, width: ctxW, lineHeight: 1.45, maxLines: 4 })], 2.6 * u, "center");
    return documentOf(f, linear(160, s.background, "$dark"), [
      { ...svg({ x: W - big * 0.55, y: H / 2 - big * 0.4, w: big * 0.8, h: big * 0.8 }, decor.rings(8, "$light", 1.2), "Rings"), opacity: 0.18 },
      ellipse({ x: W - big * 0.45, y: -big * 0.3, w: big * 0.7, h: big * 0.7 }, radial("$accent@0.4", "$accent@0"), { name: "Glow" }),
      brandMark(kit, { x: P, y: P, w: 32 * u, h: 5.4 * u }, "$light"),
      headline(statB, s.stat, { fontSize: fs, letterSpacing: -0.04, lineHeight: 0.95, slot: "stat", name: "Number", shadow: { color: "$dark@0.3", blur: 5 * u, x: 0, y: u } }),
      text(labelB, s.label, { fontSize: 5.6 * u, fontWeight: 600, fill: "$light", slot: "label", name: "Label" }),
      rect({ x: lineB.x, y: lineB.y, w: 14 * u, h: lineB.h }, linear(0, "$accent", "$secondary"), { radius: lineB.h / 2, name: "Underline" }),
      text({ ...ctxB, w: ctxW }, s.context, { fontSize: 3.4 * u, fill: "$light@0.78", lineHeight: 1.45, slot: "context", name: "Context", verticalAlign: "top" }),
      eyebrow({ x: W - P - 40 * u, y: H - P - 4 * u, w: 40 * u, h: 4 * u }, "Milestone", { fontSize: 2.4 * u, fill: "$light@0.6", align: "right", name: "Tag" }),
    ]);
  },
});
