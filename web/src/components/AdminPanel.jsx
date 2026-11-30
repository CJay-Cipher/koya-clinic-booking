import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api.js";
import { dayHeading, timeRange, localDate, localTime, durationMinutes, toIso, ymd } from "../format.js";
import { useNow, splitByTime, groupByDay, DAYS_PER_PAGE, PAST_PER_PAGE } from "../schedule.js";
import { DayHeading, ShowMore, SectionHeading, Disclosure } from "./ListControls.jsx";
import Button from "./Button.jsx";
import Field from "./Field.jsx";
import Select from "./Select.jsx";
import DatePicker from "./DatePicker.jsx";
import EmptyState, { Alert } from "./EmptyState.jsx";
import { PageLoader } from "./Spinner.jsx";
import { CalendarIcon, AlertIcon, LockIcon, PlusIcon, PencilIcon, TrashIcon, UserIcon } from "./Icons.jsx";
import ConfirmModal from "./ConfirmModal.jsx";
import StaffBookingForm from "./StaffBookingForm.jsx";
import NewAppointment from "./NewAppointment.jsx";
import RefChip from "./RefChip.jsx";

const STORAGE_KEY = "koya_admin_key";
const readKey = () => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
};
const writeKey = (v) => {
  try {
    if (v) sessionStorage.setItem(STORAGE_KEY, v);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
};

const pad = (n) => String(n).padStart(2, "0");
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const hmLabel = (hm) => {
  const [h, m] = hm.split(":").map(Number);
  return timeFmt.format(new Date(2000, 0, 1, h, m));
};
const BASE_TIMES = [];
for (let h = 6; h <= 21; h++) {
  for (const m of [0, 15, 30, 45]) {
    if (h === 21 && m > 0) break;
    BASE_TIMES.push(`${pad(h)}:${pad(m)}`);
  }
}
const BASE_DURATIONS = [15, 30, 45, 60, 90];
const withExtra = (list, v) => (list.includes(v) ? list : [...list, v].sort((a, b) => (a < b ? -1 : 1)));

// ---- Gate: asks for the admin key -------------------------------------------
function AdminGate({ onUnlock, message, subtitle }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState(message || null);
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!key.trim()) {
      setError("Enter the admin key.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Deliberately invalid body: a correct key answers 400 (validation),
      // a wrong key answers 403. Nothing is ever created by this call.
      await api.createSlot(key.trim(), {});
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        onUnlock(key.trim());
        return;
      }
      if (err.status === 403) setError("That admin key is not valid.");
      else if (err.status === 429) setError(`Too many attempts. Try again in ${err.retryAfter || 60}s.`);
      else setError(err.message || "Could not verify the key.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-sm pb-16 pt-6 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-primary">
        <LockIcon size={22} />
      </span>
      <h2 className="font-serif text-2xl text-ink">Staff access</h2>
      <p className="mt-1.5 text-sm text-ink/60">{subtitle || "Enter the admin key to manage appointments and slots."}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-3 text-left">
        <Field
          type="password"
          icon={<LockIcon size={18} />}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Admin key"
          autoComplete="off"
          aria-label="Admin key"
          error={error}
        />
        <Button type="submit" loading={loading} loadingText="Checking…" className="w-full">
          Unlock
        </Button>
      </form>
    </section>
  );
}

// ---- Create / edit form ----------------------------------------------------
function SlotForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [provider, setProvider] = useState(initial ? initial.provider : "");
  const [date, setDate] = useState(initial ? localDate(initial.start) : "");
  const [time, setTime] = useState(initial ? localTime(initial.start) : "09:00");
  const [duration, setDuration] = useState(initial ? durationMinutes(initial.start, initial.end) : 30);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const timeOptions = withExtra(BASE_TIMES, time).map((v) => ({ value: v, label: hmLabel(v) }));
  const durationOptions = withExtra(BASE_DURATIONS, duration).map((v) => ({ value: v, label: `${v} min` }));

  async function handleSubmit(e) {
    e.preventDefault();
    const next = {};
    if (!provider.trim()) next.provider = "Provider is required.";
    if (!date) next.date = "Pick a date.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      await onSubmit({
        provider: provider.trim(),
        start: toIso(date, time),
        end: toIso(date, time, duration),
      });
    } catch (err) {
      setFormError(err.message || "Could not save this slot.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid grid-cols-2 sm:gap-4 gap-3 sm:grid-cols-3">
        <Field
          className="col-span-2 sm:col-span-3"
          label="Provider"
          icon={<UserIcon size={18} />}
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          placeholder="Dr Ade"
          error={errors.provider}
        />
        <DatePicker className="col-span-2 sm:col-span-1" label="Date" value={date} onChange={setDate} min={initial ? undefined : ymd(new Date())} error={errors.date} />
        <Select label="Start time" value={time} onChange={setTime} options={timeOptions} />
        <Select label="Duration" value={duration} onChange={setDuration} options={durationOptions} />
      </div>
      {formError && (
        <div className="mt-4">
          <Alert>{formError}</Alert>
        </div>
      )}
      <div className="mt-5 flex items-center gap-2">
        <Button type="submit" loading={saving} loadingText="Saving…">
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

// ---- One slot row ------------------------------------------------------------
function SlotRow({ slot, past, editing, booking, onEdit, onCancelEdit, onSave, onAskDelete, onBook, onCancelBook, onBooked }) {
  const status = past ? (slot.available ? "Unfilled" : "Was booked") : slot.available ? "Open" : "Booked";
  const chip = {
    Open: "bg-primary-light text-primary-dark",
    Booked: "bg-accent/15 text-accent-dark",
    "Was booked": "bg-ink/10 text-ink/65",
    Unfilled: "bg-ink/5 text-ink/45",
  }[status];
  const locked = !slot.available;

  if (editing) {
    return (
      <li className="relative z-20 animate-fade-up bg-primary-light/30 p-4 first:rounded-t-2xl last:rounded-b-2xl sm:p-5">
        <SlotForm initial={slot} submitLabel="Save changes" onSubmit={onSave} onCancel={onCancelEdit} />
      </li>
    );
  }

  return (
    <li>
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${past ? "text-ink/70" : "text-ink"}`}>{slot.provider}</p>
        <p className={`mt-0.5 whitespace-nowrap text-sm tabular-nums ${past ? "text-ink/45" : "text-ink/60"}`}>{timeRange(slot.start, slot.end)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${chip}`}>{status}</span>
        {status === "Open" && (
          <Button size="sm" variant={booking ? "ghost" : "outline"} onClick={booking ? onCancelBook : onBook} aria-expanded={booking}>
            <UserIcon size={15} /> {booking ? "Close" : "Book for patient"}
          </Button>
        )}
        {/* A slot that has already started can't be moved, only cleaned up. */}
        {!past && (
          <Button size="sm" variant="ghost" onClick={onEdit} disabled={locked} title={locked ? "Has a confirmed booking" : "Edit slot"}>
            <PencilIcon size={15} /> Edit
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onAskDelete} disabled={locked} title={locked ? "Has a confirmed booking" : "Delete slot"}>
          <TrashIcon size={15} /> Delete
        </Button>
      </div>
      </div>
      {booking && <StaffBookingForm slot={slot} onBooked={onBooked} onCancel={onCancelBook} />}
    </li>
  );
}

// ---- Panel ---------------------------------------------------------------------
export default function AdminPanel() {
  const [adminKey, setAdminKey] = useState(readKey);
  const [gateMsg, setGateMsg] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [provider, setProvider] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [bookingId, setBookingId] = useState(null); // slot currently open in the "book for patient" form
  const [notice, setNotice] = useState(null); // { name, id } after a staff booking succeeds
  // Opened straight away when staff arrive from the main page via /admin?new=1
  const [newAppt, setNewAppt] = useState(() => new URLSearchParams(window.location.search).get("new") === "1");

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await api.listSlots();
      setSlots(data.slots);
    } catch (err) {
      setError(err.message || "Could not load slots.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminKey) load();
  }, [adminKey, load]);

  const providers = useMemo(() => [...new Set(slots.map((s) => s.provider))].sort(), [slots]);
  // If the chosen provider no longer has slots (e.g. the last one was deleted), fall back to all.
  const activeProvider = providers.includes(provider) ? provider : "";
  const providerOptions = [{ value: "", label: "All providers" }, ...providers.map((p) => ({ value: p, label: p }))];

  // Upcoming first (soonest at the top), past in its own folded section (most recent first).
  const now = useNow();
  const { upcoming, past } = useMemo(
    () => splitByTime(activeProvider ? slots.filter((s) => s.provider === activeProvider) : slots, now),
    [slots, activeProvider, now],
  );
  const upcomingGroups = useMemo(() => groupByDay(upcoming), [upcoming]);
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);
  const [pastLimit, setPastLimit] = useState(PAST_PER_PAGE);
  const [showPast, setShowPast] = useState(false);
  const pastGroups = useMemo(() => groupByDay(past.slice(0, pastLimit)), [past, pastLimit]);
  const visibleUpcomingGroups = upcomingGroups.slice(0, dayLimit);
  const totalCount = upcoming.length + past.length;

  // Changing the provider filter starts each section again from its first page.
  useEffect(() => {
    setDayLimit(DAYS_PER_PAGE);
    setPastLimit(PAST_PER_PAGE);
  }, [activeProvider]);

  function closeNewAppt() {
    setNewAppt(false);
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }
  function openNewAppt() {
    setNewAppt(true);
    setCreating(false);
    setEditingId(null);
    setBookingId(null);
    setNotice(null);
  }

  function lock(message) {
    closeNewAppt();
    writeKey("");
    setAdminKey("");
    setGateMsg(message || null);
    setCreating(false);
    setEditingId(null);
    setDeleteTarget(null);
    setBookingId(null);
    setNotice(null);
  }
  function unlock(key) {
    writeKey(key);
    setGateMsg(null);
    setAdminKey(key);
  }

  // Wraps an admin call: a 403 means the key is no longer accepted -> back to the gate.
  async function run(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        lock("Your admin key was rejected. Please enter it again.");
        return undefined;
      }
      throw err;
    }
  }

  async function handleCreate(payload) {
    await run(async () => {
      await api.createSlot(adminKey, payload);
      setCreating(false);
      await load({ silent: true });
    });
  }

  async function handleUpdate(id, payload) {
    await run(async () => {
      await api.updateSlot(adminKey, id, payload);
      setEditingId(null);
      await load({ silent: true });
    });
  }

  async function handleStaffBooked(booking) {
    // booking === null means the slot was just taken: keep the form open so its error stays visible.
    if (booking) {
      setBookingId(null);
      setNotice({ name: booking.name, id: booking.id });
    }
    await load({ silent: true });
  }

  async function handleNewBooked(booking) {
    if (booking) {
      closeNewAppt();
      setNotice({ name: booking.name, id: booking.id });
    }
    await load({ silent: true });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setActionError(null);
    try {
      await run(async () => {
        await api.deleteSlot(adminKey, deleteTarget.id);
        setDeleteTarget(null);
        await load({ silent: true });
      });
    } catch (err) {
      // Error stays visible inside the modal; refresh so the row reflects reality
      // (e.g. the slot was booked a moment ago).
      setActionError(err.message || "Could not delete this slot.");
      load({ silent: true });
    } finally {
      setBusyId(null);
    }
  }

  function renderGroups(groups, { past: isPast }) {
    return (
      <div className="space-y-6 sm:space-y-8">
        {groups.map((group) => (
          <div key={group.key}>
            <DayHeading as="h4" iso={group.slots[0].start} heading={group.heading} muted={isPast} />
            {/* No overflow-hidden here: the edit form's dropdowns must not be clipped. */}
            <ul className={`divide-y divide-line rounded-2xl border border-line shadow-soft ${isPast ? "bg-white/40" : "bg-white/60"}`}>
              {group.slots.map((slot) => (
                <SlotRow
                  key={slot.id}
                  slot={slot}
                  past={isPast}
                  editing={!isPast && editingId === slot.id}
                  booking={!isPast && bookingId === slot.id}
                  onBook={() => {
                    setBookingId(slot.id);
                    setEditingId(null);
                    setCreating(false);
                  }}
                  onCancelBook={() => setBookingId(null)}
                  onBooked={handleStaffBooked}
                  onEdit={() => {
                    setEditingId(slot.id);
                    setBookingId(null);
                    setCreating(false);
                  }}
                  onCancelEdit={() => setEditingId(null)}
                  onSave={(payload) => handleUpdate(slot.id, payload)}
                  onAskDelete={() => {
                    setActionError(null);
                    setDeleteTarget(slot);
                  }}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  if (!adminKey) return <AdminGate onUnlock={unlock} message={gateMsg} subtitle={newAppt ? "Enter the admin key to book an appointment for a patient." : undefined} />;

  return (
    <section className="sm:pb-16 pb-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-4xl text-ink">Staff area</h2>
          <p className="mt-1.5 sm:text-lg text-[14px] text-ink/60">Book appointments for patients, or add, edit and remove slots. Booked slots are locked.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => lock()}>
            <LockIcon size={15} /> Lock
          </Button>
          {!creating && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCreating(true);
                setEditingId(null);
                setNewAppt(false);
              }}
            >
              <PlusIcon size={16} /> New slot
            </Button>
          )}
          {!newAppt && (
            <Button size="sm" onClick={openNewAppt}>
              <CalendarIcon size={16} /> New appointment
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-primary/25 bg-primary-light/60 px-4 py-3 text-sm text-primary-dark animate-fade-up">
          <span>
            Booked <span className="font-medium">{notice.name}</span>. Reference:
          </span>
          <RefChip id={notice.id} />
          <button type="button" className="ml-auto text-xs underline underline-offset-2" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      {newAppt && <NewAppointment slots={slots} loading={loading} onBooked={handleNewBooked} onClose={closeNewAppt} onRefresh={() => load({ silent: true })} />}

      {creating && (
        <div className="relative z-20 mb-8 animate-fade-up rounded-2xl border border-line bg-white/70 p-5 shadow-soft">
          <h3 className="mb-4 font-serif text-lg text-ink">New slot</h3>
          <SlotForm submitLabel="Create slot" onSubmit={handleCreate} onCancel={() => setCreating(false)} />
        </div>
      )}

      {!loading && !error && slots.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink/55 tabular-nums">
            <span className="font-medium text-ink/75">{upcoming.length}</span> upcoming
            <span className="mx-1.5 text-ink/25">·</span>
            {past.length} past
            {activeProvider ? ` for ${activeProvider}` : ""}
          </p>
          <Select
            ariaLabel="Filter by provider"
            icon={<UserIcon size={16} />}
            value={activeProvider}
            onChange={setProvider}
            options={providerOptions}
            align="right"
            className="w-full sm:w-56"
          />
        </div>
      )}

      {loading && <PageLoader label="Loading slots…" />}

      {!loading && error && (
        <EmptyState
          tone="danger"
          icon={<AlertIcon size={22} />}
          title="Couldn't load slots"
          action={
            <Button variant="outline" onClick={() => load()}>
              Try again
            </Button>
          }
        >
          {error}
        </EmptyState>
      )}

      {!loading && !error && totalCount === 0 && !creating && (
        <EmptyState icon={<CalendarIcon size={22} />} title="No slots yet" action={<Button onClick={() => setCreating(true)}>Add the first slot</Button>}>
          Patients will see slots here once you create them.
        </EmptyState>
      )}

      {!loading && !error && totalCount > 0 && (
        <div className="space-y-10 sm:space-y-12">
          <section aria-label="Upcoming slots">
            <SectionHeading title="Upcoming" count={upcoming.length} hint="Soonest first. These are the slots patients can see." />
            {upcoming.length === 0 ? (
              <EmptyState
                icon={<CalendarIcon size={22} />}
                title="No upcoming slots"
                action={
                  !creating && (
                    <Button size="sm" onClick={() => setCreating(true)}>
                      <PlusIcon size={16} /> New slot
                    </Button>
                  )
                }
              >
                {activeProvider ? `${activeProvider} has no future slots. ` : "Every slot is in the past. "}Add a new one so patients can book.
              </EmptyState>
            ) : (
              <>
                {renderGroups(visibleUpcomingGroups, { past: false })}
                <ShowMore
                  shown={visibleUpcomingGroups.length}
                  total={upcomingGroups.length}
                  label="Show more days"
                  onMore={() => setDayLimit((n) => n + DAYS_PER_PAGE)}
                  onLess={dayLimit > DAYS_PER_PAGE ? () => setDayLimit(DAYS_PER_PAGE) : undefined}
                />
              </>
            )}
          </section>

          {past.length > 0 && (
            <section aria-label="Past slots">
              <Disclosure
                id="past-slots"
                open={showPast}
                onToggle={() => setShowPast((v) => !v)}
                title="Past slots"
                count={past.length}
                hint="Most recent first. Booked past slots are kept as a record."
              />
              {showPast && (
                <div id="past-slots" className="mt-5 animate-fade-up">
                  {renderGroups(pastGroups, { past: true })}
                  <ShowMore
                    shown={Math.min(pastLimit, past.length)}
                    total={past.length}
                    unit="past slots"
                    label="Show older"
                    onMore={() => setPastLimit((n) => n + PAST_PER_PAGE)}
                    onLess={pastLimit > PAST_PER_PAGE ? () => setPastLimit(PAST_PER_PAGE) : undefined}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete this slot?"
        confirmLabel="Delete slot"
        loadingLabel="Deleting…"
        loading={busyId !== null}
        error={actionError}
        onConfirm={handleDelete}
        onCancel={() => {
          setDeleteTarget(null);
          setActionError(null);
        }}
      >
        {deleteTarget && (
          <>
            <span className="font-medium text-ink">{deleteTarget.provider}</span>
            {" · "}
            {dayHeading(deleteTarget.start)}, {timeRange(deleteTarget.start, deleteTarget.end)} will be removed permanently, and patients will no longer see it.
          </>
        )}
      </ConfirmModal>
    </section>
  );
}
