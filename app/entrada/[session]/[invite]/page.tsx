import { Audience } from "@/components/audience";
import { noIndex } from "@/lib/seo";

export const metadata = noIndex;

export default async function Entry({ params }: { params: Promise<{ session: string; invite: string }> }) {
  const { session, invite } = await params;
  return <Audience session={session} invite={invite} />;
}
