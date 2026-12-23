export function FormLegend() {
  return <p className="text-xs text-navy-900/60">* Required</p>;
}

export function RequiredMark() {
  return (
    <span className="text-rose-600" aria-hidden>
      {" "}
      *
    </span>
  );
}
