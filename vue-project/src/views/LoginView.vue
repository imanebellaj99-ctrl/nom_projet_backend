<template>
  <div class="page" @mousemove="onMove" :style="bgStyle">
    <div class="noise" aria-hidden="true"></div>

    <main class="wrap">
      <section class="card" :class="{ shake: shakeIt }">
        <header class="top">
          <div class="brand">
            <div class="mark" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
            <div>
              <h1>Connexion</h1>
              <p>Continue là où tu t’es arrêtée.</p>
            </div>
          </div>

          <button class="mode" type="button" @click="toggleMode" :title="modeTitle">
            <span aria-hidden="true">{{ isZen ? "🌙" : "✨" }}</span>
          </button>
        </header>

        <form class="form" @submit.prevent="doLogin">
          <div class="field">
            <label for="email">Email</label>
            <div class="control">
              <span class="ico" aria-hidden="true">✉️</span>
              <input
                id="email"
                v-model.trim="email"
                type="email"
                autocomplete="email"
                placeholder="exemple@domaine.com"
                :disabled="loading"
                @keydown.enter.prevent="doLogin"
              />
              <span class="pill" v-if="emailOk" aria-hidden="true">✓</span>
            </div>
          </div>

          <div class="field">
            <label for="password">Mot de passe</label>
            <div class="control">
              <span class="ico" aria-hidden="true">🔒</span>
              <input
                id="password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                :disabled="loading"
                @keydown.enter.prevent="doLogin"
              />
              <button
                class="iconBtn"
                type="button"
                @click="showPassword = !showPassword"
                :disabled="loading"
                :title="showPassword ? 'Masquer' : 'Afficher'"
              >
                <span aria-hidden="true">{{ showPassword ? "🙈" : "👁️" }}</span>
              </button>
            </div>
          </div>

          <div class="row">
            <label class="check">
              <input type="checkbox" v-model="remember" :disabled="loading" />
              <span>Rester connectée</span>
            </label>

            <button class="link" type="button" @click="forgot">
              Mot de passe oublié ?
            </button>
          </div>

          <transition name="fade">
            <div v-if="error" class="toast error">
              <span class="dot" aria-hidden="true"></span>
              <span>{{ error }}</span>
            </div>
          </transition>

          <button class="primary" type="submit" :disabled="loading || !canSubmit">
            <span v-if="!loading" class="btnText">
              <span class="spark" aria-hidden="true">✦</span>
              Se connecter
            </span>
            <span v-else class="btnText">
              <span class="spinner" aria-hidden="true"></span>
              Connexion…
            </span>
          </button>

          <div class="tiny">
            <span class="status" :class="{ ok: canSubmit }" aria-hidden="true"></span>
            <span>{{ canSubmit ? "Prêt" : "Complète les champs" }}</span>
          </div>
        </form>
      </section>

      <section class="poster" aria-hidden="true">
        <div class="blob b1"></div>
        <div class="blob b2"></div>
        <div class="blob b3"></div>

        <div class="title">
          <div class="kicker">PFE • Gestion des rapports</div>
          <div class="big">Simple.</div>
          <div class="big accent">Rapide.</div>
          <div class="big">Sûr.</div>
        </div>

        <div class="chips">
          <div class="chip">JWT</div>
          <div class="chip">PostgreSQL</div>
          <div class="chip">Vue</div>
          <div class="chip">Express</div>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import axios from "axios";
import { useRouter } from "vue-router";

const router = useRouter();

// ✅ Base API (ne l’affiche pas dans la UI)
const apiBase = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

const email = ref("");
const password = ref("");
const showPassword = ref(false);
const remember = ref(true);

const loading = ref(false);
const error = ref("");
const shakeIt = ref(false);

// petit mode “zen” (change l’ambiance)
const isZen = ref(false);
const modeTitle = computed(() => (isZen.value ? "Mode lumineux" : "Mode zen"));

function toggleMode() {
  isZen.value = !isZen.value;
}

const canSubmit = computed(() => email.value.length > 0 && password.value.length > 0);
const emailOk = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value));

// petit effet background qui suit la souris ✨
const mx = ref(0);
const my = ref(0);
function onMove(e) {
  mx.value = e.clientX;
  my.value = e.clientY;
}
const bgStyle = computed(() => {
  const x = Math.round((mx.value / window.innerWidth) * 100);
  const y = Math.round((my.value / window.innerHeight) * 100);
  return {
    "--mx": `${x}%`,
    "--my": `${y}%`,
    "--zen": isZen.value ? 1 : 0,
  };
});

