"use client";

import { useState } from "react";
import { uploadDocumentFromRepositoryAction, updateDocumentTypeAction, deleteDocumentFromRepositoryAction } from "@/app/(dashboard)/documents/actions";
import { SetupRowActions } from "@/components/settings/setup-row-actions";
import { EnumSelect } from "@/components/shared/enum-select";
import { AssetLookupSelect } from "@/components/shared/entity-lookups";
import { SetupCreateModal, SetupTextField } from "@/components/settings/setup-create-modal";
import { DOCUMENT_TYPE } from "@/constants";
import type { PickerOption } from "@/lib/lookups/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DocumentRepository({
  assetSeed,
  totalDocuments,
}: {
  assetSeed: PickerOption[];
  totalDocuments: number;
}) {
  return (
    <SetupCreateModal
      title="Upload asset document"
      triggerLabel="Upload Document"
      action={uploadDocumentFromRepositoryAction} schemaName="createDocument"
    >
      <AssetLookupSelect name="assetId" seed={assetSeed} required />
      <SetupTextField name="displayName" label="Document name" required placeholder="e.g. Warranty card 2026" minLength={1} maxLength={200} />
      <EnumSelect
        name="documentType"
        label="Document type"
        labelKey="documentType"
        values={DOCUMENT_TYPE}
        defaultValue={DOCUMENT_TYPE.OTHER}
        required
      />
      <div className="space-y-1">
        <Label htmlFor="document">Document</Label>
        <Input id="document" name="document" type="file" required />
      </div>
      <Card className="border-navy-100 bg-navy-50/70">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-navy-950">Repository summary</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 text-sm text-navy-900/70">
          {totalDocuments.toLocaleString()} document{totalDocuments === 1 ? "" : "s"} currently stored.
        </CardContent>
      </Card>
    </SetupCreateModal>
  );
}

export function DocumentRowActions({
  documentId,
  documentType,
  displayName,
}: {
  documentId: string;
  documentType: string;
  displayName: string;
}) {
  const [value, setValue] = useState(documentType);

  return (
    <SetupRowActions
      recordId={documentId}
      editTitle="Update document"
      updateAction={updateDocumentTypeAction}
                    schemaName="updateDocument"
      deleteAction={deleteDocumentFromRepositoryAction}
      editFields={
        <>
          <SetupTextField name="displayName" label="Document name" required defaultValue={displayName} minLength={1} maxLength={200} />
          <EnumSelect
            name="documentType"
            label="Document type"
            labelKey="documentType"
            values={DOCUMENT_TYPE}
            value={value}
            onValueChange={setValue}
            required
          />
          <div className="space-y-1">
            <Label htmlFor="document-replace">Replace file (optional)</Label>
            <Input id="document-replace" name="document" type="file" />
          </div>
        </>
      }
    />
  );
}
