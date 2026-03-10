<template>
  <div class="page" @mousemove="onMove" :style="bgStyle">
    <div class="noise" aria-hidden="true"></div>

    <main class="wrap">
      <section class="card">
        <header class="top">
          <div>
            <h1>🔐 Réinitialiser le mot de passe</h1>
            <p class="muted">
              Saisis ton email pour recevoir un lien. Ensuite, choisis un nouveau mot de passe.
            </p>
          </div>
          <button class="btn ghost" @click="goLogin">← Connexion</button>
        </header>

        <transition name="fade">
          <div v-if="notice" class="toast ok">{{ notice }}</div>
        </transition>
        <transition name="fade">
          <div v-if="error" class="toast err">{{ error }}</div>
        </transition>

        <div class="grid">
          <!-- Step 1 -->
          <div class="box">
            <div class="stepHead">
              <h3>1) Demander un lien</h3>
              <span class="chip">Sécurisé</span>
            </div>

            <label class="lbl">Email</label>
            <input class="input" v-model.trim="email" type="email" placeholder="exemple@domaine.com" />

            <button class="btn" :disabled="loading1 || !emailOk" @click="requestLink">
              <span v-if="!loading1">Envoyer le lien</span>
              <span v-else>⏳ Envoi…</span>
            </button>

            <div v-if="debugLink" class="devBox">
              <div class="devRow">
                <strong class="mono">Lien (DEV)</strong>
                <button class="btn ghost small" @click="copyText(debugLink)">📋 Copier</button>
              </div>
              <div class="mono smallText">{{ debugLink }}</div>
              <button class="btn small" style="margin-top:10px;" @click="useLink(debugLink)">
                ✅ Utiliser ce lien
              </button>
            </div>

            <div class="hint">
              Pour des raisons de sécurité, on ne révèle jamais si l'email existe.
            </div>
          </div>

          <!-- Step 2 -->
          <div class="box">
            <div class="stepHead">
              <h3>2) Choisir un nouveau mot de passe</h3>
              <span class="chip">8+ caractères</span>
            </div>

            <label class="lbl">Token</label>
            <div class="row">
              <input class="input" v-model.trim="token" placeholder="Coller le token ici" />
              <button class="btn ghost small" @click="pasteToken" :disabled="loading2">📥 Coller</button>
            </div>

            <label class="lbl">Nouveau mot de passe</label>
            <div class="row">
              <input
                class="input"
                :type="showPw ? 'text' : 'password'"
                v-model="password"
                placeholder="••••••••"
              />
              <button class="btn ghost small" @click="showPw=!showPw" :disabled="loading2">
                {{ showPw ? '🙈' : '👁️' }}
              </button>
            </div>

            <div class="meter" aria-hidden="true">
              <div class="mBar" :style="{ width: strength + '%' }"></div>
            </div>
            <div class="smallText muted">Force: {{ strengthLabel }}</div>

            <label class="lbl">Confirmer</label>
            <input
              class="input"
              :type="showPw ? 'text' : 'password'"
              v-model="confirm"
              placeholder="••••••••"
            />

            <div class="actions">
              <button class="btn" :disabled="loading2 || !canReset" @click="reset">
                <span v-if="!loading2">Réinitialiser</span>
                <span v-else>⏳ Mise à jour…</span>
              </button>
              <button class="btn ghost" @click="generate" :disabled="loading2">✨ Générer</button>
            </div>

            <div class="hint">
              Après mise à jour, tu pourras te connecter immédiatement.
            </div>
          </div>
        </div>
      </section>

      <section class="poster" aria-hidden="true">
        <div class="blob b1"></div>
        <div class="blob b2"></div>
        <div class="blob b3"></div>

        <div class="title">
          <div class="kicker">Sécurité • Accès • Compte</div>
          <div class="big">Protége</div>
          <div class="big accent">ton</div>
          <div class="big">travail.</div>
        </div>

        <div class="chips">
          <div class="chip2">JWT</div>
          <div class="chip2">TTL</div>
          <div class="chip2">bcrypt</div>
          <div class="chip2">PostgreSQL</div>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

const router = useRouter();
const route = useRoute();

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

const email = ref("");
const token = ref("");
const password = ref("");
const confirm = ref("");

