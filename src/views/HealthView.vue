<template>
  <div style="padding: 20px">
    <h1>Health Check</h1>
    <pre>{{ result }}</pre>
    <button @click="load">Recharger</button>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import { api } from "../api";

const result = ref("Chargement...");

async function load() {
  try {
  const res = await axios.get("http://127.0.0.1:3000/health");

    result.value = JSON.stringify(res.data, null, 2);
  } catch (e) {
    result.value = "Erreur: " + (e?.message || e);
  }
}

onMounted(load);
</script>
