# Koya Clinic update

## 1. Staff can book an open slot for a patient
In `/admin`, every **Open** slot now has a **Book for patient** button. Staff enter the patient's name and email and get a booking reference straight away. It uses the same booking endpoint patients use, so double-booking protection, idempotency and the per-email rate limit all still apply.

Files: `web/src/components/StaffBookingForm.jsx` (new), `web/src/components/AdminPanel.jsx` (changed).

## 2. Nightly demo reset
`api/cron-reseed.js` (new) plus a `crons` entry in `vercel.json` re-creates 5 days of open slots (Dr Ade / Dr Bello / Dr Chukwu, 9, 10, 11, 14 and 15 o'clock Lagos time) and clears all bookings, every night at 03:00 Lagos time. This keeps the public demo clean.

**You must add one environment variable in Vercel** (Project > Settings > Environment Variables), then redeploy:

    CRON_SECRET = any-long-random-string

Vercel sends it automatically on cron calls; without it the endpoint refuses to run. Cron jobs on the free Hobby plan run once a day, which is what this uses.

Note: the nightly reset also deletes slots staff created that day and every booking. That is intended for a demo. If you ever want to keep real data, remove the `crons` block from `vercel.json`.
