// Mela locks the moment its page is hidden (screen off, app switch). One exception: while
// SHE opens the phone's gallery picker from Mela, the page is hidden too, and locking then
// would throw her out. allowHiddenOnce() lets exactly that one hide pass; it ends as soon
// as she is back (picked a file or cancelled), and after 60 seconds at the latest.
const MAX_MS = 60_000;
let allow = false;
let timer = null;

function end() {
  window.removeEventListener('focus', back);
  clearTimeout(timer);
  allow = false;
}
function back() {
  window.removeEventListener('focus', back);
  clearTimeout(timer);
  timer = setTimeout(end, 500); // the picker's own focus/blur can arrive a moment later
}

export function allowHiddenOnce() {
  allow = true;
  window.addEventListener('focus', back);
  clearTimeout(timer);
  timer = setTimeout(end, MAX_MS);
}

export const hiddenAllowed = () => allow;
