import Link from "next/link";
import { version } from "@/lib/i18n";

export function Brand({ href, showVersion = false }: { href?: string; showVersion?: boolean }) {
  const content = <>
    <span className="brand-mark" aria-hidden="true" />
    <strong>Director RPG</strong>
    {showVersion && <small>v{version}</small>}
  </>;

  return href
    ? <Link href={href} prefetch={false} className="brand">{content}</Link>
    : <div className="brand">{content}</div>;
}
