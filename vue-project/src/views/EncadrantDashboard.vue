<template>
  <div class="page">
    <div class="noise" aria-hidden="true"></div>

    <!-- Header -->
    <header class="topbar">
      <div class="brand">
        <div class="logo" aria-hidden="true"></div>
        <div>
          <h1>Encadrant Panel</h1>
          <p>Rapports • Recherche • Notifications • Profil</p>
        </div>
      </div>

      <div class="right">
        <div class="pill">
          🧑‍🏫 {{ me.nom || "" }} {{ me.prenom || "" }}
          <span v-if="me.email" class="muted">• {{ me.email }}</span>
        </div>
        <button class="btn ghost" @click="logout">Se déconnecter</button>
      </div>
    </header>

    <main class="layout">
      <!-- Sidebar -->
      <aside class="side">
        <button class="nav" :class="{ active: tab === 'rapports' }" @click="tab = 'rapports'">📄 Mes rapports</button>
        <button class="nav" :class="{ active: tab === 'biblio' }" @click="tab = 'biblio'">📚 Bibliothèque (Département)</button>
        <button class="nav" :class="{ active: tab === 'notifs' }" @click="tab = 'notifs'">🔔 Notifications</button>
        <button class="nav" :class="{ active: tab === 'messages' }" @click="tab = 'messages'">💬 Messagerie</button>
        <button class="nav" :class="{ active: tab === 'profil' }" @click="tab = 'profil'">🧑‍💼 Profil</button>

        <div class="miniCard">
          <div class="miniTitle">Raccourcis</div>
          <button class="miniBtn" @click="tab='rapports'; loadRapports()">🔄 Actualiser rapports</button>
          <button class="miniBtn" @click="tab='notifs'; loadNotifs()">🔔 Voir notifications</button>
          <button class="miniBtn" @click="markAllRead">✅ Tout marquer lu</button>
        </div>

        <transition name="fade">
          <div v-if="message" class="toast">✦ {{ message }}</div>
        </transition>
      </aside>

      <!-- Content -->
      <section class="content">
        <!-- Overview -->
        <section class="overview" v-if="tab !== 'profil'">
          <div class="card">
            <div class="kTop"><span>📄</span><span>Rapports</span></div>
            <div class="kValue">
              Total: <strong>{{ stats.rapports.total ?? "—" }}</strong>
            </div>
            <div class="kHint">
              En attente: <strong>{{ stats.rapports.en_attente ?? "—" }}</strong> • Validés:
              <strong>{{ stats.rapports.valide ?? "—" }}</strong> • Retours:
              <strong>{{ stats.rapports.retour ?? "—" }}</strong>
            </div>
          </div>

          <div class="card">
            <div class="kTop"><span>🔔</span><span>Notifications</span></div>
            <div class="kValue">
              Non lues: <strong>{{ stats.notifications_unread ?? "—" }}</strong>
            </div>
            <div class="kHint">Suivi des validations / retours</div>
          </div>

          <div class="card">
            <div class="kTop"><span>🔎</span><span>Recherche</span></div>
            <div class="kValue">Full-text</div>
            <div class="kHint">Titre / résumé / sujet / mots clés</div>
          </div>

          <div class="card">
            <div class="kTop"><span>✅</span><span>Actions</span></div>
            <div class="kValue">Valider • Retour • Feedback</div>
            <div class="kHint">Traçabilité via notifications</div>
          </div>
        </section>

        <!-- RAPPORTS -->
        <section class="panel" v-if="tab === 'rapports'">
          <div class="panelHead">
            <h2>📄 Mes rapports</h2>

            <div class="panelRight">
              <select class="input slim" v-model="filters.statut" @change="resetPageAndLoad()">
                <option value="">Tous statuts</option>
                <option value="en_attente">En attente</option>
                <option value="valide">Validé</option>
                <option value="retour">Retour</option>
              </select>

              <input
                class="input slim"
                v-model="filters.annee"
                placeholder="Année (ex: 2026)"
                @keyup.enter="resetPageAndLoad()"
              />

              <input
                class="input slim wide"
                v-model="filters.q"
                placeholder="Recherche (titre, résumé, sujet, mots clés, étudiant, entreprise)"
                @keyup.enter="resetPageAndLoad()"
              />

              <button class="btn" @click="resetPageAndLoad()">Rechercher</button>
              <button class="btn ghost" @click="advancedOpen = !advancedOpen">{{ advancedOpen ? 'Masquer' : 'Avancé' }}</button>
              <button class="btn ghost" @click="clearFilters">Réinitialiser</button>
            </div>
          </div>

          <transition name="fade">
            <div v-if="advancedOpen" class="advFilters">
              <input
                class="input slim"
                v-model="filters.sujet"
                placeholder="Sujet (filtre)"
                @keyup.enter="resetPageAndLoad()"
              />
              <input
                class="input slim"
                v-model="filters.etudiant"
                placeholder="Étudiant (nom, email, code)"
                @keyup.enter="resetPageAndLoad()"
              />
              <input
                class="input slim"
                v-model="filters.entreprise"
                placeholder="Entreprise (nom, secteur, ville)"
                @keyup.enter="resetPageAndLoad()"
              />
              <div class="advHint muted">
                Astuce: la recherche supporte des expressions (ex: <span class="mono">"deep learning" -brouillon</span>) si le full-text est activé.
              </div>
            </div>
          </transition>

          <div v-if="rapportsError" class="toast">⚠️ {{ rapportsError }}</div>
          <div v-if="rapportsLoading" class="glass">⏳ Chargement...</div>

          <div v-else class="glass">
            <div class="tableWrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Titre</th>
                    <th>Étudiant</th>
                    <th>Statut</th>
                    <th>Date dépôt</th>
                    <th style="width:120px;">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-for="r in rapports" :key="r.id">
                    <td class="mono">{{ r.id }}</td>
                    <td>
                      <div class="titleCell">
                        <div class="tMain">{{ r.titre || "—" }}</div>
                        <div class="tSub muted">
                          {{ r.type_rapport || "—" }}
                          <span v-if="r.entreprise?.nom"> • {{ r.entreprise.nom }}</span>
                        </div>
                        <div v-if="r.search?.snippet" class="searchSnippet">{{ r.search.snippet }}</div>
                        <div v-if="r.search?.reason" class="searchReason">{{ r.search.reason }}</div>
                        <div v-if="r.search?.relevance_label" class="searchMetaLine">
                          <span class="searchBadge">{{ r.search.relevance_label }}</span>
                          <span v-if="r.search?.scores?.final">Score: {{ Number(r.search.scores.final).toFixed(1) }}</span>
                          <span v-if="r.search?.pages?.length">Pages: {{ r.search.pages.join(', ') }}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div class="tMain">{{ r.etudiant ? `${r.etudiant.nom || ""} ${r.etudiant.prenom || ""}`.trim() : "—" }}</div>
                      <div class="tSub muted mono">{{ r.etudiant?.email || "" }}</div>
                    </td>
                    <td>
                      <span class="badgeStatus" :class="statusClass(r.statut_rapport)">
                        {{ labelStatus(r.statut_rapport) }}
                      </span>
                    </td>
                    <td class="mono">{{ fmtDate(r.date_depot) }}</td>
                    <td class="actionsCell">
                      <button class="btn ghost small" @click="openDetails(r)">👁️</button>
                      <button class="btn ghost small" :disabled="!r.latest_version" @click="viewRapport(r)" title="Consulter PDF">📄</button>
                      <button class="btn ghost small" :disabled="!r.latest_version" @click="downloadRapport(r)" title="Télécharger PDF">⬇️</button>
                      <button class="btn ghost small" @click="openReview(r)">✍️</button>
                    </td>
                  </tr>

                  <tr v-if="rapports.length === 0">
                    <td colspan="6" style="opacity:.7; padding:14px;">Aucun rapport trouvé.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="pager">
              <button class="btn ghost small" @click="prevPage">⬅️</button>
              <div class="muted">
                {{ rapportsOffset + 1 }}–{{ Math.min(rapportsOffset + rapportsLimit, rapportsTotal) }} / {{ rapportsTotal }}
              </div>
              <button class="btn ghost small" @click="nextPage">➡️</button>
            </div>
          </div>

          <!-- DETAILS MODAL -->
          <div v-if="detailsOpen" class="modalBackdrop" @click.self="detailsOpen=false">
            <div class="modal">
              <div class="modalHead">
                <h3 style="margin:0;">👁️ Détails du rapport</h3>
                <button class="btn ghost small" @click="detailsOpen=false">✖</button>
              </div>

              <div class="details">
                <div class="dRow">
                  <div class="dKey">Titre</div>
                  <div class="dVal">{{ selected?.titre || "—" }}</div>
                </div>
                <div class="dRow">
                  <div class="dKey">Statut</div>
                  <div class="dVal">
                    <span class="badgeStatus" :class="statusClass(selected?.statut_rapport)">
                      {{ labelStatus(selected?.statut_rapport) }}
                    </span>
                  </div>
                </div>

                <div class="dRow">
                  <div class="dKey">Étudiant</div>
                  <div class="dVal">
                    {{ selected?.etudiant ? `${selected.etudiant.nom || ""} ${selected.etudiant.prenom || ""}`.trim() : "—" }}
                    <span class="muted" v-if="selected?.etudiant?.email">• {{ selected.etudiant.email }}</span>
                  </div>
                </div>

                <div class="dRow" v-if="selected?.sujet">
                  <div class="dKey">Sujet</div>
                  <div class="dVal">{{ selected.sujet }}</div>
                </div>

                <div class="dRow" v-if="selected?.mots_cles">
                  <div class="dKey">Mots clés</div>
                  <div class="dVal">{{ selected.mots_cles }}</div>
                </div>

                <div class="dRow">
                  <div class="dKey">Résumé</div>
                  <div class="dVal" style="white-space:pre-wrap;">{{ selected?.resume || "—" }}</div>
                </div>

                <div class="dRow">
                  <div class="dKey">Feedback encadrant</div>
                  <div class="dVal" style="white-space:pre-wrap;">{{ selected?.feedback_encadrant || "—" }}</div>
                </div>
              </div>

              <div class="glass" style="margin-top:12px; padding:12px;">
                <div class="muted" style="margin-bottom:6px;">📎 Fichier PDF</div>

                <div v-if="selected?.latest_version">
                  <div class="dRow" style="margin:0;">
                    <div class="dKey">Dernière version</div>
                    <div class="dVal"><strong>v{{ selected.latest_version.numero_version }}</strong> • {{ fmtDate(selected.latest_version.date_version, true) }}</div>
                  </div>
                  <div class="rowActions" style="margin-top:10px;">
                    <button class="btn small" @click="viewRapport(selected)">👁️ Consulter</button>
                    <button class="btn ghost small" @click="downloadRapport(selected)">⬇️ Télécharger</button>
                  </div>
                </div>
                <div v-else class="muted">Aucun fichier lié à ce rapport.</div>

                <div v-if="versionsLoading" class="muted" style="margin-top:10px;">⏳ Chargement des versions…</div>
                <div v-else-if="rapportVersions.length" style="margin-top:10px;">
                  <div class="muted" style="margin-bottom:6px;">Historique des versions</div>
                  <div class="list">
                    <div class="item" v-for="v in rapportVersions" :key="v.id">
                      <div class="itemTitle">Version v{{ v.numero_version }}</div>
                      <div class="itemMeta">{{ fmtDate(v.date_version, true) }} • {{ v.original_filename || 'rapport.pdf' }}</div>
                      <div class="rowActions" style="margin-top:10px;">
                        <button class="btn ghost small" @click="viewVersion(v)">👁️</button>
                        <button class="btn ghost small" @click="downloadVersion(v)">⬇️</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="actionsRow" style="margin-top:12px;">
                <button class="btn" @click="detailsOpen=false; openReview(selected)">✍️ Donner un avis</button>
                <button class="btn ghost" @click="detailsOpen=false">Fermer</button>
              </div>
            </div>
          </div>

          <!-- REVIEW MODAL -->
          <div v-if="reviewOpen" class="modalBackdrop" @click.self="reviewOpen=false">
            <div class="modal">
              <div class="modalHead">
                <h3 style="margin:0;">✍️ Validation / Retour</h3>
                <button class="btn ghost small" @click="reviewOpen=false">✖</button>
              </div>

              <div class="form2" style="grid-template-columns: repeat(2, 1fr);">
                <div class="full">
                  <label class="lab">Rapport</label>
                  <div class="pill" style="display:inline-block;">
                    #{{ selected?.id }} • {{ selected?.titre || "—" }}
                  </div>
                </div>

                <div class="full">
                  <label class="lab">Décision</label>
                  <select class="input" v-model="reviewForm.statut_rapport">
                    <option value="en_attente">En attente</option>
                    <option value="valide">Validé</option>
                    <option value="retour">Retour (corrections)</option>
                  </select>
                </div>

                <div class="full">
                  <label class="lab">Feedback (commentaire)</label>
                  <textarea class="input" rows="6" v-model="reviewForm.feedback_encadrant" placeholder="Ex: points forts, points à corriger, remarques..."></textarea>
                </div>

                <div class="full actionsRow">
                  <button class="btn" :disabled="reviewSaving" @click="saveReview">
                    <span v-if="!reviewSaving">💾 Enregistrer</span>
                    <span v-else>⏳ Enregistrement...</span>
                  </button>
                  <button class="btn ghost" @click="reviewOpen=false">Annuler</button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- BIBLIOTHÈQUE DÉPARTEMENT -->
        <section class="panel" v-else-if="tab === 'biblio'">
          <div class="panelHead">
            <h2>📚 Bibliothèque — Rapports finaux</h2>
            <div class="panelRight">
              <input
                class="input slim wide"
                v-model="biblioQuery"
                placeholder="Recherche (titre / auteur / encadrant)"
                @keyup.enter="biblioOffset=0; loadBibliotheque()"
              />
              <button class="btn" @click="biblioOffset=0; loadBibliotheque()">🔎 Rechercher</button>
            </div>
          </div>

          <div class="glass" style="margin-bottom:10px; opacity:.9">
            <div style="font-weight:800">Accès restreint (même département)</div>
            <div class="muted" style="margin-top:6px">
              Une collection de <strong>versions finales</strong> pour harmoniser les attentes et guider les étudiants.
            </div>
          </div>

          <div v-if="biblioLoading" class="glass">⏳ Chargement bibliothèque…</div>
          <div v-else class="glass">
            <div class="tableWrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Rapport</th>
                    <th>Auteur</th>
                    <th>Encadrant</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="it in biblioItems" :key="it.version_finale.id">
                    <td>
                      <div style="font-weight:900">{{ it.rapport.titre }}</div>
                      <div class="muted" style="margin-top:4px">{{ it.rapport.type_rapport }} • Format: {{ it.rapport.format_academique }}</div>
                    </td>
                    <td>
                      {{ it.auteur.prenom }} {{ it.auteur.nom }}
                      <div class="muted" style="margin-top:4px">{{ it.auteur.departement || '—' }}</div>
                    </td>
                    <td>
                      {{ it.encadrant?.prenom || '—' }} {{ it.encadrant?.nom || '' }}
                    </td>
                    <td class="mono">{{ fmtDate(it.version_finale.date_version) }}</td>
                    <td class="actionsCell">
                      <button class="btn ghost small" @click="viewFinal(it)">👁️</button>
                      <button class="btn ghost small" @click="downloadFinal(it)">⬇️</button>
                    </td>
                  </tr>
                  <tr v-if="biblioItems.length===0">
                    <td colspan="5" style="opacity:.7; padding:14px;">Aucun rapport final disponible.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="pager">
              <button class="btn ghost small" @click="prevBiblioPage">⬅️</button>
              <div class="muted">
                {{ biblioOffset+1 }}–{{ Math.min(biblioOffset+biblioLimit, biblioTotal) }} / {{ biblioTotal }}
              </div>
              <button class="btn ghost small" @click="nextBiblioPage">➡️</button>
            </div>
          </div>
        </section>

        <!-- MESSAGERIE -->
        <section class="panel" v-else-if="tab === 'messages'">
          <div class="panelHead">
            <h2>💬 Messagerie</h2>
            <div class="panelRight">
              <button class="btn ghost" @click="loadRapports">🔄 Actualiser</button>
            </div>
          </div>

          <div class="glass" style="padding:12px;">
            <MessagingPanel
              :apiBase="API_BASE"
              :token="tokenValue"
              role="ENCADRANT"
              :quickStart="true"
              :quickStartOptions="etudiantQuickOptions"
              @auth-expired="logout"
            />
          </div>
        </section>

        <!-- NOTIFS -->
        <section class="panel" v-else-if="tab === 'notifs'">
          <div class="panelHead">
            <h2>🔔 Notifications</h2>
            <div class="panelRight">
              <label class="check inline">
                <input type="checkbox" v-model="onlyUnread" @change="resetNotifsAndLoad()" />
                <span>Non lues seulement</span>
              </label>
              <button class="btn" @click="loadNotifs">🔄 Actualiser</button>
              <button class="btn ghost" @click="markAllRead">✅ Tout lu</button>
            </div>
          </div>

          <div v-if="notifsLoading" class="glass">⏳ Chargement...</div>

          <div v-else class="glass">
            <div class="list">
              <div class="item" v-for="n in notifs" :key="n.id">
                <div class="rowBetween">
                  <div class="itemTitle">{{ n.type }}</div>
                  <span class="badgeStatus" :class="n.lu ? 'sOk' : 'sWait'">{{ n.lu ? "LU" : "NOUVEAU" }}</span>
                </div>
                <div class="itemMeta">{{ fmtDate(n.date, true) }}</div>

                <div class="rowActions" style="margin-top:10px;">
                  <button class="btn ghost small" v-if="!n.lu" @click="markRead(n)">✅ Marquer lu</button>
                  <button class="btn ghost small" v-if="n.related_type==='rapport' && n.related_id" @click="jumpToRapport(n.related_id)">📄 Ouvrir rapport</button>
                  <button class="btn ghost small" v-if="n.related_type==='message'" @click="tab='messages'">💬 Ouvrir messagerie</button>
                </div>
              </div>

              <div v-if="notifs.length===0" style="opacity:.7; padding:6px 2px;">Aucune notification.</div>
            </div>

            <div class="pager">
              <button class="btn ghost small" @click="prevNotifs">⬅️</button>
              <div class="muted">
                {{ notifsOffset + 1 }}–{{ Math.min(notifsOffset + notifsLimit, notifsTotal) }} / {{ notifsTotal }}
              </div>
              <button class="btn ghost small" @click="nextNotifs">➡️</button>
            </div>
          </div>
        </section>

        <!-- PROFIL -->
        <section class="panel" v-else>
          <div class="panelHead">
            <h2>🧑‍💼 Profil Encadrant</h2>
            <button class="btn" @click="loadMe">🔄 Actualiser</button>
          </div>

          <div class="profileGrid">
            <div class="profileCard">
              <div class="avatarWrap">
                <div class="avatar">
                  <span>{{ initials }}</span>
                </div>
                <div class="pill">{{ me.type ? me.type : "ENCADRANT" }}</div>
              </div>

              <div class="profileInfo">
                <div class="nameLine">
                  <h3 style="margin:0;">{{ (me.nom || '—') + ' ' + (me.prenom || '') }}</h3>
                </div>
                <p class="bio">{{ me.specialite ? `Spécialité : ${me.specialite}` : "Spécialité : —" }}</p>

                <div class="miniList">
                  <div class="miniItem"><span>Email</span><strong class="mono">{{ me.email || "—" }}</strong></div>
                  <div class="miniItem"><span>ID</span><strong class="mono">{{ me.id || "—" }}</strong></div>
                </div>

                <div class="miniActions">
                  <button class="btn ghost" @click="copyText(me.email)">📋 Copier email</button>
                  <button class="btn ghost" @click="copyText(String(me.id || ''))">📋 Copier ID</button>
                </div>
              </div>
            </div>

            <div class="profileTabs">
              <h3 style="margin:0;">💡 Conseils rapides (workflow)</h3>
              <p class="hint" style="margin-top:8px;">
                1) Ouvre “Mes rapports” → filtre “En attente” → valide/retour avec un feedback clair.<br />
                2) Les recherches (barre) sont enregistrées dans l’historique (si table présente).<br />
                3) Les décisions créent une notification côté étudiant (si table présente).
              </p>

              <div class="glass" style="margin-top:12px;">
                <h3 style="margin:0 0 8px;">📌 Statistiques perso</h3>
                <div class="kpiLine"><span>En attente</span><strong>{{ stats.rapports.en_attente ?? "—" }}</strong></div>
                <div class="kpiLine"><span>Validés</span><strong>{{ stats.rapports.valide ?? "—" }}</strong></div>
                <div class="kpiLine"><span>Retours</span><strong>{{ stats.rapports.retour ?? "—" }}</strong></div>
              </div>

              <div class="glass" style="margin-top:12px;">
                <h3 style="margin:0 0 6px;">🔐 Sécurité</h3>
                <p class="hint" style="margin:0 0 10px;">Mettre à jour ton mot de passe (sécurisé).</p>

                <div class="form2">
                  <div>
                    <label class="lab">Mot de passe actuel</label>
                    <input class="input" type="password" v-model="security.currentPassword" placeholder="••••••••" />
                  </div>
                  <div>
                    <label class="lab">Nouveau</label>
                    <input class="input" type="password" v-model="security.newPassword" placeholder="8+ caractères" />
                  </div>
                  <div>
                    <label class="lab">Confirmation</label>
                    <input class="input" type="password" v-model="security.confirmPassword" placeholder="Répéter" />
                  </div>

                  <div class="full actionsRow">
                    <button class="btn" :disabled="pwSaving" @click="savePassword">
                      <span v-if="!pwSaving">🔁 Mettre à jour</span>
                      <span v-else>⏳ Mise à jour…</span>
                    </button>
                    <button class="btn ghost" :disabled="pwSaving" @click="generatePassword">✨ Générer</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

      </section>
    </main>

    <ReportViewerModal
      :open="viewerOpen"
      :title="viewerTitle"
      :subtitle="viewerSubtitle"
      :fileUrl="viewerUrl"
      @close="closeViewer"
      @download="downloadFromViewer"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import MessagingPanel from "../components/MessagingPanel.vue";
