/*
  HidePanel: "01 Hide" tab.
  Flow: pick image -> (backend measures capacity) -> type message
        -> optional password -> Hide & Download -> compare original vs stego.
*/
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, EyeOff, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { getCapacity, hideMessage } from "../lib/api";
import { dataSize } from "../lib/payload";
import Dropzone from "./Dropzone";
import PasswordField from "./PasswordField";
import PayloadMeter from "./PayloadMeter";
import CompareViewer from "./CompareViewer";
import { GhostButton, PrimaryButton, Stat, StepLabel } from "./ui";

/** Make the browser download a Blob as a file. */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function HidePanel({ active }) {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null); // capacity info from the backend
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { blob, filename, stats }
  const resultRef = useRef(null);

  const encrypted = password.length > 0;
  const tooLong = info && dataSize(message, encrypted) > info.capacity_bytes;
  const canHide = file && info && message.length > 0 && !tooLong && !loading;

  // When a new image is chosen, ask the backend how much it can hold.
  async function selectFile(newFile) {
    setFile(newFile);
    setInfo(null);
    setResult(null);
    try {
      setInfo(await getCapacity(newFile));
    } catch (error) {
      toast.error(error.message);
      setFile(null);
    }
  }

  function reset() {
    setFile(null);
    setInfo(null);
    setResult(null);
    setMessage("");
    setPassword("");
  }

  async function hide() {
    if (!canHide) return;
    setLoading(true);
    try {
      const output = await hideMessage(file, message, password);
      setResult(output);
      downloadBlob(output.blob, output.filename);
      toast.success("Message hidden", {
        description: `${output.filename} downloaded${encrypted ? " · encrypted with your password" : ""}`,
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }

  // Scroll down to the result once it appears.
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

  return (
    <div>
      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
        {/* ---- Left: the cover image -------------------------------------- */}
        <section>
          <StepLabel index="01">Cover image</StepLabel>
          <Dropzone
            file={file}
            onFile={selectFile}
            onClear={reset}
            active={active}
            dimensions={info}
            hint="PNG · JPG · BMP. Output is always PNG."
          />
          {file && !info && <p className="mt-3 font-mono text-xs text-mute">Measuring capacity…</p>}
          {info && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat value={(info.width * info.height).toLocaleString()} label="pixels" />
              <Stat value={info.max_chars.toLocaleString()} label="max chars" accent />
              <Stat value={info.max_chars_encrypted.toLocaleString()} label="max with password" />
            </div>
          )}
        </section>

        {/* ---- Right: message + password ----------------------------------- */}
        <section className="space-y-7">
          <div>
            <StepLabel index="02">Secret message</StepLabel>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type the message you want to hide…"
              rows={5}
              className="w-full resize-y rounded-md border border-line bg-ink-850 p-3.5 font-mono text-sm leading-relaxed
                text-paper outline-none transition placeholder:text-mute/60 focus:border-acid"
            />
            <div className="mt-4">
              <PayloadMeter message={message} encrypted={encrypted} info={info} />
            </div>
          </div>

          <div>
            <StepLabel index="03" right={<span className="label">optional</span>}>
              Password
            </StepLabel>
            <PasswordField
              value={password}
              onChange={setPassword}
              placeholder="Leave empty to hide as plain text"
              showStrength
              onEnter={hide}
            />
          </div>

          <PrimaryButton icon={Download} onClick={hide} disabled={!canHide} loading={loading} loadingText={encrypted ? "Deriving key · embedding…" : "Embedding bits…"}>
            Hide &amp; Download
          </PrimaryButton>
          {!file && <p className="-mt-4 text-center font-mono text-[11px] text-mute">Load a cover image to begin.</p>}
        </section>
      </div>

      {/* ---- Result: proof that it worked --------------------------------- */}
      <AnimatePresence>
        {result && (
          <motion.section
            ref={resultRef}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-12 scroll-mt-24 border-t border-line pt-10"
          >
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="label mb-2 !text-acid">● Embedding complete</div>
                <h3 className="font-display text-3xl text-paper italic sm:text-4xl">Spot the difference.</h3>
                <p className="mt-2 max-w-xl text-sm text-mute">
                  Your message is now inside <span className="font-mono text-soft">{result.filename}</span>. The two
                  images look identical. Switch views to see where the bits actually went.
                </p>
              </div>
              <div className="flex gap-2">
                <GhostButton icon={Download} onClick={() => downloadBlob(result.blob, result.filename)}>
                  Download again
                </GhostButton>
                <GhostButton icon={RotateCcw} onClick={reset}>
                  New
                </GhostButton>
              </div>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat value={result.stats.bitsUsed.toLocaleString()} label="bits written" accent />
              <Stat value={result.stats.valuesChanged.toLocaleString()} label="values changed" />
              <Stat
                value={`${((result.stats.valuesChanged / result.stats.totalValues) * 100).toFixed(3)}%`}
                label="of all colour values"
              />
              <Stat value="±1" label="max change / value" />
            </div>

            <CompareViewer originalFile={file} stegoBlob={result.blob} />

            <div className="mt-6 flex items-start gap-3 rounded-md border border-amber/25 bg-amber/5 p-4 text-sm text-amber/90">
              <EyeOff className="mt-0.5 size-4 shrink-0" />
              <p>
                Share the PNG file as it is (as a document or file). Apps like WhatsApp and Instagram recompress
                images to JPG, which destroys the hidden bits.
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
