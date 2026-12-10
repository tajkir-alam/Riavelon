import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPost } from "@riavelon/core/repos/posts";
import { PostEditor } from "@/components/posts/post-editor";
import { Page } from "@/components/ui";
import { connectedPlatforms, toPostDTO } from "@/features/posts/queries";
import { requireWorkspace } from "@/server/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { workspace } = await requireWorkspace();
  const post = await getPost(workspace.id, (await params).id);
  return { title: post?.title ?? "Post" };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { workspace } = await requireWorkspace();
  const { id } = await params;
  const post = await getPost(workspace.id, id);
  if (!post) notFound();
  const [dto, connected] = await Promise.all([toPostDTO(workspace.id, post), connectedPlatforms(workspace.id)]);

  return (
    <Page>
      <PostEditor key={dto.id} post={dto} connected={connected} />
    </Page>
  );
}
