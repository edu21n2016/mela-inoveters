// Shake to exit (a quick exit). Android browsers just work; iPhone must ask permission inside a tap.

// Two strong jolts within 0.8 s = a shake. Strong enough that walking or a bus ride won't trigger it.
const FORCE = 30; // change in m/s² between readings, summed over x, y, z
const WINDOW_MS = 800;

export function shakeDetector(onShake) {
  let last = null;
  let firstJolt = 0;
  return (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    if (last && Math.abs(a.x - last.x) + Math.abs(a.y - last.y) + Math.abs(a.z - last.z) > FORCE) {
      const now = Date.now();
      if (now - firstJolt < WINDOW_MS) onShake();
      else firstJolt = now;
    }
    last = { x: a.x, y: a.y, z: a.z };
  };
}

// iPhone only gives motion data after asking, and only inside a tap (call before any await).
export function askMotionPermission() {
  const ask = window.DeviceMotionEvent?.requestPermission;
  if (typeof ask === 'function') ask().catch(() => {});
}
