// Silent alerts (emergency PIN typed in a PIN check). Sending them to the server, with an offline
// queue, is built in the SOS step. Until then this is the one place every caller already uses.
export function sendDuressAlert(source) {
  if (import.meta.env.DEV) console.info(`[dev] silent alert (${source}): sending is built in the SOS step`);
}
