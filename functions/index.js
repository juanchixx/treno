// Avisos push de Treno. Se disparan cuando cambian reservas, planes, cambios de horario,
// pagos y vínculos, y cada 15 minutos para los recordatorios de clase.
// Cada aviso respeta las preferencias de users/{email}.notif que se eligen en la app.
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: "southamerica-east1", maxInstances: 5 });

const TZ_OFFSET = "-03:00"; // Argentina, sin horario de verano
const DEF = { on: true, turnos: true, pagos: true, vinculos: true, rec: 60 };
const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MON = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fShort = (s) => { const d = new Date(s + "T12:00:00Z"); return DOW[d.getUTCDay()] + " " + d.getUTCDate() + "/" + (d.getUTCMonth() + 1); };
const fMonth = (k) => { const [y, m] = String(k).split("-"); return MON[+m - 1] ? MON[+m - 1] + " " + y : ""; };
const rk = (id) => String(id).replace(/[.\/]/g, "_");
const active = (s) => s === "pending" || s === "confirmed";

const userCache = new Map();
async function user(id) {
  if (!id) return null;
  if (!userCache.has(id)) userCache.set(id, db.doc("users/" + id).get().then((s) => (s.exists ? s.data() : null)).catch(() => null));
  return userCache.get(id);
}
const first = async (id) => ((await user(id)) || {}).name?.split(" ")[0] || "Alguien";
const full = async (id) => ((await user(id)) || {}).name || "Tu profe";

// Manda un aviso a todos los dispositivos de una persona, si tiene ese tipo activado.
async function send(uid, kind, title, body, tag) {
  const u = await user(uid);
  if (!u) return;
  const p = { ...DEF, ...(u.notif || {}) };
  if (!p.on || (kind && p[kind] === false)) return;
  console.log("aviso", uid, title, body);
  const snap = await db.collection("tokens").where("uid", "==", uid).get();
  const tokens = snap.docs.map((d) => d.id);
  if (!tokens.length) return;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { title, body: body || "", tag: tag || "" },
    webpush: { headers: { Urgency: "high", TTL: "86400" } },
  });
  await Promise.all(res.responses.map((r, i) => {
    const code = r.error && r.error.code;
    if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") return db.doc("tokens/" + tokens[i]).delete();
  }));
}

const trainerOf = (d) => d.trainerId || "";
// Quién hizo el cambio: la app guarda _by en cada escritura. A esa persona no se le avisa.
const notBy = (d, uid) => d._by !== uid;

function watch(col, handler) {
  return onDocumentWritten(col + "/{id}", async (ev) => {
    const before = ev.data.before.exists ? ev.data.before.data() : null;
    const after = ev.data.after.exists ? ev.data.after.data() : null;
    if (!after) return;
    userCache.clear();
    await handler(before, after);
  });
}

exports.onBooking = watch("bookings", async (o, d) => {
  const t = trainerOf(d), s = d.studentId, was = o && o.status, st = d.status, when = fShort(d.date) + " " + d.time;
  if (!o && st === "pending" && !d.enrollmentId && notBy(d, t)) await send(t, "turnos", "Nueva reserva", (await first(s)) + " · " + when, "bk-new");
  if (!o && st === "confirmed" && d.assignedBy === "trainer" && notBy(d, s)) await send(s, "turnos", "Tu profe te asignó una clase", when + " con " + (await full(t)), "bk-asg");
  if (was === "pending" && st === "confirmed" && !d.enrollmentId && notBy(d, s)) await send(s, "turnos", "Clase confirmada", when + " con " + (await full(t)), "bk-ok");
  if (was === "pending" && st === "rejected" && !d.enrollmentId && notBy(d, s)) await send(s, "turnos", "Reserva rechazada", when, "bk-no");
  if (o && active(was) && st === "cancelled") {
    if (notBy(d, t)) await send(t, "turnos", "Clase cancelada", (await first(s)) + " canceló " + when, "bk-can");
    if (notBy(d, s)) await send(s, "turnos", "Se canceló tu clase", when + " con " + (await full(t)), "bk-can");
  }
});

exports.onEnrollment = watch("enrollments", async (o, d) => {
  const t = trainerOf(d), s = d.studentId, was = o && o.status, st = d.status, mo = fMonth(d.month);
  if (!o && st === "pending" && notBy(d, t)) await send(t, "turnos", "Nuevo plan para confirmar", (await first(s)) + " · " + (d.classes || "") + " clases en " + mo, "en-new");
  if (!o && st === "confirmed" && notBy(d, s)) await send(s, "turnos", "Tu profe te armó el plan", mo + " · " + (d.classes || "") + " clases", "en-asg");
  if (was === "pending" && st === "confirmed" && notBy(d, s)) await send(s, "turnos", "Plan confirmado", "Tu plan de " + mo + " con " + (await full(t)) + " está confirmado", "en-ok");
  if (was === "pending" && st === "rejected" && notBy(d, s)) await send(s, "turnos", "Plan rechazado", "Tu profe no pudo confirmar el plan de " + mo, "en-no");
});

