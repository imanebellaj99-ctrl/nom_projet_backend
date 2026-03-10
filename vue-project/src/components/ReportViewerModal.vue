<template>
  <div v-if="open" class="rvBackdrop" @click.self="$emit('close')">
    <div class="rvModal" role="dialog" aria-modal="true">
      <div class="rvHeader">
        <div>
          <div class="rvTitle">{{ title || "Rapport" }}</div>
          <div v-if="subtitle" class="rvSub">{{ subtitle }}</div>
        </div>

        <div class="rvActions">
          <button class="rvBtn" type="button" @click="$emit('download')">Télécharger</button>
          <button class="rvBtn ghost" type="button" @click="openNewTab">Ouvrir dans un nouvel onglet</button>
          <button class="rvBtn ghost" type="button" @click="$emit('close')">Fermer</button>
        </div>
      </div>

      <div class="rvBody">
        <object
          v-if="fileUrl"
          class="rvFrame"
          :data="viewerSrc"
          type="application/pdf"
        >
          <iframe class="rvFrame" :src="viewerSrc" title="viewer"></iframe>
        </object>

        <div v-else class="rvEmpty">Aucun fichier à afficher.</div>

        <div v-if="fileUrl" class="rvHint">
          Si l’affichage est vide, utilisez « Ouvrir dans un nouvel onglet ».
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: "" },
  subtitle: { type: String, default: "" },
  fileUrl: { type: String, default: "" },
});

const viewerSrc = computed(() => {
  if (!props.fileUrl) return "";
  // Options d’affichage (supportées par la plupart des viewers PDF intégrés)
  return `${props.fileUrl}#view=FitH&toolbar=1&navpanes=0`;
});

function openNewTab() {
  if (!props.fileUrl) return;
  window.open(props.fileUrl, "_blank", "noopener,noreferrer");
}
</script>

<style scoped>
.rvBackdrop{
  position:fixed;
  inset:0;
  background:rgba(15,23,42,.45);
  display:grid;
  place-items:center;
  z-index:9999;
  padding:18px;
}
.rvModal{
  width:min(1100px, 95vw);
  height:min(85vh, 760px);
  background:#ffffff;
  border:1px solid rgba(15,23,42,.12);
  border-radius:18px;
  overflow:hidden;
  display:grid;
  grid-template-rows:auto 1fr;
  box-shadow:0 20px 60px rgba(15,23,42,.18);
}
.rvHeader{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:12px;
  padding:12px 14px;
  border-bottom:1px solid rgba(15,23,42,.10);
}
.rvTitle{ font-weight:900; letter-spacing:.2px; }
.rvSub{ opacity:.75; font-size:12px; margin-top:2px; }
.rvActions{ display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.rvBtn{
  border:1px solid rgba(37,99,235,.18);
  background:rgba(37,99,235,.06);
  color:#1d4ed8;
  padding:8px 10px;
  border-radius:12px;
  cursor:pointer;
}
.rvBtn.ghost{ background:#fff; }
.rvBtn:hover{ background:rgba(37,99,235,.10); }

.rvBody{ background:#f7fbff; display:grid; grid-template-rows: 1fr auto; }
.rvFrame{ width:100%; height:100%; border:0; }
.rvEmpty{ padding:18px; opacity:.8; }
.rvHint{ padding:10px 14px; font-size:12px; color:rgba(15,23,42,.68); border-top:1px solid rgba(15,23,42,.08); background:rgba(255,255,255,.92); }
</style>
