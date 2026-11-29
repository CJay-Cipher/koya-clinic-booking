import { useEffect, useState, useCallback, useRef } from "react";
import Header from "./components/Header.jsx";
import SlotList from "./components/SlotList.jsx";
import ConfirmationTicket from "./components/ConfirmationTicket.jsx";
import BookingLookup from "./components/BookingLookup.jsx";
import AdminPanel from "./components/AdminPanel.jsx";
import { Alert } from "./components/EmptyState.jsx";
import { api } from "./api.js";

const isAdminPath = () => /^\/admin\/?$/.test(window.location.pathname);

export default function App() {
  const [view, setView] = useState(() => (isAdminPath() ? "admin" : "book")); // 'book' | 'lookup' | 'admin'
  const [slots, setSlots] = useState([]);
  const [providers, setProviders] = useState([]);
  const [provider, setProvider] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirmation, setConfirmation] = useState(null); // { booking, slot }
  const requestId = useRef(0);

  // silent = refresh in the background without flashing the loader.
  const loadSlots = useCallback(async (providerFilter, { silent = false } = {}) => {
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await api.listSlots(providerFilter || undefined);
      if (id !== requestId.current) return; // a newer request superseded this one
      setSlots(data.slots);
      // Only providers that still have upcoming slots belong in the filter.
      const names = data.slots.filter((s) => new Date(s.start).getTime() > Date.now()).map((s) => s.provider);
      // The provider list must not shrink when a filter is applied.
      setProviders((prev) => (providerFilter ? [...new Set([...prev, ...names])].sort() : [...new Set(names)].sort()));
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err.message || "Could not load appointment slots.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlots(provider);
  }, [provider, loadSlots]);

  // Keep the view in sync with the browser's back/forward buttons.
  useEffect(() => {
    function onPop() {
      setView((v) => (isAdminPath() ? "admin" : v === "admin" ? "book" : v));
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function navigate(next, { newAppointment = false } = {}) {
    const path = next === "admin" ? (newAppointment ? "/admin?new=1" : "/admin") : "/";
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState(null, "", path);
    }
    setView(next);
    window.scrollTo({ top: 0 });
    if (next === "book") loadSlots(provider, { silent: true }); // pick up any admin changes
  }

  function handleBooked(booking) {
    if (!booking) {
      // Someone else took the slot between page load and submit (409).
      setNotice("Sorry, that slot was just taken. The list has been refreshed.");
      loadSlots(provider, { silent: true });
      return;
    }
    setNotice(null);
    const slot = slots.find((s) => s.id === booking.slot_id);
    setConfirmation({ booking, slot });
    setSlots((prev) => prev.map((s) => (s.id === booking.slot_id ? { ...s, available: false } : s)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelled(updatedBooking) {
    setConfirmation((prev) => (prev ? { ...prev, booking: updatedBooking } : prev));
    loadSlots(provider, { silent: true });
  }

  // Cancelled from the Find a booking page: keep the ticket and slot list in sync.
  function handleLookupCancelled(updated) {
    setConfirmation((prev) => (prev && prev.booking.id === updated.id ? { ...prev, booking: updated } : prev));
    loadSlots(provider, { silent: true });
  }

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--color-primary)/0.09),transparent)]"
        aria-hidden="true"
      />
      <Header view={view} onNavigate={navigate} onStaff={() => navigate("admin", { newAppointment: true })} />

      <main className="mx-auto w-full max-w-3xl flex-1 sm:px-5 xs:px-4 px-[14px] sm:py-10 py-6">
        <div key={view} className="animate-fade-up">
          {view === "book" && (
            <>
              <div className="sm:mb-10 mb-8">
                <span className="inline-flex items-center gap-2 rounded-full bg-primary-light px-3 py-1 text-xs font-medium text-primary-dark">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  Confirmed instantly
                </span>
                <h1 className="mt-4 font-serif text-2xl sm:text-5xl leading-tight text-ink">Book your appointment</h1>
                <p className="sm:mt-3 mt-1.5 max-w-md sm:text-lg text-[14px] text-ink/65">
                  Pick an open slot below and confirm with your name and email. You'll get a booking reference right away.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("admin", { newAppointment: true })}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 transition hover:text-primary-dark hover:underline"
                >
                  Clinic staff? Book for a patient <span aria-hidden="true">→</span>
                </button>
              </div>

              {confirmation && (
                <ConfirmationTicket booking={confirmation.booking} slot={confirmation.slot} onCancelled={handleCancelled} onClose={() => setConfirmation(null)} />
              )}

              {notice && (
                <div className="mb-6">
                  <Alert tone="warn" onClose={() => setNotice(null)}>
                    {notice}
                  </Alert>
                </div>
              )}

              <SlotList
                slots={slots}
                loading={loading}
                error={error}
                providers={providers}
                provider={provider}
                onProviderChange={setProvider}
                onBooked={handleBooked}
                onRetry={() => loadSlots(provider)}
              />
            </>
          )}
          {view === "lookup" && <BookingLookup onCancelled={handleLookupCancelled} />}
          {view === "admin" && <AdminPanel />}
        </div>
      </main>

      <footer className="mx-auto mt-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 sm:px-5 xs:px-4 px-[14px] pb-10 text-sm text-ink/40">
        <span>Koya Clinic — appointments booked here are confirmed right away.</span>
        <a
          href="/admin"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return; // allow open-in-new-tab
            e.preventDefault();
            navigate("admin");
          }}
          className="transition text-primary hover:text-primary-dark"
        >
          Staff login
        </a>
      </footer>
    </div>
  );
}
