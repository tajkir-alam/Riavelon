import { SettingsNav } from "@/components/settings/settings-nav";
import { Page, PageHeader } from "@/components/ui";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page className="max-w-5xl">
      <PageHeader eyebrow="Workspace" title="Settings" description="Your employee, their tools, publishing channels, your team and your account." />
      <SettingsNav />
      {children}
    </Page>
  );
}
