/*
  Hero: headline + a live "pixel specimen": a grid of pixels where random
  cells get their last bit flipped. The colour change is real (±1), and you
  still can't see it. That's the whole idea of LSB steganography.
*/
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown } from "lucide-react";

const COLS = 16;
const ROWS = 10;

// A fixed, smooth colour field (like a small crop of a sunset photo).
const BASE = Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = i % COLS;
  const y = Math.floor(i / COLS);
  return [
    Math.round(40 + x * 9 + y * 4),
    Math.round(30 + y * 11 + Math.sin(x / 2) * 12),
    Math.round(90 + (COLS - x) * 6 - y * 3),
  ];
});

function PixelSpecimen() {
  // Which cells currently have their LSBs flipped.
  const [flipped, setFlipped] = useState(() => new Set());
  const [hovered, setHovered] = useState(37);

  useEffect(() => {
    // Every 700 ms, a new random handful of cells is flipped.
    const timer = setInterval(() => {
      const next = new Set();
      while (next.size < 7) next.add(Math.floor(Math.random() * BASE.length));
      setFlipped(next);
    }, 700);
    return () => clearInterval(timer);
  }, []);

  const colorOf = (i) => BASE[i].map((v) => (flipped.has(i) ? v ^ 1 : v)); // XOR 1 flips the last bit
  const [r, g, b] = colorOf(hovered);

  return (
    <div className="specimen border border-line bg-ink-900 p-4 sm:p-5">
      <div className="label mb-3 flex justify-between">
        <span>Specimen · 16×10 px</span>
        <span className="text-acid">● live</span>
      </div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
        {BASE.map((_, i) => {
          const [cr, cg, cb] = colorOf(i);
          return (
            <div
              key={i}
              onMouseEnter={() => setHovered(i)}
              className={`aspect-square rounded-[2px] transition-shadow duration-300 ${
                flipped.has(i) ? "shadow-[inset_0_0_0_1.5px_#c8ff3d]" : ""
              } ${hovered === i ? "outline outline-1 outline-offset-1 outline-paper" : ""}`}
              style={{ background: `rgb(${cr},${cg},${cb})` }}
            />
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-[11px]">
        {[
          ["R", r, "text-[#ff7a7a]"],
          ["G", g, "text-[#7dff9a]"],
          ["B", b, "text-[#7ab8ff]"],
        ].map(([name, value, color]) => {
          const bits = value.toString(2).padStart(8, "0");
          return (
            <div key={name} className="rounded border border-line bg-ink-950/60 px-2 py-1.5">
              <span className={color}>{name}</span> <span className="text-paper">{value}</span>
              <div className="mt-0.5 tracking-[0.15em] text-mute">
                {bits.slice(0, 7)}
                <span className={flipped.has(hovered) ? "text-acid" : "text-paper"}>{bits[7]}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-mute">
        Outlined cells just had their last bit flipped. The colour really changed. Can you see it?
      </p>
    </div>
  );
}

export default function Hero() {
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-20 lg:pb-24">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <div className="label mb-6 flex items-center gap-3">
          <span className="h-px w-8 bg-acid" /> Case file · LSB steganography
        </div>
        <h1 className="font-display text-[clamp(3rem,8vw,6.2rem)] leading-[0.92] tracking-tight text-paper">
          Hide a message
          <br />
          <span className="text-acid italic">in plain sight.</span>
        </h1>
        <p className="mt-7 max-w-xl text-base leading-relaxed text-soft sm:text-lg">
          StegoLab writes your secret text into the last bit of every pixel colour. Each colour changes by 1 out of
          255, which no eye can see. Lock it with a password, then prove it's there with forensic tools.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <a
            href="#lab"
            className="inline-flex h-12 items-center gap-2 rounded-md bg-acid px-6 font-mono text-[13px] font-semibold tracking-wider text-ink-950 uppercase transition hover:bg-[#d6ff6b]"
          >
            Open the lab <ArrowDown className="size-4" />
          </a>
          <a
            href="#method"
            className="inline-flex h-12 items-center rounded-md border border-line-strong px-6 font-mono text-[13px] tracking-wider text-paper uppercase transition hover:border-acid hover:text-acid"
          >
            How it works
          </a>
        </div>
        <dl className="mt-12 grid max-w-xl grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6 sm:grid-cols-4">
          {[
            ["1 bit", "per colour channel"],
            ["600k", "PBKDF2 iterations"],
            ["AES+HMAC", "Fernet encryption"],
            ["0 bytes", "stored on server"],
          ].map(([value, label]) => (
            <div key={label}>
              <dt className="font-mono text-sm text-paper">{value}</dt>
              <dd className="label mt-1 !text-[10px]">{label}</dd>
            </div>
          ))}
        </dl>
      </motion.div>

      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.15 }}>
        <PixelSpecimen />
      </motion.div>
    </section>
  );
}
