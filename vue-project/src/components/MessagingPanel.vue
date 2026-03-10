<template>
  <div class="mpGrid">
    <aside class="mpAside">
      <div class="mpAsideTop">
        <div class="mpTitle">💬 Messagerie</div>
        <input class="mpSearch" v-model="search" placeholder="Rechercher…" />
      </div>

      <div v-if="quickStart && quickStartOptions.length" class="mpQuick">
        <div class="mpQuickLabel">Nouvelle conversation</div>
        <select class="mpSelect" v-model="quickSelected">
          <option value="">— Choisir —</option>
          <option v-for="o in quickStartOptions" :key="o.id" :value="String(o.id)">
            {{ o.label }}
          </option>
        </select>
        <button class="mpBtn" :disabled="!quickSelected" @click="startConversation">Démarrer</button>
      </div>

      <div class="mpList">
        <button
          v-for="c in filteredConversations"
          :key="c.id"
          class="mpConv"
          :class="{ active: String(activeId) === String(c.id) }"
          @click="openConversation(c)"
        >
          <div class="mpConvName">
            {{ formatName(c) }}
            <span v-if="c.unread" class="mpBadge">{{ c.unread }}</span>
          </div>
          <div class="mpConvMeta">{{ c.email }}</div>
        </button>

        <div v-if="filteredConversations.length===0" class="mpEmpty">
          Aucune conversation.
          <div class="mpHint">Astuce: démarre une conversation via “Nouvelle conversation”.</div>
        </div>
      </div>
    </aside>

    <section class="mpChat">
      <div class="mpChatTop">
        <div>
          <div class="mpChatWith">{{ activeHeader || "Sélectionne une conversation" }}</div>
          <div v-if="activeSub" class="mpChatSub">{{ activeSub }}</div>
        </div>
        <div class="mpChatActions">
          <button class="mpBtn ghost" :disabled="!activeId" @click="refresh">↻</button>
          <button class="mpBtn ghost" :disabled="!activeId" @click="markRead">✓ lu</button>
        </div>
      </div>

      <div class="mpMessages" ref="boxRef">
        <div v-if="loading && messages.length===0" class="mpLoading">Chargement…</div>
        <div v-for="m in messages" :key="m.id" class="mpBubble" :class="bubbleClass(m)">
          <div class="mpText">{{ m.texte_message }}</div>
          <div class="mpTime">{{ fmt(m.date_message) }}</div>
        </div>
      </div>

      <form class="mpInput" @submit.prevent="send">
        <input class="mpInputBox" v-model="draft" :disabled="!activeId || sending" placeholder="Écrire un message…" />
        <button class="mpBtn" type="submit" :disabled="!activeId || sending || !draft.trim()">
          {{ sending ? "⏳" : "Envoyer" }}
        </button>
      </form>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";

const props = defineProps({
  apiBase: { type: String, required: true },
  token: { type: String, default: "" },
  role: { type: String, required: true }, // ETUDIANT | ENCADRANT
  // optional quick start list: [{id, label, email}]
  quickStart: { type: Boolean, default: false },
  quickStartOptions: { type: Array, default: () => [] },
});

const emit = defineEmits(["auth-expired"]);

const conversations = ref([]);
const messages = ref([]);
const activeId = ref("");
const activeHeader = ref("");
const activeSub = ref("");
const search = ref("");
const draft = ref("");
const loading = ref(false);
const sending = ref(false);
const boxRef = ref(null);

const quickSelected = ref("");

const basePath = computed(() => (props.role === "ETUDIANT" ? "/etudiant" : "/encadrant"));
const otherParam = computed(() => (props.role === "ETUDIANT" ? "encadrantId" : "etudiantId"));

function authHeaders() {
  return props.token ? { Authorization: `Bearer ${props.token}` } : {};
}

async function apiGet(path) {
  const res = await fetch(`${props.apiBase}${path}`, { headers: authHeaders() });
  if (res.status === 401 || res.status === 403) {
    emit("auth-expired");
    throw new Error("Session expirée");
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) throw new Error(data?.error || text || "Erreur API");
  return data;
}

