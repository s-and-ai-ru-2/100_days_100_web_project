# Cosmic Quiz Quest

An interactive quiz game with accessibility improvements for motion preferences and keyboard navigation.

## Accessibility Improvements

### Reduced Motion
- Detects the `prefers-reduced-motion` system preference.
- Stops the animated starfield when reduced motion is enabled.
- Resumes the starfield when the preference changes to no preference.
- Disables CSS animations and transitions when reduced motion is requested.

### Keyboard Focus
- Adds a visible cyan focus indicator to interactive controls.
- Uses a 3px solid outline with an offset for better visibility.
- Supports keyboard navigation through the game setup controls.

## Automated Tests

The Playwright regression test is located at:

`tests/course/r60-t049.mjs`

Run it from the repository root:

```bash
node tests/course/r60-t049.mjs