const showPw = ref(false);
const loading1 = ref(false);
const loading2 = ref(false);
const notice = ref("");
const error = ref("");
const debugLink = ref("");

const emailOk = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value));

function goLogin() {
  router.push("/login");
}

function showNotice(t) {
  notice.value = t;
  error.value = "";
}

function showError(t) {
  error.value = t;
  notice.value = "";
}

function scorePassword(pw) {
  let s = 0;
  if (!pw) return 0;
  if (pw.length >= 8) s += 35;
  if (pw.length >= 12) s += 15;
  if (/[A-Z]/.test(pw)) s += 15;
  if (/[0-9]/.test(pw)) s += 15;
  if (/[^A-Za-z0-9]/.test(pw)) s += 20;
  return Math.min(100, s);
}

const strength = computed(() => scorePassword(password.value));
const strengthLabel = computed(() => {
  const v = strength.value;
  if (v < 35) return "faible";
  if (v < 65) return "moyen";
  if (v < 85) return "bon";
  return "fort";
});

const canReset = computed(() => {
  if (!token.value || token.value.length < 10) return false;
  if (!password.value || password.value.length < 8) return false;
  if (password.value !== confirm.value) return false;
  return true;
});

async function requestLink() {
  loading1.value = true;
  try {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.value }),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {}

    if (!res.ok) throw new Error(data?.error || text || "Erreur");

    debugLink.value = data?.debugResetLink || "";
    showNotice(data?.message || "Demande envoyée.");
  } catch (e) {
    showError(e.message || "Erreur");
  } finally {
    loading1.value = false;
  }
}

function extractTokenFromLink(link) {
  try {
    const u = new URL(link);
    return u.searchParams.get("token") || "";
  } catch {
    return "";
  }
}

function useLink(link) {
  const t = extractTokenFromLink(link);
  if (!t) return showError("Lien invalide");
  token.value = t;
  showNotice("Token chargé. Tu peux choisir un nouveau mot de passe.");
}

async function reset() {
  loading2.value = true;
  try {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token.value, password: password.value }),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {}

    if (!res.ok) throw new Error(data?.error || text || "Erreur");

    showNotice(data?.message || "Mot de passe mis à jour. Tu peux te connecter.");
    setTimeout(() => goLogin(), 700);
  } catch (e) {
    showError(e.message || "Erreur");
  } finally {
    loading2.value = false;
  }
}

function generate() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let out = "";
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
  password.value = out;
  confirm.value = out;
  showNotice("Mot de passe généré.");
}

async function copyText(text) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showNotice("Copié.");
  } catch {
    showError("Copie impossible");
  }
}

async function pasteToken() {
  try {
    const t = await navigator.clipboard.readText();
    if (t) token.value = t.trim();
  } catch {
    // ignore
  }
}

// petit effet background qui suit la souris
const mx = ref(0);
const my = ref(0);
function onMove(e) {
  mx.value = e.clientX;
  my.value = e.clientY;
}
const bgStyle = computed(() => {
  const x = Math.round((mx.value / window.innerWidth) * 100);
  const y = Math.round((my.value / window.innerHeight) * 100);
  return { "--mx": `${x}%`, "--my": `${y}%` };
});

onMounted(() => {
  const qp = route.query.token;
  if (typeof qp === "string" && qp) token.value = qp;
});
</script>