function forgot() {
  router.push("/reset-password");
}

function pulseError(msg) {
  error.value = msg;
  shakeIt.value = true;
  setTimeout(() => (shakeIt.value = false), 450);
}

async function doLogin() {
  if (!canSubmit.value || loading.value) return;

  error.value = "";
  loading.value = true;

  try {
    const res = await axios.post(`${apiBase}/auth/login`, {
      email: email.value,
      password: password.value,
    });
    const token = res.data.token;
    const role = res.data?.user?.role || "";

    const store = remember.value ? localStorage : sessionStorage;
    const other = remember.value ? sessionStorage : localStorage;

    store.setItem("token", token);
    store.setItem("role", role);
    other.removeItem("token");
    other.removeItem("role");

    if (role === "ADMIN") router.push("/admin");
    else if (role === "ETUDIANT") router.push("/etudiant");
    else if (role === "ENCADRANT") router.push("/encadrant");
    else router.push("/");

} catch (e) {
    pulseError(
      e?.response?.data?.error ||
        "Connexion impossible. Vérifie tes informations et que le serveur tourne."
    );
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 22px;
  color: #0f172a;
  background:
    radial-gradient(700px 420px at var(--mx, 30%) var(--my, 20%), rgba(37,99,235, 0.32), transparent 60%),
    radial-gradient(620px 420px at 78% 18%, rgba(56,189,248, 0.22), transparent 55%),
    radial-gradient(800px 560px at 20% 88%, rgba(29,78,216, 0.16), transparent 60%),
    linear-gradient(180deg, #f7fbff, #ffffff);
  position: relative;
  overflow: hidden;
}

.page::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(900px 700px at 50% 40%, rgba(255,255,255, calc(0.04 + 0.04*var(--zen,0))), transparent 55%);
  pointer-events: none;
}

.noise {
  position: absolute;
  inset: 0;
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.25'/%3E%3C/svg%3E");
  opacity: 0.08;
  pointer-events: none;
  mix-blend-mode: multiply;
}

.wrap {
  width: min(980px, 100%);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  align-items: stretch;
  position: relative;
  z-index: 2;
}

@media (max-width: 860px) {
  .wrap { grid-template-columns: 1fr; }
  .poster { display: none; }
}

.card {
  border-radius: 18px;
  padding: 20px;
  background: rgba(255,255,255, 0.06);
  border: 1px solid rgba(255,255,255, 0.10);
  box-shadow: 0 22px 70px rgba(0,0,0,0.38);
  backdrop-filter: blur(12px);
  transform: translateZ(0);
}

.card.shake { animation: shake 0.45s ease; }
@keyframes shake {
  0%,100% { transform: translateX(0); }
  20% { transform: translateX(-8px); }
  40% { transform: translateX(8px); }
  60% { transform: translateX(-6px); }
  80% { transform: translateX(6px); }
}

.top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.brand {
  display: flex;
  gap: 12px;
  align-items: center;
}
.brand h1 {
  margin: 0;
  font-size: 24px;
  letter-spacing: 0.2px;
}
.brand p {
  margin: 4px 0 0;
  color: rgba(15,23,42, 0.70);
  font-size: 13px;
}

.mark {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(37,99,235,0.95), rgba(56,189,248,0.85));
  box-shadow: 0 18px 40px rgba(0,0,0,0.25);
  display: grid;
  place-items: center;
  position: relative;
  overflow: hidden;
}
.mark span {
  position: absolute;
  width: 60px;
  height: 60px;
  border-radius: 999px;
  background: rgba(255,255,255,0.35);
  filter: blur(10px);
  opacity: 0.6;
}
.mark span:nth-child(1) { top: -30px; left: -22px; }
.mark span:nth-child(2) { top: 10px; right: -26px; opacity: 0.45; }
.mark span:nth-child(3) { bottom: -28px; left: 8px; opacity: 0.35; }

.mode {
  border: 1px solid rgba(255,255,255,0.12);
  background: rgba(255,255,255,0.06);
  color: #0f172a;
  border-radius: 12px;
  padding: 10px 12px;
  cursor: pointer;
}
.mode:hover { background: rgba(255,255,255,0.08); }

.form { display: grid; gap: 14px; }

.field label {
  font-size: 13px;
  color: rgba(15,23,42, 0.85);
}

