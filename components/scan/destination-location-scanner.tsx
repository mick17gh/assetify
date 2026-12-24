"use client";

import { useEffect, useRef, useState } from "react";
import { CameraOff, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MovementFormOptions } from "@/lib/qr/asset-scan-profile";
import { parseQrScanValue, QR_LOCATION_TYPES, type QrLocationType } from "@/lib/qr/payload";

type ScannerControls = { stop: () => void };

export function DestinationLocationScanner({
  options,
  onLocation,
}: {
  options: MovementFormOptions;
  onLocation: (location: { type: QrLocationType; id: string }) => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanInput, setScanInput] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<ScannerControls | null>(null);

  useEffect(() => {
    if (!scanning) {
      scannerRef.current?.stop();
      scannerRef.current = null;
      return;
    }

    let canceled = false;
    let mountedControls: ScannerControls | null = null;

    async function startScanner() {
      if (!videoRef.current) return;
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
          if (canceled || !result) return;
          applyScan(result.getText());
        });
        mountedControls = controls;
        scannerRef.current = controls;
      } catch {
        if (!canceled) {
          setScanError("Camera scanner is unavailable in this browser. Pick the destination below.");
          setScanning(false);
        }
      }
    }

    void startScanner();
    return () => {
      canceled = true;
      mountedControls?.stop();
      if (scannerRef.current === mountedControls) scannerRef.current = null;
    };
  }, [scanning]);

  function applyScan(rawValue: string) {
    const parsed = parseQrScanValue(rawValue);
    if (!parsed) {
      setScanError("QR payload was not recognized.");
      return;
    }
    if (parsed.kind !== "location") {
      setScanError("Scan a branch, room, or shelf tag to set the destination.");
      return;
    }

    if (parsed.locationType === QR_LOCATION_TYPES.BRANCH) {
      const branch = options.branches.find((item) => item.id === parsed.locationId);
      if (!branch) {
        setScanError("Scanned branch was not found.");
        return;
      }
    } else if (parsed.locationType === QR_LOCATION_TYPES.ROOM) {
      const room = options.rooms.find((item) => item.id === parsed.locationId);
      if (!room) {
        setScanError("Scanned room was not found.");
        return;
      }
    } else {
      const shelf = options.shelves.find((item) => item.id === parsed.locationId);
      if (!shelf) {
        setScanError("Scanned shelf was not found.");
        return;
      }
    }

    setScanError(null);
    setScanning(false);
    onLocation({ type: parsed.locationType, id: parsed.locationId });
  }

  return (
    <div className="space-y-3 rounded-xl border border-navy-200 bg-white p-3 shadow-sm">
      <div>
        <p className="text-sm font-medium text-navy-950">Destination</p>
        <p className="mt-1 text-sm text-navy-900/70">Scan a location tag, or choose the destination in the form.</p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full cursor-pointer border-navy-200"
        onClick={() => {
          setScanError(null);
          setScanning((current) => !current);
        }}
      >
        {scanning ? <CameraOff className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
        {scanning ? "Stop scanning" : "Scan location tag"}
      </Button>
      {scanning ? (
        <video ref={videoRef} className="aspect-[3/4] w-full rounded-lg bg-black object-cover" playsInline muted />
      ) : null}
      <div className="flex gap-2">
        <input
          value={scanInput}
          onChange={(event) => setScanInput(event.target.value)}
          placeholder="Or paste location tag value"
          className="h-11 min-w-0 flex-1 rounded-md border border-navy-200 px-3 text-base"
        />
        <Button
          type="button"
          variant="secondary"
          className="h-11 shrink-0 cursor-pointer"
          onClick={() => {
            applyScan(scanInput);
            setScanInput("");
          }}
        >
          Apply
        </Button>
      </div>
      {scanError ? <p className="text-sm text-red-700">{scanError}</p> : null}
    </div>
  );
}
