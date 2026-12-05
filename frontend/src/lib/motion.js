// Shake-to-exit (quick exit). Works in Android browsers; iPhone needs askMotionPermission() inside a tap.

// Two strong jolts within 0.8 s = shake. Strong enough that walking or a bus ride won't trigger it.
const SHAKE_FORCE = 30; // m/s² change between readings, summed over x, y, z
export function shakeDetector(onShake) {
  let last = null;
  let firstJolt = 0;
  return (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    if (last) {
      const force = Math.abs(a.x - last.x) + Math.abs(a.y - last.y) + Math.abs(a.z - last.z);
      if (force > SHAKE_FORCE) {
        const now = Date.now();
        if (now - firstJolt < 800) onShake();
        else firstJolt = now;
      }
    }
    last = { x: a.x, y: a.y, z: a.z };
  };
}

// iPhone only gives motion data after asking, and only inside a tap. Android needs no permission.
export function askMotionPermission() {
  const req = window.DeviceMotionEvent?.requestPermission;
  if (typeof req === 'function') req().catch(() => {});
}
