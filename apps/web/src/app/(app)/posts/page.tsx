import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { listPosts } from "@riavelon/core/repos/posts";
import { PostsBoard } from "@/components/posts/posts-board";
import { Button, Page, PageHeader } from "@/components/ui";
import { toPostDTOs } from "@/features/posts/queries";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Posts" };

const TABS = ["all", "draft", "in_review", "changes_requested", "scheduled", "published", "failed"] as const;

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [posts, { tab }] = await Promise.all([listPosts(workspace.id, { limit: 500 }), searchParams]);
  const dtos = await toPostDTOs(workspace.id, posts);
  const initialTab = TABS.find((t) => t === tab) ?? "all";

  return (
    <Page>
      <PageHeader
        eyebrow="Output"
        title="Posts"
        description="Every post Riavelon drafted or you wrote — review, tailor per platform, schedule and publish."
        actions={
          <>
            <Button asChild><Link href="/calendar"><CalendarDays />Calendar</Link></Button>
            <Button variant="primary" asChild><Link href="/posts/new"><Plus />New post</Link></Button>
          </>
        }
      />
      <PostsBoard posts={dtos} initialTab={initialTab} />
    </Page>
  );
}