.control {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 14px;
  padding: 12px 12px;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.12);
  transition: transform .12s ease, border-color .12s ease;
}

.control:focus-within {
  border-color: rgba(56,189,248,0.35);
  transform: translateY(-1px);
}

.ico { opacity: 0.9; }

.control input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  color: #0f172a;
  font-size: 14px;
}
.control input::placeholder { color: rgba(15,23,42, 0.40); }

.pill {
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 999px;
  color: rgba(34,197,94, 0.95);
  background: rgba(34,197,94, 0.12);
  border: 1px solid rgba(34,197,94, 0.20);
}

.iconBtn {
  border: 1px solid rgba(255,255,255,0.12);
  background: rgba(255,255,255,0.06);
  color: #0f172a;
  border-radius: 12px;
  padding: 6px 10px;
  cursor: pointer;
}
.iconBtn:hover { background: rgba(255,255,255,0.09); }
.iconBtn:disabled { opacity: 0.6; cursor: not-allowed; }

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 2px;
}

.check {
  display: flex;
  gap: 10px;
  align-items: center;
  color: rgba(15,23,42, 0.75);
  font-size: 13px;
}

.link {
  border: none;
  background: transparent;
  color: rgba(56,189,248, 0.92);
  cursor: pointer;
  font-size: 13px;
  padding: 0;
}
.link:hover { text-decoration: underline; }

.toast {
  display: flex;
  gap: 10px;
  align-items: center;
  border-radius: 14px;
  padding: 10px 12px;
  border: 1px solid rgba(255,255,255,0.12);
  background: rgba(255,255,255,0.05);
  font-size: 13px;
}
.toast .dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
}
.toast.error {
  border-color: rgba(239,68,68,0.22);
  background: rgba(239,68,68,0.08);
}
.toast.error .dot { background: rgba(239,68,68,0.95); }

.fade-enter-active, .fade-leave-active { transition: opacity .18s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.primary {
  margin-top: 4px;
  border: none;
  border-radius: 14px;
  padding: 12px;
  cursor: pointer;
  color: #ffffff;
  font-weight: 750;
  background: linear-gradient(90deg, rgba(56,189,248,0.95), rgba(37,99,235,0.95));
  box-shadow: 0 18px 50px rgba(0,0,0,0.28);
  transition: transform .12s ease, filter .12s ease;
}
.primary:hover { transform: translateY(-1px); filter: brightness(1.05); }
.primary:disabled { opacity: 0.55; cursor: not-allowed; transform: none; }

.btnText {
  display: inline-flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
}

.spark {
  display: inline-block;
  transform: translateY(-1px);
  text-shadow: 0 10px 30px rgba(255,255,255,0.25);
}

.spinner {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 2px solid rgba(7,10,19,0.22);
  border-top-color: rgba(7,10,19,0.90);
  animation: spin 0.9s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

.tiny {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  margin-top: 10px;
  color: rgba(15,23,42, 0.62);
  font-size: 12px;
}
.status {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: rgba(239,68,68,0.85);
  box-shadow: 0 0 0 6px rgba(239,68,68,0.10);
}
.status.ok {
  background: rgba(34,197,94,0.92);
  box-shadow: 0 0 0 6px rgba(34,197,94,0.12);
}

/* Poster side */
.poster {
  border-radius: 18px;
  padding: 22px;
  border: 1px solid rgba(255,255,255,0.09);
  background: rgba(255,255,255,0.03);
  backdrop-filter: blur(12px);
  position: relative;
  overflow: hidden;
}

.blob {
  position: absolute;
  width: 520px;
  height: 520px;
  border-radius: 999px;
  filter: blur(44px);
  opacity: 0.30;
}
.b1 { background: #38bdf8; top: -250px; left: -260px; }
.b2 { background: #2563eb; top: 30px; right: -280px; opacity: 0.24; }
.b3 { background: #1d4ed8; bottom: -280px; left: 50px; opacity: 0.18; }

.title {
  position: relative;
  z-index: 2;
  margin-top: 10px;
}
.kicker {
  font-size: 12px;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: rgba(15,23,42,0.65);
  margin-bottom: 12px;
}
.big {
  font-size: 44px;
  font-weight: 900;
  line-height: 0.95;
  letter-spacing: -0.02em;
}
.big.accent {
  background: linear-gradient(90deg, rgba(56,189,248,0.95), rgba(37,99,235,0.95));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.chips {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}
.chip {
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.10);
  background: rgba(255,255,255,0.05);
}
</style>
