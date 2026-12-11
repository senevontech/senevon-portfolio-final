"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ApplyForm } from "./forms/ApplyForm";
import { ContactForm } from "./forms/ContactForm";

type ModalState = { kind: "contact" } | { kind: "apply"; roleId: string } | null;

type ModalContextValue = {
  openContact: () => void;
  openApply: (roleId?: string) => void;
};

const ModalContext = createContext<ModalContextValue | null>(null);

function useModals() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("Modal buttons must be inside <SiteModals>");
  return ctx;
}

export function SiteModals({ children }: { children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [modal, setModal] = useState<ModalState>(null);
  // Bumped on every open so each opening starts with a fresh form.
  const [session, setSession] = useState(0);

  const show = useCallback((next: ModalState) => {
    setModal(next);
    setSession((n) => n + 1);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const openContact = useCallback(() => show({ kind: "contact" }), [show]);
  const openApply = useCallback((roleId = "") => show({ kind: "apply", roleId }), [show]);

  // Plain links to "#contact" (or a shared URL ending in it) open the contact form.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === "#contact") {
        openContact();
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [openContact]);

  return (
    <ModalContext.Provider value={{ openContact, openApply }}>
      {children}
      <dialog
        ref={dialogRef}
        className="site-dialog"
        aria-labelledby="dialog-title"
        onClose={() => setModal(null)}
        // Clicking the backdrop (the dialog element itself) closes it.
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="site-dialog__inner">
          <form method="dialog" className="site-dialog__close">
            <button type="submit" className="link-button" aria-label="Close">
              Close
            </button>
          </form>
          {modal?.kind === "contact" && <ContactForm key={session} />}
          {modal?.kind === "apply" && <ApplyForm key={session} initialRoleId={modal.roleId} />}
        </div>
      </dialog>
    </ModalContext.Provider>
  );
}

export function ContactButton({
  children = "Contact",
  className = "link-button"
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  const { openContact } = useModals();
  return (
    <button type="button" className={className} onClick={openContact} aria-haspopup="dialog">
      {children}
    </button>
  );
}

export function ApplyButton({
  roleId,
  children = "Apply",
  className = "link-button"
}: {
  roleId?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const { openApply } = useModals();
  return (
    <button type="button" className={className} onClick={() => openApply(roleId)} aria-haspopup="dialog">
      {children}
    </button>
  );
}
