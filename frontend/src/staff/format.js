// Small helpers shared by the Alerts and Reports screens.

export const SOURCE = {
  sos: 'SOS',
  duress_pin: 'Emergency PIN',
  duress_pin_files: 'Emergency PIN (files)',
  duress_pin_recheck: 'Emergency PIN (PIN check)',
  trip: 'Check-in missed',
  line731: '731 call',
};

export const TYPE = { photo: 'Photo', audio: 'Voice', video: 'Video', note: 'Note' };

const ADDIS = { timeZone: 'Africa/Addis_Ababa' };

export function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { ...ADDIS, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ago(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export const mapLink = (loc) => `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=17/${loc.lat}/${loc.lng}`;

export function place(loc) {
  if (!loc) return 'Location unknown';
  const acc = loc.accuracy ? ` (±${Math.round(loc.accuracy)} m)` : '';
  return `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}${acc}`;
}

export function size(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const SAFE_TIME = { anytime: 'Any time', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
export const METHOD = { call: 'Call her', sms: 'Send an SMS', visit: 'She will visit', app: 'Through the app only' };
