// Best-effort location: resolves to null instead of failing, so capture never blocks on location.
// First exact GPS; if that fails or is too slow (indoors, GPS just switched on), the phone's quick
// rough position from Wi-Fi or the mobile network, which is often there at once.
function ask(options) {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (err) => resolve({ error: err?.code }),
      options,
    );
  });
}

export async function getLocation(timeoutMs = 5000) {
  if (!navigator.geolocation) return null;
  const exact = await ask({ enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 });
  if (!exact.error) return exact;
  if (exact.error === 1) return null; // she said no to location: do not ask again
  const rough = await ask({ enableHighAccuracy: false, timeout: Math.min(timeoutMs, 4000), maximumAge: 5 * 60_000 });
  return rough.error ? null : rough;
}
