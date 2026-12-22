// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
import { Alert, Button, Input, Label, SignalBadge } from "@repo/ui";
import { Exit } from "effect";
import { Eye, EyeOff, Fingerprint, KeyRound, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { CompanionVaultManager } from "../../gen/companion__vaultManager.ts";
import { PRIMARY_ROLES, roleIn, type SavedPasswordItem } from "../companionTypes.ts";
import {
  useActionFeedback,
  usePasswordVaultState,
  useSession,
  useVaultManagerSelector,
} from "../useCompanion.ts";

const selectVault = (vault: CompanionVaultManager) => vault;

interface PasswordDraft {
  readonly id?: string;
  readonly site: string;
  readonly username: string;
  readonly secret: string;
  readonly notes: string;
}

function PasswordForm({
  heading,
  initial,
  busy,
  onSave,
  onCancel,
}: {
  readonly heading: string;
  readonly initial: PasswordDraft;
  readonly busy: boolean;
  readonly onSave: (draft: PasswordDraft) => void;
  readonly onCancel: () => void;
}) {
  const [site, setSite] = useState(initial.site);
  const [username, setUsername] = useState(initial.username);
  const [secret, setSecret] = useState(initial.secret);
  const [notes, setNotes] = useState(initial.notes);

  return (
    <section aria-label={heading} className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <header className="flex items-center justify-between gap-2">
        <h4 className="m-0 text-control font-bold text-foreground">{heading}</h4>
        <Button variant="outline" size="sm" className="min-h-10 rounded-full" onClick={onCancel}>
          <X aria-hidden size={15} />
          Cancel
        </Button>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="pw-site">Site or service</Label>
          <Input
            id="pw-site"
            placeholder="MyChart"
            value={site}
            onChange={(event) => setSite(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="pw-username">Username or email</Label>
          <Input
            id="pw-username"
            placeholder="margaret@example.com"
            value={username}
            onChange={(event) => setUsername(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="pw-secret">Password</Label>
        <Input
          id="pw-secret"
          type="password"
          value={secret}
          onChange={(event) => setSecret(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="pw-notes">Notes (optional)</Label>
        <Input
          id="pw-notes"
          value={notes}
          onChange={(event) => setNotes(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>
      <Button
        variant="prominent"
        size="md"
        loading={busy}
        disabled={busy || site.trim() === "" || secret.trim() === ""}
        data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"'
        data-quint="managePasswordItem"
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() =>
          onSave({
            ...(initial.id !== undefined ? { id: initial.id } : {}),
            site: site.trim(),
            username: username.trim(),
            secret: secret.trim(),
            notes: notes.trim(),
          })
        }
      >
        Save password
      </Button>
    </section>
  );
}

function PasswordRow({
  item,
  busy,
  onEdit,
  onDelete,
}: {
  readonly item: SavedPasswordItem;
  readonly busy: boolean;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const [revealed, setRevealed] = useState(false);

  return (
    <li className="flex flex-col gap-2 rounded-row border border-border bg-panel px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-control font-bold text-foreground">{item.site}</span>
          {item.username ? <span className="text-detail text-muted-foreground">{item.username}</span> : null}
          <span className="font-mono text-detail text-foreground">
            {revealed ? item.secret : "••••••••"}
          </span>
          {item.notes ? <span className="text-detail text-muted-foreground">{item.notes}</span> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={revealed ? `Hide password for ${item.site}` : `Show password for ${item.site}`}
            className="min-h-11 rounded-full"
            onClick={() => setRevealed((prev) => !prev)}
          >
            {revealed ? <EyeOff aria-hidden size={15} /> : <Eye aria-hidden size={15} />}
            {revealed ? "Hide" : "Show"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={`Edit password for ${item.site}`}
            className="min-h-11 rounded-full"
            onClick={onEdit}
          >
            <Pencil aria-hidden size={15} />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={`Delete password for ${item.site}`}
            data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"'
            data-quint="managePasswordItem"
            className="min-h-11 rounded-full border-destructive/35 text-destructive"
            onClick={onDelete}
          >
            <Trash2 aria-hidden size={15} />
            Delete
          </Button>
        </div>
      </div>
    </li>
  );
}

export function PasswordsSection() {
  const session = useSession();
  const vault = useVaultManagerSelector(selectVault);
  const passwordState = usePasswordVaultState();
  const { error, busy, run } = useActionFeedback();
  const [adding, setAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<SavedPasswordItem | null>(null);

  const admin = roleIn(session, "vault", PRIMARY_ROLES);
  if (admin === undefined) return null;

  return (
    <section
      aria-label="Passwords"
      data-admin-only="passwords"
      data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"'
      className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound aria-hidden size={18} />
          <h3 className="m-0 text-control font-bold text-foreground">Passwords</h3>
          <SignalBadge tone={vault.passwordsOpen ? "ok" : "neutral"} size="sm">
            {vault.passwordsOpen ? "Unlocked" : "Admin only"}
          </SignalBadge>
        </div>
        {vault.passwordsOpen ? (
          <Button
            variant={adding ? "outline" : "prominent"}
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => {
              setEditingItem(null);
              setAdding((open) => !open);
            }}
          >
            {adding ? <X aria-hidden size={15} /> : <Plus aria-hidden size={15} />}
            {adding ? "Close" : "Add password"}
          </Button>
        ) : null}
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!vault.passwordsOpen ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-detail text-muted-foreground">
            Saved sign-ins are visible only to the household admin after Face ID on a verified phone.
          </p>
          <Button
            variant="prominent"
            size="md"
            loading={busy}
            disabled={busy}
            data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"'
            data-quint="openPasswords"
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() => void run((shell) => shell.openPasswords())}
          >
            <Fingerprint aria-hidden size={18} />
            Unlock passwords
          </Button>
        </div>
      ) : (
        <>
          {adding ? (
            <PasswordForm
              heading="New saved password"
              initial={{ site: "", username: "", secret: "", notes: "" }}
              busy={busy}
              onCancel={() => setAdding(false)}
              onSave={(draft) => {
                void run((shell) => shell.savePasswordItem(draft)).then((exit) => {
                  if (Exit.isSuccess(exit)) setAdding(false);
                });
              }}
            />
          ) : null}

          {editingItem !== null ? (
            <PasswordForm
              heading={`Edit ${editingItem.site}`}
              initial={editingItem}
              busy={busy}
              onCancel={() => setEditingItem(null)}
              onSave={(draft) => {
                void run((shell) => shell.savePasswordItem(draft)).then((exit) => {
                  if (Exit.isSuccess(exit)) setEditingItem(null);
                });
              }}
            />
          ) : null}

          {passwordState.items.length === 0 ? (
            <p className="m-0 text-detail text-muted-foreground">No saved passwords yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {passwordState.items.map((item) => (
                <PasswordRow
                  key={item.id}
                  item={item}
                  busy={busy}
                  onEdit={() => {
                    setAdding(false);
                    setEditingItem(item);
                  }}
                  onDelete={() => void run((shell) => shell.deletePasswordItem(item.id))}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
