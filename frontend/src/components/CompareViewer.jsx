/*
  CompareViewer: the "proof" that the message is really inside the image.

  Views:
    * Side by side  - original vs stego. They look identical to the eye.
    * LSB plane     - only the last bit of every colour value, made visible.
    * Difference    - every pixel that changed glows green.

  Pixel microscope: move over (or tap) any view to inspect one pixel. It shows
  the R, G, B values of the original and stego image in binary, with the
  last bit highlighted.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Microscope } from "lucide-react";
import { differenceMap, loadImageData, lsbPlane, paint, pixelAt, toBinary } from "../lib/imageTools";
import { useObjectUrl } from "../lib/useObjectUrl";

const VIEWS = [
  { id: "side", label: "Side by side" },
  { id: "lsb", label: "LSB plane" },
  { id: "diff", label: "Difference" },
];

export default function CompareViewer({ originalFile, stegoBlob }) {
  const [view, setView] = useState("side");
  const [pixels, setPixels] = useState(null); // { original, stego } ImageData
  const [cursor, setCursor] = useState(null); // { x, y } in image pixels
  const originalUrl = useObjectUrl(originalFile);
  const stegoUrl = useObjectUrl(stegoBlob);

  // Decode both images into raw pixels once.
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadImageData(originalFile), loadImageData(stegoBlob)])
      .then(([original, stego]) => {
        if (cancelled) return;
        setPixels({ original, stego });
        // Start the microscope on the first pixel: that is where hiding begins.
        setCursor({ x: 0, y: 0 });
      })
      .catch(() => setPixels(null));
    return () => {
      cancelled = true;
    };
  }, [originalFile, stegoBlob]);

  // The processed views are computed only when needed (they loop over every pixel).
  const lsb = useMemo(
    () => (pixels && view === "lsb" ? { original: lsbPlane(pixels.original), stego: lsbPlane(pixels.stego) } : null),
    [pixels, view],
  );
  const diff = useMemo(
    () => (pixels && view === "diff" ? differenceMap(pixels.original, pixels.stego) : null),
    [pixels, view],
  );

  // Convert a mouse/touch position on a picture into image pixel coordinates.
  function track(event) {
    if (!pixels) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = event;
    const { width, height } = pixels.stego;
    // The picture keeps its aspect ratio inside the box (object-contain), so
    // work out where the actual image area is.
    const scale = Math.min(rect.width / width, rect.height / height);
    const offsetX = (rect.width - width * scale) / 2;
    const offsetY = (rect.height - height * scale) / 2;
    const x = Math.floor((point.clientX - rect.left - offsetX) / scale);
    const y = Math.floor((point.clientY - rect.top - offsetY) / scale);
    if (x >= 0 && y >= 0 && x < width && y < height) setCursor({ x, y });
  }

  const marker = cursor && pixels && (
    <CursorMarker x={cursor.x} y={cursor.y} width={pixels.stego.width} height={pixels.stego.height} />
  );

  return (
    <div className="space-y-4">
      {/* View switcher */}
      <div className="flex flex-wrap items-center gap-1 rounded-md border border-line bg-ink-900 p-1">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => setView(v.id)}
            className={`relative flex-1 rounded px-3 py-2 font-mono text-[11px] tracking-wider uppercase transition
              ${view === v.id ? "text-ink-950" : "text-mute hover:text-paper"}`}
          >
            {view === v.id && (
              <motion.span layoutId="compare-tab" className="absolute inset-0 rounded bg-acid" transition={{ duration: 0.25 }} />
            )}
            <span className="relative">{v.label}</span>
          </button>
        ))}
      </div>

      {/* Pictures */}
      <div className={`grid gap-3 ${view === "diff" ? "" : "sm:grid-cols-2"}`}>
        {view === "side" && (
          <>
            <Frame title="Original" onMove={track} marker={marker}>
              <img src={originalUrl} alt="Original" className="h-full w-full object-contain" />
            </Frame>
            <Frame title="Stego · PNG" accent onMove={track} marker={marker}>
              <img src={stegoUrl} alt="Image with hidden message" className="h-full w-full object-contain" />
            </Frame>
          </>
        )}
        {view === "lsb" && (
          <>
            <Frame title="Original · last bits" onMove={track} marker={marker}>
              <CanvasView image={lsb?.original} />
            </Frame>
            <Frame title="Stego · last bits" accent onMove={track} marker={marker}>
              <CanvasView image={lsb?.stego} />
            </Frame>
          </>
        )}
        {view === "diff" && (
          <Frame
            title={
              diff
                ? `${diff.changedPixels.toLocaleString()} pixels changed (${(
                    (diff.changedPixels / (pixels.stego.width * pixels.stego.height)) *
                    100
                  ).toFixed(2)}%)`
                : "Computing…"
            }
            accent
            tall
            onMove={track}
            marker={marker}
          >
            <CanvasView image={diff?.image} />
          </Frame>
        )}
      </div>

      <p className="font-mono text-[11px] leading-relaxed text-mute">
        {view === "side" && "Same picture to the human eye. Move over either image to inspect a pixel."}
        {view === "lsb" &&
          "Only the least significant bit of each channel, stretched to black/white. The message hides in this layer, starting at the top-left."}
        {view === "diff" &&
          "Green = changed by ±1. Hiding starts at the top-left and runs row by row. Only about half the values change, because many already had the right last bit."}
      </p>

      {pixels && cursor && <PixelInspector pixels={pixels} cursor={cursor} />}
    </div>
  );
}

