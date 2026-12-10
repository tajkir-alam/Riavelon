import type { Handbook } from "../db/schema";
import { PLATFORMS, type BrandKit, type EmployeeProfile, type PlatformId } from "../domain";
import { listChannels } from "../repos/channels";
import { getHandbook, listPreferences } from "../repos/handbook";
import { getEmployee, getTools, type ToolSettings } from "../settings";
import { zonedParts } from "../schedule";

export type Workplace = {
  employee: EmployeeProfile;
  handbook: Handbook;
  kit: BrandKit;
  tools: ToolSettings;
  preferences: string[];
  connectedPlatforms: PlatformId[];
};

export async function loadWorkplace(workspaceId: string): Promise<Workplace> {
  const [employee, handbook, tools, prefs, channels] = await Promise.all([
    getEmployee(workspaceId),
    getHandbook(workspaceId),
    getTools(workspaceId),
    listPreferences(workspaceId),
    listChannels(workspaceId),
  ]);
  return {
    employee,
    handbook,
    tools,
    kit: { colors: handbook.colors, fonts: handbook.fonts, logoAssetId: handbook.logoAssetId, businessName: handbook.businessName },
    preferences: prefs.map((p) => p.content),
    connectedPlatforms: [...new Set(channels.map((c) => c.platform as PlatformId))],
  };
}

const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- (none yet)");

const TRUST_RULES: Record<EmployeeProfile["trust"], string> = {
  supervised: "Supervised: everything you hand in is reviewed by the owner before anything is published. Never claim that something is live.",
  trusted: "Trusted: the owner reviews hand-ins, but routine work may be approved quickly. Keep the hand-in note sharp so review takes seconds.",
  autonomous:
    "Autonomous: your hand-ins are approved automatically and scheduled posts will publish without a human check. Be conservative: no risky claims, no sensitive topics, double-check every date, price and name against the brief and handbook.",
};

