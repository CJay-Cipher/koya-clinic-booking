import { useMemo, useState } from "react";
import { api, ApiError } from "../api.js";
import { dayKey, isEmail, timeRange } from "../format.js";
import Button from "./Button.jsx";
import Field from "./Field.jsx";
import Select from "./Select.jsx";
import { Alert } from "./EmptyState.jsx";
import { PageLoader } from "./Spinner.jsx";
import { UserIcon, MailIcon, CheckIcon, CalendarIcon } from "./Icons.jsx";

// Staff flow: 1) pick provider, day and time  2) patient details  3) review and confirm.
// Time comes first so staff never type patient details when nothing is open.
// It books through the same endpoint patients use, so every booking rule still applies.
const STEPS = ["Time", "Patient", "Confirm"];
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dayMonthFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const longDayFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });

function Stepper({ step }) {
  return (
    <div className="mb-6">
      <ol className="flex items-start" aria-label="Progress">
        {STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={label} className="flex flex-1 items-start last:flex-none" aria-current={active ? "step" : undefined}>
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium transition ${
                    active ? "bg-primary text-paper shadow-sm" : done ? "bg-primary-light text-primary-dark" : "border border-line bg-white/70 text-ink/45"
                  }`}
                >
                  {done ? <CheckIcon size={15} /> : i + 1}
                </span>
                <span className={`text-xs ${active ? "font-medium text-ink" : "text-ink/50"}`}>{label}</span>
              </div>
              {i < STEPS.length - 1 && <span className={`mx-2 mt-4 h-px flex-1 transition ${done ? "bg-primary/40" : "bg-line"}`} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Summary({ rows }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-primary/15 bg-primary-light/50 p-4 sm:grid-cols-2 sm:p-5">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs uppercase tracking-wide text-ink/50">{label}</dt>
          <dd className="mt-0.5 break-words font-medium text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function NewAppointment({ slots, loading, onBooked, onClose, onRefresh }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [provider, setProvider] = useState("");
  const [dayK, setDayK] = useState(null);
  const [slotId, setSlotId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const openSlots = useMemo(
    () => slots.filter((s) => s.available && new Date(s.start).getTime() > Date.now()).sort((a, b) => new Date(a.start) - new Date(b.start)),
    [slots],
  );
  const providers = useMemo(() => [...new Set(openSlots.map((s) => s.provider))].sort(), [openSlots]);
  const activeProvider = providers.includes(provider) ? provider : "";
  const filtered = useMemo(() => openSlots.filter((s) => !activeProvider || s.provider === activeProvider), [openSlots, activeProvider]);

  const days = useMemo(() => {
    const map = new Map();
    for (const s of filtered) {
      const k = dayKey(s.start);
      if (!map.has(k)) map.set(k, { key: k, weekday: weekdayFmt.format(new Date(s.start)), date: dayMonthFmt.format(new Date(s.start)), slots: [] });
      map.get(k).slots.push(s);
    }
    return [...map.values()];
  }, [filtered]);

  const activeDay = days.find((d) => d.key === dayK) || days[0];
  const selected = filtered.find((s) => s.id === slotId) || null;

  function nextFromPatient() {
    const errors = {};
    if (!name.trim()) errors.name = "Enter the patient's full name.";
    if (!isEmail(email)) errors.email = "Enter a valid email address.";
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) {
      setError(null);
      setStep(2);
    }
  }

  async function confirm() {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      const booking = await api.createBooking({ slot_id: selected.id, name: name.trim(), email: email.trim() }, crypto.randomUUID());
      onBooked(booking);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSlotId(null);
        setStep(0);
        setError("That slot was just taken. Please pick another time.");
        onRefresh();
      } else if (err instanceof ApiError) {
        setError(err.status === 429 && err.retryAfter ? `Too many bookings for this email. Try again in ${err.retryAfter}s.` : err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const providerOptions = [{ value: "", label: "Any provider" }, ...providers.map((p) => ({ value: p, label: p }))];

  return (
    <div className="relative z-20 mb-8 animate-fade-up rounded-2xl border border-line bg-white/70 p-4 shadow-soft sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl text-ink sm:text-2xl">New appointment</h3>
          <p className="mt-0.5 text-sm text-ink/55">Book a slot on behalf of a patient.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
          Close
        </Button>
      </div>

      <Stepper step={step} />

      {step === 0 && (
        <div>
          {error && (
            <div className="mb-4">
              <Alert tone="warn" onClose={() => setError(null)}>
                {error}
              </Alert>
            </div>
          )}

          {loading ? (
            <PageLoader label="Loading open slots…" />
          ) : openSlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-6 text-center">
              <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary-light text-primary">
                <CalendarIcon size={20} />
              </span>
              <p className="font-medium text-ink">No open slots right now</p>
              <p className="mt-1 text-sm text-ink/60">Create new slots first, then come back to book.</p>
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink/60">Choose a day and time for the appointment.</p>
                <Select ariaLabel="Filter by provider" icon={<UserIcon size={16} />} value={activeProvider} onChange={setProvider} options={providerOptions} align="right" className="w-full sm:w-52" />
              </div>

              <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2" role="group" aria-label="Day">
                {days.map((d) => {
                  const on = activeDay && d.key === activeDay.key;
                  return (
                    <button
                      key={d.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setDayK(d.key)}
                      className={`shrink-0 snap-start rounded-xl border px-4 py-2 text-center transition ${
                        on ? "border-primary bg-primary text-paper shadow-sm" : "border-line bg-white/70 text-ink hover:border-primary/50"
                      }`}
                    >
                      <span className={`block text-xs uppercase tracking-wide ${on ? "text-paper/80" : "text-ink/50"}`}>{d.weekday}</span>
                      <span className="block font-medium">{d.date}</span>
                      <span className={`block text-xs ${on ? "text-paper/80" : "text-ink/50"}`}>{d.slots.length} open</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 xs:grid-cols-2 sm:grid-cols-3" role="group" aria-label="Time">
                {activeDay?.slots.map((s) => {
                  const on = s.id === slotId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSlotId(s.id)}
                      className={`rounded-xl border px-3.5 py-3 text-left transition ${
                        on ? "border-primary bg-primary-light ring-2 ring-primary/25" : "border-line bg-white/70 hover:border-primary/50"
                      }`}
                    >
                      <span className="block font-medium tabular-nums text-ink">{timeRange(s.start, s.end)}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink/55">
                        <UserIcon size={12} /> {s.provider}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-6 flex justify-end">
            <Button onClick={() => setStep(1)} disabled={!selected}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            nextFromPatient();
          }}
        >
          {selected && (
            <p className="mb-4 rounded-xl bg-primary-light/60 px-3.5 py-2.5 text-sm text-ink/70">
              Selected: <span className="font-medium text-ink">{longDayFmt.format(new Date(selected.start))}, {timeRange(selected.start, selected.end)}</span> with {selected.provider}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient name" icon={<UserIcon size={18} />} value={name} onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((f) => ({ ...f, name: undefined }));
              }} placeholder="Ada Obi" autoComplete="off" error={fieldErrors.name} />
            <Field
              label="Patient email"
              type="email"
              icon={<MailIcon size={18} />}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((f) => ({ ...f, email: undefined }));
              }}
              placeholder="ada@example.com"
              autoComplete="off"
              error={fieldErrors.email}
              hint="The booking reference is tied to this email."
            />
          </div>
          <div className="mt-6 flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="submit">Continue</Button>
          </div>
        </form>
      )}

      {step === 2 && selected && (
        <div>
          <Summary
            rows={[
              ["Patient", name.trim()],
              ["Email", email.trim()],
              ["Provider", selected.provider],
              ["When", `${longDayFmt.format(new Date(selected.start))}, ${timeRange(selected.start, selected.end)}`],
            ]}
          />
          {error && (
            <div className="mt-4">
              <Alert>{error}</Alert>
            </div>
          )}
          <div className="mt-6 flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(1)} disabled={submitting}>
              Back
            </Button>
            <Button onClick={confirm} loading={submitting} loadingText="Booking…">
              Confirm booking
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
