import { PrivacyDocument } from "@/components/privacy-document";
import { publicMetadata } from "@/lib/seo";
import { privacyAlternates } from "@/lib/site";

export const metadata = publicMetadata({
  title: "Session privacy | Director RPG",
  description: "Learn how Director RPG handles accounts, invites, cameras, maps, and media files during online sessions.",
  path: "/privacy", language: "en", alternates: privacyAlternates,
});

export default function EnglishPrivacy() {
  return <PrivacyDocument language="en" />;
}
