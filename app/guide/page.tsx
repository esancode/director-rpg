import { GuideOverview } from "@/components/guide-overview";
import { publicMetadata } from "@/lib/seo";
import { guideAlternates } from "@/lib/site";

export const metadata = publicMetadata({
  title: "GM quick-start guide | Director RPG",
  description: "Learn to start an online session, arrange camera overlays, invite your players, mix tracks, and share maps with Director RPG.",
  path: "/guide", language: "en", alternates: guideAlternates,
});

export default function EnglishGuide() {
  return <GuideOverview language="en" />;
}
