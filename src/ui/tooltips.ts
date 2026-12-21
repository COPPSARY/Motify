/**
 * One tooltip for the whole app, in place of the browser's slow native ones.
 *
 * Any element with a `title` gets it: the title shows after a short pause,
 * instantly while moving between tooltipped controls (as in Linear), and a
 * trailing shortcut such as "Split at the playhead (S)" or "Undo (Ctrl+Z)"
 * renders as keycaps. The title is lent to the tooltip only while hovered,
 * so nothing that reads titles (tests, assistive tech) loses it.
 */

const SHOW_DELAY = 380;
/** Moving to another control within this long shows its tooltip at once. */
const WARM_FOR = 400;
const GAP = 8;

const KEY =
  /^(ctrl|shift|alt|option|cmd|⌘|⇧|⌥|del|delete|backspace|space|enter|esc|tab|home|end|[a-z0-9]|[←→↑↓]|f\d{1,2}|\[|\]|,|\.|\/|\?|=|-)$/i;

export interface TooltipParts {
  text: string;
  /** Each alternative is a list of keys, e.g. [["Ctrl", "Z"]]. */
  keys: string[][];
}

/** Splits "Undo (Ctrl+Z)" into its words and keys; anything else stays plain text. */
export function tooltipParts(title: string, mac = false): TooltipParts {
  const match = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(title.trim());
  if (!match) return { text: title.trim(), keys: [] };
  const alternatives = match[2]!.split(/\s+or\s+|\s*\/\s*(?=\S)/i);
  const keys: string[][] = [];
  for (const alternative of alternatives) {
    const parts = alternative.split("+").map((part) => part.trim());
    if (parts.length === 0 || parts.some((part) => !KEY.test(part)))
      return { text: title.trim(), keys: [] };
    keys.push(parts.map((part) => keyLabel(part, mac)));
  }
  return { text: match[1]!.trim(), keys };
}

function keyLabel(key: string, mac: boolean): string {
  const lower = key.toLowerCase();
  if (lower === "ctrl" || lower === "cmd") return mac ? "⌘" : "Ctrl";
  if (lower === "shift") return mac ? "⇧" : "Shift";
  if (lower === "alt" || lower === "option") return mac ? "⌥" : "Alt";
  if (lower === "delete") return "Del";
  return key.length === 1 ? key.toUpperCase() : key;
}

/** Starts the app's tooltips under root; returns the function that stops them. */
export function installTooltips(root: HTMLElement = document.body): () => void {
  const mac = /mac|iphone|ipad/i.test(
    navigator.platform || navigator.userAgent,
  );
  const tip = document.createElement("div");
  tip.className = "mo-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.appendChild(tip);

  let owner: HTMLElement | null = null;
  let timer = 0;
  let hiddenAt = 0;

  const restore = () => {
    if (!owner) return;
    const title = owner.dataset["moTitle"];
    if (title !== undefined && !owner.hasAttribute("title"))
      owner.setAttribute("title", title);
    delete owner.dataset["moTitle"];
    owner = null;
  };

  const hide = () => {
    window.clearTimeout(timer);
    if (!tip.hidden) hiddenAt = performance.now();
    tip.hidden = true;
    tip.classList.remove("is-shown");
    restore();
  };

  const place = (target: HTMLElement) => {
    const box = target.getBoundingClientRect();
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    let top = box.top - height - GAP;
    let below = false;
    if (top < 6) {
      top = box.bottom + GAP;
      below = true;
    }
    const left = Math.min(
      window.innerWidth - width - 6,
      Math.max(6, box.left + box.width / 2 - width / 2),
    );
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    tip.classList.toggle("is-below", below);
  };

  const show = (target: HTMLElement) => {
    const title = target.dataset["moTitle"] ?? "";
    if (!title || !target.isConnected) return;
    const parts = tooltipParts(title, mac);
    tip.replaceChildren();
    const text = document.createElement("span");
    text.textContent = parts.text;
    tip.appendChild(text);
    parts.keys.forEach((combo, index) => {
      if (index > 0) {
        const or = document.createElement("span");
        or.className = "mo-tip__or";
        or.textContent = "or";
        tip.appendChild(or);
      }
      const keys = document.createElement("span");
      keys.className = "mo-tip__keys";
      for (const key of combo) {
        const cap = document.createElement("kbd");
        cap.textContent = key;
        keys.appendChild(cap);
      }
      tip.appendChild(keys);
    });
    tip.hidden = false;
    place(target);
    tip.classList.add("is-shown");
  };

  const over = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const target = (event.target as Element | null)?.closest?.<HTMLElement>(
      "[title]",
    );
    if (!target || target === owner || !root.contains(target)) return;
    const title = target.getAttribute("title")?.trim() ?? "";
    if (!title) return;
    hide();
    owner = target;
    // Borrow the title so the browser's own tooltip doesn't show on top.
    target.dataset["moTitle"] = title;
    if (!target.hasAttribute("aria-label") && !target.textContent?.trim())
      target.setAttribute("aria-label", title);
    target.removeAttribute("title");
    const warm = performance.now() - hiddenAt < WARM_FOR;
    timer = window.setTimeout(() => show(target), warm ? 0 : SHOW_DELAY);
  };

  const out = (event: PointerEvent) => {
    if (!owner) return;
    const next = event.relatedTarget as Node | null;
    if (next && owner.contains(next)) return;
    hide();
  };

  root.addEventListener("pointerover", over);
  root.addEventListener("pointerout", out);
  window.addEventListener("pointerdown", hide, true);
  window.addEventListener("keydown", hide, true);
  window.addEventListener("scroll", hide, true);
  window.addEventListener("blur", hide);

  return () => {
    hide();
    root.removeEventListener("pointerover", over);
    root.removeEventListener("pointerout", out);
    window.removeEventListener("pointerdown", hide, true);
    window.removeEventListener("keydown", hide, true);
    window.removeEventListener("scroll", hide, true);
    window.removeEventListener("blur", hide);
    tip.remove();
  };
}
