import { Clock3 } from "@/components/icons";

import { PageShell, Prose } from "@/components/landing/page-shell";
import { type LegalDocument } from "@/lib/legal/documents";

export function LegalDocumentPage({ document }: { readonly document: LegalDocument }) {
  return (
    <PageShell eyebrow="Legal" title={document.title} lede={document.summary}>
      <div className="rounded-2xl border border-hairline bg-paper p-6 sm:p-8">
        <p className="mb-4 text-sm text-ink-soft">Last updated {document.updated}</p>
        {document.status === "draft" ? (
          <div className="mb-6 flex items-center gap-2 text-sm font-medium text-ink">
            <Clock3 className="size-4 text-primary" aria-hidden />
            Draft, awaiting legal review before launch
          </div>
        ) : null}
        <Prose>
          {document.body.split(/\n{2,}/).map((block, index) =>
            block.startsWith("## ") ? (
              <h2 key={`${index}-${block}`}>{block.slice(3)}</h2>
            ) : (
              <p key={`${index}-${block}`}>{block}</p>
            ),
          )}
        </Prose>
      </div>
    </PageShell>
  );
}
