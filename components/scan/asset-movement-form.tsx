"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createAssetMovementAction } from "@/app/(dashboard)/locations/actions";
import { EnumSelect } from "@/components/shared/enum-select";
import { AssetLookupSelect, UserLookupSelect } from "@/components/shared/entity-lookups";
import { OptionalReferenceSelect, ReferenceSelect } from "@/components/shared/reference-selects";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { SubmitButton } from "@/components/shared/submit-button";
import { PendingForm } from "@/components/shared/pending-form";
import { FormLegend } from "@/components/shared/form-legend";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_ROUTES, FEATURE_FLAGS, MOVEMENT_TYPE } from "@/constants";
import type { BranchRoom, MovementFormOptions, RoomShelf } from "@/lib/qr/asset-scan-profile";
import { movementFromLocationType, type QrLocationType, QR_LOCATION_TYPES } from "@/lib/qr/scan-helpers";
import { enqueueOfflineOperation } from "@/hooks/use-offline-queue";
import { MovementExtraFields } from "@/components/locations/movement-extra-fields";
import { cn } from "@/lib/utils";

function optionalId(value: string | null | undefined) {
  return value && value !== "NONE" ? value : "";
}

function defaultMovementType(location: {
  shelfId?: string | null;
  roomId?: string | null;
}) {
  if (location.shelfId) return MOVEMENT_TYPE.SHELF_TRANSFER;
  if (location.roomId) return MOVEMENT_TYPE.ROOM_TRANSFER;
  return MOVEMENT_TYPE.BRANCH_TRANSFER;
}

function seedLocationState(
  options: MovementFormOptions,
  currentLocation:
    | {
        branchId: string;
        departmentId?: string | null;
        roomId?: string | null;
        shelfId?: string | null;
        custodianId?: string | null;
      }
    | undefined,
  locationType?: QrLocationType,
  locationId?: string,
) {
  const seeded = {
    movementType: currentLocation ? defaultMovementType(currentLocation) : MOVEMENT_TYPE.BRANCH_TRANSFER,
    branchId: currentLocation?.branchId ?? options.branches[0]?.id ?? "",
    roomId: optionalId(currentLocation?.roomId),
    shelfId: optionalId(currentLocation?.shelfId),
    departmentId: optionalId(currentLocation?.departmentId),
    custodianId: optionalId(currentLocation?.custodianId),
  };

  if (!locationType || !locationId) return seeded;

  if (locationType === QR_LOCATION_TYPES.BRANCH) {
    return { ...seeded, movementType: MOVEMENT_TYPE.BRANCH_TRANSFER, branchId: locationId, roomId: "", shelfId: "" };
  }

  if (locationType === QR_LOCATION_TYPES.ROOM) {
    const room = options.rooms.find((item) => item.id === locationId);
    if (!room) return seeded;
    return {
      ...seeded,
      movementType: MOVEMENT_TYPE.ROOM_TRANSFER,
      branchId: room.branchId,
      roomId: room.id,
      shelfId: "",
    };
  }

  const shelf = options.shelves.find((item) => item.id === locationId);
  const room = shelf ? options.rooms.find((item) => item.id === shelf.roomId) : null;
  if (!shelf || !room) return seeded;
  return {
    ...seeded,
    movementType: MOVEMENT_TYPE.SHELF_TRANSFER,
    branchId: room.branchId,
    roomId: room.id,
    shelfId: shelf.id,
  };
}

