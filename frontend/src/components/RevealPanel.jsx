/*
  RevealPanel: "02 Reveal" tab.
  Flow: pick stego image -> Reveal. If the backend answers "password_required",
  the password field lights up and the user tries again with the password.
*/
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Lock, LockOpen, ScanText } from "lucide-react";
import { toast } from "sonner";
import { revealMessage } from "../lib/api";
import Dropzone from "./Dropzone";
import PasswordField from "./PasswordField";
import { PrimaryButton, StepLabel } from "./ui";

export default function RevealPanel({ active, incoming }) {
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { message, encrypted }
  const passwordRef = useRef(null);

  function selectFile(newFile) {
    setFile(newFile);
    setResult(null);
    setNeedsPassword(false);
  }

  // An image handed over from the Analyze tab ("Open in Reveal").
  useEffect(() => {
    if (incoming) selectFile(incoming.file);
  }, [incoming]);

  async function reveal() {
    if (!file || loading) return;
    setLoading(true);
    setResult(null);
    try {
      const output = await revealMessage(file, password);
      setResult(output);
      setNeedsPassword(false);
      toast.success(output.encrypted ? "Decrypted and revealed" : "Message revealed");
    } catch (error) {
      if (error.code === "password_required" || error.code === "wrong_password") {
        setNeedsPassword(true);
        passwordRef.current?.focus();
        if (error.code === "password_required") {
          toast.warning("This message is locked", { description: "Enter the password and reveal again." });
        } else {
          toast.error("Wrong password", { description: "The HMAC check failed: nothing was decrypted." });
        }
      } else {
        toast.error(error.message);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
      <section>
        <StepLabel index="01">Stego image</StepLabel>
        <Dropzone
          file={file}
          onFile={selectFile}
          onClear={() => selectFile(null)}
          active={active}
          hint="Use the PNG this app produced"
        />
      </section>

      <section className="space-y-7">
        <div>
          <StepLabel index="02" right={<span className="label">{needsPassword ? <span className="text-amber">required</span> : "only if locked"}</span>}>
            Password
          </StepLabel>
          <PasswordField
            value={password}
            onChange={setPassword}
            placeholder={needsPassword ? "Enter the password…" : "Leave empty if the message is not locked"}
            highlight={needsPassword}
            inputRef={passwordRef}
            onEnter={reveal}
          />
          {needsPassword && (
            <p className="mt-2 flex items-center gap-2 font-mono text-[11px] text-amber">
              <Lock className="size-3" /> Encrypted payload detected (flag = 1).
            </p>
          )}
        </div>

        <PrimaryButton icon={ScanText} onClick={reveal} disabled={!file} loading={loading} loadingText="Reading bits…">
          Reveal message
        </PrimaryButton>

        <AnimatePresence mode="wait">
          {result ? (
            <motion.div key="result" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <MessageBox result={result} />
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-md border border-dashed border-line p-6 text-center font-mono text-xs text-mute"
            >
              The hidden message will appear here.
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

/** The revealed message, with a "decoding" animation and a copy button. */
function MessageBox({ result }) {
  const text = useScramble(result.message);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.message);
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy. Select the text manually.");
    }
  }

  return (
    <div className="specimen border border-acid/40 bg-ink-900">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <span className={`label flex items-center gap-2 ${result.encrypted ? "!text-amber" : "!text-acid"}`}>
          {result.encrypted ? <LockOpen className="size-3.5" /> : <ScanText className="size-3.5" />}
          {result.encrypted ? "Decrypted · AES-128 + HMAC verified" : "Plain text payload"}
        </span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded border border-line-strong px-2.5 py-1.5 font-mono text-[11px] tracking-wider text-paper uppercase transition hover:border-acid hover:text-acid"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-h-[320px] overflow-auto p-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-paper">
        {text}
      </pre>
      <div className="border-t border-line px-4 py-2 font-mono text-[10px] text-mute">
        {/* [...text] counts emoji as 1 character (.length would count 2) */}
        {[...result.message].length.toLocaleString()} characters
      </div>
    </div>
  );
}

/**
 * "Decoding" effect: characters start as random symbols and settle into the
 * real text from left to right. Pure decoration. Long messages skip it.
 */
function useScramble(target) {
  const [output, setOutput] = useState(target);

  useEffect(() => {
    if (target.length > 600 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOutput(target);
      return;
    }
    const glyphs = "01アイウエオ#$%&*+<>/\\|01";
    const duration = Math.min(900, 250 + target.length * 12);
    const start = performance.now();
    let frame;

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const settled = Math.floor(progress * target.length);
      let text = target.slice(0, settled);
      for (let i = settled; i < target.length; i++) {
        text += /\s/.test(target[i]) ? target[i] : glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      setOutput(text);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return output;
}
