import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Asset scan · VortAsset",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f7fc",
};

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
