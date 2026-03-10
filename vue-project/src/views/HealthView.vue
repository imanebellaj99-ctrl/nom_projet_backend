<template>
  <div class="page">
    <div class="container">
      <header class="top">
        <div>
          <h1>Health Check</h1>
          <p class="muted">Diagnostic rapide du backend.</p>
        </div>
        <button class="btn" type="button" @click="load">Recharger</button>
      </header>

      <section class="card box">
        <div class="meta">
          <span class="muted">Endpoint</span>
          <span class="mono">{{ apiBase }}/health</span>
        </div>

        <pre class="pre">{{ result }}</pre>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import axios from "axios";

const apiBase = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";
const result = ref("Chargement...");

async function load() {
  try {
    const res = await axios.get(`${apiBase}/health`);
    result.value = JSON.stringify(res.data, null, 2);
  } catch (e) {
    result.value = "Erreur: " + (e?.message || e);
  }
}

onMounted(load);
</script>

<style scoped>
.top{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.top h1{ margin:0; font-size: 22px; letter-spacing:-.02em; }
.top p{ margin:6px 0 0; }

.box{ padding: 16px; box-shadow: var(--shadow-sm); }

.meta{
  display:flex;
  justify-content:space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 10px;
}

.pre{
  margin:0;
  background: rgba(15,23,42,.02);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 12px;
  overflow:auto;
  font-size: 12px;
  line-height: 1.45;
}

.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
</style>
