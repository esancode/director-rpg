import { Audience } from "@/components/audience";

export default async function Entry({ params }: { params: Promise<{ session: string; invite: string }> }) {
  const { session, invite } = await params;
  return <Audience session={session} invite={invite} />;
}
