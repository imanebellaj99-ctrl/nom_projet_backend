<template>
  <div class="page">
    <div class="container">
      <header class="hero">
        <AppLogo />
        <div class="heroText">
          <h1>Plateforme de gestion des rapports</h1>
          <p>
            Déposez vos rapports PDF, suivez les versions, échangez avec votre encadrant et recevez
            des notifications — dans une interface claire et sécurisée.
          </p>
        </div>
      </header>

      <div class="cards">
        <section class="card info">
          <h2>Accès</h2>
          <p class="muted">
            Connectez-vous pour accéder à votre tableau de bord (Admin, Étudiant ou Encadrant).
          </p>
          <div class="actions">
            <router-link class="btn primary" to="/login">Connexion</router-link>
            <router-link class="btn" to="/reset-password">Mot de passe oublié</router-link>
          </div>
        </section>

        <section class="card info">
          <h2>État du service</h2>
          <p class="muted">
            Vérifiez rapidement si le backend répond.
          </p>
          <div class="actions">
            <router-link class="btn" to="/health">Ouvrir /health</router-link>
          </div>
        </section>
      </div>

      <footer class="foot muted">
        Astuce : configurez <span class="mono">VITE_API_BASE_URL</span> dans <span class="mono">.env</span> pour pointer vers votre backend.
      </footer>
    </div>
  </div>
</template>

<script setup>
import AppLogo from "../components/AppLogo.vue";
</script>

<style scoped>
.hero{
  display:flex;
  align-items:center;
  gap: 16px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: rgba(255,255,255,.75);
  backdrop-filter: blur(10px);
  box-shadow: var(--shadow-sm);
}

.heroText h1{
  margin:0;
  font-size: 24px;
  letter-spacing:-.02em;
}
.heroText p{
  margin: 8px 0 0;
  color: var(--muted);
  max-width: 70ch;
}

.cards{
  margin-top: 16px;
  display:grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.info{
  padding: 18px;
  box-shadow: var(--shadow-sm);
}
.info h2{ margin:0; font-size: 16px; }
.info p{ margin: 8px 0 0; }

.actions{ margin-top: 14px; display:flex; gap: 10px; flex-wrap:wrap; }

.foot{ margin-top: 16px; font-size: 12px; }
.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }

@media (max-width: 920px){
  .cards{ grid-template-columns: 1fr; }
  .hero{ flex-direction: column; align-items:flex-start; }
}
</style>
