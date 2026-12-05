// Every phone number the app dials, in one place.
// TODO(team): replace the placeholders before the demo.
export const POLICE = '991';
export const GBV_LINE = '7711';
export const SHORT_CODE = '731'; // what she sees on every Mela screen (backend: /api/voice)
// Until Ethio telecom connects the real short code, the call goes to this SIM.
// The screen still says 731. Her phone's own dialer shows this number: a website cannot rename that screen.
export const SHORT_CODE_DIAL = '0949630199';
// true: Home and Help dial SHORT_CODE_DIAL. false: show 731 as "Coming soon" and do not dial,
// so in an emergency she never calls a number that does not work.
export const SHORT_CODE_LIVE = true;
export const EWLA_PHONE = '+251115508394'; // EWLA Legal Aid, as listed on the hackathon page

// Written the way people read and remember it.
export const pretty = (n) => (n.startsWith('+251') && n.length === 13 ? `+251 ${n.slice(4, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : n);
