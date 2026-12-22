/*
  HowItWorks: the "Method" section, explaining the whole idea in 6 simple
  steps. Each step slides in while scrolling. Written so it can be used
  directly in a presentation or viva.
*/
import { motion } from "motion/react";

const STEPS = [
  {
    title: "A picture is just numbers",
    text: "Every pixel stores three colours: Red, Green and Blue. Each one is a number from 0 to 255, saved as 8 bits.",
    visual: (
      <div className="flex items-center gap-4 font-mono text-xs">
        <div className="size-12 shrink-0 rounded" style={{ background: "rgb(181,92,44)" }} />
        <div className="space-y-1">
          <div><span className="text-[#ff7a7a]">R</span> 181 = 1011010<b className="text-paper">1</b></div>
          <div><span className="text-[#7dff9a]">G</span>  92 = 0101110<b className="text-paper">0</b></div>
          <div><span className="text-[#7ab8ff]">B</span>  44 = 0010110<b className="text-paper">0</b></div>
        </div>
      </div>
    ),
  },
  {
    title: "Overwrite the least important bit",
    text: "The last bit (LSB) only adds 0 or 1 to the value. We replace it with one bit of the message. 181 becomes 180: a difference nobody can see.",
    visual: (
      <div className="flex items-center gap-3 font-mono text-xs">
        <div className="size-10 rounded" style={{ background: "rgb(181,92,44)" }} />
        <span>1011010<b className="text-paper">1</b></span>
        <span className="text-acid">→</span>
        <span>1011010<b className="rounded-sm bg-acid px-0.5 text-ink-950">0</b></span>
        <div className="size-10 rounded" style={{ background: "rgb(180,92,44)" }} />
      </div>
    ),
  },
  {
    title: "A header so we can find it again",
    text: "Before the message we write a 9-byte header: the signature STG1, a flag (0 = plain, 1 = encrypted) and the message length. Reveal reads the header first, so it knows how much to read and whether to ask for a password.",
    visual: (
      <div className="flex h-7 w-full max-w-sm gap-[2px] font-mono text-[10px] font-semibold text-ink-950">
        <div className="flex w-[22%] items-center justify-center bg-cyan/70">STG1</div>
        <div className="flex w-[9%] items-center justify-center bg-cyan/40">F</div>
        <div className="flex w-[17%] items-center justify-center bg-cyan/55">LEN</div>
        <div className="flex flex-1 items-center justify-center bg-acid/60">DATA…</div>
      </div>
    ),
  },
  {
    title: "Optional: lock it with a password",
    text: "PBKDF2 hashes the password 600,000 times with a random salt to create a key. That makes each guess slow for an attacker. Fernet then encrypts the text with AES and seals it with an HMAC, so a wrong password is always detected and never gives you garbage.",
    visual: (
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        {["password + salt", "PBKDF2 ×600k", "256-bit key", "AES + HMAC"].map((s, i) => (
          <span key={s} className="flex items-center gap-2">
            <span className={`rounded border px-2 py-1 ${i === 3 ? "border-amber/50 text-amber" : "border-line-strong text-soft"}`}>{s}</span>
            {i < 3 && <span className="text-mute">→</span>}
          </span>
        ))}
      </div>
    ),
  },
  {
    title: "Always save as PNG",
    text: "PNG is lossless: every bit is stored exactly. JPG compression slightly changes pixel values to save space, and that wipes out the hidden bits. That's why the output is always PNG.",
    visual: (
      <div className="grid max-w-sm grid-cols-2 gap-2 font-mono text-[11px]">
        <div className="rounded border border-acid/40 px-3 py-2 text-acid">PNG · bits intact ✓</div>
        <div className="rounded border border-alert/40 px-3 py-2 text-alert">JPG · bits destroyed ✗</div>
      </div>
    ),
  },
  {
    title: "And how to catch it",
    text: "In a real photo, value pairs like 180/181 appear a different number of times. Random hidden bits make each pair almost equal. The chi-square test measures that equality, which is how the Analyze tab detects LSB hiding without any password.",
    visual: (
      <div className="flex h-12 max-w-sm items-end gap-[3px]">
        {[0.9, 0.95, 0.92, 0.97, 0.9, 0.94, 0.05, 0.02, 0.08, 0.03, 0.04, 0.02, 0.06, 0.03].map((p, i) => (
          <div key={i} className={`flex-1 rounded-t-[1px] ${p > 0.5 ? "bg-acid" : "bg-line-strong"}`} style={{ height: `${Math.max(p * 100, 8)}%` }} />
        ))}
      </div>
    ),
  },
];

export default function HowItWorks() {
  return (
    <section id="method" className="scroll-mt-20 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:py-28">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="label mb-5 flex items-center gap-3">
            <span className="h-px w-8 bg-acid" /> Method
          </div>
          <h2 className="font-display text-5xl leading-[0.95] text-paper sm:text-6xl">
            How it <span className="text-acid italic">works.</span>
          </h2>
          <p className="mt-6 max-w-sm leading-relaxed text-mute">
            Steganography hides the <em>existence</em> of a message. Cryptography hides its <em>meaning</em>.
            StegoLab does both.
          </p>
        </div>

        <ol className="relative space-y-4">
          {STEPS.map((step, i) => (
            <motion.li
              key={step.title}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className="group grid gap-5 rounded-md border border-line bg-ink-900/70 p-5 transition-colors hover:border-line-strong sm:grid-cols-[3rem_1fr] sm:p-6"
            >
              <span className="font-mono text-sm text-acid">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-lg font-medium text-paper">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-mute">{step.text}</p>
                <div className="mt-5 text-soft">{step.visual}</div>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
