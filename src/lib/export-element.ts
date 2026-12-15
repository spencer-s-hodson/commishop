import { toBlob, toCanvas } from "html-to-image";

import { resolveImageMime } from "@/lib/image-mime";

function resolveBackgroundColor(node: HTMLElement) {
  const fromNode = getComputedStyle(node).backgroundColor;
  if (
    fromNode &&
    fromNode !== "rgba(0, 0, 0, 0)" &&
    fromNode !== "transparent"
  ) {
    return fromNode;
  }
  const fromBody = getComputedStyle(document.body).backgroundColor;
  if (
    fromBody &&
    fromBody !== "rgba(0, 0, 0, 0)" &&
    fromBody !== "transparent"
  ) {
    return fromBody;
  }
  return "#ffffff";
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Read failed"));
    reader.onerror = () => reject(reader.error ?? new Error("Read failed"));
    reader.readAsDataURL(blob);
  });
}

async function imageToDataUrl(src: string) {
  // Same-origin only: cookies reach our ESPN logo proxy, while cross-origin
  // CDNs that answer `Access-Control-Allow-Origin: *` reject credentialed
  // requests.
  const response = await fetch(src, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`Image ${response.status}: ${src}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = resolveImageMime(response.headers.get("content-type"), bytes);
  return blobToDataUrl(new Blob([bytes], { type }));
}

/**
 * Swap every <img> in `node` for an inlined data URL (with a sniffed MIME type)
 * and wait for it to decode before capture. html-to-image otherwise refetches
 * each image itself, keys its cache without the query string (every proxied
 * ESPN upload shares one path), and Safari may snapshot before large raster
 * logos decode. Images that still fail are hidden so initials show through.
 */
async function withInlinedImages<T>(node: HTMLElement, run: () => Promise<T>) {
  const images = Array.from(node.querySelectorAll("img"));
  const restore: Array<() => void> = [];

  await Promise.all(
    images.map(async (img) => {
      const src = img.currentSrc || img.src;
      if (!src || src.startsWith("data:")) return;
      const previousSrc = img.getAttribute("src");
      const previousSrcset = img.getAttribute("srcset");
      const previousDisplay = img.style.display;
      try {
        const dataUrl = await imageToDataUrl(src);
        img.removeAttribute("srcset");
        img.src = dataUrl;
        await img.decode().catch(() => undefined);
        restore.push(() => {
          if (previousSrcset != null)
            img.setAttribute("srcset", previousSrcset);
          if (previousSrc != null) img.setAttribute("src", previousSrc);
        });
      } catch {
        img.style.display = "none";
        restore.push(() => {
          img.style.display = previousDisplay;
        });
      }
    }),
  );

  try {
    return await run();
  } finally {
    restore.forEach((undo) => undo());
  }
}

function isWebKit() {
  const ua = navigator.userAgent;
  return ua.includes("AppleWebKit") && !/Chrome|Chromium|Edg|CriOS/.test(ua);
}

async function captureElementBlob(node: HTMLElement) {
  const options = {
    pixelRatio: 2,
    backgroundColor: resolveBackgroundColor(node),
    includeQueryParams: true,
  };

  return withInlinedImages(node, async () => {
    // Safari often drops images from the first SVG render; a warm-up pass
    // primes them so the second capture is complete.
    if (isWebKit()) await toBlob(node, options).catch(() => null);
    return toBlob(node, options);
  });
}

function assertClipboardImageSupport() {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === "undefined"
  ) {
    throw new Error(
      "Copy as image isn’t supported in this browser. Try Chrome, Safari, or Edge on HTTPS.",
    );
  }
}

/**
 * Capture `node` as a PNG and write it to the system clipboard.
 *
 * Passes a Promise into ClipboardItem first so Safari/iOS can keep the
 * user-gesture context while html-to-image runs; falls back to a resolved
 * Blob for browsers that reject Promise values.
 */
export async function copyElementAsPng(node: HTMLElement) {
  assertClipboardImageSupport();

  const blobPromise = captureElementBlob(node).then((blob) => {
    if (!blob) {
      throw new Error("Failed to capture image.");
    }
    return blob;
  });

  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blobPromise }),
    ]);
    return;
  } catch (error) {
    // Chrome / some desktop browsers want a resolved Blob, not a Promise.
    const blob = await blobPromise;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
    } catch {
      throw error instanceof Error
        ? error
        : new Error("Couldn’t copy image to the clipboard.");
    }
  }
}

/** Capture `node` as a PNG Blob (for previews and tests). */
export function captureElementAsPng(node: HTMLElement) {
  return captureElementBlob(node);
}

/**
 * Capture `node` as JPEG bytes plus pixel size — the page format the share
 * PDF embeds. 1.5× (1620px wide) stays sharp when zoomed on a phone while
 * keeping the file small enough to send in a group chat.
 */
export async function captureElementAsJpeg(node: HTMLElement) {
  const options = {
    pixelRatio: 1.5,
    backgroundColor: resolveBackgroundColor(node),
    includeQueryParams: true,
  };
  const canvas = await withInlinedImages(node, async () => {
    if (isWebKit()) await toCanvas(node, options).catch(() => null);
    return toCanvas(node, options);
  });
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.88),
  );
  if (!blob) throw new Error("Failed to capture image.");
  return {
    blob,
    jpeg: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  };
}
