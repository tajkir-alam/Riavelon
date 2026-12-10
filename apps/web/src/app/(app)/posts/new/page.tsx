import type { Metadata } from "next";
import { getEmployee } from "@riavelon/core/settings";
import { PostEditor } from "@/components/posts/post-editor";
import { fromLocalInputs } from "@/components/posts/time";
import { Page } from "@/components/ui";
import { connectedPlatforms } from "@/features/posts/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "New post" };

const isFuture = (iso: string) => new Date(iso).getTime() > Date.now();

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ date?: string; time?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [connected, employee, { date, time }] = await Promise.all([connectedPlatforms(workspace.id), getEmployee(workspace.id), searchParams]);
  const scheduled = date ? fromLocalInputs(date, time ?? "10:00", employee.timezone) : null;
  const defaultScheduledAt = scheduled && isFuture(scheduled) ? scheduled : null;

  return (
    <Page>
      <PostEditor post={null} connected={connected} defaultScheduledAt={defaultScheduledAt} />
    </Page>
  );
}