async function apiPost(path, body) {
  const res = await fetch(`${props.apiBase}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body || {}),
  });
  if (res.status === 401 || res.status === 403) {
    emit("auth-expired");
    throw new Error("Session expirée");
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) throw new Error(data?.error || text || "Erreur API");
  return data;
}

function formatName(c) {
  const n = `${c.prenom || ""} ${c.nom || ""}`.trim();
  return n || c.email || `ID ${c.id}`;
}

const filteredConversations = computed(() => {
  const s = search.value.trim().toLowerCase();
  const list = conversations.value || [];
  if (!s) return list;
  return list.filter((c) => {
    const hay = `${formatName(c)} ${c.email || ""}`.toLowerCase();
    return hay.includes(s);
  });
});

function fmt(d) {
  if (!d) return "";
  try {
    const dt = new Date(d);
    return dt.toLocaleString();
  } catch {
    return String(d);
  }
}

function bubbleClass(m) {
  // sens is 'ETUDIANT' or 'ENCADRANT'
  const mine = m.sens === props.role;
  return mine ? "mine" : "theirs";
}

async function loadConversations() {
  const data = await apiGet(`${basePath.value}/messages/conversations`);
  conversations.value = data.items || [];
}

async function loadMessages() {
  if (!activeId.value) return;
  loading.value = true;
  try {
    const data = await apiGet(`${basePath.value}/messages/with/${activeId.value}?limit=400&offset=0`);
    messages.value = data.items || [];
    await nextTick();
    const el = boxRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  } finally {
    loading.value = false;
  }
}

async function openConversation(c) {
  activeId.value = c.id;
  activeHeader.value = formatName(c);
  activeSub.value = c.email || "";
  await loadMessages();
  // mark read after opening
  try { await markRead(); } catch {}
}

async function send() {
  if (!activeId.value) return;
  const text = draft.value.trim();
  if (!text) return;
  sending.value = true;
  try {
    await apiPost(`${basePath.value}/messages/with/${activeId.value}`, { text });
    draft.value = "";
    await loadMessages();
    await loadConversations();
  } finally {
    sending.value = false;
  }
}

async function markRead() {
  if (!activeId.value) return;
  await apiPost(`${basePath.value}/messages/with/${activeId.value}/read-all`, {});
  await loadConversations();
}

async function refresh() {
  await loadMessages();
  await loadConversations();
}

function startConversation() {
  const id = quickSelected.value;
  if (!id) return;
  const found = props.quickStartOptions.find((o) => String(o.id) === String(id));
  if (found) {
    openConversation({ id: found.id, prenom: "", nom: found.label, email: found.email || "" });
  } else {
    openConversation({ id, prenom: "", nom: `ID ${id}`, email: "" });
  }
  quickSelected.value = "";
}

watch(
  () => props.token,
  async (t) => {
    if (t) {
      await loadConversations();
    }
  },
  { immediate: true }
);

onMounted(async () => {
  if (props.token) {
    await loadConversations();
  }
});
</script>

<style scoped>
.mpGrid{ display:grid; grid-template-columns: 320px 1fr; gap:14px; }
.mpAside{ background:#fff; border:1px solid rgba(15,23,42,.12); border-radius:16px; overflow:hidden; display:grid; grid-template-rows:auto auto 1fr; }
.mpAsideTop{ padding:12px; border-bottom:1px solid rgba(15,23,42,.10); }
.mpTitle{ font-weight:800; }
.mpSearch{ width:100%; margin-top:10px; border-radius:12px; padding:10px 12px; border:1px solid rgba(15,23,42,.14); background:rgba(15,23,42,.03); color:#0f172a; }
.mpQuick{ padding:12px; border-bottom:1px solid rgba(15,23,42,.10); display:grid; gap:8px; }
.mpQuickLabel{ opacity:.85; font-size:12px; }
.mpSelect{ width:100%; border-radius:12px; padding:10px 12px; border:1px solid rgba(15,23,42,.14); background:rgba(15,23,42,.03); color:#0f172a; }
.mpList{ padding:10px; overflow:auto; max-height:calc(75vh - 80px); }
.mpConv{ width:100%; text-align:left; padding:10px 10px; border-radius:14px; border:1px solid rgba(15,23,42,.12); background:rgba(15,23,42,.02); color:#0f172a; cursor:pointer; margin-bottom:8px; }
.mpConv:hover{ background:#fff; }
.mpConv.active{ background:rgba(255,255,255,.10); border-color:rgba(15,23,42,.14); }
.mpConvName{ display:flex; justify-content:space-between; align-items:center; font-weight:700; }
.mpConvMeta{ opacity:.75; font-size:12px; margin-top:2px; }
.mpBadge{ background:rgba(37,99,235,.10); border:1px solid rgba(37,99,235,.22); padding:2px 8px; border-radius:999px; font-size:12px; color:#1d4ed8; }

.mpEmpty{ opacity:.8; padding:14px 6px; }
.mpHint{ font-size:12px; opacity:.75; margin-top:6px; }

.mpChat{ background:#fff; border:1px solid rgba(15,23,42,.12); border-radius:16px; overflow:hidden; display:grid; grid-template-rows:auto 1fr auto; }
.mpChatTop{ padding:12px 14px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(15,23,42,.10); }
.mpChatWith{ font-weight:800; }
.mpChatSub{ opacity:.75; font-size:12px; margin-top:2px; }
.mpChatActions{ display:flex; gap:8px; }
.mpMessages{ padding:12px; overflow:auto; max-height:70vh; }
.mpLoading{ opacity:.8; }
.mpBubble{ max-width:75%; padding:10px 12px; border-radius:16px; border:1px solid rgba(15,23,42,.10); background:rgba(15,23,42,.03); margin-bottom:10px; }

.mpBubble.mine{ margin-left:auto; background:rgba(37,99,235,.10); border-color: rgba(37,99,235,.20); }

.mpText{ white-space:pre-wrap; }
.mpTime{ opacity:.7; font-size:11px; margin-top:6px; }
.mpInput{ display:flex; gap:10px; padding:12px; border-top:1px solid rgba(15,23,42,.10); }
.mpInputBox{ flex:1; border-radius:12px; padding:10px 12px; border:1px solid rgba(15,23,42,.14); background:rgba(15,23,42,.03); color:#0f172a; }
.mpBtn{
  border:none;
  background: linear-gradient(90deg, rgba(37,99,235,.98), rgba(56,189,248,.98));
  color:#fff;
  padding:10px 12px;
  border-radius:12px;
  cursor:pointer;
  box-shadow: 0 12px 30px rgba(37,99,235,.18);
}

.mpBtn.ghost{ background:#fff; color:#1d4ed8; border:1px solid rgba(37,99,235,.18); box-shadow:none; }

.mpBtn:disabled{ opacity:.6; cursor:not-allowed; }
.mpBtn:hover:not(:disabled){ filter: brightness(1.02); transform: translateY(-1px); }
.mpBtn:active{ transform: translateY(0); }

@media(max-width: 900px){
  .mpGrid{ grid-template-columns: 1fr; }
  .mpList{ max-height:220px; }
  .mpMessages{ max-height:55vh; }
}
</style>
