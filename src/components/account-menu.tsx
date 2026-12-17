"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient, authenticatedFetch } from "@/lib/auth-client";

export function AccountMenu() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    await authClient.signOut();
    router.replace("/sign-in");
    router.refresh();
  }

  async function deleteData() {
    setBusy(true);
    setError("");
    try {
      const response = await authenticatedFetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? "Could not delete the account data.");
        return;
      }
      await authClient.signOut();
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setError("Could not delete the account data. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="account-menu">
    <button className="account-trigger" type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <span className="avatar">{session?.user.name?.slice(0, 1).toUpperCase() ?? "U"}</span>
      <span className="account-email">{session?.user.email ?? "Account"}</span>
      <span aria-hidden="true">⌄</span>
    </button>
    {open && <div className="account-dropdown" role="menu">
      <p>{session?.user.email}</p>
      <button type="button" role="menuitem" onClick={() => void signOut()}>Sign out</button>
      <button type="button" role="menuitem" className="account-delete" onClick={() => { setOpen(false); setConfirming(true); }}>Delete my data</button>
    </div>}
    {confirming && <div className="account-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setConfirming(false); }}>
      <section className="account-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
        <h2 id="delete-account-title">Delete your data?</h2>
        <p>This permanently deletes your sources, cards, gold examples, settings, and account.</p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button><button className="btn btn-danger" type="button" disabled={busy} onClick={() => void deleteData()}>{busy ? "Deleting…" : "Delete my data"}</button></div>
      </section>
    </div>}
  </div>;
}