import ReportViewerModal from "../components/ReportViewerModal.vue";

const router = useRouter();
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

const tokenValue = computed(() => getToken() || "");

const tab = ref("rapports");
const message = ref("");

const me = reactive({ id: null, role: "ENCADRANT", email: "", nom: "", prenom: "", type: "", specialite: "" });

const stats = reactive({
  rapports: { total: null, en_attente: null, valide: null, retour: null },
  notifications_unread: null,
});

// ---------- Helpers ----------
function toast(t) {
  message.value = t;
  setTimeout(() => (message.value = ""), 1600);
}

function getToken() {
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}
function getRole() {
  return localStorage.getItem("role") || sessionStorage.getItem("role") || "";
}
function clearSession() {
  localStorage.removeItem("token");
  sessionStorage.removeItem("token");
  localStorage.removeItem("role");
  sessionStorage.removeItem("role");
}
function logout() {
  clearSession();
  router.push("/login");
}

// ---------- Blob helpers (PDF view/download) ----------
async function apiGetBlob(path) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401 || res.status === 403) {
    clearSession();
    router.push("/login");
    throw new Error("Session expirée");
  }
  if (!res.ok) throw new Error(await res.text());

  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  let filename = "rapport.pdf";
  const m = cd.match(/filename\*?=([^;]+)/i);
  if (m) {
    filename = m[1].trim().replace(/^UTF-8''/i, "").replace(/^"|"$/g, "");
    try { filename = decodeURIComponent(filename); } catch {}
  }
  return { blob, filename };
}

