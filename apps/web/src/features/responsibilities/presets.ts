import type { AssignmentType } from "@riavelon/core/db/schema";
import type { ResponsibilitySchedule } from "@riavelon/core/domain";

export type ResponsibilityPreset = {
  id: string;
  name: string;
  type: AssignmentType;
  blurb: string;
  instruction: string;
  schedule: ResponsibilitySchedule;
};

const weekly = (weekday: number, time: string): ResponsibilitySchedule => ({ frequency: "weekly", weekdays: [weekday], dayOfMonth: 1, time });

export function responsibilityPresets(postsPerWeek: number): ResponsibilityPreset[] {
  const perWeek = Math.max(1, postsPerWeek || 4);
  return [
    {
      id: "calendar",
      name: "Keep the calendar full",
      type: "posts",
      blurb: `${perWeek} on-brand posts drafted and scheduled every week`,
      instruction: `Plan and draft ${perWeek} posts for the coming week across our platforms. Rotate through the content pillars, avoid repeating anything already on the calendar, pair each post with a fitting visual, and schedule them at good times for our audience.`,
      schedule: weekly(1, "09:00"),
    },
    {
      id: "content-plan",
      name: "Weekly content plan",
      type: "content_plan",
      blurb: "Next week's plan ready for review every Friday",
      instruction: "Prepare next week's content plan: themes per day, post ideas mapped to the content pillars, key dates or launches to cover, and the visuals each post needs. Draft the posts so I only have to approve.",
      schedule: weekly(5, "14:00"),
    },
    {
      id: "weekly-reel",
      name: "Weekly reel from new uploads",
      type: "video",
      blurb: "A short vertical edit from the week's footage",
      instruction: "Make a 15-second vertical reel from the photos and videos uploaded this week (fill gaps with stock if needed). Add on-screen text that tells a small story, our branded outro, and a caption ready to post.",
      schedule: weekly(3, "10:00"),
    },
    {
      id: "competitor-scan",
      name: "Monthly competitor scan",
      type: "research",
      blurb: "What competitors posted and what worked",
      instruction: "Research what our competitors and similar businesses posted on social media last month: formats, themes, offers and what got the most engagement. Summarise the patterns and recommend three things we should try next month.",
      schedule: { frequency: "monthly", weekdays: [], dayOfMonth: 1, time: "10:00" },
    },
    {
      id: "weekly-graphic",
      name: "Weekly quote or tip graphic",
      type: "graphic",
      blurb: "One shareable, on-brand graphic every week",
      instruction: "Create one branded graphic with a useful tip or a short quote related to our offerings and audience, in square and story formats, plus a caption to post it with.",
      schedule: weekly(2, "11:00"),
    },
    {
      id: "repurpose",
      name: "Repurpose the latest blog post",
      type: "repurpose",
      blurb: "Turn new long-form content into social posts",
      instruction: "Check our website for the most recent blog post or announcement and turn it into three social posts and one quote graphic. Skip it and tell me if nothing new was published this week.",
      schedule: weekly(4, "10:00"),
    },
  ];
}
