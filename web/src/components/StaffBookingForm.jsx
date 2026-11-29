import { useState } from "react";
import { api, ApiError } from "../api.js";
import { isEmail } from "../format.js";
import Button from "./Button.jsx";
import Field from "./Field.jsx";
import { Alert } from "./EmptyState.jsx";
import { UserIcon, MailIcon } from "./Icons.jsx";

// Staff books an open slot on behalf of a patient (e.g. a phone call or walk-in).
// It uses the same booking endpoint as patients, so every rule still applies:
// one confirmed booking per slot, idempotency, and the per-email rate limit.
export default function StaffBookingForm({ slot, onBooked, onCancel }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!name.trim()) errors.name = "Enter the patient's full name.";
    if (!isEmail(email)) errors.email = "Enter a valid email address.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const booking = await api.createBooking({ slot_id: slot.id, name: name.trim(), email: email.trim() }, crypto.randomUUID());
      onBooked(booking);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 429 && err.retryAfter ? `Too many bookings for this email. Try again in ${err.retryAfter}s.` : err.message);
        if (err.status === 409) onBooked(null); // someone else took the slot: refresh the list
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="animate-fade-up border-t border-line bg-primary-light/40 p-4 sm:p-5">
      <p className="mb-3 text-sm font-medium text-ink/80">Book this slot for a patient</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Patient name"
          icon={<UserIcon size={18} />}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ada Obi"
          autoComplete="off"
          error={fieldErrors.name}
        />
        <Field
          label="Patient email"
          type="email"
          icon={<MailIcon size={18} />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ada@example.com"
          autoComplete="off"
          error={fieldErrors.email}
          hint="The booking reference is tied to this email."
        />
      </div>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="mt-5 flex items-center gap-2">
        <Button type="submit" loading={submitting} loadingText="Booking…">
          Confirm booking
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
