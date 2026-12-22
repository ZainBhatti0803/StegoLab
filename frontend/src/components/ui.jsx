/*
  ui.jsx: small building blocks shared by every panel.
*/
import { LoaderCircle } from "lucide-react";

/** The main action button: solid acid green, with a loading spinner. */
export function PrimaryButton({ children, loading, loadingText, icon: Icon, className = "", ...props }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`group relative inline-flex h-12 w-full items-center justify-center gap-2.5 overflow-hidden
        rounded-md bg-acid px-5 font-mono text-[13px] font-semibold tracking-wider text-ink-950 uppercase
        transition hover:bg-[#d6ff6b] active:scale-[0.99]
        disabled:cursor-not-allowed disabled:bg-ink-800 disabled:text-mute ${className}`}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : Icon && <Icon className="size-4" />}
      {loading ? loadingText || "Working…" : children}
    </button>
  );
}

/** A secondary, outlined button. */
export function GhostButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <button
      {...props}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line-strong
        px-4 font-mono text-xs tracking-wider text-paper uppercase transition
        hover:border-acid hover:text-acid disabled:opacity-40 ${className}`}
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </button>
  );
}

/** "01 · Specimen" style heading used at the top of each column. */
export function StepLabel({ index, children, right }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="label flex items-center gap-2">
        <span className="text-acid">{index}</span>
        <span className="h-px w-4 bg-line-strong" />
        {children}
      </div>
      {right}
    </div>
  );
}

/** A small number + caption box used in result panels. */
export function Stat({ value, label, accent }) {
  return (
    <div className="rounded-md border border-line bg-ink-850/60 px-3 py-2.5">
      <div className={`font-mono text-lg leading-tight ${accent ? "text-acid" : "text-paper"}`}>{value}</div>
      <div className="label mt-1 !text-[10px]">{label}</div>
    </div>
  );
}
