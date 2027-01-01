/** Given to a menu as its ref: it has the keyboard as soon as it opens, so Escape and a press elsewhere close it. */
export function takeFocus(menu: HTMLElement | null): void {
  menu?.focus({ preventScroll: true });
}
