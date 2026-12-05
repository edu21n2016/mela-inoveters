// Every phone number the app dials, in one place.
// TODO(team): replace the placeholders before the demo.
export const POLICE = '991';
export const GBV_LINE = '7711';
export const SHORT_CODE = '731'; // answers silently and records (backend: /api/voice)
// true: 731 is live, so the app dials it. Set to false if the line ever stops answering: the app then
// shows "Coming soon" and does not dial it, so in an emergency she never calls a number that does not work.
export const SHORT_CODE_LIVE = true;
export const EWLA_PHONE = '+251115508394'; // EWLA Legal Aid, as listed on the hackathon page

// Written the way people read and remember it.
export const pretty = (n) => (n.startsWith('+251') && n.length === 13 ? `+251 ${n.slice(4, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : n);
