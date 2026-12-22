/*
  AnalyzePanel: "03 Analyze" tab (steganalysis).
  Answers: "Does this image contain hidden data?" WITHOUT knowing the password.

  Two methods (see analyze_image in backend/stego_core.py):
    1. Signature check  - looks for this app's "STG1" header (a definite answer).
    2. Chi-square attack - a statistical test that detects LSB embedding by ANY
                           sequential LSB tool, shown as a scan over the image.
*/
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Radar, ShieldAlert, ShieldCheck, ShieldQuestion, Fingerprint } from "lucide-react";
import { toast } from "sonner";
import { analyzeImage } from "../lib/api";
import Dropzone from "./Dropzone";
import { Stat, StepLabel } from "./ui";

const VERDICTS = {
  hidden_message: {
    title: "Hidden message found",
    icon: ShieldAlert,
    tone: "text-acid border-acid/40 bg-acid/5",
    text: "This image carries a StegoLab payload: the STG1 signature is in its least significant bits.",
  },
  likely_hidden: {
    title: "LSB embedding likely",
    icon: ShieldAlert,
    tone: "text-amber border-amber/40 bg-amber/5",
    text: "The last bits at the start of the image are statistically too uniform for a natural photo. Another LSB tool may have hidden data here.",
  },
  inconclusive: {
    title: "Inconclusive",
    icon: ShieldQuestion,
    tone: "text-cyan border-cyan/40 bg-cyan/5",
    text: "Some signs of uniform last bits, but not strong enough to be sure. Noisy images can look like this naturally.",
  },
  clean: {
    title: "No signs of LSB data",
    icon: ShieldCheck,
    tone: "text-soft border-line-strong bg-ink-850",
    text: "The chi-square test found normal, uneven value pairs. Very short messages can still go undetected.",
  },
};

export default function AnalyzePanel({ active, onOpenInReveal }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);

  // Analysis starts as soon as an image is dropped.
  async function selectFile(newFile) {
    setFile(newFile);
    setReport(null);
    if (!newFile) return;
    setLoading(true);
    try {
      setReport(await analyzeImage(newFile));
    } catch (error) {
      toast.error(error.message);
      setFile(null);
    } finally {
      setLoading(false);
    }
  }

  // Overlay drawn on top of the image: a scanning line while loading, then one
  // band per slice, tinted by how suspicious that slice is. Pixels are stored
  // row by row, so slice 1 of 50 = the top 2% of rows, and so on.
  const overlay = (
    <>
      {loading && (
        <div className="pointer-events-none absolute inset-0 bg-ink-950/30">
          <div className="absolute inset-x-0 h-0.5 animate-scan bg-acid shadow-[0_0_18px_4px_rgb(200_255_61/0.55)]" />
        </div>
      )}
      {report && (
        <div className="pointer-events-none absolute inset-0 flex flex-col">
          {report.segments.map((p, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.012 }}
              className="flex-1"
              style={{ background: p >= 0.5 ? `rgb(200 255 61 / ${0.12 + p * 0.33})` : "rgb(8 9 11 / 0.25)" }}
            />
          ))}
        </div>
      )}
    </>
  );

  const verdict = report && VERDICTS[report.verdict];

  return (
    <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
      <section>
        <StepLabel index="01">Suspect image</StepLabel>
        <Dropzone
          file={file}
          onFile={selectFile}
          onClear={() => selectFile(null)}
          active={active}
          dimensions={report}
          overlay={overlay}
          hint="Any PNG · JPG · BMP: no password needed"
        />
        {report && (
          <p className="mt-3 font-mono text-[11px] text-mute">
            <span className="mr-1.5 inline-block size-2 bg-acid/60" /> green bands = slices where the last bits look
            embedded
          </p>
        )}
      </section>

      <section className="space-y-6">
        <StepLabel index="02">Forensic report</StepLabel>

        <AnimatePresence mode="wait">
          {!report && (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-md border border-dashed border-line p-6"
            >
              <Radar className={`mb-3 size-6 ${loading ? "animate-pulse text-acid" : "text-mute"}`} />
              <p className="text-sm text-paper">{loading ? "Scanning least significant bits…" : "Drop any image to scan it."}</p>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                The scanner runs a chi-square attack (Westfeld &amp; Pfitzmann, 1999): hiding random bits makes value
                pairs like 180/181 appear equally often, which almost never happens in a real photo.
              </p>
            </motion.div>
          )}

          {report && (
            <motion.div key="report" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              {/* Verdict */}
              <div className={`rounded-md border p-5 ${verdict.tone}`}>
                <div className="flex items-center gap-3">
                  <verdict.icon className="size-6" />
                  <h3 className="font-display text-2xl text-paper italic sm:text-3xl">{verdict.title}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-soft">{verdict.text}</p>
                {report.signature.found && (
                  <button
                    onClick={() => onOpenInReveal(file)}
                    className="mt-4 inline-flex items-center gap-2 font-mono text-xs tracking-wider text-acid uppercase hover:underline"
                  >
                    Open in Reveal <ArrowRight className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Numbers */}
              <div className="grid grid-cols-3 gap-2">
                <Stat
                  value={report.signature.found ? (report.signature.encrypted ? "LOCKED" : "PLAIN") : "—"}
                  label="STG1 payload"
                  accent={report.signature.found}
                />
                <Stat value={`${Math.round(report.segments[0] * 100)}%`} label="p · first slice" />
                <Stat value={`${Math.round(report.suspicious_ratio * 100)}%`} label="image affected" />
              </div>

              {/* Chi-square chart */}
              <SegmentChart segments={report.segments} />

              {report.signature.found && (
                <p className="flex items-start gap-2 font-mono text-[11px] leading-relaxed text-mute">
                  <Fingerprint className="mt-0.5 size-3.5 shrink-0 text-acid" />
                  Signature: magic STG1 · flag {report.signature.encrypted ? "1 (encrypted)" : "0 (plain)"} ·{" "}
                  {report.signature.payload_bytes.toLocaleString()} data bytes.
                  {report.suspicious_ratio === 0 && " The message is too small for the statistics to notice."}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

/** Bar chart: embedding probability for each slice, start to end of the image. */
function SegmentChart({ segments }) {
  return (
    <div className="rounded-md border border-line bg-ink-900 p-4">
      <div className="label mb-3 flex justify-between">
        <span>Embedding probability per slice</span>
        <span>χ² test</span>
      </div>
      <div className="relative flex h-28 items-end gap-[2px]">
        {/* 50% threshold line */}
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line-strong" />
        {segments.map((p, i) => (
          <motion.div
            key={i}
            className={`flex-1 rounded-t-[1px] ${p >= 0.5 ? "bg-acid" : "bg-line-strong"}`}
            initial={{ height: 0 }}
            animate={{ height: `${Math.max(p * 100, 2)}%` }}
            transition={{ delay: i * 0.015, type: "spring", stiffness: 200, damping: 24 }}
            title={`Slice ${i + 1}: p = ${p.toFixed(3)}`}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-mute">
        <span>top of image</span>
        <span>p = 0.5</span>
        <span>bottom</span>
      </div>
    </div>
  );
}
