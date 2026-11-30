/**
 * Returns true when the browser exposes the MediaDevices.getUserMedia API.
 * Browsers that lack the API (or run in insecure contexts) will return false,
 * which lets the UI render an explicit fallback instead of crashing.
 */
export const isCameraSupported = () =>
  typeof navigator !== "undefined" &&
  !!navigator.mediaDevices &&
  typeof navigator.mediaDevices.getUserMedia === "function";
