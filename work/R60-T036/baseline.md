# R60-T036 — Handle Unsupported Browser Feature: SnapScribe Camera

## Feature Identified

**`navigator.mediaDevices.getUserMedia`** — the Camera / MediaDevices API.

The SnapScribe page (`public/SnapScribe/index.html`) uses this API in `CameraModal.jsx` to access the user's camera for capturing photos. This API:
- Requires a secure context (HTTPS or localhost)
- Requires explicit user permission
- May not be available in older browsers or restricted environments

## Baseline Behavior (Before Changes)

| Aspect | Before |
|--------|--------|
| Camera button | Always shown and enabled, regardless of browser support |
| Clicking "Take Photo" in unsupported browser | Crashes with `TypeError: Cannot read properties of undefined (reading 'getUserMedia')` |
| Fallback message | None — user sees a broken/hanging modal |
| `@supports` CSS fallback | Not present — `backdrop-filter` has no fallback |
| Feature detection | Not implemented |

## Changed Behavior (After Changes)

| Aspect | After |
|--------|-------|
| Camera button | Disabled with "(unsupported)" badge when `getUserMedia` is unavailable |
| Camera button title | Shows "Camera is not supported in this browser" when unsupported |
| Camera modal fallback | Shows explicit "Camera not supported" notice with helpful text directing users to file upload or a modern browser |
| `@supports` CSS fallback | Added `@supports not (backdrop-filter: blur(20px))` with opaque backgrounds |
| Feature detection | `isCameraSupported()` exported from `CameraModal.jsx` checks `navigator.mediaDevices?.getUserMedia` |
| File upload | Always works regardless of camera support |

## Files Modified

1. **`public/SnapScribe/src/components/CameraModal.jsx`** — Added `isCameraSupported()` utility, `unsupported` state, and fallback UI
2. **`public/SnapScribe/src/components/FileUploader.jsx`** — Disabled camera button when unsupported, added badge
3. **`public/SnapScribe/src/index.css`** — Added `.camera-unsupported` styles, `.camera-trigger-disabled` styles, `@supports` fallback for `backdrop-filter`

## Files Created

1. **`tests/course/r60-t036.mjs`** — Playwright test with 6 test groups covering both feature-present and feature-absent paths
2. **`work/R60-T036/baseline.md`** — This file
3. **`work/R60-T036/results.json`** — Test results (generated on run)
4. **`work/R60-T036/*.png`** — Screenshots (generated on run)

## Test Coverage

| # | Test | What it verifies |
|---|------|-----------------|
| 1 | Baseline render | `#root` has children after React renders |
| 2 | Feature-present: camera trigger enabled | Button is not disabled in Chromium (which supports getUserMedia) |
| 3 | Feature-absent: camera trigger disabled | Button is disabled + badge shown when mediaDevices is stubbed out |
| 4 | Feature-absent: modal fallback | Camera modal shows "Camera not supported" notice |
| 5 | Dropzone always present | File upload zone works regardless of camera support |
| 6 | @supports CSS fallback | `backdrop-filter` is applied in supported browser |

## How to Run

```bash
node tests/course/r60-t036.mjs
```

Exit code 0 = all assertions pass; non-zero = at least one assertion failed.
