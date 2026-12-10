import type { Metadata } from "next";
import { listAssets } from "@riavelon/core/repos/assets";
import { AssetLibrary } from "@/components/assets/asset-library";
import { Page, PageHeader } from "@/components/ui";
import { toAssetDTO } from "@/features/assets/dto";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ upload?: string }> }) {
  const { workspace } = await requireWorkspace();
  const [assets, { upload }] = await Promise.all([listAssets(workspace.id, { limit: 300 }), searchParams]);
  return (
    <Page>
      <PageHeader eyebrow="Output" title="Assets" description="Everything Riavelon and your team can use: uploads, imported stock, renders and generated images." />
      <AssetLibrary initial={assets.map(toAssetDTO)} openUpload={upload === "1"} />
    </Page>
  );
}