const viewerOpen = ref(false);
const viewerUrl = ref("");
const viewerTitle = ref("");
const viewerSubtitle = ref("");
const viewerTarget = ref(null); // { kind: "rapport"|"version", id }

function revokeViewerUrl() {
  if (viewerUrl.value && viewerUrl.value.startsWith("blob:")) {
    try { URL.revokeObjectURL(viewerUrl.value); } catch {}
  }
}

function closeViewer() {
  viewerOpen.value = false;
  revokeViewerUrl();
  viewerUrl.value = "";
  viewerTitle.value = "";
  viewerSubtitle.value = "";
  viewerTarget.value = null;
}

async function openViewerFromBlob({ blob, title, subtitle, target }) {
  revokeViewerUrl();
  viewerUrl.value = URL.createObjectURL(blob);
  viewerTitle.value = title || "Rapport";
  viewerSubtitle.value = subtitle || "";
  viewerTarget.value = target || null;
  viewerOpen.value = true;
}

async function apiGet(path) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401 || res.status === 403) {
    clearSession();
    router.push("/login");
    throw new Error("Session expirée");
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function apiSend(method, path, body) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 || res.status === 403) {
    clearSession();
    router.push("/login");
    throw new Error("Session expirée");
  }

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}

  if (!res.ok) throw new Error(data?.error || text || "Erreur API");
  return data;
}

