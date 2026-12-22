/*
  PayloadMeter: the live capacity bar + a map of the exact bytes that will be
  written into the image (header, salt, data), + a binary preview of the
  first characters. Updates on every keystroke.
*/
import { motion } from "motion/react";
import { HEADER_SIZE, SALT_SIZE, dataSize, previewBytes, utf8Length } from "../lib/payload";

export default function PayloadMeter({ message, encrypted, info }) {
  const textBytes = utf8Length(message);
  const data = dataSize(message, encrypted);
  const total = HEADER_SIZE + data;

  // Capacity bar: compare the payload with the space the image offers.
  const capacity = info ? info.capacity_bytes : 0;
  const maxChars = info ? (encrypted ? info.max_chars_encrypted : info.max_chars) : 0;
  const ratio = capacity ? Math.min(data / capacity, 1) : 0;
  const over = info && data > capacity;
  const barColor = over ? "bg-alert" : ratio > 0.85 ? "bg-amber" : "bg-acid";

  // Segments of the payload map (widths are proportional, with a minimum so
  // tiny segments stay visible).
  const segments = [
    { name: "STG1", bytes: 4, color: "bg-cyan/70", note: "magic" },
    { name: "F", bytes: 1, color: "bg-cyan/40", note: "flag" },
    { name: "LEN", bytes: 4, color: "bg-cyan/55", note: "length" },
    ...(encrypted
      ? [
          { name: "SALT", bytes: SALT_SIZE, color: "bg-amber/70", note: "salt" },
          { name: "TOKEN", bytes: data - SALT_SIZE, color: "bg-amber/40", note: "AES+HMAC" },
        ]
      : [{ name: "DATA", bytes: textBytes, color: "bg-acid/60", note: "utf-8" }]),
  ];

  return (
    <div className="space-y-4">
      {/* --- Capacity bar --------------------------------------------------- */}
      <div>
        <div className="mb-2 flex items-baseline justify-between font-mono text-xs">
          <span className={over ? "text-alert" : "text-paper"}>
            {textBytes.toLocaleString()}
            <span className="text-mute"> / {info ? maxChars.toLocaleString() : "—"} characters</span>
          </span>
          <span className="text-mute">{info ? `${(ratio * 100).toFixed(ratio < 0.01 && data ? 2 : 1)}%` : "load an image"}</span>
        </div>
        <div className="relative h-2 overflow-hidden rounded-full bg-ink-800">
          <motion.div
            className={`absolute inset-y-0 left-0 rounded-full ${barColor}`}
            initial={false}
            animate={{ width: `${Math.max(ratio * 100, data ? 0.6 : 0)}%` }}
            transition={{ type: "spring", stiffness: 220, damping: 30 }}
          />
          {/* tick marks every 10% */}
          <div className="absolute inset-0 flex justify-between px-[10%]">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="h-full w-px bg-ink-950/60" />
            ))}
          </div>
        </div>
        {over && (
          <p className="mt-2 font-mono text-xs text-alert">
            Too long for this image. Shorten the message or use a larger image.
          </p>
        )}
        {encrypted && message && !over && (
          <p className="mt-2 font-mono text-[11px] text-mute">
            Encryption adds {data - textBytes} bytes of overhead (salt, IV, padding, HMAC).
          </p>
        )}
      </div>

      {/* --- Payload map ---------------------------------------------------- */}
      <div>
        <div className="label mb-2 flex justify-between">
          <span>Payload map</span>
          <span>
            {total} bytes = {(total * 8).toLocaleString()} bits
          </span>
        </div>
        <div className="flex h-8 w-full gap-[2px] overflow-hidden rounded-[3px]">
          {segments.map((seg) => (
            <motion.div
              key={seg.name}
              layout
              className={`${seg.color} flex min-w-[34px] items-center justify-center font-mono text-[10px] font-semibold text-ink-950`}
              style={{ flexGrow: Math.max(seg.bytes, 1) }}
              title={`${seg.name}: ${seg.bytes} bytes (${seg.note})`}
            >
              {seg.name}
            </motion.div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-mute">
          <span>header · 9 B</span>
          <span>{encrypted ? `salt 16 B + token ${data - SALT_SIZE} B` : `message ${textBytes} B`}</span>
        </div>
      </div>

      {/* --- First bytes in binary ------------------------------------------ */}
      {message && !encrypted && (
        <div className="rounded-md border border-line bg-ink-950/60 p-3">
          <div className="label mb-2">First bytes → bits</div>
          <div className="space-y-1 font-mono text-xs">
            {previewBytes(message).map((b, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="w-8 text-paper">{b.hex}</span>
                <span className="tracking-[0.2em] text-soft">
                  {b.bits.split("").map((bit, j) => (
                    <span key={j} className={bit === "1" ? "text-acid" : "text-mute"}>
                      {bit}
                    </span>
                  ))}
                </span>
                <span className="hidden text-mute sm:inline">→ 8 pixel channels</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {message && encrypted && (
        <div className="rounded-md border border-amber/25 bg-amber/5 p-3 font-mono text-[11px] leading-relaxed text-amber/90">
          With a password, the bits written into the image are ciphertext. Without the password
          they look like random noise.
        </div>
      )}
    </div>
  );
}
