"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Trash2, X } from "lucide-react";
import type { ClientWithStats } from "@/lib/queries";

interface ClientDetailActionsProps {
  client: ClientWithStats;
}

export function ClientDetailActions({ client }: ClientDetailActionsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(client.name);
  const [contact, setContact] = useState(client.contact ?? "");
  const [socialUrl, setSocialUrl] = useState(client.socialUrl ?? "");
  const [source, setSource] = useState(client.source ?? "");
  const [notes, setNotes] = useState(client.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contact, socialUrl, source, notes }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update client.");
        return;
      }
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete client "${client.name}"?`)) return;
    const res = await fetch(`/api/clients/${client.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Could not delete client.");
      return;
    }
    router.push("/clients");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-[12px] font-medium hover:bg-surface-muted"
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit
      </button>
      {client.jobCount === 0 ? (
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-[12px] font-medium text-negative hover:bg-negative/5"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Edit client</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {error ? (
              <p className="mb-3 rounded-lg bg-negative/5 px-3 py-2 text-[12px] text-negative">
                {error}
              </p>
            ) : null}
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Contact / Email</label>
                <input
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Social URL</label>
                <input
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Source</label>
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border px-2.5 text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-[13px]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
