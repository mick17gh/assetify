"use client";

import { useState } from "react";
import { EnumSelect } from "@/components/shared/enum-select";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { Label } from "@/components/ui/label";
import { ACKNOWLEDGEMENT_METHOD, ASSIGNMENT_TYPE, MOVEMENT_TYPE, TRANSFER_REASON } from "@/constants";

export function MovementExtraFields({ movementType, mobile = false }: { movementType: string; mobile?: boolean }) {
  const [method, setMethod] = useState("");
  const [defer, setDefer] = useState(false);
  const staff = movementType === MOVEMENT_TYPE.STAFF_ASSIGNMENT;

  return (
    <>
      <EnumSelect name="transferReason" label="Transfer reason" labelKey="transferReason" values={TRANSFER_REASON} required />
      {staff ? (
        <>
          <EnumSelect name="assignmentType" label="Assignment type" labelKey="assignmentType" values={ASSIGNMENT_TYPE} required />
          <SetupTextField name="expectedReturnDate" label="Expected return" type="date" />
          <label className={`flex items-center gap-3 text-sm text-navy-900 ${mobile ? "min-h-11" : ""}`}>
            <input
              type="checkbox"
              name="acknowledgementDeferred"
              value="true"
              checked={defer}
              onChange={(event) => {
                setDefer(event.target.checked);
                if (event.target.checked) setMethod("");
              }}
              className={mobile ? "h-5 w-5" : "h-4 w-4"}
            />
            Defer acknowledgement to assignee inbox
          </label>
          {!defer ? (
            <>
              <EnumSelect
                name="acknowledgementMethod"
                label="Assignee acknowledgement"
                labelKey="acknowledgementMethod"
                values={ACKNOWLEDGEMENT_METHOD}
                value={method}
                onValueChange={setMethod}
                required
              />
              {method === ACKNOWLEDGEMENT_METHOD.CHECKBOX ? (
                <label className={`flex items-center gap-3 text-sm text-navy-900 ${mobile ? "min-h-11" : ""}`}>
                  <input type="checkbox" name="acknowledgementAccepted" value="true" required className={mobile ? "h-5 w-5" : "h-4 w-4"} />
                  Assignee accepts custody
                </label>
              ) : null}
              {method === ACKNOWLEDGEMENT_METHOD.PIN ? (
                <SetupTextField name="acknowledgementPin" label="Assignee PIN" required minLength={4} type="password" />
              ) : null}
              {method === ACKNOWLEDGEMENT_METHOD.SIGNATURE ? (
                <SetupTextField name="acknowledgementNote" label="Signature name" required minLength={2} />
              ) : null}
              {!method ? (
                <Label className="text-xs text-navy-900/60">
                  Accept now, or defer so the assignee must confirm later.
                </Label>
              ) : null}
            </>
          ) : (
            <Label className="text-xs text-navy-900/60">
              Assignment is saved with pending acknowledgement. The assignee must accept from Acknowledgements.
            </Label>
          )}
        </>
      ) : null}
    </>
  );
}