const apiPut = (p, b) => apiSend("PUT", p, b);

const apiPost = (p, b) => apiSend("POST", p, b);

// ---------- Formatters ----------
function fmtDate(d, withTime = false) {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return withTime
    ? dt.toLocaleString()
    : dt.toLocaleDateString();
}

function labelStatus(s) {
  if (s === "valide") return "Validé";
  if (s === "retour") return "Retour";
  if (s === "en_attente") return "En attente";
  return s || "—";
}
function statusClass(s) {
  if (s === "valide") return "sOk";
  if (s === "retour") return "sBad";
  if (s === "en_attente") return "sWait";
  return "";
}

// ---------- Profile computed ----------
const initials = computed(() => {
  const name = `${me.nom || "Encadrant"} ${me.prenom || ""}`.trim();
  const parts = name.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("");
});

// ---------- Sécurité ----------
const security = reactive({ currentPassword: "", newPassword: "", confirmPassword: "" });
const pwSaving = ref(false);

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let out = "";
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
  security.newPassword = out;
  security.confirmPassword = out;
  toast("✨ Mot de passe généré");
}

async function savePassword() {
  if (pwSaving.value) return;
  if (!security.currentPassword) return toast("⚠️ Mot de passe actuel obligatoire");
  if (!security.newPassword || security.newPassword.length < 8) return toast("⚠️ 8 caractères minimum");
  if (security.newPassword !== security.confirmPassword) return toast("⚠️ Confirmation incorrecte");

  pwSaving.value = true;
  try {
    await apiSend("POST", "/auth/change-password", {
      currentPassword: security.currentPassword,
      newPassword: security.newPassword,
    });
    security.currentPassword = "";
    security.newPassword = "";
    security.confirmPassword = "";
    toast("✅ Mot de passe mis à jour");
  } catch (e) {
    toast("❌ " + (e?.message || "Erreur"));
  } finally {
    pwSaving.value = false;
  }
}