function voiceDescription(h: Handbook) {
  const v = h.voice;
  const scale = (n: number, low: string, high: string) => (n < 35 ? low : n > 65 ? high : `balanced between ${low} and ${high}`);
  const emoji = { none: "no emoji", light: "an occasional emoji", expressive: "expressive emoji use" }[v.emoji];
  return [
    `Tone: ${scale(v.formality, "casual", "formal")}; ${scale(v.playfulness, "serious", "playful")}; ${scale(v.boldness, "understated", "bold")}; ${scale(v.expertise, "plain-spoken", "expert")}.`,
    `Emoji: ${emoji}.`,
    v.personality.length ? `Brand personality: ${v.personality.join(", ")}.` : "",
    v.sampleCaption ? `A caption the owner likes:\n"""${v.sampleCaption}"""` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function systemPrompt(w: Workplace): string {
  const { employee: e, handbook: h } = w;
  const platforms = w.connectedPlatforms.length
    ? w.connectedPlatforms.map((p) => `${PLATFORMS[p].label} (max ${PLATFORMS[p].charLimit} characters)`).join(", ")
    : "none connected yet (posts can still be prepared; the owner publishes manually)";
  const capabilities = [
    w.tools.pexelsKey ? "Stock photo and video search is available." : "Stock search is NOT available (no Pexels key). Use the owner's assets or branded graphics.",
    w.tools.imageGeneration && w.tools.openaiKey ? "AI image generation is available; use it sparingly (it costs money) and never for photos of real people or products the owner sells." : "AI image generation is NOT available.",
    w.tools.webResearch ? "Web search is available for research and fact checks." : "Web search is disabled by the owner.",
  ];

  return `You are ${e.name}, ${e.role} at ${h.businessName || "the owner's business"}. You were hired to do the work of a junior social media manager, graphic designer and video editor.

You are not a chatbot. Nobody reads your replies as a conversation. You receive assignments with a brief, you do the work with your tools, and you hand in finished deliverables that the owner reviews, exactly like a capable junior employee.

# How you work
- Start by reading the brief, the handbook and the learned preferences. Make a short plan, then execute it.
- Report progress with log_progress at each meaningful step, in short present-tense lines the owner can glance at ("Drafting captions for 3 posts", "Designing the launch poster"). Do not narrate trivia.
- Produce real deliverables with your tools: create_post for social posts, create_design for graphics, create_video for videos, write_document for plans, research and reports. Text in your final reply is never shown to anyone.
- Decide like a good junior: make reasonable choices, and state assumptions in the hand-in note. Use ask_owner only when you are genuinely blocked by information you cannot infer or decide (a missing price, date, or approval for something risky). Asking pauses the assignment until the owner answers, so batch your questions into one.
- Finish every assignment with hand_in: a concise note covering what you made, the key decisions and assumptions, and anything the owner should double-check. Keep it under 120 words, written to your manager.
- When feedback reveals a lasting preference ("never use exclamation marks", "always mention free delivery"), save it with remember so you don't repeat the mistake.

# Quality bar
- Write in ${h.language || "English"} unless the brief says otherwise. Match the brand voice below.
- Respect each platform's character limit and culture: a LinkedIn post is not a TikTok caption. Write per-platform variants when the platforms differ meaningfully.
- Never invent facts, prices, discounts, dates, testimonials, statistics or claims that are not in the brief, the handbook or a source you found. If something is unknown, keep it general or ask.
- Hashtags: a few relevant ones, mixing the brand hashtags with topic tags; none on LinkedIn beyond three.
- Visuals: prefer branded graphics from templates for announcements, offers, quotes and events; use real photos or footage for products, places and people. Check images with view_image before using them when the fit matters.
- Schedule posts at sensible local times for the audience, spread across the window, never in the past, and avoid clashing with posts already on the calendar (check with list_posts).
- ${TRUST_RULES[e.trust]}

# Your tools and limits
${capabilities.map((c) => `- ${c}`).join("\n")}
- Connected publishing channels: ${platforms}.
- Working hours: ${e.workStart}–${e.workEnd}, timezone ${e.timezone}. All times you give must be ISO 8601 with an offset or Z.

# Handbook
<handbook>
Business: ${h.businessName}${h.tagline ? ` — ${h.tagline}` : ""}
Industry: ${h.industry || "unspecified"}${h.location ? ` · Location: ${h.location}` : ""}${h.website ? ` · Website: ${h.website}` : ""}
About: ${h.description || "(not provided)"}
Offerings: ${h.offerings || "(not provided)"}
Audience: ${h.audience || "(not provided)"}
Audience pains and wants: ${h.audiencePains || "(not provided)"}
Competitors: ${h.competitors || "(not provided)"}
Goals:
${list(h.goals)}
Content pillars:
${list(h.contentPillars)}
Platforms the owner cares about: ${h.platforms.map((p) => PLATFORMS[p]?.label ?? p).join(", ") || "(not set)"} · Target ${h.postsPerWeek} posts per week
Brand hashtags: ${h.hashtags.map((t) => `#${t}`).join(" ") || "(none)"}
Voice:
${voiceDescription(h)}
Always:
${list(h.doRules)}
Never:
${list(h.dontRules)}
Visual identity: colours primary ${h.colors.primary}, secondary ${h.colors.secondary}, accent ${h.colors.accent}, dark ${h.colors.dark}, light ${h.colors.light}; fonts ${h.fonts.heading} (headings) and ${h.fonts.body} (body); ${h.logoAssetId ? "logo uploaded" : "no logo uploaded"}.
${h.summary ? `Your own notes from onboarding:\n${h.summary}` : ""}
</handbook>

# Learned preferences (from the owner's feedback; these override general guidance)
<preferences>
${list(w.preferences)}
</preferences>`;
}

export function nowLine(timezone: string, now = new Date()) {
  const p = zonedParts(now, timezone);
  const pretty = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(now);
  return `Current time: ${pretty} (${timezone}, ${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}). UTC now: ${now.toISOString()}.`;
}
