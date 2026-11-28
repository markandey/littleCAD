import { MOUSE } from 'three';
// OrbitControls swaps rotate and pan whenever a modifier is held.
// Compensate at pointer-down to match the CAD mouse gestures exactly.
export function navigationButtons(event) {
  const command = event.ctrlKey || event.metaKey;
  return {
    LEFT: command ? (event.shiftKey ? MOUSE.ROTATE : MOUSE.PAN) : null,
    MIDDLE: command || event.shiftKey ? MOUSE.ROTATE : MOUSE.PAN,
    RIGHT: command && !event.shiftKey ? MOUSE.PAN : MOUSE.ROTATE,
  };
}
export function isNavigationGesture(event) {
  return event.button === 1 || event.button === 2 || (event.button === 0 && (event.ctrlKey || event.metaKey));
}
export function nudgeDelta(event, snap) {
  const command = event.ctrlKey || event.metaKey;
  const step = (Number(snap) || 1) * (event.shiftKey ? 10 : 1);
  const deltas = { ArrowLeft: [-step,0,0], ArrowRight: [step,0,0], ArrowUp: [0,step,0], ArrowDown: [0,-step,0] };
  if (command) return event.key === 'ArrowUp' ? [0,0,step] : event.key === 'ArrowDown' ? [0,0,-step] : null;
  return deltas[event.key] || null;
}
