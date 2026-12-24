export function BrandWordmark({ className = "" }: { className?: string }) {
  return (
    <p className={`font-semibold tracking-tight text-navy-900 ${className || "text-4xl"}`.trim()}>VortAsset</p>
  );
}
