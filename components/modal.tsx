"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "@/components/language";

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const t = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="modal" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-label={title}>
    <div><div className="modal-head"><h2>{title}</h2><button className="icon-btn" title={t("Fechar")} onClick={onClose}><X /></button></div>{children}</div>
  </dialog>;
}
