import type { AssignmentType } from "./db/schema";
import type { AssignmentBrief, BriefValue } from "./domain";

export type BriefFieldKind = "text" | "textarea" | "number" | "select" | "multiselect" | "date";

export type BriefField = {
  key: string;
  label: string;
  kind: BriefFieldKind;
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  defaultValue?: BriefValue;
};

export type WorkType = {
  id: AssignmentType;
  label: string;
  tagline: string;
  titlePlaceholder: string;
  instructionsPlaceholder: string;
  usesPlatforms: boolean;
  fields: BriefField[];
};

const VISUALS = [
  { value: "design", label: "Branded graphics" },
  { value: "stock", label: "Stock photos" },
  { value: "generated", label: "AI-generated images" },
  { value: "my_assets", label: "My uploads only" },
  { value: "none", label: "Text only" },
];

const FORMATS = [
  { value: "square", label: "Square post 1:1" },
  { value: "portrait", label: "Portrait 4:5" },
  { value: "story", label: "Story / Reel 9:16" },
  { value: "landscape", label: "Landscape 16:9" },
];

export const WORK_TYPES: WorkType[] = [
  {
    id: "posts",
    label: "Social posts",
    tagline: "Captions, visuals and a schedule, ready to approve",
    titlePlaceholder: "Posts announcing our autumn menu",
    instructionsPlaceholder: "What should the posts achieve? Anything to mention, avoid, or link to?",
    usesPlatforms: true,
    fields: [
      { key: "topic", label: "Topic or goal", kind: "text", required: true, placeholder: "Launch of the pumpkin latte" },
      { key: "count", label: "Number of posts", kind: "number", min: 1, max: 20, defaultValue: 3 },
      { key: "visuals", label: "Visuals", kind: "select", options: VISUALS, defaultValue: "design" },
      { key: "window", label: "Publish window", kind: "select", defaultValue: "this_week", options: [
        { value: "asap", label: "As soon as approved" },
        { value: "this_week", label: "Spread over this week" },
        { value: "next_week", label: "Spread over next week" },
        { value: "two_weeks", label: "Over the next two weeks" },
        { value: "unscheduled", label: "Leave unscheduled" },
      ] },
    ],
  },
  {
    id: "campaign",
    label: "Campaign",
    tagline: "A coordinated push across channels with a clear objective",
    titlePlaceholder: "Black Friday campaign",
    instructionsPlaceholder: "Context, tone, what success looks like…",
    usesPlatforms: true,
    fields: [
      { key: "objective", label: "Objective", kind: "text", required: true, placeholder: "Sell out the winter collection" },
      { key: "offer", label: "Offer or hook", kind: "text", placeholder: "30% off with code WINTER30" },
      { key: "startDate", label: "Starts", kind: "date" },
      { key: "endDate", label: "Ends", kind: "date" },
      { key: "count", label: "Posts in the campaign", kind: "number", min: 2, max: 30, defaultValue: 6 },
      { key: "includeVideo", label: "Include a reel", kind: "select", defaultValue: "yes", options: [
        { value: "yes", label: "Yes, one short video" },
        { value: "no", label: "No video" },
      ] },
    ],
  },
  {
    id: "graphic",
    label: "Graphic / poster",
    tagline: "On-brand visuals in the formats you need",
    titlePlaceholder: "Poster for Saturday's live music night",
    instructionsPlaceholder: "Mood, style, anything that must or must not appear…",
    usesPlatforms: false,
    fields: [
      { key: "purpose", label: "What it's for", kind: "text", required: true, placeholder: "Event poster for Instagram and the shop window" },
      { key: "headline", label: "Headline / copy", kind: "textarea", placeholder: "Live Jazz · Sat 8pm · Free entry" },
      { key: "formats", label: "Formats", kind: "multiselect", options: FORMATS, defaultValue: ["square"] },
      { key: "variations", label: "Variations to choose from", kind: "number", min: 1, max: 6, defaultValue: 2 },
      { key: "mustInclude", label: "Must include", kind: "text", placeholder: "Logo, address, QR to menu" },
    ],
  },
  {
    id: "video",
    label: "Video / reel",
    tagline: "Short branded reels from your photos, footage or designed graphics",
    titlePlaceholder: "Reel: behind the scenes at the bakery",
    instructionsPlaceholder: "Story, pacing, what the viewer should feel or do…",
    usesPlatforms: true,
    fields: [
      { key: "goal", label: "Goal", kind: "text", required: true, placeholder: "Show how our sourdough is made" },
      { key: "length", label: "Length", kind: "select", defaultValue: "15", options: [
        { value: "8", label: "~8 seconds" },
        { value: "15", label: "~15 seconds" },
        { value: "30", label: "~30 seconds" },
        { value: "60", label: "~60 seconds" },
      ] },
      { key: "aspect", label: "Aspect", kind: "select", defaultValue: "9:16", options: [
        { value: "9:16", label: "Vertical 9:16" },
        { value: "1:1", label: "Square 1:1" },
        { value: "4:5", label: "Portrait 4:5" },
        { value: "16:9", label: "Landscape 16:9" },
      ] },
      { key: "footage", label: "Footage", kind: "select", defaultValue: "mixed", options: [
        { value: "my_assets", label: "Only my uploads / references" },
        { value: "stock", label: "Stock footage" },
        { value: "mixed", label: "Mine first, stock to fill gaps" },
        { value: "graphics", label: "Designed graphics (no photos needed)" },
      ] },
      { key: "onScreenText", label: "On-screen text", kind: "textarea", placeholder: "Key lines the video must show" },
      { key: "style", label: "Style", kind: "select", defaultValue: "bold", options: [
        { value: "bold", label: "Bold" },
        { value: "minimal", label: "Minimal" },
        { value: "elegant", label: "Elegant" },
        { value: "energetic", label: "Energetic" },
      ] },
    ],
  },
  {
    id: "content_plan",
    label: "Content plan",
    tagline: "A calendar of drafted posts for a period",
    titlePlaceholder: "Content plan for December",
    instructionsPlaceholder: "Key dates, launches, themes to push…",
    usesPlatforms: true,
    fields: [
      { key: "period", label: "Period", kind: "select", defaultValue: "next_week", options: [
        { value: "next_week", label: "Next week" },
        { value: "next_two_weeks", label: "Next two weeks" },
        { value: "next_month", label: "Next month" },
      ] },
      { key: "postsPerWeek", label: "Posts per week", kind: "number", min: 1, max: 21, defaultValue: 4 },
      { key: "pillars", label: "Pillars to cover", kind: "text", placeholder: "Leave empty to use the handbook pillars" },
      { key: "visuals", label: "Visuals", kind: "select", options: VISUALS, defaultValue: "design" },
    ],
  },
  {
    id: "repurpose",
    label: "Repurpose",
    tagline: "Turn an article, talk or announcement into social content",
    titlePlaceholder: "Repurpose our blog post on sustainable packaging",
    instructionsPlaceholder: "Which angle matters most?",
    usesPlatforms: true,
    fields: [
      { key: "source", label: "Source text or URL", kind: "textarea", required: true, placeholder: "Paste the text, or a link Riavelon can read" },
      { key: "outputs", label: "Turn it into", kind: "multiselect", defaultValue: ["posts", "graphic"], options: [
        { value: "posts", label: "Posts" },
        { value: "graphic", label: "Quote / stat graphics" },
        { value: "video", label: "A short reel" },
      ] },
      { key: "count", label: "Number of posts", kind: "number", min: 1, max: 12, defaultValue: 3 },
    ],
  },
  {
    id: "research",
    label: "Research",
    tagline: "Competitors, trends or ideas, written up as a report",
    titlePlaceholder: "What are competitors posting this month?",
    instructionsPlaceholder: "What decision will this research inform?",
    usesPlatforms: false,
    fields: [
      { key: "question", label: "Question", kind: "textarea", required: true, placeholder: "Which content formats work best for local coffee shops on Instagram?" },
      { key: "depth", label: "Depth", kind: "select", defaultValue: "standard", options: [
        { value: "quick", label: "Quick scan" },
        { value: "standard", label: "Standard" },
        { value: "deep", label: "Deep dive" },
      ] },
    ],
  },
];

export function getWorkType(id: string): WorkType {
  return WORK_TYPES.find((w) => w.id === id) ?? WORK_TYPES[0];
}

export function defaultBriefFields(type: AssignmentType): Record<string, BriefValue> {
  return Object.fromEntries(getWorkType(type).fields.filter((f) => f.defaultValue !== undefined).map((f) => [f.key, f.defaultValue!]));
}

export function formatBriefValue(field: BriefField, value: BriefValue | undefined): string {
  if (value === undefined || value === "" || (Array.isArray(value) && !value.length)) return "";
  const label = (v: string) => field.options?.find((o) => o.value === v)?.label ?? v;
  if (Array.isArray(value)) return value.map(label).join(", ");
  if (field.kind === "select") return label(String(value));
  return String(value);
}

export function describeBrief(type: AssignmentType, brief: AssignmentBrief): { label: string; value: string }[] {
  return getWorkType(type)
    .fields.map((f) => ({ label: f.label, value: formatBriefValue(f, brief.fields[f.key]) }))
    .filter((row) => row.value);
}
