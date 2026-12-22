/*
  Dropzone: pick an image by clicking, dragging & dropping, or pasting (Ctrl+V).
  Shows the image as a "specimen" with its file details once selected.
*/
import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { useObjectUrl } from "../lib/useObjectUrl";
import { formatBytes } from "../lib/payload";

const ACCEPTED_EXTENSIONS = /\.(png|jpe?g|bmp)$/i;
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB, same limit as the backend

/** Quick checks in the browser, so the user gets instant feedback.
    (The backend checks again, using the real file content.) */
function validate(file) {
  if (!ACCEPTED_EXTENSIONS.test(file.name)) return "Unsupported file type. Use PNG, JPG, JPEG or BMP.";
  if (file.size > MAX_SIZE) return "File is too large. Maximum size is 10 MB.";
  return null;
}

export default function Dropzone({ file, onFile, onClear, active, hint, dimensions, overlay }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const previewUrl = useObjectUrl(file);

  function accept(candidate) {
    if (!candidate) return;
    const problem = validate(candidate);
    if (problem) return toast.error(problem);
    onFile(candidate);
  }

  // Ctrl+V: paste an image from the clipboard (only for the visible tab).
  useEffect(() => {
    if (!active) return;
    function onPaste(event) {
      const item = [...(event.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      const pasted = item?.getAsFile();
      if (!pasted) return;
      // Pasted screenshots have no real name, so give them one.
      const ext = pasted.type.split("/")[1].replace("jpeg", "jpg");
      accept(new File([pasted], `pasted-image.${ext}`, { type: pasted.type }));
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  // ---- An image is selected: show it as a specimen --------------------------
  if (file && previewUrl) {
    return (
      <div className="specimen border border-line bg-ink-900">
        <div className="checker flex min-h-[220px] items-center justify-center overflow-hidden">
          {/* inline-block wrapper = exactly the size of the image, so an
              overlay with "absolute inset-0" covers the picture precisely */}
          <div className="relative inline-block">
            <img src={previewUrl} alt="Selected image" className="block max-h-[420px] max-w-full" />
            {overlay}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5">
          <div className="min-w-0 font-mono text-xs">
            <div className="truncate text-paper">{file.name}</div>
            <div className="mt-0.5 text-mute">
              {formatBytes(file.size)}
              {dimensions && ` · ${dimensions.width}×${dimensions.height}px`}
            </div>
          </div>
          <button
            onClick={onClear}
            className="rounded-md border border-line p-2 text-mute transition hover:border-alert hover:text-alert"
            aria-label="Remove image"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  // ---- Empty state: the drop area ----------------------------------------
  return (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        accept(e.dataTransfer.files?.[0]);
      }}
      className={`specimen group flex min-h-[300px] w-full flex-col items-center justify-center gap-4 border
        border-dashed px-6 text-center transition
        ${dragging ? "border-acid bg-acid/5" : "border-line-strong bg-ink-900/60 hover:border-mute hover:bg-ink-900"}`}
    >
      <div
        className={`grid size-14 place-items-center rounded-full border transition
          ${dragging ? "border-acid text-acid" : "border-line-strong text-mute group-hover:text-paper"}`}
      >
        <ImagePlus className="size-6" />
      </div>
      <div>
        <div className="text-paper">
          {dragging ? "Release to load specimen" : "Drop an image, click to browse"}
        </div>
        <div className="mt-1.5 font-mono text-xs text-mute">
          or paste with <kbd className="rounded border border-line-strong px-1.5 py-0.5 text-soft">Ctrl</kbd>
          {" + "}
          <kbd className="rounded border border-line-strong px-1.5 py-0.5 text-soft">V</kbd>
        </div>
      </div>
      <div className="label">{hint || "PNG · JPG · BMP — max 10 MB"}</div>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.bmp"
        className="hidden"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = ""; // allow picking the same file again later
        }}
      />
    </button>
  );
}
