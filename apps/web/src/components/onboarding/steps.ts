export const STEP_COOKIE = "riavelon_onboarding_step";

export type StepId = "business" | "audience" | "voice" | "look" | "goals" | "riavelon" | "meet";

export const STEPS: { id: StepId; label: string; question: string; hint: string }[] = [
  { id: "business", label: "Business", question: "First things first: tell me about the business.", hint: "The basics I'd want on my first morning." },
  { id: "audience", label: "Audience", question: "Who are we talking to?", hint: "Everything I write is for these people." },
  { id: "voice", label: "Voice", question: "How should we sound?", hint: "Move the dials until the example sounds like you." },
  { id: "look", label: "Look", question: "Show me the brand.", hint: "Your logo, colours and fonts go into every graphic and video." },
  { id: "goals", label: "Goals", question: "What does success look like?", hint: "Goals, channels, and the lines I should never cross." },
  { id: "riavelon", label: "Your hire", question: "Now, about me.", hint: "My name, my hours, and how much freedom I get." },
  { id: "meet", label: "Meet", question: "Nice to meet you.", hint: "" },
];
