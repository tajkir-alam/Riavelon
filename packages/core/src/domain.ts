export const PLATFORM_IDS = [
  "instagram",
  "facebook",
  "x",
  "linkedin",
  "tiktok",
  "threads",
  "bluesky",
  "mastodon",
  "telegram",
  "discord",
] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

export type PlatformInfo = {
  id: PlatformId;
  label: string;
  charLimit: number;
  hashtagLimit: number;
  color: string;
  aspect: string;
  supportsVideo: boolean;
};

export const PLATFORMS: Record<PlatformId, PlatformInfo> = {
  instagram: { id: "instagram", label: "Instagram", charLimit: 2200, hashtagLimit: 30, color: "#E1306C", aspect: "4:5", supportsVideo: true },
  facebook: { id: "facebook", label: "Facebook", charLimit: 63206, hashtagLimit: 10, color: "#1877F2", aspect: "1:1", supportsVideo: true },
  x: { id: "x", label: "X", charLimit: 280, hashtagLimit: 3, color: "#E7E9EA", aspect: "16:9", supportsVideo: true },
  linkedin: { id: "linkedin", label: "LinkedIn", charLimit: 3000, hashtagLimit: 5, color: "#0A66C2", aspect: "1.91:1", supportsVideo: true },
  tiktok: { id: "tiktok", label: "TikTok", charLimit: 2200, hashtagLimit: 8, color: "#25F4EE", aspect: "9:16", supportsVideo: true },
  threads: { id: "threads", label: "Threads", charLimit: 500, hashtagLimit: 1, color: "#F5F5F5", aspect: "4:5", supportsVideo: true },
  bluesky: { id: "bluesky", label: "Bluesky", charLimit: 300, hashtagLimit: 3, color: "#1185FE", aspect: "16:9", supportsVideo: false },
  mastodon: { id: "mastodon", label: "Mastodon", charLimit: 500, hashtagLimit: 5, color: "#858AFA", aspect: "16:9", supportsVideo: true },
  telegram: { id: "telegram", label: "Telegram", charLimit: 1024, hashtagLimit: 5, color: "#26A5E4", aspect: "1:1", supportsVideo: true },
  discord: { id: "discord", label: "Discord", charLimit: 2000, hashtagLimit: 0, color: "#5865F2", aspect: "16:9", supportsVideo: true },
};

export type PostVariant = { caption: string };
export type PostVariants = Partial<Record<PlatformId, PostVariant>>;

export type PublishResult = {
  channelId: string;
  platform: PlatformId | "webhook" | "manual";
  ok: boolean;
  url?: string;
  externalId?: string;
  error?: string;
  at: number;
};

export type BrandVoice = {
  formality: number;
  playfulness: number;
  boldness: number;
  expertise: number;
  emoji: "none" | "light" | "expressive";
  personality: string[];
  sampleCaption: string;
};

export type BrandColors = {
  primary: string;
  secondary: string;
  accent: string;
  dark: string;
  light: string;
};

export type BrandFonts = {
  heading: string;
  body: string;
};

export type DeliverableKind = "post" | "design" | "video" | "report";
export type Deliverable = { kind: DeliverableKind; id: string; title: string };

export type ResponsibilitySchedule = {
  frequency: "daily" | "weekly" | "monthly";
  weekdays: number[];
  dayOfMonth: number;
  time: string;
};

export type BriefValue = string | number | boolean | string[];

export type AssignmentBrief = {
  instructions: string;
  fields: Record<string, BriefValue>;
  referenceAssetIds: string[];
  platforms: PlatformId[];
};

export type TrustLevel = "supervised" | "trusted" | "autonomous";

export type EmployeeProfile = {
  name: string;
  role: string;
  hue: number;
  trust: TrustLevel;
  timezone: string;
  workStart: string;
  workEnd: string;
  monthlySalary: number;
  minutesPerPost: number;
  minutesPerDesign: number;
  minutesPerVideo: number;
};

export const DEFAULT_EMPLOYEE: EmployeeProfile = {
  name: "Riavelon",
  role: "Creative Junior · Social, Design & Video",
  hue: 262,
  trust: "supervised",
  timezone: "UTC",
  workStart: "09:00",
  workEnd: "18:00",
  monthlySalary: 2500,
  minutesPerPost: 25,
  minutesPerDesign: 45,
  minutesPerVideo: 90,
};

export const DEFAULT_VOICE: BrandVoice = {
  formality: 40,
  playfulness: 55,
  boldness: 60,
  expertise: 50,
  emoji: "light",
  personality: [],
  sampleCaption: "",
};

export const DEFAULT_COLORS: BrandColors = {
  primary: "#7C5CFF",
  secondary: "#22D3EE",
  accent: "#F472D0",
  dark: "#0B0B14",
  light: "#F8F8FC",
};

export const DEFAULT_FONTS: BrandFonts = { heading: "Space Grotesk", body: "Inter" };

export type BrandKit = { colors: BrandColors; fonts: BrandFonts; logoAssetId: string | null; businessName: string };
