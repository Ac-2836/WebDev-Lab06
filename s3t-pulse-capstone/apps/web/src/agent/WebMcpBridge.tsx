import { useEffect, useId, useRef, useState } from 'react';
import { auth } from '../lib/firebase.ts';
import { createPulseTools, type PulseTool } from './webmcp-tools.ts';
import styles from './ConsentDialog.module.css';

interface ModelContext {
  registerTool(tool: PulseTool): void;
  unregisterTool(name: string): void;
}

type Pending = { action: string; resolve: (allowed: boolean) => void };

/** Registers the WebMCP tools and owns the consent dialog they open. */
export function WebMcpBridge() {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const modelContext = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
    if (!modelContext) return undefined;
    const tools = createPulseTools({
      requestConsent: (action) => new Promise((resolve) => setPending({ action, resolve })),
      isSignedIn: () => Boolean(auth.currentUser),
    });
    tools.forEach((tool) => modelContext.registerTool(tool));
    return () => tools.forEach((tool) => modelContext.unregisterTool(tool.name));
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (pending && dialog && !dialog.open) dialog.showModal();
  }, [pending]);

  function answer(allowed: boolean) {
    pending?.resolve(allowed);
    setPending(null);
    if (dialogRef.current?.open) dialogRef.current.close();
  }

  if (!pending) return null;
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      // Escape closes the dialog: that is a "Deny".
      onClose={() => answer(false)}
    >
      <h2 id={titleId}>Allow the AI agent to act?</h2>
      <p>The browser agent asks to do this as you:</p>
      <p className={styles.action}>{pending.action}</p>
      <div className={styles.actions}>
        <button type='button' onClick={() => answer(true)}>
          Allow
        </button>
        <button type='button' onClick={() => answer(false)} autoFocus>
          Deny
        </button>
      </div>
    </dialog>
  );
}
