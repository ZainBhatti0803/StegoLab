import { useEffect, useState } from "react";

/**
 * Turn a File/Blob into a temporary URL that an <img> can show.
 * The URL is released again (revokeObjectURL) when the file changes or the
 * component disappears, so memory is not leaked.
 */
export function useObjectUrl(blob) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  return url;
}
