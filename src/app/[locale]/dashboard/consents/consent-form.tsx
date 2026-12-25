"use client";

import { useNotice, useT } from "@/i18n/provider";
import { useActionState } from "react";
import { ConsentCheckboxes } from "@/components/consent-checkboxes";
import { Button } from "@/components/ui/button";
import { legalDocument, type LegalDocument } from "@/lib/legal/documents";
import { acceptConsents, type ConsentFormState } from "./actions";

export function ConsentForm({ documentIds, next }: { documentIds: string[]; next: string }) {
  const t = useT("member");
  const common = useT("common");
  const tn = useNotice();
  const [state, action, pending] = useActionState<ConsentFormState, FormData>(acceptConsents, {});
  const documents = documentIds.map(legalDocument).filter((d): d is LegalDocument => d !== null);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <ConsentCheckboxes documents={documents} error={state.error && tn(state.error)} disabled={pending} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? common("saving") : t("acceptAndContinue")}
      </Button>
    </form>
  );
}
