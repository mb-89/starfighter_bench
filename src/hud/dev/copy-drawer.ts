// copy-drawer.ts — "copy changes": the way a tuning session gets back into
// tuning.ts. The changed lines go to the clipboard when the browser allows it,
// and into a text box either way — an embedded frame may refuse the clipboard,
// and then the box is the fallback: the lines are already selected, one Ctrl+C
// takes them. While it is open the box follows the sliders, so it doubles as a
// running diff against the file.
import { button, el } from "./tuning-rows.ts";

export interface CopyDrawer {
  el: HTMLElement;
  /** The text box (a typing target: the panel blurs it on Escape / Enter). */
  lines: HTMLTextAreaElement;
  readonly open: boolean;
  /** Copy `text` and open the drawer on it. Call from a click: browsers only hand over the clipboard on a user gesture. */
  copy(text: string): void;
  /** Keep the lines current while the drawer is open (no lines left = nothing to show: it closes). */
  show(text: string): void;
  /** Ctrl+C was pressed in the box (the panel hears the `copy` event): the lines are on their way. */
  copiedByHand(): void;
  /** Once per frame: hand the keyboard back to the game after a copy made by hand. */
  settle(): void;
  close(): void;
}

export function createCopyDrawer(): CopyDrawer {
  const box = el("div", "tune-drawer");
  box.hidden = true;
  const status = el("span", "tune-status");
  const lines = el("textarea", "tune-lines");
  lines.readOnly = true;
  lines.tabIndex = -1;
  lines.spellcheck = false;
  lines.wrap = "off";
  lines.setAttribute("aria-label", "the changed lines of tuning.ts");
  const head = el("div", "tune-drawer-head");
  head.append(status, button("tune-shut", "shut", "×", "close"));
  box.append(head, lines);

  let open = false;
  let shown = "";
  let attempt = 0; // a slow clipboard answer must not overwrite the status of a later copy
  let letGo = false;

  const say = (text: string, tone: "" | "good" | "warn") => {
    status.textContent = text;
    status.dataset.tone = tone;
  };
  const copied = () => say("copied · paste over the lines in tuning.ts", "good");

  // An embedded frame that was not granted the clipboard refuses the modern API
  // AND has the browser log the attempt as an error. Where the page can tell
  // beforehand (Chromium can), it does not ask.
  const mayAsk = (): boolean => {
    const policy = (document as { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy;
    try { return policy ? policy.allowsFeature("clipboard-write") : true; } catch { return true; }
  };

  // The clipboard API said no. Select the lines and try the old command, which
  // still works in most frames; failing that, they stay selected for Ctrl+C.
  const byHand = () => {
    lines.focus();
    lines.select();
    lines.scrollTop = lines.scrollLeft = 0; // selecting scrolls to the END of the text: show its start
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    if (ok) {
      copied();
      lines.setSelectionRange(0, 0);
      lines.blur();
    } else {
      say("clipboard blocked · copy the selection", "warn");
    }
  };

  const api: CopyDrawer = {
    el: box,
    lines,
    get open() { return open; },

    copy(text) {
      if (!text) return;
      open = true;
      box.hidden = false;
      api.show(text);
      const mine = ++attempt;
      say("copying…", "");
      let asked: Promise<void> | undefined;
      try { asked = mayAsk() ? navigator.clipboard?.writeText(text) : undefined; } catch { asked = undefined; }
      if (!asked) { byHand(); return; }
      asked.then(
        () => { if (open && mine === attempt) copied(); },
        () => { if (open && mine === attempt) byHand(); },
      );
    },

    show(text) {
      if (!open) return;
      if (!text) { api.close(); return; }
      if (text === shown) return;
      if (shown) say("changed since the copy · copy again", "");
      shown = text;
      lines.value = text;
    },

    // Focus is released on the next frame (settle), not here: the browser reads
    // the selection only after the `copy` handler has returned.
    copiedByHand() {
      copied();
      letGo = true;
    },

    settle() {
      if (!letGo) return;
      letGo = false;
      lines.blur();
    },

    close() {
      if (!open) return;
      open = false;
      shown = "";
      attempt++;
      lines.blur();
      box.hidden = true;
    },
  };
  return api;
}