export function AssetMovementForm({
  assetId,
  assetLabel,
  options,
  initialLocationType,
  initialLocationId,
  locationPrefill,
  currentLocation,
  redirectTo = APP_ROUTES.LOCATIONS,
  title = "Record movement",
  showAssetSelect = true,
  onAssetIdChange,
  mobile = false,
  stickySubmit = false,
}: {
  assetId: string;
  assetLabel?: string;
  options: MovementFormOptions;
  initialLocationType?: QrLocationType;
  initialLocationId?: string;
  locationPrefill?: { type: QrLocationType; id: string } | null;
  currentLocation?: {
    branchId: string;
    departmentId?: string | null;
    roomId?: string | null;
    shelfId?: string | null;
    custodianId?: string | null;
  };
  redirectTo?: string;
  title?: string;
  showAssetSelect?: boolean;
  onAssetIdChange?: (assetId: string) => void;
  mobile?: boolean;
  stickySubmit?: boolean;
}) {
  const router = useRouter();
  const { assetSeed, userSeed, branches, departments, rooms, shelves } = options;
  const seededLocation = seedLocationState(
    options,
    currentLocation,
    locationPrefill?.type ?? initialLocationType,
    locationPrefill?.id ?? initialLocationId,
  );
  const [selectedAssetId, setSelectedAssetId] = useState(assetId);
  const [movementType, setMovementType] = useState<string>(seededLocation.movementType);
  const [branchId, setBranchId] = useState(seededLocation.branchId);
  const [roomId, setRoomId] = useState(seededLocation.roomId);
  const [shelfId, setShelfId] = useState(seededLocation.shelfId);
  const [custodianId, setCustodianId] = useState(seededLocation.custodianId);
  const [departmentId, setDepartmentId] = useState(seededLocation.departmentId);

  const roomOptions = useMemo(
    () => rooms.filter((room) => room.branchId === branchId).map((room) => ({ id: room.id, label: room.name })),
    [rooms, branchId],
  );
  const shelfOptions = useMemo(
    () => shelves.filter((shelf) => shelf.roomId === roomId).map((shelf) => ({ id: shelf.id, label: shelf.name })),
    [shelves, roomId],
  );
  const departmentOptions = useMemo(
    () => departments.filter((department) => department.branchId === branchId).map((department) => ({ id: department.id, label: department.name })),
    [departments, branchId],
  );

  useEffect(() => {
    setSelectedAssetId(assetId);
  }, [assetId]);

  useEffect(() => {
    if (!initialLocationType || !initialLocationId) return;
    applyLocationScan(initialLocationType, initialLocationId, rooms, shelves);
  }, [initialLocationType, initialLocationId, rooms, shelves]);

  useEffect(() => {
    if (!locationPrefill) return;
    applyLocationScan(locationPrefill.type, locationPrefill.id, rooms, shelves);
  }, [locationPrefill, rooms, shelves]);

  function applyLocationScan(
    locationType: QrLocationType,
    locationId: string,
    roomList: BranchRoom[],
    shelfList: RoomShelf[],
  ) {
    if (locationType === QR_LOCATION_TYPES.BRANCH) {
      setBranchId(locationId);
      setRoomId("");
      setShelfId("");
    } else if (locationType === QR_LOCATION_TYPES.ROOM) {
      const room = roomList.find((item) => item.id === locationId);
      if (room) {
        setBranchId(room.branchId);
        setRoomId(room.id);
        setShelfId("");
      }
    } else {
      const shelf = shelfList.find((item) => item.id === locationId);
      const room = shelf ? roomList.find((item) => item.id === shelf.roomId) : null;
      if (shelf && room) {
        setBranchId(room.branchId);
        setRoomId(room.id);
        setShelfId(shelf.id);
      }
    }
    setMovementType(movementFromLocationType(locationType));
  }

  const submitButton = (
    <SubmitButton
      idleLabel="Save movement"
      pendingLabel="Saving movement..."
      disabled={!selectedAssetId}
      className={cn("w-full cursor-pointer bg-navy-900 hover:bg-navy-950", mobile && "h-12 text-base")}
    />
  );

  return (
    <Card className={cn("border-navy-200 shadow-sm", mobile && "gap-4 py-4")}>
      <CardHeader className={cn(mobile && "px-4")}>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className={cn(mobile && "px-4")}>
        <PendingForm
          action={async (formData) => {
            if (!navigator.onLine) {
              if (!FEATURE_FLAGS.ENABLE_OFFLINE_MODE) return;
              enqueueOfflineOperation({
                type: "movement.create",
                payload: Object.fromEntries(formData.entries()),
              });
              router.push(redirectTo);
              router.refresh();
              return;
            }
            await createAssetMovementAction(formData);
            router.push(redirectTo);
            router.refresh();
          }}
          successMessage="Movement recorded."
          schemaName="createMovement"
          className={cn(
            "space-y-3",
            mobile &&
              "[&_button[role=combobox]]:h-11 [&_button[role=combobox]]:text-sm [&_input]:h-11 [&_input]:text-base [&_[data-slot=select-trigger]]:h-11 [&_[data-slot=select-trigger]]:text-base",
          )}
        >
          <FormLegend />
          {showAssetSelect ? (
            <AssetLookupSelect
              name="assetId"
              seed={assetSeed}
              value={selectedAssetId}
              onValueChange={(value) => {
                setSelectedAssetId(value);
                onAssetIdChange?.(value);
              }}
              required
            />
          ) : (
            <input type="hidden" name="assetId" value={selectedAssetId} />
          )}
          {assetLabel && !showAssetSelect ? (
            <p className="rounded-md bg-navy-50 px-3 py-2 text-sm text-navy-900">{assetLabel}</p>
          ) : null}
          <EnumSelect
            name="movementType"
            label="Movement type"
            labelKey="movementType"
            values={MOVEMENT_TYPE}
            value={movementType}
            onValueChange={setMovementType}
            required
          />
          <ReferenceSelect
            name="toBranchId"
            label="Target branch"
            options={branches}
            value={branchId}
            onValueChange={(value) => {
              setBranchId(value);
              setRoomId("");
              setShelfId("");
              setDepartmentId("");
            }}
            required
          />
          {movementType === MOVEMENT_TYPE.DEPARTMENT_TRANSFER ? (
            <ReferenceSelect
              name="toDepartmentId"
              label="Target department"
              options={departmentOptions}
              value={departmentId}
              onValueChange={setDepartmentId}
              required
            />
          ) : (
            <OptionalReferenceSelect
              name="toDepartmentId"
              label="Target department"
              options={departmentOptions}
              value={departmentId}
              onValueChange={(value) => setDepartmentId(optionalId(value))}
            />
          )}
          <OptionalReferenceSelect
            name="toRoomId"
            label="Target room"
            options={roomOptions}
            value={roomId}
            onValueChange={(value) => {
              setRoomId(optionalId(value));
              setShelfId("");
            }}
          />
          <OptionalReferenceSelect
            name="toShelfId"
            label="Target shelf"
            options={shelfOptions}
            value={shelfId}
            onValueChange={(value) => setShelfId(optionalId(value))}
          />
          <UserLookupSelect
            name="toCustodianId"
            label="Target custodian"
            seed={userSeed}
            value={custodianId}
            onValueChange={(value) => setCustodianId(optionalId(value))}
            allowNone
          />
          <MovementExtraFields movementType={movementType} mobile={mobile} />
          <SetupTextField name="note" label="Movement note" placeholder="Reason or context (optional)" />
          {stickySubmit ? (
            <>
              <div className="h-20" aria-hidden />
              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-navy-200 bg-navy-50/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
                <div className="mx-auto max-w-lg">{submitButton}</div>
              </div>
            </>
          ) : (
            submitButton
          )}
        </PendingForm>
      </CardContent>
    </Card>
  );
}
