// Focus for pop-ups (PIN sheet, viewer…), for keyboard and screen-reader users:
// on open, focus moves into the pop-up; Tab stays inside it; on close, focus goes back.
// Use as a ref: <div role="dialog" ref={dialogFocus}>. (React 19 runs the returned cleanup on close.)
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function dialogFocus(node) {
  if (!node) return undefined;
  const before = document.activeElement;
  queueMicrotask(() => {
    if (node.contains(document.activeElement)) return; // an autoFocus field already has it
    node.tabIndex = -1;
    node.focus();
  });
  const trap = (e) => {
    if (e.key !== 'Tab') return;
    const list = [...node.querySelectorAll(FOCUSABLE)];
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === node)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (at === last || at === node)) {
      e.preventDefault();
      first.focus();
    }
  };
  node.addEventListener('keydown', trap);
  return () => {
    node.removeEventListener('keydown', trap);
    if (before?.isConnected) before.focus?.();
  };
}
