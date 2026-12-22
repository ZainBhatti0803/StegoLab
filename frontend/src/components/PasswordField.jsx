/*
  PasswordField: password input with a show/hide toggle.
  With showStrength, it also shows a strength meter and how long a brute-force
  attack would take, with plain SHA-256 vs. with PBKDF2.
*/
import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { crackTimes } from "../lib/password";

const LEVEL_COLORS = ["bg-line", "bg-alert", "bg-alert", "bg-amber", "bg-acid", "bg-acid"];

export default function PasswordField({ value, onChange, placeholder, showStrength, highlight, inputRef, onEnter }) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength && value ? crackTimes(value) : null;

  return (
    <div>
      <div
        className={`flex h-11 items-center rounded-md border bg-ink-850 transition
          focus-within:border-acid ${highlight ? "border-amber shadow-[0_0_0_3px_rgb(255_181_71/0.15)]" : "border-line"}`}
      >
        <KeyRound className={`ml-3 size-4 shrink-0 ${highlight ? "text-amber" : "text-mute"}`} />
        <input
          ref={inputRef}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
          placeholder={placeholder}
          autoComplete="new-password"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-paper outline-none placeholder:text-mute/60"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="mr-1 rounded p-2 text-mute transition hover:text-paper"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>

      {strength && (
        <div className="mt-2.5">
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((step) => (
              <div
                key={step}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.level >= step ? LEVEL_COLORS[strength.level] : "bg-line"
                }`}
              />
            ))}
          </div>
          <div className="mt-2 space-y-1 font-mono text-[11px]">
            <div className="text-paper">
              {strength.label} <span className="text-mute">· ~{strength.bits} bits of entropy (estimate)</span>
            </div>
            <div className="text-mute">
              Time to brute-force: <span className="text-alert/90">{strength.plainSha256}</span> with plain SHA-256
              {" → "}
              <span className="text-acid">{strength.withPbkdf2}</span> with PBKDF2
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
