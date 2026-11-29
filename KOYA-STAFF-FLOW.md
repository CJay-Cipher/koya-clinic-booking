# Staff "New appointment" flow

- Main page: a "Staff" button in the header and a "Clinic staff? Book for a patient →" link under the hero both go to `/admin?new=1`.
- `/admin` (renamed "Staff area"): if the admin key is already in this browser session it opens the 3-step panel straight away (Patient → Time → Confirm); otherwise the key screen appears first, then the panel.
- The "New appointment" button in the Staff area reopens the panel any time. "Book for patient" on an individual slot still works.
- Uses the existing booking endpoint, so conflict (409), rate-limit (429) and idempotency rules are unchanged. No API or DB changes.

Files: web/src/components/NewAppointment.jsx (new), AdminPanel.jsx, Header.jsx, web/src/App.jsx (changed).
