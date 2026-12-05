// Conexión con Firebase: login (Authentication) y datos en vivo (Firestore).
// app.js no usa Firebase directo: habla con window.FB, que expone una interfaz chica.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, updatePassword, GoogleAuthProvider, signInWithPopup } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getMessaging, getToken, deleteToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import { firebaseConfig, vapidKey } from "./firebase-config.js";

let FB;
try {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  auth.languageCode = "es";
  let fs;
  const emu = new URLSearchParams(location.search).has("emu");
  try {
    if (emu) throw 0;
    fs = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    fs = initializeFirestore(app, { ignoreUndefinedProperties: true });
  }

  // Para probar en la compu con los emuladores de Firebase: abrir con ?emu
  if (["localhost", "127.0.0.1"].includes(location.hostname) && emu) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(fs, "127.0.0.1", 8080);
  }

  // La ficha médica vive en su propia colección (medical/{email}) para que las reglas
  // la puedan proteger aparte del perfil. La app la sigue viendo como user.medical.
  const splitUser = (data) => {
    const { medical, passHash, ...rest } = data || {};
    return [rest, medical];
  };

  const db = {
    collection: (c) => ({
      doc: (id) => ({
        async get() {
          const s = await getDoc(doc(fs, c, id));
          return { id, exists: s.exists(), data: () => s.data() };
        },
        async set(d) {
          if (c === "users") {
            const [u, m] = splitUser(d);
            await setDoc(doc(fs, "users", id), u);
            if (m) await setDoc(doc(fs, "medical", id), m);
          } else await setDoc(doc(fs, c, id), d);
        },
        async update(d) {
          if (c === "users") {
            const [u, m] = splitUser(d);
            if (Object.keys(u).length) await updateDoc(doc(fs, "users", id), u);
            if (m) await setDoc(doc(fs, "medical", id), m);
          } else await updateDoc(doc(fs, c, id), d);
        },
        async delete() {
          await deleteDoc(doc(fs, c, id));
        },
      }),
    }),
  };

  // Suscripciones según quién entra. Cada colección junta varias "partes" (consultas)
  // y se entrega a la app como una sola lista.
  function watch(me, role, emit, onErr) {
    const T = role === "trainer";
    const subs = new Map();
    const parts = {};
    const isOptional = (key) => /^(u:x|lg:|med:)/.test(key);
    const union = (col) => {
      const m = new Map();
      for (const docs of (parts[col] || new Map()).values()) for (const d of docs) m.set(d.id, d);
      return [...m.values()];
    };
    const flush = (col, fromCache) => {
      if (col === "medical") col = "users";
      let docs = union(col);
      if (col === "users") {
        const med = new Map(union("medical").map((d) => [d.id, d]));
        docs = docs.map((u) => {
          const m = med.get(u.id);
          if (!m) return u;
          const { id, ...rest } = m;
          return { ...u, medical: rest };
        });
      }
      emit(col, docs, fromCache);
      if (col === "links") syncLinks();
    };
    const add = (key, col, ref, isDoc) => {
      if (subs.has(key)) return;
      subs.set(
        key,
        onSnapshot(
          ref,
          // Con caché local, el primer snapshot viene de la caché y, si el servidor no trae cambios,
          // Firestore no avisa que ya sincronizó salvo que pidamos los cambios de metadata.
          { includeMetadataChanges: true },
          (s) => {
            const docs = isDoc ? (s.exists() ? [{ id: s.id, ...s.data() }] : []) : s.docs.map((d) => ({ id: d.id, ...d.data() }));
            (parts[col] = parts[col] || new Map()).set(key, docs);
            flush(col, s.metadata.fromCache);
          },
          (e) => {
            if (isOptional(key)) console.warn(key, e.code);
            else onErr(col, e);
          }
        )
      );
    };
    const drop = (key) => {
      const u = subs.get(key);
      if (!u) return;
      u();
      subs.delete(key);
      for (const [col, m] of Object.entries(parts)) if (m.delete(key)) flush(col, false);
    };
    const q = (c, f) => query(collection(fs, c), where(f, "==", me));

    function syncLinks() {
      const links = union("links");
      const want = new Set();
      for (const l of links) {
        const other = T ? l.studentId : l.trainerId;
        want.add("u:x" + other);
        if (T && (l.status === "active" || l.status === "inactive")) {
          want.add("lg:" + other);
          want.add("med:" + other);
        }
      }
      for (const key of [...subs.keys()]) if (/^(u:x|lg:|med:)/.test(key) && !want.has(key)) drop(key);
      for (const key of want) {
        const id = key.replace(/^(u:x|lg:|med:)/, "");
        if (key.startsWith("u:x")) add(key, "users", doc(fs, "users", id), true);
        else if (key.startsWith("lg:")) add(key, "logs", query(collection(fs, "logs"), where("studentId", "==", id)));
        else add(key, "medical", doc(fs, "medical", id), true);
      }
    }

    add("u:tr", "users", query(collection(fs, "users"), where("role", "==", "trainer")));
    add("u:me", "users", doc(fs, "users", me), true);
    add("l", "links", q("links", T ? "trainerId" : "studentId"));
    for (const c of ["slots", "settings", "plans", "bookings"]) add(c, c, collection(fs, c));
    for (const c of ["payments", "enrollments", "changes", "logs"]) add(c, c, q(c, T ? "trainerId" : "studentId"));
    if (!T) add("medme", "medical", doc(fs, "medical", me), true);

    return () => {
      for (const u of subs.values()) u();
      subs.clear();
    };
  }

  FB = {
    db,
    watch,
    onAuth: (cb) => onAuthStateChanged(auth, cb),
    email: () => (auth.currentUser && auth.currentUser.email ? auth.currentUser.email.toLowerCase() : null),
    signIn: (em, pw) => signInWithEmailAndPassword(auth, em, pw),
    signUp: (em, pw) => createUserWithEmailAndPassword(auth, em, pw),
    signOut: () => signOut(auth),
    resetPassword: (em) => sendPasswordResetEmail(auth, em),
    setPassword: (pw) => updatePassword(auth.currentUser, pw),
    // Avisos push (llegan aunque Treno esté cerrada). Guarda el token del dispositivo en tokens/{token}.
    async pushEnable(email) {
      if (!vapidKey || !(await isSupported().catch(() => false)) || !("serviceWorker" in navigator)) return null;
      const reg = await navigator.serviceWorker.register("sw.js");
      const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
      if (token) await setDoc(doc(fs, "tokens", token), { uid: email, ua: navigator.userAgent.slice(0, 120), updatedAt: new Date().toISOString() });
      return token;
    },
    async pushDisable() {
      try {
        const m = getMessaging(app), reg = await navigator.serviceWorker.getRegistration();
        const t = await getToken(m, { vapidKey, serviceWorkerRegistration: reg }).catch(() => null);
        if (t) { await deleteDoc(doc(fs, "tokens", t)).catch(() => {}); await deleteToken(m); }
      } catch (e) {}
    },
    hasPassword: () => !!(auth.currentUser && auth.currentUser.providerData.some((p) => p.providerId === "password")),
    google: () => {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      return signInWithPopup(auth, p);
    },
  };
} catch (e) {
  console.error(e);
  FB = { error: e };
}
window.FB = FB;
window.dispatchEvent(new Event("fb-ready"));
