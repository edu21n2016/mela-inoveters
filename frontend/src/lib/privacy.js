// Mela locks the moment its page is hidden (screen off, app switch). One exception: when SHE opens
// the phone's gallery picker from Mela, the page is hidden too, and locking would throw her out.
// allowHiddenOnce() lets exactly that one hide pass. It ends when she is back, or after 60 s at most.
const MAX_MS = 60_000;
let allowed = false;
let timer = null;

function end() {
  window.removeEventListener('focus', back);
  clearTimeout(timer);
  allowed = false;
}

function back() {
  window.removeEventListener('focus', back);
  clearTimeout(timer);
  timer = setTimeout(end, 500); // the picker's own focus/blur events can arrive a moment later
}

export function allowHiddenOnce() {
  allowed = true;
  window.addEventListener('focus', back);
  clearTimeout(timer);
  timer = setTimeout(end, MAX_MS);
}

export const hiddenAllowed = () => allowed;
