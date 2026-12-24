"use client";

import { useState } from "react";
import { AssetMovementForm } from "@/components/scan/asset-movement-form";
import { DestinationLocationScanner } from "@/components/scan/destination-location-scanner";
import type { AssetScanProfile, MovementFormOptions } from "@/lib/qr/asset-scan-profile";
import type { QrLocationType } from "@/lib/qr/payload";

export function AssetScanWorkspace({
  profile,
  options,
  initialLocationType,
  initialLocationId,
  redirectTo,
}: {
  profile: AssetScanProfile;
  options: MovementFormOptions;
  initialLocationType?: QrLocationType;
  initialLocationId?: string;
  redirectTo: string;
}) {
  const [locationPrefill, setLocationPrefill] = useState<{ type: QrLocationType; id: string } | null>(
    initialLocationType && initialLocationId ? { type: initialLocationType, id: initialLocationId } : null,
  );

  return (
    <div className="space-y-4">
      <DestinationLocationScanner options={options} onLocation={setLocationPrefill} />
      <AssetMovementForm
        assetId={profile.id}
        options={options}
        initialLocationType={initialLocationType}
        initialLocationId={initialLocationId}
        locationPrefill={locationPrefill}
        currentLocation={{
          branchId: profile.branchId,
          departmentId: profile.departmentId,
          roomId: profile.roomId,
          shelfId: profile.shelfId,
          custodianId: profile.custodianId,
        }}
        redirectTo={redirectTo}
        title="Record movement"
        showAssetSelect={false}
        mobile
        stickySubmit
      />
    </div>
  );
}
