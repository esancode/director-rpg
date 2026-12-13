import { PublicHome, homeMetadata } from "@/components/public-home";

export const metadata = homeMetadata("en");

export default function Home() {
  return <PublicHome language="en" />;
}