<style scoped>
.page{
  min-height:100vh;
  padding:18px;
  background:
    radial-gradient(900px 520px at var(--mx,20%) var(--my,20%), rgba(37,99,235,.28), transparent 55%),
    radial-gradient(800px 520px at 80% 15%, rgba(56,189,248,.18), transparent 55%),
    linear-gradient(180deg,#f7fbff,#ffffff);
  color:#0f172a;
  position:relative;
  overflow:hidden;
}
.noise{ position:absolute; inset:0; opacity:.06; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='.35'/%3E%3C/svg%3E"); pointer-events:none; }

.wrap{ width:min(1100px, 95vw); margin:0 auto; position:relative; z-index:1; display:grid; grid-template-columns: 1.15fr .85fr; gap:18px; align-items:stretch; }
@media (max-width: 980px){ .wrap{ grid-template-columns: 1fr; } .poster{ display:none; } }

.card{ background:rgba(20,24,32,.92); border:1px solid rgba(15,23,42,.14); border-radius:18px; padding:16px; box-shadow:0 18px 50px rgba(0,0,0,.4); }
.top{ display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
.muted{ opacity:.75; font-size:13px; margin-top:6px; }

.grid{ display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:14px; }
@media (max-width: 860px){ .grid{ grid-template-columns:1fr; } }

.box{ background:rgba(255,255,255,.03); border:1px solid rgba(15,23,42,.12); border-radius:16px; padding:14px; }
.stepHead{ display:flex; align-items:center; justify-content:space-between; gap:10px; }
.chip{ font-size:12px; opacity:.9; padding:4px 10px; border-radius:999px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.92); }

.lbl{ display:block; font-size:12px; opacity:.8; margin-top:10px; margin-bottom:6px; }
.input{ width:100%; background:rgba(255,255,255,.92); color:#fff; border:1px solid rgba(15,23,42,.14); padding:10px 12px; border-radius:12px; outline:none; }
.input:focus{ border-color: rgba(37,99,235,.55); box-shadow:0 0 0 3px rgba(37,99,235,.18); }

.row{ display:grid; grid-template-columns: 1fr auto; gap:8px; align-items:center; }

.btn{ margin-top:10px; border:1px solid rgba(255,255,255,.16); background:rgba(255,255,255,.10); color:#fff; padding:10px 12px; border-radius:12px; cursor:pointer; transition: transform .08s ease, background .15s ease; }
.btn:hover{ background:rgba(255,255,255,.14); }
.btn:active{ transform: translateY(1px); }
.btn.ghost{ background:transparent; margin-top:0; }
.btn.small{ padding:8px 10px; margin-top:0; }

.toast{ margin-top:10px; padding:10px 12px; border-radius:12px; border:1px solid rgba(15,23,42,.14); }
.toast.ok{ background:rgba(34,197,94,.12); }
.toast.err{ background:rgba(239,68,68,.12); }

.hint{ opacity:.72; font-size:12px; margin-top:10px; }

.meter{ height:8px; margin-top:8px; border-radius:999px; background:rgba(37,99,235,.06); overflow:hidden; border:1px solid rgba(15,23,42,.12); }
.mBar{ height:100%; background:linear-gradient(90deg, rgba(239,68,68,.85), rgba(37,99,235,.85), rgba(34,197,94,.85)); }

.actions{ display:flex; gap:10px; align-items:center; margin-top:10px; }

.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
.smallText{ font-size:12px; word-break:break-all; }

.devBox{ margin-top:10px; padding:10px; border-radius:14px; border:1px dashed rgba(255,255,255,.20); background:rgba(255,255,255,.92); }
.devRow{ display:flex; align-items:center; justify-content:space-between; gap:10px; }

/* Poster */
.poster{ position:relative; border-radius:18px; border:1px solid rgba(15,23,42,.12); background:rgba(255,255,255,.03); overflow:hidden; padding:18px; min-height: 520px; }
.blob{ position:absolute; border-radius:999px; filter: blur(28px); opacity:.55; }
.b1{ width:240px; height:240px; left:-60px; top:-40px; background:rgba(37,99,235,.6); }
.b2{ width:220px; height:220px; right:-70px; top:40px; background:rgba(56,189,248,.55); }
.b3{ width:260px; height:260px; left:30%; bottom:-90px; background:rgba(29,78,216,.45); }

.title{ position:relative; z-index:1; margin-top:90px; }
.kicker{ opacity:.8; font-size:12px; letter-spacing:.14em; text-transform:uppercase; }
.big{ font-size:44px; line-height:1.02; font-weight:800; }
.big.accent{ background:linear-gradient(90deg, rgba(37,99,235,1), rgba(56,189,248,1)); -webkit-background-clip:text; background-clip:text; color:transparent; }

.chips{ position:absolute; left:18px; right:18px; bottom:18px; display:flex; flex-wrap:wrap; gap:10px; z-index:1; }
.chip2{ font-size:12px; padding:8px 10px; border-radius:999px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.92); }

.fade-enter-active, .fade-leave-active{ transition: opacity .18s ease; }
.fade-enter-from, .fade-leave-to{ opacity:0; }
</style>
