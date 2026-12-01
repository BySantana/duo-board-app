/**
 * Atalhos de uma tecla ficam desligados quando o foco está num campo, ou quando há um
 * dialog/sheet/menu aberto por cima.
 */
export function shouldIgnoreShortcut(e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  const target = e.target;
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      return true;
  }
  return (
    document.querySelector(
      "[role=dialog][data-state=open],[role=alertdialog][data-state=open],[role=menu][data-state=open],[role=listbox][data-state=open]",
    ) !== null
  );
}
