import { FONT_FAMILIES } from "./types";

const WEIGHTED = new Set<string>(["Inter", "Space Grotesk", "Poppins", "Montserrat", "Manrope", "Outfit", "Sora", "Syne", "Unbounded", "Raleway", "Oswald", "Playfair Display", "Lora", "JetBrains Mono", "Caveat"]);
const WEIGHTS = [400, 500, 600, 700, 800];

export const GOOGLE_FONTS_HREF = `https://fonts.googleapis.com/css2?${FONT_FAMILIES.map((family) => {
  const name = family.replace(/ /g, "+");
  return WEIGHTED.has(family) ? `family=${name}:wght@${(family === "Caveat" ? [400, 500, 600, 700] : WEIGHTS).join(";")}` : `family=${name}`;
}).join("&")}&display=swap`;

/** Weights actually shipped for a family; anything else would be faux-bolded by the browser. */
export function fontWeights(family: string) {
  if (family === "Caveat") return [400, 500, 600, 700];
  return WEIGHTED.has(family) ? WEIGHTS : [400];
}

export function nearestWeight(family: string, weight: number) {
  return fontWeights(family).reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));
}
