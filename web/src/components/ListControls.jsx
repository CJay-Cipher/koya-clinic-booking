import Button from "./Button.jsx";
import { ChevronIcon } from "./Icons.jsx";
import { relativeDay } from "../schedule.js";

// Section title with an optional count pill and a short hint underneath.
export function SectionHeading({ title, count, hint, tone = "primary", children }) {
  const pill = tone === "muted" ? "bg-ink/5 text-ink/55" : "bg-primary-light text-primary-dark";
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 font-serif text-lg sm:text-xl text-ink">
          {title}
          {count !== undefined && <span className={`rounded-full px-2 py-0.5 font-sans text-xs font-medium tabular-nums ${pill}`}>{count}</span>}
        </h3>
        {hint && <p className="mt-0.5 text-xs sm:text-sm text-ink/50">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

// Day heading used inside slot lists: "Monday 30 November" + a "Today"/"Tomorrow" tag.
export function DayHeading({ iso, heading, muted = false, as: Tag = "h3" }) {
  const rel = relativeDay(iso);
  return (
    <Tag className={`sm:mb-2 mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-serif text-base sm:text-lg italic ${muted ? "text-ink/55" : "text-primary-dark"}`}>
      {heading}
      {rel && (
        <span className={`rounded-full px-2 py-0.5 font-sans text-[11px] font-medium not-italic ${muted ? "bg-ink/5 text-ink/50" : "bg-accent/15 text-accent-dark"}`}>
          {rel}
        </span>
      )}
    </Tag>
  );
}

// "Show more" footer: what's visible, what's left, and a button to reveal the next page.
export function ShowMore({ shown, total, unit = "days", label = "Show more", onMore, onLess, loading }) {
  const remaining = total === undefined ? undefined : total - shown;
  if (!onLess && remaining !== undefined && remaining <= 0) return null;
  return (
    <div className="mt-6 flex flex-col items-center gap-2">
      {total !== undefined && (
        <p className="text-xs text-ink/45 tabular-nums">
          Showing {shown} of {total} {unit}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {(remaining === undefined || remaining > 0) && (
          <Button variant="outline" size="sm" onClick={onMore} loading={loading} loadingText="Loading…">
            {label}
            <ChevronIcon size={15} />
          </Button>
        )}
        {onLess && (
          <Button variant="ghost" size="sm" onClick={onLess}>
            Show less
          </Button>
        )}
      </div>
    </div>
  );
}

// Collapsible section toggle (used for past items).
export function Disclosure({ open, onToggle, title, count, hint, id }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={id}
      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white/50 px-4 py-3.5 text-left transition hover:border-primary/30 hover:bg-white/80 sm:px-5"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-serif text-lg text-ink">
          {title}
          <span className="rounded-full bg-ink/5 px-2 py-0.5 font-sans text-xs font-medium tabular-nums text-ink/55">{count}</span>
        </span>
        {hint && <span className="mt-0.5 block text-xs sm:text-sm text-ink/50">{hint}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-sm text-primary-dark">
        <span className="hidden xs:inline">{open ? "Hide" : "Show"}</span>
        <ChevronIcon size={18} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </span>
    </button>
  );
}
