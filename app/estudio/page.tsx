import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Director } from "@/components/director";
import { hasMasterAccess } from "@/lib/server";

export default async function StudioPage() {
  await connection();
  if (!(await hasMasterAccess())) redirect("/entrar?retomar=1");
  return <Director hosted />;
}
