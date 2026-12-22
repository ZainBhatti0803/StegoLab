/*
  imageTools.js: reading and visualising pixels in the browser with the Canvas API.

  These functions power the "proof" views. They DON'T hide or reveal anything
  (the Flask backend does that); they only let you SEE what changed.
*/

/**
 * Decode an image file/blob into raw pixels: ImageData { width, height, data }.
 * data is one long array: [R, G, B, A, R, G, B, A, ...], each 0-255.
 *
 * colorSpaceConversion "none" and premultiplyAlpha "none" ask the browser NOT
 * to adjust colours, so we see the exact stored values (the LSBs matter!).
 */
export async function loadImageData(blob) {
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * "LSB plane": keep ONLY the last bit of each colour value and stretch it to
 * full brightness (0 -> 0, 1 -> 255). This shows the layer where the message
 * lives. Hidden data looks like dense random noise.
 */
export function lsbPlane(source) {
  const out = new ImageData(source.width, source.height);
  const s = source.data;
  const d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    d[i] = (s[i] & 1) * 255; // R
    d[i + 1] = (s[i + 1] & 1) * 255; // G
    d[i + 2] = (s[i + 2] & 1) * 255; // B
    d[i + 3] = 255;
  }
  return out;
}

/**
 * Difference map between the original and the stego image.
 * Changed pixels glow in the signal colour; unchanged pixels are a dark ghost
 * of the original image. Returns { image, changedPixels }.
 */
export function differenceMap(original, stego) {
  const out = new ImageData(stego.width, stego.height);
  const a = original.data;
  const b = stego.data;
  const d = out.data;
  let changedPixels = 0;

  for (let i = 0; i < b.length; i += 4) {
    const changed = a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2];
    if (changed) {
      changedPixels++;
      d[i] = 200; // acid green  #c8ff3d
      d[i + 1] = 255;
      d[i + 2] = 61;
    } else {
      // Dim grey version of the original, so you can still see the picture.
      const grey = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) * 0.18;
      d[i] = d[i + 1] = d[i + 2] = grey;
    }
    d[i + 3] = 255;
  }
  return { image: out, changedPixels };
}

/** Read one pixel. Returns [R, G, B] or null if outside the image. */
export function pixelAt(imageData, x, y) {
  if (!imageData || x < 0 || y < 0 || x >= imageData.width || y >= imageData.height) return null;
  const i = (y * imageData.width + x) * 4;
  const d = imageData.data;
  return [d[i], d[i + 1], d[i + 2]];
}

/** 181 -> "10110101" */
export function toBinary(value) {
  return value.toString(2).padStart(8, "0");
}

/** Paint ImageData onto a visible <canvas>. */
export function paint(canvas, imageData) {
  if (!canvas || !imageData) return;
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext("2d").putImageData(imageData, 0, 0);
}
