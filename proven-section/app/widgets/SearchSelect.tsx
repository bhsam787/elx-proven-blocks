import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { scrollToEl } from "../utils/scroll";

const MAX_SHOWN = 100;

/**
 * A list to pick one value from that you can search by typing (Polaris selects have no search).
 * Click shows everything; typing filters. `allowOther` also takes a typed value that isn't
 * listed (Shopify only hands out the first 250 vendors, types and tags).
 */
export function SearchSelect({
  label,
  value,
  options,
  placeholder,
  noun,
  allowOther = false,
  onValue,
}: {
  /** For screen readers. */
  label: string;
  value: string;
  options: string[];
  placeholder?: string;
  /** "vendor": used in "No vendor found". */
  noun: string;
  allowOther?: boolean;
  onValue: (value: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** What was typed since opening; null = nothing yet, so the whole list shows. */
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const typed = (query ?? "").trim();
  const items = useMemo(() => {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    const starts = (option: string) => (typed && option.toLowerCase().startsWith(typed.toLowerCase()) ? 0 : 1);
    const found = options.filter((option) => words.every((word) => option.toLowerCase().includes(word)));
    return words.length ? [...found].sort((a, b) => starts(a) - starts(b)) : found;
  }, [options, typed]);
  const shown = items.slice(0, MAX_SHOWN);
  const other = allowOther && typed && !options.some((option) => option.toLowerCase() === typed.toLowerCase()) ? typed : null;
  const rows = other ? [...shown, other] : shown;

  const show = () => {
    if (open) return;
    setQuery(null);
    setActive(Math.max(0, options.indexOf(value)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setQuery(null);
  };
  const pick = (next: string | undefined) => {
    if (next === undefined) return;
    close();
    if (next !== value) onValue(next);
  };

  // In the top layer (popover), so no card or scrolling pane cuts it off.
  useLayoutEffect(() => {
    const popup = list.current;
    if (!open || !popup) return;
    popup.setAttribute("popover", "manual");
    popup.showPopover?.();
    const place = () => {
      const box = input.current?.getBoundingClientRect();
      if (!box) return;
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const up = below < 200 && above > below;
      popup.style.left = `${box.left}px`;
      popup.style.width = `${box.width}px`;
      popup.style.maxHeight = `${Math.min(320, up ? above : below)}px`;
      popup.style.top = up ? "auto" : `${box.bottom + 4}px`;
      popup.style.bottom = up ? `${window.innerHeight - box.top + 4}px` : "auto";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  useEffect(() => {
    if (open) scrollToEl(list.current?.querySelector<HTMLElement>('[data-active="true"]'), { block: "nearest", behavior: "auto" });
  }, [open, active, typed]);

  const keys = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((now) => (rows.length ? (now + step + rows.length) % rows.length : 0));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      pick(rows[active]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  return (
    <div className="pve-combo">
      <input
        ref={input}
        className="pve-combo__input"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && rows.length ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={open && value ? value : placeholder}
        value={query ?? (open ? "" : value)}
        onFocus={show}
        onClick={show}
        onChange={(event) => {
          setOpen(true);
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={keys}
        onBlur={close}
      />
      <span className="pve-combo__icon" aria-hidden="true">
        <s-icon type={open ? "search" : "select"} />
      </span>
      {open && (
        // Keeps the focus in the field, so a click on the list (or its scrollbar) doesn't close it.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div ref={list} className="pve-combo__list" onMouseDown={(event) => event.preventDefault()}>
          <div role="listbox" id={`${id}-list`} aria-label={label}>
            {rows.map((option, index) => (
              // Keyboard use goes through the field (arrows, Enter).
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <div
                key={option === other ? "__other" : option}
                id={`${id}-${index}`}
                role="option"
                tabIndex={-1}
                aria-selected={option === value}
                data-active={index === active}
                className="pve-combo__option"
                onMouseMove={() => setActive(index)}
                onClick={() => pick(option)}
              >
                <span>{option === other ? `Use “${option}”` : option}</span>
                {option === value && <s-icon type="check" />}
              </div>
            ))}
          </div>
          {!shown.length && <p className="pve-combo__note">No {noun} found</p>}
          {items.length > MAX_SHOWN && <p className="pve-combo__note">Type to see the other {items.length - MAX_SHOWN}</p>}
        </div>
      )}
    </div>
  );
}