// ---------- Loaders ----------
async function loadMe() {
  const data = await apiGet("/encadrant/me");
  const payload = data.me || data;
  me.id = payload.id ?? null;
  me.role = payload.role ?? "ENCADRANT";
  me.email = payload.email ?? "";
  me.nom = payload.nom ?? "";
  me.prenom = payload.prenom ?? "";
  me.type = payload.type ?? "";
  me.specialite = payload.specialite ?? "";
}

const rapportsLoading = ref(false);
const rapportsError = ref("");
const rapports = ref([]);
const rapportsTotal = ref(0);
const rapportsLimit = ref(10);
const rapportsOffset = ref(0);

// Bibliothèque (département)
const biblioLoading = ref(false);
const biblioItems = ref([]);
const biblioTotal = ref(0);
const biblioLimit = ref(10);
const biblioOffset = ref(0);
const biblioQuery = ref("");

const filters = reactive({
  q: "",
  sujet: "",
  etudiant: "",
  entreprise: "",
  statut: "",
  annee: "",
});

const advancedOpen = ref(false);

const etudiantQuickOptions = computed(() => {
  const map = new Map();
  for (const r of (rapports.value || [])) {
    const e = r?.etudiant;
    if (!e?.id) continue;
    if (map.has(e.id)) continue;
    map.set(e.id, {
      id: e.id,
      label: `${e.prenom || ""} ${e.nom || ""}`.trim() || e.email || `ID ${e.id}`,
      email: e.email || "",
    });
  }
  return Array.from(map.values());
});

// Versions list (for selected rapport)
const rapportVersions = ref([]);
const versionsLoading = ref(false);

function buildRapportsQuery() {
  const p = new URLSearchParams();
  if (filters.q) p.set("q", filters.q);
  if (filters.sujet) p.set("sujet", filters.sujet);
  if (filters.etudiant) p.set("etudiant", filters.etudiant);
  if (filters.entreprise) p.set("entreprise", filters.entreprise);
  if (filters.statut) p.set("statut", filters.statut);
  if (filters.annee) p.set("annee", filters.annee);
  p.set("limit", String(rapportsLimit.value));
  p.set("offset", String(rapportsOffset.value));
  return p.toString();
}

let _searchTimer = null;
function scheduleSearch() {
  if (_searchTimer) clearTimeout(_searchTimer);
  _searchTimer = setTimeout(() => {
    rapportsOffset.value = 0;
    loadRapports();
  }, 350);
}

async function loadRapports() {
  rapportsLoading.value = true;
  rapportsError.value = "";
  try {
    const data = await apiGet(`/encadrant/rapports?${buildRapportsQuery()}`);
    rapports.value = data.items || [];
    rapportsTotal.value = data.total || 0;
  } catch (e) {
    rapportsError.value = e.message;
  } finally {
    rapportsLoading.value = false;
  }
}

async function loadBibliotheque() {
  biblioLoading.value = true;
  try {
    const data = await apiGet(
      `/bibliotheque/rapports-finaux?q=${encodeURIComponent(biblioQuery.value)}&limit=${biblioLimit.value}&offset=${biblioOffset.value}`
    );
    biblioItems.value = data.items || [];
    biblioTotal.value = data.total || 0;
  } catch (e) {
    biblioItems.value = [];
    biblioTotal.value = 0;
    toast("❌ " + e.message);
  } finally {
    biblioLoading.value = false;
  }
}

async function viewFinal(it) {
  const vId = it?.version_finale?.id;
  if (!vId) return;
  const { blob } = await apiGetBlob(`/bibliotheque/rapports-finaux/${vId}/view`);
  await openViewerFromBlob({
    blob,
    title: it.rapport?.titre || "Rapport final",
    subtitle: `Version finale • ${it.auteur?.prenom || ''} ${it.auteur?.nom || ''}`.trim(),
    target: { kind: "final", id: vId },
  });
}

