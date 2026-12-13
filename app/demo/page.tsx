import { Director } from "@/components/director";
import { noIndex } from "@/lib/seo";

export const metadata = noIndex;

export default function Demo() {
  return <Director hosted={false} />;
}
