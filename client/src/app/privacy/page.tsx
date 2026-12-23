import { type Metadata } from "next";

import { pageMetadata } from "@/lib/seo/site";

import { LegalDocumentPage } from "@/components/landing/legal-document-page";
import { getLegalDocument } from "@/lib/legal/documents";

export const metadata: Metadata = pageMetadata("/privacy");
export default function PrivacyPage() {
  return <LegalDocumentPage document={getLegalDocument("privacy")} />;
}
