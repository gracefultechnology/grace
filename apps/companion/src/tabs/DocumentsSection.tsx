// spec/companion/vaultManager.md, "Story: Choose who sees each of Margaret's documents and whether Grace may use it"
import { Alert, Checkbox } from "@repo/ui";
import { canSetDocumentSwitches, type CompanionVaultManager, type DocumentShare } from "../../gen/companion__vaultManager.ts";
import { PRIMARY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { useActionFeedback, useSession, useVaultManagerSelector } from "../useCompanion.ts";

const selectVault = (vault: CompanionVaultManager) => vault;

function DocumentRow({
  doc,
  vault,
  seniorLabel,
}: {
  readonly doc: DocumentShare;
  readonly vault: CompanionVaultManager;
  readonly seniorLabel: string;
}) {
  const session = useSession();
  const { error, run } = useActionFeedback();
  const owner = roleIn(session, "documents", PRIMARY_ROLES);
  const canSet = (familyCanSee: boolean, graceCanUse: boolean) =>
    owner !== undefined && canSetDocumentSwitches(vault, doc.docId, familyCanSee, graceCanUse, owner);
  const set = (familyCanSee: boolean, graceCanUse: boolean) =>
    void run((shell) => shell.setDocumentSwitches({ docId: doc.docId, familyCanSee, graceCanUse }));

  return (
    <li className="flex flex-col gap-2 rounded-row border border-border bg-card px-4 py-3">
      <span className="text-control font-bold text-foreground">{doc.docId}</span>
      {error ? <Alert variant="caution">{error}</Alert> : null}
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
        <Checkbox
          aria-label="Family can see it"
          checked={doc.familyCanSee}
          disabled={!canSet(!doc.familyCanSee, doc.familyCanSee && doc.graceCanUse)}
          onCheckedChange={(checked) => set(checked === true, checked === true && doc.graceCanUse)}
        />
        <span>Family can see it</span>
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
        <Checkbox
          aria-label={`Grace can use it to help ${seniorLabel}`}
          checked={doc.graceCanUse}
          disabled={!canSet(doc.familyCanSee, !doc.graceCanUse)}
          onCheckedChange={(checked) => set(doc.familyCanSee, checked === true)}
        />
        <span>Grace can use it to help {seniorLabel}</span>
      </label>
    </li>
  );
}

export function DocumentsSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const vault = useVaultManagerSelector(selectVault);

  if (!areaConnected(session, "documents")) return null;

  return (
    <section aria-label="Documents" className="flex flex-col gap-3">
      <h2 className="m-0 text-body font-bold text-foreground">Documents</h2>
      {vault.docs.length === 0 ? (
        <p className="m-0 text-detail text-muted-foreground">{seniorLabel} hasn&rsquo;t shared any documents yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {vault.docs.map((doc) => (
            <DocumentRow key={doc.docId} doc={doc} vault={vault} seniorLabel={seniorLabel} />
          ))}
        </ul>
      )}
    </section>
  );
}
