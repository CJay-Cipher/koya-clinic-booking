// Nightly demo refresh, run by Vercel Cron (see "crons" in vercel.json).
// It wipes bookings and re-creates a fresh set of upcoming open slots, so the public demo
// never fills up or ends up with strangers' test data. NOT part of the assessment API.
//
// Needs one environment variable in Vercel: CRON_SECRET (any long random string).
// Vercel automatically sends it as "Authorization: Bearer <CRON_SECRET>" on cron calls.
const crypto = require("crypto");
const { ensureSchema, getPool } = require("./_lib/db");
const { sendError, sendJson } = require("./_lib/http");

const PROVIDERS = ["Dr Ade", "Dr Bello", "Dr Chukwu"];
const LOCAL_HOURS = [9, 10, 11, 14, 15]; // clinic hours in Lagos time (WAT, UTC+1, no daylight saving)
const DAYS_AHEAD = 5;
const SLOT_MINUTES = 30;

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function buildSlots() {
  const wat = new Date(Date.now() + 60 * 60 * 1000); // "now" as seen in Lagos
  const y = wat.getUTCFullYear();
  const m = wat.getUTCMonth();
  const d = wat.getUTCDate();
  const slots = [];
  let n = 0;
  for (let day = 1; day <= DAYS_AHEAD; day++) {
    for (const hour of LOCAL_HOURS) {
      n++;
      const start = new Date(Date.UTC(y, m, d + day, hour - 1, 0, 0)); // hour - 1 converts WAT to UTC
      const end = new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
      slots.push({ id: `s${n}`, provider: PROVIDERS[n % PROVIDERS.length], start: start.toISOString(), end: end.toISOString() });
    }
  }
  return slots;
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "POST") return sendError(res, 405, "method not allowed");

  const secret = process.env.CRON_SECRET;
  if (!secret) return sendError(res, 500, "server is missing its CRON_SECRET configuration");
  const header = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  if (!safeEqual(header, `Bearer ${secret}`)) return sendError(res, 401, "unauthorized");

  await ensureSchema();
  const slots = buildSlots();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM booking_attempts");
    await client.query("DELETE FROM idempotency_keys");
    await client.query("DELETE FROM bookings");
    await client.query("DELETE FROM slots");
    for (const s of slots) {
      await client.query("INSERT INTO slots (id, provider, start_time, end_time) VALUES ($1, $2, $3, $4)", [s.id, s.provider, s.start, s.end]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  sendJson(res, 200, { ok: true, slots: slots.length });
};
