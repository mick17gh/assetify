import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { AssetScanProfile } from "@/lib/qr/asset-scan-profile";

export function AssetScanProfileCard({ profile }: { profile: AssetScanProfile }) {
  const location = [profile.branch, profile.room !== "N/A" ? profile.room : null, profile.shelf !== "N/A" ? profile.shelf : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="gap-0 border-navy-200 py-0 shadow-sm">
      <CardContent className="space-y-3 p-3">
        <div className="flex items-start gap-3">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-navy-100 bg-navy-50">
            {profile.photoUrl ? (
              <Image
                src={profile.photoUrl}
                alt={`${profile.name} photo`}
                fill
                sizes="64px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="flex h-full items-center justify-center px-1 text-center text-[11px] leading-tight text-navy-900/55">
                No photo
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold tracking-tight text-navy-950">{profile.name}</h1>
            <p className="mt-0.5 text-sm text-navy-900/70">{profile.ain}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{profile.status}</Badge>
              <Badge variant="secondary">{profile.condition}</Badge>
            </div>
          </div>
        </div>

        <p className="text-sm text-navy-900/80">{location}</p>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <ProfileField label="Category" value={profile.category} />
          <ProfileField label="Custodian" value={profile.custodian} />
          <ProfileField label="Department" value={profile.department} />
          <ProfileField label="Room / shelf" value={`${profile.room} / ${profile.shelf}`} />
          <ProfileField label="Serial" value={profile.serialNumber} />
          <ProfileField label="Warranty" value={profile.warrantyExpiry} />
        </div>
      </CardContent>
    </Card>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-navy-100 bg-white px-2.5 py-2">
      <p className="text-[11px] text-navy-900/60">{label}</p>
      <p className="mt-0.5 break-words text-sm font-medium text-navy-950">{value}</p>
    </div>
  );
}