async function downloadFinal(it) {
  const vId = it?.version_finale?.id;
  if (!vId) return;
  const { blob, filename } = await apiGetBlob(`/bibliotheque/rapports-finaux/${vId}/download`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `rapport_final_${it.rapport?.id || ''}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function nextBiblioPage() {
  if (biblioOffset.value + biblioLimit.value >= biblioTotal.value) return;
  biblioOffset.value += biblioLimit.value;
  loadBibliotheque();
}
function prevBiblioPage() {
  biblioOffset.value = Math.max(0, biblioOffset.value - biblioLimit.value);
  loadBibliotheque();
}

// ---------- PDF view / download ----------
async function viewRapport(r) {
  if (!r?.id) return;
  const { blob } = await apiGetBlob(`/encadrant/rapports/${r.id}/file`);
  await openViewerFromBlob({
    blob,
    title: r.titre || "Rapport",
    subtitle: `Rapport #${r.id}`,
    target: { kind: "rapport", id: r.id },
  });
}

async function downloadRapport(r) {
  if (!r?.id) return;
  const { blob, filename } = await apiGetBlob(`/encadrant/rapports/${r.id}/file?download=1`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `${(r.titre || "rapport").slice(0, 60)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function viewVersion(v) {
  if (!v?.id) return;
  const { blob } = await apiGetBlob(`/encadrant/versions/${v.id}/file`);
  const titre = selected.value?.titre || "Rapport";
  await openViewerFromBlob({
    blob,
    title: titre,
    subtitle: `Version v${v.numero_version}`,
    target: { kind: "version", id: v.id },
  });
}

async function downloadVersion(v) {
  if (!v?.id) return;
  const { blob, filename } = await apiGetBlob(`/encadrant/versions/${v.id}/file?download=1`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || `rapport_v${v.numero_version || ""}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function downloadFromViewer() {
  if (!viewerTarget.value) return;
  if (viewerTarget.value.kind === "rapport") {
    const r = selected.value?.id === viewerTarget.value.id ? selected.value : { id: viewerTarget.value.id, titre: viewerTitle.value };
    await downloadRapport(r);
  } else if (viewerTarget.value.kind === "version") {
    const v = rapportVersions.value.find((x) => String(x.id) === String(viewerTarget.value.id)) || { id: viewerTarget.value.id, numero_version: "" };
    await downloadVersion(v);
  } else if (viewerTarget.value.kind === "final") {
    const it = (biblioItems.value || []).find((x) => String(x.version_finale?.id) === String(viewerTarget.value.id));
    await downloadFinal(it || { version_finale: { id: viewerTarget.value.id }, rapport: { id: "" } });
  }
}

async function loadStats() {
  try {
    const data = await apiGet("/encadrant/stats");
    stats.rapports = data.rapports || stats.rapports;
    stats.notifications_unread = data.notifications_unread ?? stats.notifications_unread;
  } catch (e) {
    toast("❌ " + e.message);
  }
}

function resetPageAndLoad() {
  rapportsOffset.value = 0;
  loadRapports();
}

function clearFilters() {
  filters.q = "";
  filters.sujet = "";
  filters.etudiant = "";
  filters.entreprise = "";
  filters.statut = "";
  filters.annee = "";
  resetPageAndLoad();
}

function nextPage() {
  if (rapportsOffset.value + rapportsLimit.value >= rapportsTotal.value) return;
  rapportsOffset.value += rapportsLimit.value;
  loadRapports();
}
function prevPage() {
  rapportsOffset.value = Math.max(0, rapportsOffset.value - rapportsLimit.value);
  loadRapports();
}

// ---------- Details / Review modals ----------
const detailsOpen = ref(false);
const reviewOpen = ref(false);
const selected = ref(null);

const reviewForm = reactive({
  statut_rapport: "en_attente",
  feedback_encadrant: "",
});
const reviewSaving = ref(false);

function openDetails(r) {
  selected.value = r;
  detailsOpen.value = true;
  if (r?.id) loadRapportVersions(r.id);
}

async function loadRapportVersions(rapportId) {
  versionsLoading.value = true;
  try {
    const data = await apiGet(`/encadrant/rapports/${rapportId}/versions`);
    rapportVersions.value = data.items || [];
  } catch {
    rapportVersions.value = [];
  } finally {
    versionsLoading.value = false;
  }
}

function openReview(r) {
  if (!r) return;
  selected.value = r;
  reviewForm.statut_rapport = r.statut_rapport || "en_attente";
  reviewForm.feedback_encadrant = r.feedback_encadrant || "";
  reviewOpen.value = true;
}

async function saveReview() {
  if (!selected.value?.id) return;
  reviewSaving.value = true;
  try {
    await apiPut(`/encadrant/rapports/${selected.value.id}/review`, {
      statut_rapport: reviewForm.statut_rapport,
      feedback_encadrant: reviewForm.feedback_encadrant,
    });
    toast("✅ Avis enregistré");
    reviewOpen.value = false;
    await loadRapports();
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  } finally {
    reviewSaving.value = false;
  }
}

// ---------- Notifications ----------
const onlyUnread = ref(false);
const notifsLoading = ref(false);
const notifs = ref([]);
const notifsTotal = ref(0);
const notifsLimit = ref(10);
const notifsOffset = ref(0);

function buildNotifsQuery() {
  const p = new URLSearchParams();
  p.set("limit", String(notifsLimit.value));
  p.set("offset", String(notifsOffset.value));
  if (onlyUnread.value) p.set("unread", "1");
  return p.toString();
}

async function loadNotifs() {
  notifsLoading.value = true;
  try {
    const data = await apiGet(`/encadrant/notifs?${buildNotifsQuery()}`);
    notifs.value = data.items || [];
    notifsTotal.value = data.total || 0;
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  } finally {
    notifsLoading.value = false;
  }
}

function resetNotifsAndLoad() {
  notifsOffset.value = 0;
  loadNotifs();
}

async function markRead(n) {
  try {
    await apiPut(`/encadrant/notifs/${n.id}/read`, {});
    n.lu = true;
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  }
}

async function markAllRead() {
  try {
    await apiPut(`/encadrant/notifs/read-all`, {});
    toast("✅ Tout marqué lu");
    await loadNotifs();
  } catch (e) {
    toast("❌ " + e.message);
  }
}

function nextNotifs() {
  if (notifsOffset.value + notifsLimit.value >= notifsTotal.value) return;
  notifsOffset.value += notifsLimit.value;
  loadNotifs();
}
function prevNotifs() {
  notifsOffset.value = Math.max(0, notifsOffset.value - notifsLimit.value);
  loadNotifs();
}

function jumpToRapport(id) {
  tab.value = "rapports";
  detailsOpen.value = false;
  reviewOpen.value = false;
  // best-effort: bring it into view by searching id in title query
  filters.q = String(id);
  resetPageAndLoad();
}

async function copyText(text) {
  if (!text) return toast("⚠️ Rien à copier");
  try {
    await navigator.clipboard.writeText(text);
    toast("📋 Copié !");
  } catch {
    toast("⚠️ Copie impossible");
  }
}

// ---------- Boot ----------
onMounted(async () => {
  const role = getRole();
  const token = getToken();
  if (!token || role !== "ENCADRANT") return router.push("/login");

  try {
    await loadMe();
  } catch {
    // ignore
  }

  await loadStats();
  await loadRapports();
});

watch(tab, (t) => {
  if (t === "rapports") {
    loadRapports();
    loadStats();
  }
  if (t === "biblio") {
    biblioOffset.value = 0;
    loadBibliotheque();
  }
  if (t === "notifs") loadNotifs();
  if (t === "profil") {
    loadMe();
    loadStats();
  }
});

// Debounced search for text fields (keeps UX smooth)
watch(
  () => [filters.q, filters.sujet, filters.etudiant, filters.entreprise],
  () => {
    if (tab.value !== "rapports") return;
    scheduleSearch();
  }
);
</script>

<style scoped>
/* Same theme as AdminDashboard for consistency */
.page{
  min-height:100vh; padding:18px; color:#0f172a;
  background:
    radial-gradient(700px 420px at 25% 15%, rgba(37,99,235,.32), transparent 60%),
    radial-gradient(620px 420px at 78% 18%, rgba(56,189,248,.22), transparent 55%),
    radial-gradient(800px 560px at 20% 88%, rgba(29,78,216,.16), transparent 60%),
    linear-gradient(180deg,#f7fbff,#ffffff);
  position:relative; overflow:hidden;
}
.noise{
  position:absolute; inset:0;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.25'/%3E%3C/svg%3E");
  opacity:.08; pointer-events:none; mix-blend-mode:multiply;
}

.topbar{
  position:relative; z-index:2;
  display:flex; justify-content:space-between; align-items:center; gap:12px;
  padding:14px; border-radius:16px;
  background:rgba(255,255,255,.92);
  border:1px solid rgba(15,23,42,.12);
  backdrop-filter: blur(12px);
  box-shadow:0 22px 70px rgba(15,23,42,.12);
}
.brand{ display:flex; gap:12px; align-items:center; }
.logo{
  width:40px; height:40px; border-radius:14px;
  background: linear-gradient(135deg, rgba(37,99,235,.95), rgba(56,189,248,.85));
  box-shadow:0 18px 40px rgba(37,99,235,.14);
}
.brand h1{ margin:0; font-size:18px; }
.brand p{ margin:4px 0 0; font-size:12px; color:rgba(15,23,42,.7); }
.right{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
.muted{ opacity:.7; font-size:12px; }

.pill{
  padding:8px 10px; border-radius:999px;
  border:1px solid rgba(37,99,235,.18);
  background:rgba(37,99,235,.055);
  font-size:12px; color:rgba(29,78,216,.95);
}


.btn{
  border:none; border-radius:12px;
  padding:10px 12px; cursor:pointer;
  background: linear-gradient(90deg, rgba(56,189,248,.95), rgba(37,99,235,.95));
  color:#ffffff; font-weight:900;
}
.btn.ghost{
  background:rgba(37,99,235,.055);
  color:#1d4ed8;
  border:1px solid rgba(37,99,235,.18);
}
.btn.ghost:hover{ background:rgba(37,99,235,.10); }

.btn.small{ padding:8px 10px; border-radius:12px; font-weight:900; }

.layout{
  position:relative; z-index:2;
  margin-top:14px;
  display:grid; grid-template-columns: 280px 1fr; gap:14px;
}
@media(max-width:980px){ .layout{ grid-template-columns:1fr; } }

.side{ display:grid; gap:10px; }
.nav{
  text-align:left;
  padding:12px 12px;
  border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
  color:#0f172a; cursor:pointer;
}
.nav.active{ border-color: rgba(56,189,248,.35); }
.nav:hover{ background:rgba(37,99,235,.055); }

.miniCard{
  margin-top:6px;
  border-radius:16px; padding:12px;
  background:rgba(255,255,255,.92);
  border:1px solid rgba(15,23,42,.12);
  backdrop-filter: blur(12px);
}
.miniTitle{ font-size:12px; color:rgba(15,23,42,.7); margin-bottom:10px; }
.miniBtn{
  width:100%; text-align:left;
  padding:10px; border-radius:12px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.02);
  color:#0f172a; cursor:pointer;
  margin-top:8px;
}
.miniBtn:hover{ background:rgba(255,255,255,.92); }

.toast{
  border-radius:14px; padding:10px 12px;
  border:1px solid rgba(15,23,42,.14);
  background:rgba(255,255,255,.92);
  font-size:13px;
}
.fade-enter-active,.fade-leave-active{ transition: opacity .18s ease; }
.fade-enter-from,.fade-leave-to{ opacity:0; }

.content{ display:grid; gap:12px; }
.overview{
  display:grid; grid-template-columns: repeat(4,1fr); gap:12px;
}
@media(max-width:1100px){ .overview{ grid-template-columns: repeat(2,1fr);} }
@media(max-width:560px){ .overview{ grid-template-columns:1fr;} }

.card{
  border-radius:16px; padding:14px;
  background:rgba(255,255,255,.92);
  border:1px solid rgba(15,23,42,.12);
  backdrop-filter: blur(12px);
  box-shadow:0 18px 60px rgba(15,23,42,.10);
}
.kTop{ display:flex; gap:10px; align-items:center; color:rgba(15,23,42,.75); font-size:12px; }
.kValue{ margin-top:10px; font-size:14px; font-weight:900; }
.kHint{ margin-top:6px; font-size:12px; color:rgba(15,23,42,.62); }

.panel{
  border-radius:16px; padding:14px;
  background:rgba(255,255,255,.92);
  border:1px solid rgba(15,23,42,.12);
  backdrop-filter: blur(12px);
  box-shadow:0 18px 60px rgba(15,23,42,.10);
}
.panelHead{ display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
.panelHead h2{ margin:0; font-size:14px; }
.panelRight{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; }

.advFilters{
  margin-top:10px;
  display:grid;
  grid-template-columns: repeat(3, minmax(200px, 1fr));
  gap:10px;
}
@media(max-width:980px){ .advFilters{ grid-template-columns:1fr; } }
.advHint{ grid-column: 1 / -1; }

.glass{
  border-radius:16px; padding:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.04);
}

.input{
  width:100%;
  padding:12px; border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
  color:#0f172a;
  outline:none;
}
.input::placeholder{ color:rgba(15,23,42,.55); }
.input.slim{ padding:10px 12px; border-radius:12px; min-width:160px; }
.input.wide{ min-width:260px; }

.tableWrap{ overflow:auto; border-radius:14px; border:1px solid rgba(15,23,42,.12); }
.table{ width:100%; border-collapse:collapse; font-size:13px; }
.table th, .table td{ padding:10px 12px; border-bottom:1px solid rgba(15,23,42,.08); text-align:left; vertical-align:top; }
.table th{ opacity:.8; font-size:12px; }
.actionsCell{ display:flex; gap:8px; }

.titleCell .tMain{ font-weight:900; }
.titleCell .tSub{ margin-top:3px; font-size:12px; }

.pager{
  display:flex; align-items:center; justify-content:flex-end; gap:10px;
  margin-top:10px;
}

.badgeStatus{
  display:inline-flex; align-items:center; justify-content:center;
  padding:6px 10px; border-radius:999px;
  border:1px solid rgba(255,255,255,.14);
  background:rgba(255,255,255,.92);
  font-size:12px; font-weight:900;
}
.badgeStatus.sOk{ border-color: rgba(56,189,248,.35); background: rgba(56,189,248,.12); }
.badgeStatus.sBad{ border-color: rgba(29,78,216,.35); background: rgba(29,78,216,.12); }
.badgeStatus.sWait{ border-color: rgba(37,99,235,.35); background: rgba(37,99,235,.12); }

.list{ display:grid; gap:10px; }
.item{
  padding:12px; border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
}
.itemTitle{ font-weight:900; font-size:13px; }
.itemMeta{ margin-top:4px; font-size:12px; color:rgba(15,23,42,.6); }

.rowBetween{ display:flex; justify-content:space-between; gap:10px; align-items:center; }
.rowActions{ display:flex; gap:10px; flex-wrap:wrap; }

.check.inline{ display:flex; gap:10px; align-items:center; }
.check input{ transform: translateY(1px); }

.modalBackdrop{
  position:fixed; inset:0; z-index:50;
  background:rgba(15,23,42,.45);
  display:flex; align-items:center; justify-content:center;
  padding:18px;
}
.modal{
  width:min(980px, 96vw);
  max-height:90vh;
  overflow:auto;
  border-radius:18px;
  border:1px solid rgba(15,23,42,.14);
  background:rgba(255,255,255,.98);
  box-shadow:0 30px 90px rgba(15,23,42,.18);
  padding:18px;
  backdrop-filter: blur(12px);
}
.modalHead{
  display:flex; justify-content:space-between; align-items:center; gap:10px;
  margin-bottom:10px;
}

.lab{ display:block; font-size:12px; opacity:.8; margin-bottom:6px; }
.form2{ margin-top:12px; display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; }
.form2 .full{ grid-column: 1 / -1; }
.actionsRow{ display:flex; gap:10px; flex-wrap:wrap; }

/* profile */
.profileGrid{
  margin-top:12px;
  display:grid;
  grid-template-columns: 420px 1fr;
  gap:12px;
}
@media(max-width:1100px){ .profileGrid{ grid-template-columns:1fr; } }

.profileCard{
  border-radius:18px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.04);
  padding:14px;
  display:grid;
  gap:14px;
}
.avatarWrap{ display:flex; align-items:center; justify-content:space-between; gap:12px; }
.avatar{
  width:92px; height:92px; border-radius:24px;
  display:flex; align-items:center; justify-content:center;
  font-weight:900; font-size:28px;
  overflow:hidden;
  box-shadow:0 18px 55px rgba(15,23,42,.12);
  border:1px solid rgba(15,23,42,.14);
  background: linear-gradient(135deg, rgba(37,99,235,.95), rgba(56,189,248,.85));
}
.profileInfo h3{ margin:0; font-size:18px; }
.bio{ margin:8px 0 0; color:rgba(15,23,42,.72); font-size:13px; }
.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
.miniList{ margin-top:12px; display:grid; gap:10px; }
.miniItem{ display:flex; justify-content:space-between; border-top:1px solid rgba(15,23,42,.10); padding-top:10px; }
.miniItem:first-child{ border-top:none; padding-top:0; }
.miniActions{ margin-top:12px; display:flex; gap:10px; flex-wrap:wrap; }

.profileTabs{
  border-radius:18px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.04);
  padding:14px;
}
.hint{ margin:8px 0 0; opacity:.75; font-size:12px; }

.details{ display:grid; gap:10px; }
.dRow{ display:grid; grid-template-columns: 140px 1fr; gap:10px; padding:10px 0; border-top:1px solid rgba(15,23,42,.10); }
.dRow:first-child{ border-top:none; padding-top:0; }
.dKey{ opacity:.75; font-size:12px; }
.dVal{ font-size:13px; }
.searchSnippet{margin-top:8px;font-size:13px;line-height:1.45;color:#334155;background:rgba(148,163,184,.10);padding:8px 10px;border-radius:12px}
.searchReason{margin-top:6px;font-size:12px;line-height:1.45;color:#475569}
.searchMetaLine{margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:#1e3a8a}
.searchBadge{display:inline-flex;align-items:center;padding:4px 8px;border-radius:999px;background:rgba(37,99,235,.12);border:1px solid rgba(37,99,235,.18);font-weight:800}</style>


