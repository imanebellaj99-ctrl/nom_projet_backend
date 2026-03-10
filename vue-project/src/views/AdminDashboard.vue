<template>
  <div class="page">
    <div class="noise" aria-hidden="true"></div>

    <!-- Header -->
    <header class="topbar">
      <div class="brand">
        <div class="logo" aria-hidden="true"></div>
        <div>
          <h1>Administration</h1>
          <p>Gestion des utilisateurs, annonces, notifications et statistiques</p>
        </div>
      </div>

      <div class="right">
        <div class="pill">
          👑 {{ me.role || who }}
          <span v-if="me.email" class="muted">• {{ me.email }}</span>
        </div>
        <button class="btn ghost" @click="logout">Se déconnecter</button>
      </div>
    </header>

    <main class="layout">
      <!-- Sidebar -->
      <aside class="side">
        <button class="nav" :class="{ active: tab === 'home' }" @click="tab = 'home'">
          🏠 Tableau de bord
        </button>

        <button class="nav" :class="{ active: tab === 'users' }" @click="tab = 'users'">
          👥 Utilisateurs
        </button>

        <button class="nav" :class="{ active: tab === 'annonces' }" @click="tab = 'annonces'">
          📢 Annonces
        </button>

        <button class="nav" :class="{ active: tab === 'notifs' }" @click="tab = 'notifs'">
          🔔 Notifications
          <span v-if="unreadCount > 0" class="badgeMini">{{ unreadCount }}</span>
        </button>

        <button class="nav" :class="{ active: tab === 'stats' }" @click="tab = 'stats'">
          📊 Statistiques
        </button>

        <button class="nav" :class="{ active: tab === 'profil' }" @click="tab = 'profil'">
          🧑‍💼 Profil
        </button>

        <div class="miniCard">
          <div class="miniTitle">Raccourcis</div>
          <button class="miniBtn" @click="tab='users'; openCreateUser()">➕ Ajouter un utilisateur</button>
          <button class="miniBtn" @click="tab='annonces'; focusAnnonceTitle()">📝 Publier une annonce</button>
          <button class="miniBtn" @click="markAllNotifsRead()">✅ Tout marquer lu</button>
        </div>

        <transition name="fade">
          <div v-if="message" class="toast">✦ {{ message }}</div>
        </transition>
      </aside>

      <!-- Content -->
      <section class="content">

        <!-- HOME -->
        <section class="panel" v-if="tab === 'home'">
          <div class="panelHead">
            <h2>🏠 Tableau de bord</h2>
            <div class="panelRight">
              <button class="btn ghost" @click="refreshHome">🔄 Actualiser</button>
            </div>
          </div>

          <section class="overviewGrid">
            <div class="card kpi">
              <div class="kTop"><span>👥</span><span>Utilisateurs</span></div>
              <div class="kValue">
                Étudiants: <strong>{{ stats.counts.etudiants ?? "—" }}</strong>
                <span class="sep">•</span>
                Encadrants: <strong>{{ stats.counts.encadrants ?? "—" }}</strong>
              </div>
              <div class="kHint">Créer / modifier / supprimer</div>
            </div>

            <div class="card kpi">
              <div class="kTop"><span>📢</span><span>Annonces</span></div>
              <div class="kValue">Total: <strong>{{ stats.counts.annonces ?? "—" }}</strong></div>
              <div class="kHint">Publication et suivi</div>
            </div>

            <div class="card kpi">
              <div class="kTop"><span>🔔</span><span>Notifications</span></div>
              <div class="kValue">
                Total: <strong>{{ stats.counts.notifications ?? "—" }}</strong>
                <span class="sep">•</span>
                Non lues: <strong>{{ unreadCount }}</strong>
              </div>
              <div class="kHint">Alertes liées au système</div>
            </div>

            <div class="card kpi">
              <div class="kTop"><span>📄</span><span>Rapports</span></div>
              <div class="kValue">Total: <strong>{{ stats.counts.rapports ?? "—" }}</strong></div>
              <div class="kHint">Suivi par statut</div>
            </div>
          </section>

          <div class="grid2">
            <div class="glass">
              <div class="sectionTitleRow">
                <h3>📢 Dernières annonces</h3>
                <button class="btn ghost small" @click="tab='annonces'">Ouvrir</button>
              </div>

              <div v-if="annoncesLoading" class="subLoading">⏳ Chargement…</div>
              <div v-else class="list">
                <div class="item" v-for="a in annoncesPreview" :key="a.id_annonce">
                  <div class="itemTitle">{{ a.titre_annonce }}</div>
                  <div class="itemMeta">{{ fmtDate(a.date_annonce) }}</div>
                  <div class="itemBody">{{ a.text_annonce }}</div>
                </div>
                <div v-if="annoncesPreview.length===0" class="empty">Aucune annonce.</div>
              </div>
            </div>

            <div class="glass">
              <div class="sectionTitleRow">
                <h3>🔔 Dernières notifications</h3>
                <button class="btn ghost small" @click="tab='notifs'">Ouvrir</button>
              </div>

              <div v-if="notifsLoading" class="subLoading">⏳ Chargement…</div>
              <div v-else class="list">
                <div class="item" v-for="n in notifsPreview" :key="n.id">
                  <div class="itemTitle">
                    {{ n.title }}
                    <span class="pillMini" :class="n.lu ? 'ok' : 'warn'">
                      {{ n.lu ? "Lue" : "Non lue" }}
                    </span>
                  </div>
                  <div class="itemMeta">{{ fmtDate(n.time) }}</div>
                </div>
                <div v-if="notifsPreview.length===0" class="empty">Aucune notification.</div>
              </div>
            </div>
          </div>
        </section>

        <!-- USERS -->
        <section class="panel" v-else-if="tab === 'users'">
          <div class="panelHead">
            <h2>👥 Gestion des utilisateurs</h2>

            <div class="panelRight">
              <select class="input slim" v-model="usersKind" @change="usersOffset=0; loadUsers()">
                <option value="etudiants">Étudiants</option>
                <option value="encadrants">Encadrants</option>
              </select>

              <input
                class="input slim"
                v-model="usersQuery"
                placeholder="Recherche (email, nom, code...)"
                @keyup.enter="usersOffset=0; loadUsers()"
              />

              <button class="btn" @click="openCreateUser">➕ Ajouter</button>
            </div>
          </div>

          <div v-if="usersError" class="toast">⚠️ {{ usersError }}</div>
          <div v-if="usersLoading" class="glass">⏳ Chargement…</div>

          <div v-else class="glass">
            <div class="tableWrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Email</th>
                    <th>Nom</th>
                    <th>Prénom</th>

                    <template v-if="usersKind==='etudiants'">
                      <th>Code</th>
                      <th>Département</th>
                      <th>Niveau</th>
                      <th>Statut</th>
                    </template>

                    <template v-else>
                      <th>Type</th>
                      <th>Département</th>
                    </template>

                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-for="u in users" :key="u.id">
                    <td class="mono">{{ u.id }}</td>
                    <td class="mono">{{ u.email }}</td>
                    <td>{{ u.nom || "—" }}</td>
                    <td>{{ u.prenom || "—" }}</td>

                    <template v-if="usersKind==='etudiants'">
                      <td class="mono">{{ u.code || "—" }}</td>
                      <td>{{ u.departement || u.filiere || "—" }}</td>
                      <td>{{ u.niveau || "—" }}</td>
                      <td>
                        <span class="pillMini" :class="(u.statut||'').toLowerCase()==='actif' ? 'ok' : 'warn'">
                          {{ u.statut || "—" }}
                        </span>
                      </td>
                    </template>

                    <template v-else>
                      <td>{{ u.type || "—" }}</td>
                      <td>{{ u.departement || "—" }}</td>
                    </template>

                    <td class="actionsCell">
                      <button class="btn ghost small" @click="openEditUser(u)">✏️</button>
                      <button class="btn ghost small" @click="removeUser(u)">🗑️</button>
                    </td>
                  </tr>

                  <tr v-if="users.length===0">
                    <td :colspan="usersKind==='etudiants' ? 9 : 7" class="emptyRow">Aucun résultat.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="pager">
              <button class="btn ghost small" @click="prevPage">⬅️</button>
              <div class="muted">{{ usersRangeStart }}–{{ usersRangeEnd }} / {{ usersTotal }}</div>
              <button class="btn ghost small" @click="nextPage">➡️</button>
            </div>
          </div>

          <!-- Modal create/edit -->
          <div v-if="userModalOpen" class="modalBackdrop" @click.self="userModalOpen=false">
            <div class="modal">
              <div class="modalHead">
                <h3 style="margin:0;">
                  {{ userEditing ? "Modifier" : "Créer" }}
                  {{ usersKind==='etudiants' ? "un étudiant" : "un encadrant" }}
                </h3>
                <button class="btn ghost small" @click="userModalOpen=false">✕</button>
              </div>

              <div class="form2 twoCols">
                <div>
                  <label class="lab">Nom *</label>
                  <input class="input" v-model="userForm.nom" />
                </div>

                <div>
                  <label class="lab">Prénom *</label>
                  <input class="input" v-model="userForm.prenom" />
                </div>

                <div class="full">
                  <label class="lab">Email *</label>
                  <input class="input" v-model="userForm.email" />
                </div>

                <div class="full">
                  <label class="lab">
                    {{ userEditing ? "Nouveau mot de passe (optionnel)" : "Mot de passe *" }}
                  </label>
                  <input class="input" type="password" v-model="userForm.password" />
                </div>

                <template v-if="usersKind==='etudiants'">
                  <div>
                    <label class="lab">Code étudiant *</label>
                    <input class="input" v-model="userForm.code" />
                  </div>

                  <div>
                    <label class="lab">Niveau</label>
                    <input class="input" v-model="userForm.niveau" />
                  </div>

                  <div class="full">
                    <label class="lab">Département *</label>

                    <div class="deptRow">
                      <select class="input" v-model="userForm.departement">
                        <option value="" disabled>Choisir un département…</option>
                        <option v-for="d in departements" :key="d" :value="d">{{ d }}</option>
                      </select>

                      <div class="deptAdd">
                        <input class="input" v-model="newDepartement" placeholder="Créer un nouveau département…" />
                        <button class="btn ghost" type="button" @click="createDepartement">Créer</button>
                      </div>
                    </div>
                    <div class="hint">Tu peux sélectionner un département existant, ou en créer un nouveau.</div>
                  </div>

                  <div class="full">
                    <label class="lab">Statut *</label>
                    <select class="input" v-model="userForm.statut">
                      <option value="Actif">Actif</option>
                      <option value="Inactif">Inactif</option>
                      <option value="Suspendu">Suspendu</option>
                    </select>
                  </div>
                </template>

                <template v-else>
                  <div class="full">
                    <label class="lab">Type</label>
                    <input class="input" v-model="userForm.type" placeholder="Interne / Externe / Prof…" />
                  </div>

                  <div class="full">
                    <label class="lab">Département *</label>

                    <div class="deptRow">
                      <select class="input" v-model="userForm.departement">
                        <option value="" disabled>Choisir un département…</option>
                        <option v-for="d in departements" :key="d" :value="d">{{ d }}</option>
                      </select>

                      <div class="deptAdd">
                        <input class="input" v-model="newDepartement" placeholder="Ajouter un département…" />
                        <button class="btn ghost" type="button" @click="createDepartement">Ajouter</button>
                      </div>
                    </div>
                  </div>
                </template>

                <div class="full actionsRow">
                  <button class="btn" @click="saveUser">💾 Enregistrer</button>
                  <button class="btn ghost" @click="userModalOpen=false">Annuler</button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- ANNONCES -->
        <section class="panel" v-else-if="tab === 'annonces'">
          <div class="panelHead">
            <h2>📢 Annonces</h2>
            <div class="panelRight">
              <button class="btn ghost" @click="loadAnnonces">🔄 Actualiser</button>
            </div>
          </div>

          <div class="grid2">
            <div class="glass">
              <h3>Publier une annonce</h3>

              <div class="form">
                <input ref="annonceTitleRef" class="input" v-model="annonce.titre" placeholder="Titre" />
                <textarea class="input" rows="6" v-model="annonce.contenu" placeholder="Contenu"></textarea>
                <button class="btn" @click="publishAnnonce">Publier</button>
              </div>
            </div>

            <div class="glass">
              <div class="sectionTitleRow">
                <h3>Historique</h3>
                <div class="muted">Total: {{ stats.counts.annonces ?? "—" }}</div>
              </div>

              <div v-if="annoncesError" class="toast">⚠️ {{ annoncesError }}</div>
              <div v-if="annoncesLoading" class="subLoading">⏳ Chargement…</div>

              <div v-else class="list">
                <div class="item" v-for="a in annoncesList" :key="a.id_annonce">
                  <div class="itemTitle">{{ a.titre_annonce }}</div>
                  <div class="itemMeta">{{ fmtDate(a.date_annonce) }}</div>
                  <div class="itemBody">{{ a.text_annonce }}</div>
                </div>

                <div v-if="annoncesList.length===0" class="empty">Aucune annonce.</div>
              </div>
            </div>
          </div>
        </section>

        <!-- NOTIFS -->
        <section class="panel" v-else-if="tab === 'notifs'">
          <div class="panelHead">
            <h2>🔔 Notifications</h2>

            <div class="panelRight">
              <label class="switch slimSwitch">
                <input type="checkbox" v-model="notifsOnlyUnread" @change="loadNotifs" />
                <span>Non lues seulement</span>
              </label>

              <button class="btn" @click="markAllNotifsRead">✅ Tout lu</button>
              <button class="btn ghost" @click="loadNotifs">🔄 Actualiser</button>
            </div>
          </div>

          <div v-if="notifsError" class="toast">⚠️ {{ notifsError }}</div>
          <div v-if="notifsLoading" class="glass">⏳ Chargement…</div>

          <div v-else class="glass">
            <div class="sectionTitleRow">
              <h3>Liste</h3>
              <div class="muted">Total : {{ notifsTotal }}</div>
            </div>

            <div class="list">
              <div class="item" v-for="n in notifs" :key="n.id">
                <div class="itemTitle">
                  {{ n.title }}
                  <span class="pillMini" :class="n.lu ? 'ok' : 'warn'">
                    {{ n.lu ? "Lue" : "Non lue" }}
                  </span>
                </div>
                <div class="itemMeta">{{ fmtDate(n.time) }}</div>

                <div class="rowActions" style="margin-top:10px;">
                  <button v-if="!n.lu" class="btn ghost small" @click="markNotifRead(n.id)">
                    ✅ Marquer lue
                  </button>
                </div>
              </div>

              <div v-if="notifs.length===0" class="empty">Aucune notification.</div>
            </div>
          </div>
        </section>

        <!-- STATS -->
        <section class="panel" v-else-if="tab === 'stats'">
          <div class="panelHead">
            <h2>📊 Statistiques</h2>
            <button class="btn ghost" @click="loadStats">🔄 Actualiser</button>
          </div>

          <div v-if="statsLoading" class="glass">⏳ Chargement…</div>

          <div v-else class="grid2">
            <div class="glass">
              <h3>Indicateurs</h3>

              <div class="kpiLine"><span>Admins</span><strong>{{ stats.counts.admins ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Étudiants</span><strong>{{ stats.counts.etudiants ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Encadrants</span><strong>{{ stats.counts.encadrants ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Entreprises</span><strong>{{ stats.counts.entreprises ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Annonces</span><strong>{{ stats.counts.annonces ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Rapports</span><strong>{{ stats.counts.rapports ?? "—" }}</strong></div>
              <div class="kpiLine"><span>Notifications</span><strong>{{ stats.counts.notifications ?? "—" }}</strong></div>
            </div>

            <div class="glass">
              <h3>Top recherches</h3>
              <p v-if="stats.topSearches.length===0" class="empty">Aucune donnée.</p>

              <div class="list" v-else>
                <div class="item" v-for="(r,i) in stats.topSearches" :key="i">
                  <div class="itemTitle">{{ r.term }}</div>
                  <div class="itemMeta">{{ r.cnt }} recherche(s)</div>
                </div>
              </div>

              <h3 style="margin-top:14px;">Rapports par statut</h3>
              <p v-if="stats.rapportsByStatus.length===0" class="empty">Aucune donnée.</p>

              <div class="list" v-else>
                <div class="item" v-for="(r,i) in stats.rapportsByStatus" :key="i">
                  <div class="itemTitle">{{ r.status }}</div>
                  <div class="itemMeta">{{ r.cnt }} rapport(s)</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- PROFIL -->
        <section class="panel" v-else>
          <div class="panelHead">
            <h2>🧑‍💼 Profil</h2>
            <div class="panelRight">
              <div class="badge">Complétion : <strong>{{ completion }}%</strong></div>
              <button class="btn ghost" @click="randomizeAvatar">✨ Nouveau style</button>
            </div>
          </div>

          <section class="profileGrid">
            <div class="profileCard">
              <div class="avatarWrap">
                <div class="avatar" :style="avatarStyle">
                  <span v-if="!profile.avatarDataUrl">{{ initials }}</span>
                  <img v-else :src="profile.avatarDataUrl" alt="avatar" />
                </div>

                <label class="upload">
                  📷 Changer photo
                  <input type="file" accept="image/*" @change="onAvatarFile" />
                </label>
              </div>

              <div class="profileInfo">
                <div class="nameLine">
                  <h3>{{ profile.fullName || "Admin" }}</h3>
                  <span class="tag">ADMIN</span>
                </div>
                <p class="bio">{{ profile.bio || "Renseigne une courte bio professionnelle." }}</p>

                <div class="miniList">
                  <div class="miniItem"><span>Email</span><strong class="mono">{{ profile.email || me.email || "—" }}</strong></div>
                  <div class="miniItem"><span>Téléphone</span><strong class="mono">{{ profile.phone || "—" }}</strong></div>
                </div>

                <div class="miniActions">
                  <button class="btn ghost" @click="copyText(me.email || profile.email)">📋 Copier email</button>
                  <button class="btn ghost" @click="copyText(String(me.id || ''))">📋 Copier ID</button>
                </div>
              </div>
            </div>

            <div class="profileTabs">
              <div class="tabBar">
                <button class="tab" :class="{active: profileTab==='infos'}" @click="profileTab='infos'">📝 Infos</button>
                <button class="tab" :class="{active: profileTab==='prefs'}" @click="profileTab='prefs'">⚙️ Préférences</button>
                <button class="tab" :class="{active: profileTab==='security'}" @click="profileTab='security'">🔐 Sécurité</button>
              </div>

              <div class="tabPanel" v-if="profileTab==='infos'">
                <h3>Informations</h3>

                <div class="form2">
                  <div>
                    <label class="lab">Nom complet</label>
                    <input class="input" v-model="profile.fullName" placeholder="Ex: Imane Bellaj" />
                  </div>

                  <div>
                    <label class="lab">Email</label>
                    <input class="input" v-model="profile.email" placeholder="admin@test.com" />
                  </div>

                  <div>
                    <label class="lab">Téléphone</label>
                    <input class="input" v-model="profile.phone" placeholder="+212 ..." />
                  </div>

                  <div class="full">
                    <label class="lab">Bio</label>
                    <textarea class="input" rows="4" v-model="profile.bio" placeholder="Une phrase pro..."></textarea>
                  </div>

                  <div class="full actionsRow">
                    <button class="btn" @click="saveProfile">💾 Enregistrer</button>
                    <button class="btn ghost" @click="resetProfile">↩️ Annuler</button>
                  </div>
                </div>
              </div>

              <div class="tabPanel" v-else-if="profileTab==='prefs'">
                <h3>Préférences</h3>

                <div class="prefs">
                  <label class="switch">
                    <input type="checkbox" v-model="prefs.emailNotifs" />
                    <span>📩 Notifications par email</span>
                  </label>

                  <label class="switch">
                    <input type="checkbox" v-model="prefs.compactMode" />
                    <span>🧩 Mode compact</span>
                  </label>

                  <div class="full actionsRow">
                    <button class="btn" @click="savePrefs">💾 Sauvegarder</button>
                    <button class="btn ghost" @click="resetPrefs">↩️ Réinitialiser</button>
                  </div>
                </div>
              </div>

              <div class="tabPanel" v-else>
                <h3>Sécurité</h3>
                <p class="hint" style="margin-top:-6px;">Mettre à jour ton mot de passe (sécurisé).</p>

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
          </section>
        </section>

      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

/* ---------------- UI state ---------------- */
const tab = ref("home");
const message = ref("");
const profileTab = ref("infos");

// Sécurité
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

function toast(t) {
  message.value = t;
  setTimeout(() => (message.value = ""), 1800);
}

/* ---------------- Session helpers ---------------- */
function getToken() {
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}
function getRole() {
  return localStorage.getItem("role") || sessionStorage.getItem("role") || "";
}
const who = computed(() => getRole() || "ADMIN");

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

/* ---------------- API helpers ---------------- */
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

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}

  if (!res.ok) throw new Error(data?.error || text || "Erreur API");
  return data;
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

const apiPost = (p, b) => apiSend("POST", p, b);
const apiPut  = (p, b) => apiSend("PUT", p, b);
const apiDel  = (p)    => apiSend("DELETE", p);

/* ---------------- Utils ---------------- */
function fmtDate(d) {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleString("fr-FR", { year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit" });
}

/* ---------------- /me ---------------- */
const me = reactive({ id: null, role: "", email: "" });

async function loadMe() {
  const data = await apiGet("/me");
  const payload = data.me || data;
  me.id = payload.id ?? null;
  me.role = payload.role ?? "";
  me.email = payload.email ?? "";

  if (!profile.email) profile.email = me.email || "";
}

/* ---------------- Stats ---------------- */
const statsLoading = ref(false);
const stats = reactive({
  counts: { admins:null, etudiants:null, encadrants:null, entreprises:null, annonces:null, rapports:null, notifications:null },
  topSearches: [],
  rapportsByStatus: [],
});

async function loadStats() {
  statsLoading.value = true;
  try {
    const data = await apiGet("/admin/stats");
    stats.counts = data.counts || stats.counts;
    stats.topSearches = data.topSearches || [];
    stats.rapportsByStatus = data.rapportsByStatus || [];
  } catch (e) {
    toast("❌ " + e.message);
  } finally {
    statsLoading.value = false;
  }
}

/* ---------------- Annonces ---------------- */
const annonce = reactive({ titre: "", contenu: "" });
const annoncesLoading = ref(false);
const annoncesError = ref("");
const annoncesList = ref([]);

const annonceTitleRef = ref(null);
function focusAnnonceTitle() {
  setTimeout(() => annonceTitleRef.value?.focus?.(), 50);
}

const annoncesPreview = computed(() => annoncesList.value.slice(0, 3));

async function loadAnnonces() {
  annoncesLoading.value = true;
  annoncesError.value = "";
  try {
    const data = await apiGet("/annonces");
    const list = Array.isArray(data) ? data : (data.annonces || data.items || []);
    annoncesList.value = list;
  } catch (e) {
    annoncesError.value = e.message;
  } finally {
    annoncesLoading.value = false;
  }
}

async function publishAnnonce() {
  if (!annonce.titre || !annonce.contenu) return toast("⚠️ Titre et contenu obligatoires");
  try {
    await apiPost("/annonces", {
      titre_annonce: annonce.titre,
      text_annonce: annonce.contenu,
    });
    toast("✅ Annonce publiée");
    annonce.titre = "";
    annonce.contenu = "";
    await loadAnnonces();
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  }
}

/* ---------------- Notifications ---------------- */
const notifsLoading = ref(false);
const notifsError = ref("");
const notifs = ref([]);
const notifsTotal = ref(0);
const notifsOnlyUnread = ref(false);

const unreadCount = computed(() => notifs.value.filter(n => !n.lu).length);
const notifsPreview = computed(() => notifs.value.slice(0, 4));

async function loadNotifs() {
  notifsLoading.value = true;
  notifsError.value = "";
  try {
    const data = await apiGet(`/admin/notifications?limit=50&offset=0&onlyUnread=${notifsOnlyUnread.value ? 1 : 0}`);
    notifs.value = data.items || [];
    notifsTotal.value = data.total || 0;
  } catch (e) {
    notifsError.value = e.message;
  } finally {
    notifsLoading.value = false;
  }
}

async function markNotifRead(id) {
  try {
    await apiPut(`/admin/notifications/${id}/read`, {});
    await loadNotifs();
    await loadStats();
    toast("✅ Notification mise à jour");
  } catch (e) {
    toast("❌ " + e.message);
  }
}

async function markAllNotifsRead() {
  try {
    await apiPut(`/admin/notifications/read-all`, {});
    await loadNotifs();
    await loadStats();
    toast("✅ Notifications marquées comme lues");
  } catch (e) {
    toast("❌ " + e.message);
  }
}

/* ---------------- Users ---------------- */
const usersKind = ref("etudiants"); // "etudiants" | "encadrants"
const usersQuery = ref("");
const usersLoading = ref(false);
const usersError = ref("");
const users = ref([]);
const usersTotal = ref(0);
const usersLimit = ref(10);
const usersOffset = ref(0);

const userModalOpen = ref(false);
const userEditing = ref(false);

const userForm = reactive({
  id: null,
  nom: "",
  prenom: "",
  email: "",
  password: "",

  // etudiant
  code: "",
  niveau: "",
  statut: "Actif",

  // encadrant
  type: "",
  departement: "",
});

const departements = ref([]);
const newDepartement = ref("");

async function loadDepartements() {
  try {
    const data = await apiGet("/departements");
    departements.value = (data?.items || []).map((d) => String(d));
    // fallback au cas où la table n'est pas encore créée
    if (departements.value.length === 0) departements.value = ["Informatique", "Management"];
  } catch (e) {
    departements.value = ["Informatique", "Management"];
  }
}

async function createDepartement() {
  const nom = String(newDepartement.value || "").trim();
  if (!nom) return;
  const data = await apiSend("POST", "/departements", { nom });
  const saved = data?.nom || nom;
  if (!departements.value.includes(saved)) departements.value.push(saved);
  departements.value.sort((a, b) => a.localeCompare(b));
  newDepartement.value = "";
  // si le formulaire encadrant est ouvert, on pré-sélectionne
  if (!userForm.departement) userForm.departement = saved;
}


const usersRangeStart = computed(() => (usersTotal.value > 0 ? usersOffset.value + 1 : 0));
const usersRangeEnd = computed(() => Math.min(usersOffset.value + usersLimit.value, usersTotal.value));

function openCreateUser() {
  userEditing.value = false;
  Object.assign(userForm, {
    id: null, nom: "", prenom: "", email: "", password: "",
    code: "", niveau: "", statut: "Actif",
    type: "", departement: "",
  });
  userModalOpen.value = true;
}

function openEditUser(u) {
  userEditing.value = true;
  Object.assign(userForm, {
    ...u,
    // normalisation: on préfère departement, sinon anciens champs
    departement: u.departement || u.filiere || u.specialite || "",
    password: "",
  });
  userModalOpen.value = true;
}

async function loadUsers() {
  usersLoading.value = true;
  usersError.value = "";
  try {
    const data = await apiGet(`/admin/${usersKind.value}?q=${encodeURIComponent(usersQuery.value)}&limit=${usersLimit.value}&offset=${usersOffset.value}`);
    users.value = data.items || [];
    usersTotal.value = data.total || 0;
  } catch (e) {
    usersError.value = e.message;
  } finally {
    usersLoading.value = false;
  }
}

async function saveUser() {
  if (!userForm.email) return toast("⚠️ Email obligatoire");
  if (!userForm.nom || !userForm.prenom) return toast("⚠️ Nom + prénom obligatoires");
  if (!userEditing.value && !userForm.password) return toast("⚠️ Mot de passe obligatoire");

  if (usersKind.value === "etudiants") {
    if (!userForm.code) return toast("⚠️ Code étudiant obligatoire");
    if (!userForm.statut) return toast("⚠️ Statut obligatoire");
    if (!userForm.departement) return toast("⚠️ Département obligatoire");
  } else {
    if (!userForm.departement) return toast("⚠️ Département obligatoire");
  }

  try {
    const payload = {
      nom: userForm.nom,
      prenom: userForm.prenom,
      email: userForm.email,
      ...(userForm.password ? { password: userForm.password } : {}),

      code: userForm.code,
      // compat: le backend peut accepter filiere/specialite, mais la source de vérité est departement
      departement: userForm.departement,
      filiere: userForm.departement,
      niveau: userForm.niveau,
      statut: userForm.statut,

      type: userForm.type,
      specialite: userForm.departement,
    };

    if (!userEditing.value) {
      await apiPost(`/admin/${usersKind.value}`, payload);
      toast("✅ Utilisateur créé");
    } else {
      await apiPut(`/admin/${usersKind.value}/${userForm.id}`, payload);
      toast("✅ Utilisateur modifié");
    }

    userModalOpen.value = false;
    await loadUsers();
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  }
}

async function removeUser(u) {
  if (!confirm(`Supprimer ${u.email} ?`)) return;
  try {
    await apiDel(`/admin/${usersKind.value}/${u.id}`);
    toast("🗑️ Utilisateur supprimé");
    await loadUsers();
    await loadStats();
  } catch (e) {
    toast("❌ " + e.message);
  }
}

function nextPage() {
  if (usersOffset.value + usersLimit.value >= usersTotal.value) return;
  usersOffset.value += usersLimit.value;
  loadUsers();
}
function prevPage() {
  usersOffset.value = Math.max(0, usersOffset.value - usersLimit.value);
  loadUsers();
}

/* ---------------- Profil (local, sans messages “fake”) ---------------- */
const profile = reactive({
  fullName: "",
  email: "",
  phone: "",
  bio: "",
  avatarDataUrl: "",
  avatarHue: 210,
  avatarHue2: 280,
});

const prefs = reactive({
  emailNotifs: true,
  compactMode: false,
});

const initials = computed(() => {
  const name = (profile.fullName || "Admin").trim();
  const parts = name.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("");
});

const avatarStyle = computed(() => ({
  background: `linear-gradient(135deg, hsl(${profile.avatarHue} 90% 55%), hsl(${profile.avatarHue2} 90% 55%))`,
}));

const completion = computed(() => {
  const fields = [profile.fullName, profile.email || me.email, profile.phone, profile.bio, profile.avatarDataUrl];
  const filled = fields.filter(v => String(v || "").trim().length > 0).length;
  return Math.round((filled / fields.length) * 100);
});

function randomizeAvatar() {
  profile.avatarHue = Math.floor(Math.random() * 360);
  profile.avatarHue2 = (profile.avatarHue + 60 + Math.floor(Math.random() * 120)) % 360;
  toast("✨ Style mis à jour");
}

function onAvatarFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    profile.avatarDataUrl = String(reader.result || "");
    toast("✅ Photo mise à jour");
  };
  reader.readAsDataURL(file);
}

function saveProfile() {
  localStorage.setItem("admin_profile", JSON.stringify({
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    bio: profile.bio,
    avatarDataUrl: profile.avatarDataUrl,
    avatarHue: profile.avatarHue,
    avatarHue2: profile.avatarHue2,
  }));
  toast("✅ Profil enregistré");
}

function loadProfileFromLocal() {
  const raw = localStorage.getItem("admin_profile");
  if (!raw) return;
  try {
    const p = JSON.parse(raw);
    profile.fullName = p.fullName || "";
    profile.email = p.email || "";
    profile.phone = p.phone || "";
    profile.bio = p.bio || "";
    profile.avatarDataUrl = p.avatarDataUrl || "";
    profile.avatarHue = p.avatarHue ?? 210;
    profile.avatarHue2 = p.avatarHue2 ?? 280;
  } catch {}
}

function resetProfile() {
  loadProfileFromLocal();
  toast("↩️ Modifications annulées");
}

function savePrefs() {
  localStorage.setItem("admin_prefs", JSON.stringify(prefs));
  toast("✅ Préférences sauvegardées");
}

function loadPrefs() {
  const raw = localStorage.getItem("admin_prefs");
  if (!raw) return;
  try {
    const p = JSON.parse(raw);
    prefs.emailNotifs = p.emailNotifs ?? true;
    prefs.compactMode = p.compactMode ?? false;
  } catch {}
}

function resetPrefs() {
  loadPrefs();
  toast("↩️ Préférences réinitialisées");
}

async function copyText(text) {
  if (!text) return toast("⚠️ Rien à copier");
  try {
    await navigator.clipboard.writeText(text);
    toast("📋 Copié");
  } catch {
    toast("⚠️ Copie impossible");
  }
}

/* ---------------- Tab watch + boot ---------------- */
async function refreshHome() {
  await loadStats();
  await loadAnnonces();
  await loadNotifs();
  toast("✅ Données actualisées");
}

watch(tab, (t) => {
  if (t === "home") refreshHome();
  if (t === "users") loadUsers();
  if (t === "annonces") loadAnnonces();
  if (t === "notifs") loadNotifs();
  if (t === "stats") loadStats();
});

onMounted(async () => {
  await loadDepartements();
  const role = getRole();
  const token = getToken();
  if (!token || role !== "ADMIN") return router.push("/login");

  loadPrefs();
  loadProfileFromLocal();

  try { await loadMe(); } catch {}
  await refreshHome();
});
</script>

<style scoped>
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
  display:flex; align-items:center; justify-content:space-between;
}
.nav.active{ border-color: rgba(56,189,248,.35); }
.nav:hover{ background:rgba(37,99,235,.055); }

.badgeMini{
  padding:4px 8px;
  border-radius:999px;
  background:rgba(29,78,216,.22);
  border:1px solid rgba(29,78,216,.35);
  font-size:12px;
  font-weight:900;
}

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

.panel{
  border-radius:16px; padding:14px;
  background:rgba(255,255,255,.92);
  border:1px solid rgba(15,23,42,.12);
  backdrop-filter: blur(12px);
  box-shadow:0 18px 60px rgba(15,23,42,.10);
}
.panelHead{ display:flex; justify-content:space-between; align-items:center; gap:10px; }
.panelHead h2{ margin:0; font-size:14px; }
.panelRight{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; }

.overviewGrid{
  display:grid;
  grid-template-columns: repeat(4, 1fr);
  gap:12px;
  margin-top:12px;
}
@media(max-width:1100px){ .overviewGrid{ grid-template-columns: repeat(2,1fr);} }
@media(max-width:560px){ .overviewGrid{ grid-template-columns:1fr;} }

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
.sep{ margin:0 8px; opacity:.5; }

.grid2{ margin-top:12px; display:grid; grid-template-columns: repeat(2,1fr); gap:12px; }
@media(max-width:900px){ .grid2{ grid-template-columns:1fr; } }

.glass{
  border-radius:16px; padding:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.04);
}
.glass h3{ margin:0 0 6px; font-size:14px; }
.subLoading{ opacity:.75; padding:10px 0; }

.sectionTitleRow{
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:10px;
  margin-bottom:8px;
}
.empty{ opacity:.7; padding:14px 0; }

.form{ display:grid; gap:10px; margin-top:10px; }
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

.list{ display:grid; gap:10px; margin-top:10px; }
.item{
  padding:12px; border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
}
.itemTitle{ font-weight:900; font-size:13px; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.itemMeta{ margin-top:4px; font-size:12px; color:rgba(15,23,42,.6); }
.itemBody{ margin-top:8px; opacity:.85; white-space:pre-wrap; }

.kpiLine{
  display:flex; justify-content:space-between;
  padding:10px 0;
  border-top:1px solid rgba(15,23,42,.10);
}
.kpiLine:first-of-type{ border-top:none; }

.pillMini{
  padding:4px 10px;
  border-radius:999px;
  font-size:12px;
  font-weight:900;
  border:1px solid rgba(15,23,42,.14);
  background:rgba(15,23,42,.04);
}
.pillMini.ok{
  border-color: rgba(56,189,248,.35);
  background: rgba(56,189,248,.14);
}
.pillMini.warn{
  border-color: rgba(29,78,216,.35);
  background: rgba(29,78,216,.14);
}

/* USERS table */
.tableWrap{ overflow:auto; border-radius:14px; border:1px solid rgba(15,23,42,.12); }
.table{ width:100%; border-collapse:collapse; font-size:13px; }
.table th, .table td{ padding:10px 12px; border-bottom:1px solid rgba(15,23,42,.08); text-align:left; }
.table th{ opacity:.8; font-size:12px; }
.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
.actionsCell{ display:flex; gap:8px; }
.emptyRow{ opacity:.7; padding:14px; }

.pager{
  display:flex; align-items:center; justify-content:flex-end; gap:10px;
  margin-top:10px;
}

/* Modal */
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
.modalHead{ display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; }

/* Forms grid */
.form2{ margin-top:12px; display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; }
.form2 .full{ grid-column: 1 / -1; }
.form2.twoCols{ grid-template-columns: repeat(2, 1fr); }
.lab{ display:block; font-size:12px; opacity:.8; margin-bottom:6px; }
.actionsRow{ display:flex; gap:10px; flex-wrap:wrap; }

.rowActions{ display:flex; gap:10px; flex-wrap:wrap; }

/* Switch */
.switch{
  display:flex; align-items:center; gap:10px;
  padding:12px; border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
}
.slimSwitch{ padding:10px 12px; }

/* Profil */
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
}
.avatar img{ width:100%; height:100%; object-fit:cover; }

.upload{
  border:1px dashed rgba(255,255,255,.18);
  background:rgba(255,255,255,.92);
  padding:10px 12px; border-radius:14px;
  cursor:pointer;
  font-size:12px;
}
.upload input{ display:none; }

.profileInfo .nameLine{ display:flex; gap:10px; align-items:center; justify-content:space-between; }
.profileInfo h3{ margin:0; font-size:18px; }
.tag{
  font-size:12px;
  padding:6px 10px; border-radius:999px;
  border:1px solid rgba(56,189,248,.25);
  background:rgba(56,189,248,.10);
}
.bio{
  margin:8px 0 0;
  color:rgba(15,23,42,.72);
  font-size:13px;
}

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
.tabBar{
  display:flex; gap:10px; flex-wrap:wrap;
  padding-bottom:12px;
  border-bottom:1px solid rgba(15,23,42,.10);
}
.tab{
  padding:10px 12px; border-radius:14px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(255,255,255,.92);
  color:#0f172a; cursor:pointer;
}
.tab.active{ border-color: rgba(56,189,248,.35); }
.tabPanel{ margin-top:12px; }
.badge{
  padding:8px 10px; border-radius:999px;
  border:1px solid rgba(15,23,42,.12);
  background:rgba(15,23,42,.02);
  font-size:12px;
}


/* Departement picker */
.deptRow{
  display:flex;
  flex-direction:column;
  gap:10px;
}
.deptAdd{
  display:flex;
  gap:10px;
  align-items:center;
}
.deptAdd .input{ flex:1; }
.hint{
  margin-top:6px;
  font-size:12px;
  color: rgba(15,23,42,.72);
}
</style>