/** A labelled picture box that reports mouse/touch movement. */
function Frame({ title, accent, tall, children, onMove, marker }) {
  return (
    <div className="specimen border border-line bg-ink-900">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className={`label ${accent ? "!text-acid" : ""}`}>{title}</span>
      </div>
      <div
        className={`checker relative cursor-crosshair ${tall ? "h-[360px] sm:h-[460px]" : "h-[260px] sm:h-[300px]"}`}
        onMouseMove={onMove}
        onClick={onMove /* tap on phones */}
      >
        {children}
        {marker}
      </div>
    </div>
  );
}

/** Shows ImageData on a canvas, scaled to fit, without blurring pixels. */
function CanvasView({ image }) {
  const ref = useRef(null);
  useEffect(() => paint(ref.current, image), [image]);
  if (!image) return <div className="grid h-full place-items-center font-mono text-xs text-mute">Rendering…</div>;
  return <canvas ref={ref} className="pixelated h-full w-full object-contain" />;
}

/** A small crosshair showing which pixel the microscope is looking at. */
function CursorMarker({ x, y, width, height }) {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet">
      <line x1={x + 0.5} y1={0} x2={x + 0.5} y2={height} stroke="#c8ff3d" strokeOpacity="0.45" vectorEffect="non-scaling-stroke" />
      <line x1={0} y1={y + 0.5} x2={width} y2={y + 0.5} stroke="#c8ff3d" strokeOpacity="0.45" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Zoomed 9x9 neighbourhood + the binary values of the centre pixel. */
function PixelInspector({ pixels, cursor }) {
  const lensRef = useRef(null);
  const SIZE = 9;

  // Draw the 9x9 pixels around the cursor, each as a big square.
  useEffect(() => {
    const canvas = lensRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const cell = canvas.width / SIZE;
    const half = Math.floor(SIZE / 2);
    ctx.fillStyle = "#08090b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let dy = 0; dy < SIZE; dy++) {
      for (let dx = 0; dx < SIZE; dx++) {
        const px = pixelAt(pixels.stego, cursor.x + dx - half, cursor.y + dy - half);
        if (!px) continue;
        ctx.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
        ctx.fillRect(dx * cell, dy * cell, cell - 1, cell - 1);
      }
    }
    ctx.strokeStyle = "#c8ff3d";
    ctx.lineWidth = 2;
    ctx.strokeRect(half * cell + 1, half * cell + 1, cell - 3, cell - 3);
  }, [pixels, cursor]);

  const before = pixelAt(pixels.original, cursor.x, cursor.y);
  const after = pixelAt(pixels.stego, cursor.x, cursor.y);
  if (!before || !after) return null;

  return (
    <div className="grid gap-4 rounded-md border border-line bg-ink-900 p-4 sm:grid-cols-[auto_1fr]">
      <div className="flex items-center gap-4 sm:block">
        <canvas ref={lensRef} width={144} height={144} className="pixelated size-[108px] rounded-[3px] border border-line sm:size-[144px]" />
        <div className="label sm:mt-2">
          x {cursor.x} · y {cursor.y}
        </div>
      </div>

      <div className="min-w-0">
        <div className="label mb-3 flex items-center gap-2">
          <Microscope className="size-3.5 text-acid" /> Pixel microscope
        </div>
        <div className="overflow-x-auto">
          <table className="w-full font-mono text-xs">
            <thead>
              <tr className="text-left text-mute">
                <th className="pb-2 font-normal">ch</th>
                <th className="pb-2 font-normal">original</th>
                <th className="pb-2 font-normal">stego</th>
                <th className="pb-2 text-right font-normal">Δ</th>
              </tr>
            </thead>
            <tbody>
              {["R", "G", "B"].map((ch, i) => {
                const delta = after[i] - before[i];
                return (
                  <tr key={ch} className="border-t border-line/60">
                    <td className={`py-1.5 pr-3 ${["text-[#ff7a7a]", "text-[#7dff9a]", "text-[#7ab8ff]"][i]}`}>{ch}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <Bits value={before[i]} />
                      <span className="ml-2 text-mute">{before[i]}</span>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <Bits value={after[i]} changed={delta !== 0} />
                      <span className="ml-2 text-mute">{after[i]}</span>
                    </td>
                    <td className={`py-1.5 text-right ${delta ? "text-acid" : "text-mute"}`}>
                      {delta > 0 ? `+${delta}` : delta}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-mute">
          Only the <span className="text-acid">last bit</span> can change, so each colour moves by at most 1
          out of 255 (under 0.4%).
        </p>
      </div>
    </div>
  );
}

/** 8 bits with the last one (the LSB) highlighted. */
function Bits({ value, changed }) {
  const bits = toBinary(value);
  return (
    <span className="tracking-[0.12em]">
      <span className="text-soft/70">{bits.slice(0, 7)}</span>
      <span className={`rounded-sm px-0.5 ${changed ? "bg-acid text-ink-950" : "bg-ink-800 text-paper"}`}>{bits[7]}</span>
    </span>
  );
}