exports.onChange = watch("changes", async (o, d) => {
  const t = trainerOf(d), s = d.studentId, was = o && o.status, st = d.status, to = fShort(d.newDate) + " " + d.newTime;
  if (!o && st === "pending" && notBy(d, t)) await send(t, "turnos", "Pedido de cambio de horario", (await first(s)) + " quiere pasar a " + to, "ch-new");
  if (was === "pending" && st === "approved" && notBy(d, s)) await send(s, "turnos", "Cambio de horario aprobado", "Tu clase pasa a " + to, "ch-ok");
  if (was === "pending" && st === "rejected" && notBy(d, s)) await send(s, "turnos", "Cambio de horario rechazado", "Tu clase queda en el horario original", "ch-no");
});

exports.onPayment = watch("payments", async (o, d) => {
  if (d.paid && !(o && o.paid) && notBy(d, d.studentId)) await send(d.studentId, "pagos", "Pago registrado", (await full(trainerOf(d))) + " registró tu pago de " + fMonth(d.month), "pay");
});

exports.onLink = watch("links", async (o, d) => {
  const t = d.trainerId, s = d.studentId, was = o && o.status, st = d.status;
  if (!o && st === "pending" && notBy(d, t)) await send(t, "vinculos", "Nueva solicitud", (await first(s)) + " quiere ser tu alumno", "ln-new");
  if (st === "active" && (was === "pending" || (!o && d.requestedBy === "trainer")) && notBy(d, s))
    await send(s, "vinculos", "Nuevo profe", (await full(t)) + (o ? " aceptó tu solicitud" : " te sumó como alumno"), "ln-ok");
});

// Recordatorios: cada 15 minutos busca clases confirmadas de hoy y mañana y avisa según
// la anticipación que eligió cada persona (30 min, 1 h, 2 h o el día anterior).
exports.reminders = onSchedule({ schedule: "every 15 minutes", timeZone: "America/Argentina/Cordoba" }, async () => {
  userCache.clear();
  const now = Date.now();
  const day = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
  const snap = await db.collection("bookings").where("date", ">=", day(now)).where("date", "<=", day(now + 26 * 3600e3)).get();
  const forTrainer = new Map();
  for (const doc of snap.docs) {
    const b = doc.data();
    if (b.status !== "confirmed" || !b.time) continue;
    const start = new Date(b.date + "T" + b.time + ":00" + TZ_OFFSET).getTime();
    if (start <= now) continue;
    const sent = b.reminded || {};
    // alumno
    const su = await user(b.studentId);
    const sp = { ...DEF, ...((su && su.notif) || {}) };
    if (su && sp.on && sp.rec && start - now <= sp.rec * 60000 && !sent[rk(b.studentId)]) {
      await send(b.studentId, null, "Clase " + inText(start - now), b.time + " con " + (await full(trainerOf(b))), "rem-" + doc.id);
      await doc.ref.update({ ["reminded." + rk(b.studentId)]: true }).catch(() => {});
    }
    // profe: un aviso por horario, con la cantidad de alumnos
    const k = trainerOf(b) + "|" + b.date + "|" + b.time;
    if (!forTrainer.has(k)) forTrainer.set(k, { t: trainerOf(b), start, time: b.time, refs: [], n: 0, done: false });
    const g = forTrainer.get(k);
    g.n++; g.refs.push(doc.ref);
    if (sent["_t"]) g.done = true;
  }
  for (const g of forTrainer.values()) {
    if (g.done || !g.t) continue;
    const tu = await user(g.t);
    const tp = { ...DEF, ...((tu && tu.notif) || {}) };
    if (!tu || !tp.on || !tp.rec || g.start - now > tp.rec * 60000) continue;
    await send(g.t, null, "Clase " + inText(g.start - now), g.time + " · " + g.n + " alumno" + (g.n > 1 ? "s" : ""), "rem-" + g.time);
    await Promise.all(g.refs.map((r) => r.update({ "reminded._t": true }).catch(() => {})));
  }
});
function inText(ms) {
  const m = Math.round(ms / 60000);
  return m >= 60 ? "en " + Math.round(m / 60) + " h" : "en " + m + " min";
}
