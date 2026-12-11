import { Bot, CalendarClock, Clapperboard, Palette } from "lucide-react";
import { RiavelonOrb } from "@/components/riavelon/orb";

const PERKS = [
  { icon: CalendarClock, title: "Social media manager", text: "Plans your calendar, writes on-brand captions, schedules and publishes." },
  { icon: Palette, title: "Junior designer", text: "Posters and social graphics from your brand kit, in every format." },
  { icon: Clapperboard, title: "Video editor", text: "Cuts reels, adds titles and music, exports for every platform." },
  { icon: Bot, title: "Takes instructions", text: "Brief it like a person. It hands in work for your review and learns from feedback." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid grid-cols-1 min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-border p-12 lg:flex">
        <div className="flex items-center gap-3">
          <RiavelonOrb size={30} />
          <span className="text-[15px] font-semibold tracking-tight">Riavelon</span>
          <span className="label-mono ml-1 rounded-full border border-border px-2 py-0.5">AI creative employee</span>
        </div>
        <div className="max-w-xl">
          <div className="relative mb-10 w-fit">
            <RiavelonOrb size={120} state="working" />
          </div>
          <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight">
            Try your next hire <span className="text-gradient">before you hire.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-fg-muted">
            Riavelon is a creative junior that lives in your browser. Brief it once, assign work, review hand-ins — just like a real teammate.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-3">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="glass rounded-2xl p-4">
                <Icon className="mb-3 size-5 text-primary" />
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="label-mono">Self-hosted · Your data stays in your workspace</p>
      </section>
      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </main>
  );
}
