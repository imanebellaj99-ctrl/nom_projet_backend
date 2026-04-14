<template>
 <div class="page">
 <div class="noise" aria-hidden="true"></div>

 <!-- Header -->
 <header class="topbar">
 <div class="brand">
 <div class="logo" aria-hidden="true"></div>
 <div>
 <h1>Dashboard Étudiant</h1>
 <p>Rapports • Annonces • Notifications • Chatbot • Profil</p>
 </div>
 </div>

 <div class="right">
 <div class="pill">
 {{ me.role || "ETUDIANT" }}
 <span v-if="me.email" class="muted">• {{ me.email }}</span>
 </div>
 <button class="btn ghost" @click="logout">Se déconnecter</button>
 </div>
 </header>

 <main class="layout">
 <!-- Sidebar -->
 <aside class="side">
 <button class="nav" :class="{active: tab==='rapports'}" @click="tab='rapports'">Mes rapports</button>
 <button class="nav" :class="{active: tab==='biblio'}" @click="tab='biblio'">Bibliothèque (Département)</button>
 <button class="nav" :class="{active: tab==='annonces'}" @click="tab='annonces'">Annonces</button>
 <button class="nav" :class="{active: tab==='notifs'}" @click="tab='notifs'">Notifications</button>
 <button class="nav" :class="{active: tab==='messages'}" @click="tab='messages'">Messagerie</button>
 <button class="nav" :class="{active: tab==='chat'}" @click="tab='chat'">Chatbot</button>
 <button class="nav" :class="{active: tab==='profil'}" @click="tab='profil'">Profil</button>

 <div class="miniCard">
 <div class="miniTitle">Actions rapides</div>
 <button class="miniBtn" @click="openCreateRapport">Déposer un rapport</button>
 <button class="miniBtn" @click="loadAll">Actualiser</button>
 </div>

 <transition name="fade">
 <div v-if="message" class="toast">{{ message }}</div>
 </transition>
 </aside>

 <!-- Content -->
 <section class="content">
 <!-- Overview -->
 <section class="overview" v-if="tab !== 'profil'">
 <div class="card">
 <div class="kTop"><span></span><span>Rapports</span></div>
 <div class="kValue">{{ rapportsTotal || 0 }} rapport(s)</div>
 <div class="kHint">Déposer • Suivre statut • Consulter feedback</div>
 </div>

 <div class="card">
 <div class="kTop"><span></span><span>Annonces</span></div>
 <div class="kValue">{{ annonces.length }} annonce(s)</div>
 <div class="kHint">Publié par l’Admin</div>
 </div>

 <div class="card">
 <div class="kTop"><span></span><span>Notifications</span></div>
 <div class="kValue">{{ notifsUnread }} non lue(s)</div>
 <div class="kHint">Alertes système / suivi</div>
 </div>

 <div class="card">
 <div class="kTop"><span></span><span>Chatbot</span></div>
 <div class="kValue">Aide rédaction & plateforme</div>
 <div class="kHint">IA via OpenRouter (modèle gratuit)</div>
 </div>
 </section>

 <!-- RAPPORTS -->
 <section class="panel" v-if="tab==='rapports'">
 <div class="panelHead">
 <h2>Mes rapports</h2>

 <div class="panelRight">
 <input
 class="input slim"
 v-model="rapportsQuery"
 placeholder="Recherche IA par sujet : ex. diagnostic médical, réseau neuronal…"
 @keyup.enter="rapportsOffset=0; loadRapports()"
 />
 <button class="btn ghost" @click="rapportsOffset=0; loadRapports()">Rechercher</button>
 <button class="btn" @click="openCreateRapport">Déposer</button>
 </div>
 </div>

 <!-- Smart keyword chips -->
 <div v-if="searchSuggestions.length" class="suggestionBar">
   <div class="suggestionMeta">
     <span class="suggestionLabel">Recherche IA avancée</span>
     <span class="muted" style="font-size:11px">Recherche enrichie par le contenu et le thème du rapport</span>
   </div>
   <div class="suggestionChips">
     <button
       v-for="kw in searchSuggestions"
       :key="kw"
       class="chip chipBtn"
       :class="{ active: rapportsQuery === kw }"
       @click="applySearchSuggestion(kw)"
     >{{ kw }}</button>
   </div>
 </div>

 <div v-if="rapportsError" class="toast">{{ rapportsError }}</div>
 <div v-if="rapportsLoading" class="glass"> Chargement...</div>

 <div v-else class="glass">
 <div v-if="rapportsQuery" class="searchBanner">
 <strong>Recherche avancée activée</strong> — métadonnées + texte interne du PDF + classement IA
 </div>
 <div class="tableWrap">
 <table class="table">
 <thead>
 <tr>
 <th>ID</th>
 <th>Titre</th>
 <th>Encadrant</th>
 <th>Statut</th>
 <th>Dépôt</th>
 <th>Actions</th>
 </tr>
 </thead>

 <tbody>
 <tr v-for="r in rapports" :key="r.id">
 <td class="mono">{{ r.id }}</td>
 <td>
 <div style="font-weight:900">{{ r.titre }}</div>
 <div class="muted" style="margin-top:4px">
 {{ r.type_rapport }} • Format: {{ r.format_academique }}
 </div>
 <div v-if="r.search?.snippet" class="searchSnippet">{{ r.search.snippet }}</div>
 <div v-if="r.search?.pages?.length" class="searchPages">Pages trouvées : {{ r.search.pages.join(', ') }}</div>
 <div v-if="r.search?.reason" class="searchReason">{{ r.search.reason }}</div>
 <div v-if="r.search?.relevance_label" class="searchMetaLine">
 <span class="searchBadge">{{ r.search.relevance_label }}</span>
 <span v-if="r.search?.scores?.final">Score: {{ Number(r.search.scores.final).toFixed(1) }}</span>
 <span v-if="r.search?.extraction_fallback">Fallback m�tadonn�es</span>
 </div>
 </td>
 <td>
 {{ r.encadrant?.prenom }} {{ r.encadrant?.nom }}
 <div class="muted" style="margin-top:4px">{{ r.encadrant?.type || "—" }}</div>
 </td>
 <td>
 <span class="chip" :class="chipClass(r.statut_rapport)">
 {{ labelStatut(r.statut_rapport) }}
 </span>
 </td>
 <td class="mono">{{ fmtDate(r.date_depot) }}</td>
 <td class="actionsCell">
 <button class="btn ghost small" @click="openRapportDetails(r)" title="Détails">Détails</button>
 <button class="btn ghost small" :disabled="!r.latest_version" @click="viewRapport(r)" title="Consulter PDF">Consulter</button>
 <button class="btn ghost small" :disabled="!r.latest_version" @click="downloadRapport(r)" title="Télécharger PDF">Télécharger</button>
 <button class="btn ghost small" :disabled="!r.latest_version" @click="openAiFeedback(r)" title="Feedback IA">Feedback IA</button>
 </td>
 </tr>

 <tr v-if="rapports.length===0">
 <td colspan="6" style="opacity:.7; padding:14px;">Aucun rapport.</td>
 </tr>
 </tbody>
 </table>
 </div>

 <div class="pager">
 <button class="btn ghost small" @click="prevRapportsPage">Préc.</button>
 <div class="muted">
 {{ rapportsOffset+1 }}–{{ Math.min(rapportsOffset+rapportsLimit, rapportsTotal) }} / {{ rapportsTotal }}
 </div>
 <button class="btn ghost small" @click="nextRapportsPage">Suiv.</button>
 </div>
 </div>
 </section>

 <!-- BIBLIOTHÈQUE DÉPARTEMENT -->
 <section class="panel" v-else-if="tab==='biblio'">
 <div class="panelHead">
 <h2>Bibliothèque — Rapports finaux</h2>
 <div class="panelRight">
 <input
 class="input slim"
 v-model="biblioQuery"
 placeholder="Rechercher (titre / auteur / encadrant)"
 @keyup.enter="biblioOffset=0; loadBibliotheque()"
 />
 <button class="btn" @click="biblioOffset=0; loadBibliotheque()">Rechercher</button>
 </div>
 </div>

 <div class="glass" style="margin-bottom:10px; opacity:.9">
 <div style="font-weight:800">Visible uniquement aux utilisateurs du même département.</div>
 <div class="muted" style="margin-top:6px">
 Les rapports listés sont des <strong>versions finales</strong> déposées après soutenance.
 Objectif : comprendre les attentes d’un encadrant et améliorer la qualité des rapports.
 </div>
 </div>

 <div v-if="biblioLoading" class="glass"> Chargement bibliothèque…</div>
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
 <div class="muted" style="margin-top:4px">
 {{ it.rapport.type_rapport }} • Format: {{ it.rapport.format_academique }}
 </div>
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
 <button class="btn ghost small" @click="viewFinal(it)">Détails</button>
 <button class="btn ghost small" @click="downloadFinal(it)">Télécharger</button>
 </td>
 </tr>
 <tr v-if="biblioItems.length===0">
 <td colspan="5" style="opacity:.7; padding:14px;">Aucun rapport final disponible.</td>
 </tr>
 </tbody>
 </table>
 </div>

 <div class="pager">
 <button class="btn ghost small" @click="prevBiblioPage">Préc.</button>
 <div class="muted">
 {{ biblioOffset+1 }}–{{ Math.min(biblioOffset+biblioLimit, biblioTotal) }} / {{ biblioTotal }}
 </div>
 <button class="btn ghost small" @click="nextBiblioPage">Suiv.</button>
 </div>
 </div>
 </section>

 <!-- ANNONCES -->
 <section class="panel" v-else-if="tab==='annonces'">
 <div class="panelHead">
 <h2>Annonces</h2>
 <button class="btn" @click="loadAnnonces">Actualiser</button>
 </div>

 <div v-if="annoncesLoading" class="glass"> Chargement annonces...</div>

 <div class="list" v-else>
 <div class="item" v-for="a in annonces" :key="a.id_annonce">
 <div class="itemTitle">{{ a.titre_annonce }}</div>
 <div class="itemMeta">{{ fmtDate(a.date_annonce) }}</div>
 <div style="margin-top:8px; opacity:.85; white-space:pre-wrap">{{ a.text_annonce }}</div>
 </div>

 <div v-if="annonces.length===0" class="glass" style="opacity:.8">Aucune annonce.</div>
 </div>
 </section>

 <!-- NOTIFICATIONS -->
 <section class="panel" v-else-if="tab==='notifs'">
 <div class="panelHead">
 <h2>Notifications</h2>
 <button class="btn" @click="loadNotifs">Actualiser</button>
 </div>

 <div v-if="notifsLoading" class="glass"> Chargement notifications...</div>

 <div v-else class="glass">
 <div class="list">
 <div class="item" v-for="n in notifs" :key="n.id">
 <div class="itemTitle">
 <span class="dot" :class="{ unread: !n.lu }" aria-hidden="true"></span>
 {{ n.type_notification || "Notification" }}
 </div>
 <div class="itemMeta">{{ fmtDate(n.date_notification) }}</div>

 <div class="rowActions" style="margin-top:10px">
 <button v-if="!n.lu" class="btn ghost small" @click="markRead(n)">Marquer lu</button>
 <button v-if="n.related_type==='rapport' && n.related_id" class="btn ghost small" @click="jumpToRapport(n.related_id)">Ouvrir rapport</button>
 <button v-if="n.related_type==='message'" class="btn ghost small" @click="tab='messages'">Ouvrir messagerie</button>
 </div>
 </div>

 <div v-if="notifs.length===0" style="opacity:.75; padding:10px">Aucune notification.</div>
 </div>
 </div>
 </section>

 <!-- CHATBOT -->
 <!-- MESSAGERIE -->
 <section class="panel" v-else-if="tab==='messages'">
 <div class="panelHead">
 <h2>Messagerie</h2>
 <div class="panelRight">
 <button class="btn ghost" @click="loadAll">Actualiser</button>
 </div>
 </div>

 <div class="glass" style="padding:12px;">
 <MessagingPanel
 :apiBase="API_BASE"
 :token="tokenValue"
 role="ETUDIANT"
 :quickStart="true"
 :quickStartOptions="encadrantQuickOptions"
 @auth-expired="logout"
 />
 </div>
 </section>

 <!-- CHATBOT -->
 <section class="panel" v-else-if="tab==='chat'">
 <div class="panelHead">
 <h2>Chatbot</h2>
 <div class="panelRight">
 <button class="btn ghost" @click="clearChat">Effacer</button>
 </div>
 </div>

 <div class="chatBox">
 <div class="chatMessages" ref="chatBoxRef">
 <div v-if="chatMessages.length===0" class="glass" style="opacity:.8">
 Exemple : “Donne-moi une structure de rapport PFE”, “Explique JWT”, “Que signifie le statut retour ?”
 </div>

 <div v-for="(m,i) in chatMessages" :key="i" class="bubble" :class="m.role">
 <div class="bubbleRole">{{ m.role === 'user' ? 'Moi' : 'Assistant' }}</div>
 <div class="bubbleText" style="white-space:pre-wrap">{{ m.content }}</div>
 <div class="bubbleMeta">{{ fmtTime(m.time) }}</div>
 </div>
 </div>

 <form class="chatInput" @submit.prevent="sendChat">
 <textarea
 class="input"
 rows="2"
 v-model="chatInput"
 placeholder="Écris ta question…"
 :disabled="chatLoading"
 ></textarea>
 <button class="btn" type="submit" :disabled="chatLoading || !chatInput.trim()">
 {{ chatLoading ? "" : "Envoyer" }}
 </button>
 </form>
 </div>
 </section>

 <!-- PROFIL -->
 <section class="panel" v-else>
 <div class="panelHead">
 <h2>Profil Étudiant</h2>
 <div class="panelRight">
 <div class="badge">Complétion : <strong>{{ completion }}%</strong></div>
 <button class="btn ghost" @click="randomizeAvatar"> Nouveau style</button>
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
 Changer photo
 <input type="file" accept="image/*" @change="onAvatarFile" />
 </label>
 </div>

 <div class="profileInfo">
 <div class="nameLine">
 <h3>{{ profile.fullName || "Étudiant" }}</h3>
 <span class="tag">ETUDIANT</span>
 </div>
 <p class="bio">{{ profile.bio || "Ajoute une bio courte pour ton profil " }}</p>

 <div class="miniList">
 <div class="miniItem"><span>Email</span><strong class="mono">{{ profile.email || me.email || "—" }}</strong></div>
 <div class="miniItem"><span>Téléphone</span><strong class="mono">{{ profile.phone || "—" }}</strong></div>
 </div>

 <div class="miniActions">
 <button class="btn ghost" @click="copyText(me.email || profile.email)"> Copier email</button>
 <button class="btn ghost" @click="copyText(String(me.id || ''))"> Copier ID</button>
 </div>
 </div>
 </div>

 <div class="profileTabs">
 <div class="tabBar">
 <button class="tab" :class="{active: profileTab==='infos'}" @click="profileTab='infos'"> Infos</button>
 <button class="tab" :class="{active: profileTab==='security'}" @click="profileTab='security'"> Sécurité</button>
 <button class="tab" :class="{active: profileTab==='prefs'}" @click="profileTab='prefs'">⚙ Préférences</button>
 </div>

 <div class="tabPanel" v-if="profileTab==='infos'">
 <h3> Informations</h3>
 <p class="hint">Personnalisation du profil (sauvegardée localement sur ton navigateur).</p>

 <div class="form2">
 <div>
 <label class="lab">Nom complet</label>
 <input class="input" v-model="profile.fullName" placeholder="Ex: Imane Bellaj" />
 </div>

 <div>
 <label class="lab">Email</label>
 <input class="input" v-model="profile.email" placeholder="etudiant@test.com" />
 </div>

 <div>
 <label class="lab">Téléphone</label>
 <input class="input" v-model="profile.phone" placeholder="+212 ..." />
 </div>

 <div class="full">
 <label class="lab">Bio</label>
 <textarea class="input" rows="4" v-model="profile.bio" placeholder="Une phrase pro sur toi..."></textarea>
 </div>

 <div class="full actionsRow">
 <button class="btn" @click="saveProfile"> Enregistrer</button>
 <button class="btn ghost" @click="resetProfile">↩ Annuler</button>
 </div>
 </div>
 </div>

 <div class="tabPanel" v-else-if="profileTab==='security'">
 <h3> Sécurité</h3>
 <p class="hint">Mettre à jour ton mot de passe (sécurisé).</p>

 <div class="form2">
 <div>
 <label class="lab">Mot de passe actuel</label>
 <input class="input" type="password" v-model="security.currentPassword" placeholder="••••••••" />
 </div>
 <div>
 <label class="lab">Nouveau mot de passe</label>
 <input class="input" type="password" v-model="security.newPassword" placeholder="••••••••" />
 </div>
 <div>
 <label class="lab">Confirmer</label>
 <input class="input" type="password" v-model="security.confirmPassword" placeholder="••••••••" />
 </div>

 <div class="full actionsRow">
 <button class="btn" :disabled="pwSaving" @click="savePassword">
 <span v-if="!pwSaving"> Mettre à jour</span>
 <span v-else> Mise à jour…</span>
 </button>
 <button class="btn ghost" @click="generatePassword"> Générer un mot de passe</button>
 </div>
 </div>
 </div>

 <div class="tabPanel" v-else>
 <h3>⚙ Préférences</h3>
 <p class="hint">UI : notifications email, mode compact.</p>

 <div class="prefs">
 <label class="switch">
 <input type="checkbox" v-model="prefs.emailNotifs" />
 <span> Notifications par email</span>
 </label>

 <label class="switch">
 <input type="checkbox" v-model="prefs.compactMode" />
 <span> Mode compact</span>
 </label>

 <div class="full actionsRow">
 <button class="btn" @click="savePrefs"> Sauvegarder</button>
 <button class="btn ghost" @click="resetPrefs">↩ Réinitialiser</button>
 </div>
 </div>
 </div>

 </div>
 </section>
 </section>
 </section>
 </main>

 <!-- Modal déposer rapport -->
 <div v-if="rapportModalOpen" class="modalBackdrop" @click.self="rapportModalOpen=false">
 <div class="modal">
 <div class="modalHead">
 <div>
 <div class="modalTitle">Déposer un rapport</div>
 <div class="modalSub">PDF uniquement • 20 Mo max • Visible par votre encadrant</div>
 </div>
 <button class="iconBtn" type="button" @click="rapportModalOpen=false" aria-label="Fermer">×</button>
 </div>

 <div v-if="encadrantsLoading" class="glass"> Chargement encadrants…</div>

 <div class="form2" style="grid-template-columns: repeat(2, 1fr);" v-else>
 <div class="full">
 <label class="lab">Titre *</label>
 <input class="input" v-model="rapportForm.titre" />
 </div>

 <div>
 <label class="lab">Type *</label>
 <select class="input" v-model="rapportForm.type_rapport">
 <option value="PFE">PFE</option>
 <option value="Stage">Stage</option>
 <option value="Mémoire">Mémoire</option>
 <option value="Autre">Autre</option>
 </select>
 </div>

 <div>
 <label class="lab">Format académique *</label>
 <select class="input" v-model.number="rapportForm.format_academique">
 <option :value="1">Académique</option>
 <option :value="0">Libre</option>
 </select>
 </div>
<div class="full">
 <label class="lab">Fichier du rapport (PDF) *</label>

 <div
 class="uploadZone"
 :class="{ drag: rapportDrag }"
 role="button"
 tabindex="0"
 @click="triggerRapportSelect"
 @keyup.enter="triggerRapportSelect"
 @dragenter.prevent="rapportDrag=true"
 @dragover.prevent="rapportDrag=true"
 @dragleave.prevent="rapportDrag=false"
 @drop.prevent="onRapportDrop"
 >
 <input
 ref="rapportInputRef"
 class="fileInput"
 type="file"
 accept="application/pdf,.pdf"
 @change="onRapportFile"
 />

 <div class="uploadTitle">Déposez votre fichier PDF ici ou cliquez pour sélectionner.</div>
 <div class="uploadHint">Taille maximale : 20 Mo.</div>

 <div v-if="rapportFile" class="uploadMeta">
 <div class="uploadName">{{ rapportFile.name }}</div>
 <div class="uploadSize">{{ formatBytes(rapportFile.size) }}</div>

 <div class="uploadActions">
 <button class="btn ghost small" type="button" @click.stop="previewRapportFile">Prévisualiser</button>
 <button class="btn ghost small" type="button" @click.stop="clearRapportFile">Retirer</button>
 </div>
 </div>

 <div v-else class="uploadEmpty">Aucun fichier sélectionné.</div>
 </div>
</div>

 <div class="full">
 <label class="lab">Encadrant *</label>
 <select class="input" v-model.number="rapportForm.id_encadrant">
 <option :value="null" disabled>— Choisir —</option>
 <option v-for="e in encadrants" :key="e.id" :value="e.id">
 {{ e.prenom }} {{ e.nom }} ({{ e.type || "Encadrant" }})
 </option>
 </select>
 </div>

 <div class="full">
 <label class="lab">Sujet</label>
 <input class="input" v-model="rapportForm.sujet" placeholder="Titre du sujet / contexte" />
 </div>

 <div class="full">
 <label class="lab">Mots-clés</label>
 <input class="input" v-model="rapportForm.mots_cles" placeholder="ex: forensic, IA, rapports..." />
 </div>

 <div class="full">
 <label class="lab">Résumé</label>
 <textarea class="input" rows="4" v-model="rapportForm.resume"></textarea>
 </div>

 <div class="full actionsRow">
 <button class="btn" @click="createRapport" :disabled="rapportSaving"> Enregistrer</button>
 <button class="btn ghost" @click="rapportModalOpen=false">Annuler</button>
 </div>
 </div>
 </div>
 </div>

 <!-- Modal details rapport -->
 <div v-if="rapportDetailsOpen" class="modalBackdrop" @click.self="rapportDetailsOpen=false">
 <div class="modal">
 <div class="modalHead">
 <div>
 <div class="modalTitle">Détails du rapport</div>
 <div class="modalSub">Versions • Feedback • Actions</div>
 </div>
 <button class="iconBtn" type="button" @click="rapportDetailsOpen=false" aria-label="Fermer">×</button>
 </div>

 <div class="glass">
 <div class="kpiLine"><span>Titre</span><strong>{{ selectedRapport?.titre }}</strong></div>
 <div class="kpiLine"><span>Statut</span><strong>{{ labelStatut(selectedRapport?.statut_rapport) }}</strong></div>
 <div class="kpiLine"><span>Encadrant</span><strong>{{ selectedRapport?.encadrant?.prenom }} {{ selectedRapport?.encadrant?.nom }}</strong></div>
 <div class="kpiLine"><span>Dépôt</span><strong>{{ fmtDate(selectedRapport?.date_depot) }}</strong></div>

 <div style="margin-top:12px;">
 <div class="muted" style="margin-bottom:6px;">Feedback encadrant</div>
 <div style="white-space:pre-wrap">{{ selectedRapport?.feedback_encadrant || "—" }}</div>
 </div>
 </div>

 <div class="glass" style="margin-top:12px;">
 <div class="muted" style="margin-bottom:6px;"> Fichier PDF</div>

 <div v-if="selectedRapport?.latest_version">
 <div class="kpiLine">
 <span>Dernière version</span>
 <strong>v{{ selectedRapport.latest_version.numero_version }} • {{ fmtDate(selectedRapport.latest_version.date_version) }}</strong>
 </div>
 <div class="actionsRow" style="margin-top:10px;">
 <button class="btn small" @click="viewRapport(selectedRapport)"> Consulter</button>
 <button class="btn ghost small" @click="downloadRapport(selectedRapport)">Télécharger</button>
 </div>
 </div>
 <div v-else class="muted">Aucun fichier lié à ce rapport.</div>

 <div v-if="versionsLoading" class="muted" style="margin-top:10px;"> Chargement des versions…</div>
 <div v-else-if="rapportVersions.length" style="margin-top:10px;">
 <div class="muted" style="margin-bottom:6px;">Historique des versions</div>
 <div class="list">
 <div class="item" v-for="v in rapportVersions" :key="v.id">
 <div class="itemTitle">Version v{{ v.numero_version }}</div>
 <div class="itemMeta">{{ fmtDate(v.date_version) }} • {{ v.original_filename || 'rapport.pdf' }}</div>
 <div class="rowActions" style="margin-top:10px;">
 <button class="btn ghost small" @click="viewVersion(v)">Détails</button>
 <button class="btn ghost small" @click="downloadVersion(v)">Télécharger</button>
 </div>
 </div>
 </div>
 </div>
 </div>

 <div class="glass" style="margin-top:12px;" v-if="selectedRapport?.statut_rapport==='retour'">
 <div class="muted" style="margin-bottom:8px;"> Déposer une nouvelle version (PDF uniquement)</div>
 <input type="file" accept="application/pdf" @change="onNewVersionFile" />
 <div class="actionsRow" style="margin-top:10px;">
 <button class="btn" :disabled="!newVersionFile || versionUploading" @click="uploadNewVersion">
 {{ versionUploading ? '' : 'Envoyer version' }}
 </button>
 </div>
 </div>

 <!-- VERSION FINALE (après soutenance) -->
 <div class="glass" style="margin-top:12px;" v-if="selectedRapport?.statut_rapport==='valide'">
 <div class="muted" style="margin-bottom:8px;">
 Déposer la <strong>Version Finale</strong> (PDF) — sera visible aux utilisateurs de votre département.
 </div>
 <input type="file" accept="application/pdf" @change="onFinalFile" />
 <div class="actionsRow" style="margin-top:10px;">
 <button class="btn" :disabled="!finalFile || finalUploading" @click="uploadFinalVersion">
 {{ finalUploading ? '' : 'Publier version finale' }}
 </button>
 </div>
 <div class="muted" style="margin-top:8px; font-size:12px; opacity:.75">
 Astuce : publie seulement après corrections encadrant + jury.
 </div>
 </div>

 <div class="actionsRow" style="margin-top:12px;">
 <button class="btn ghost" @click="rapportDetailsOpen=false">Fermer</button>
 </div>
 </div>
 </div>

 <ReportViewerModal
 :open="viewerOpen"
 :title="viewerTitle"
 :subtitle="viewerSubtitle"
 :fileUrl="viewerUrl"
 @close="closeViewer"
 @download="downloadFromViewer"
 />
 </div>


  <!-- AI Feedback Modal -->
  <AiFeedbackModal
    :open="aiFbOpen"
    :title="aiFbTitle"
    :subtitle="aiFbSubtitle"
    :loading="aiFbLoading"
    :error="aiFbError"
    :feedback="aiFbData"
    :raw="aiFbRaw"
    :rubric="aiFbRubric"
    :language="aiFbLanguage"
    :model="aiFbModel"
    :extraction="aiFbExtraction"
    :savedAt="aiFbSavedAt"
    @update:rubric="aiFbRubric = $event"
    @update:language="aiFbLanguage = $event"
    @generate="generateAiFeedback"
    @close="closeAiFeedback"
  />

</template>

<script setup>
import { computed, onMounted, reactive, ref, watch, nextTick } from "vue";
import { useRouter } from "vue-router";
import MessagingPanel from "../components/MessagingPanel.vue";
import ReportViewerModal from "../components/ReportViewerModal.vue";
import AiFeedbackModal from "../components/AiFeedbackModal.vue";
const rapportFile = ref(null);
const rapportInputRef = ref(null);
const rapportDrag = ref(false);

function isPdfFile(f) {
 if (!f) return false;
 const name = String(f.name || "").toLowerCase();
 const mime = String(f.type || "").toLowerCase();
 return mime === "application/pdf" || name.endsWith(".pdf");
}

function validateRapportFile(f) {
 if (!f) return null;
 const max = 20 * 1024 * 1024;
 if (!isPdfFile(f)) {
 toast("Format non supporté : PDF uniquement.");
 return null;
 }
 if (typeof f.size === "number" && f.size > max) {
 toast("Fichier trop volumineux (max 20 Mo).");
 return null;
 }
 return f;
}

function triggerRapportSelect() {
 rapportInputRef.value?.click();
}

function clearRapportFile() {
 rapportFile.value = null;
 if (rapportInputRef.value) {
 rapportInputRef.value.value = "";
 }
}

function onRapportFile(e) {
 const f = e.target.files?.[0] || null;
 rapportFile.value = validateRapportFile(f);
 if (!rapportFile.value && rapportInputRef.value) {
 rapportInputRef.value.value = "";
 }
}

function onRapportDrop(e) {
 rapportDrag.value = false;
 const f = e.dataTransfer?.files?.[0] || null;
 rapportFile.value = validateRapportFile(f);
}

async function previewRapportFile() {
 if (!rapportFile.value) return;
 await openViewerFromBlob({
 blob: rapportFile.value,
 title: rapportForm.titre || rapportFile.value.name || "Aperçu",
 subtitle: "Prévisualisation locale (avant dépôt)",
 target: null,
 });
}

function formatBytes(n) {
 const v = Number(n);
 if (!Number.isFinite(v) || v <= 0) return "0 o";
 const units = ["o", "Ko", "Mo", "Go"];
 const i = Math.min(units.length - 1, Math.floor(Math.log(v) / Math.log(1024)));
 const num = v / 1024 ** i;
 return `${num.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

const router = useRouter();
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3000";

const tokenValue = computed(() => getToken() || "");

// ---------- AI Feedback ----------
const aiFbOpen = ref(false);
const aiFbLoading = ref(false);
const aiFbError = ref("");
const aiFbData = ref(null);
const aiFbRaw = ref("");
const aiFbTarget = ref(null);
const aiFbModel = ref("");
const aiFbExtraction = ref(null);
const aiFbSavedAt = ref(null);

const aiFbLanguage = ref("fr");
const aiFbRubric = ref(
  "Analyse le rapport PFE : structure, méthodologie, résultats/discussion, qualité de rédaction, et bibliographie. Donne des corrections actionnables et un plan recommandé."
);

const aiFbTitle = computed(() => {
  const r = aiFbTarget.value;
  return r ? `Feedback IA — ${r.titre || "Rapport"}` : "Feedback IA";
});
const aiFbSubtitle = computed(() => {
  const r = aiFbTarget.value;
  return r ? `Rapport #${r.id} • dernière version` : "";
});

function openAiFeedback(r) {
  aiFbTarget.value = r || null;
  aiFbError.value = "";
  aiFbData.value = null;
  aiFbRaw.value = "";
  aiFbModel.value = "";
  aiFbExtraction.value = null;
  aiFbSavedAt.value = null;
  aiFbOpen.value = true;
  // Tente de charger le feedback sauvegardé en base, sinon génère
  loadOrGenerateAiFeedback();
}

function closeAiFeedback() {
  aiFbOpen.value = false;
  aiFbLoading.value = false;
}

async function loadOrGenerateAiFeedback() {
  if (!aiFbTarget.value) return;
  aiFbLoading.value = true;
  aiFbError.value = "";
  aiFbData.value = null;
  aiFbRaw.value = "";
  try {
    // Try to load saved feedback first
    const saved = await apiGet(`/ai/feedback/rapport/${aiFbTarget.value.id}`);
    if (saved?.feedback) {
      aiFbData.value = saved.feedback;
      aiFbModel.value = saved.model || "";
      aiFbSavedAt.value = saved.savedAt || null;
      aiFbLoading.value = false;
      return;
    }
  } catch {
    // No saved feedback — proceed to generate
  }
  // Generate fresh feedback
  await generateAiFeedback();
}

async function generateAiFeedback() {
  if (!aiFbTarget.value) return;
  aiFbLoading.value = true;
  aiFbError.value = "";
  aiFbData.value = null;
  aiFbRaw.value = "";
  try {
    const payload = {
      rapportId: aiFbTarget.value.id,
      language: aiFbLanguage.value,
      rubric: aiFbRubric.value,
      maxChars: 90000,
    };
    const out = await apiPost("/ai/feedback/rapport", payload);
    aiFbData.value = out.feedback || null;
    aiFbRaw.value = out.raw || "";
    aiFbModel.value = out.model || "";
    aiFbSavedAt.value = out.savedAt || null;
    aiFbExtraction.value = out.extraction
      ? {
          totalPages: out.extraction.totalPages ?? out.extraction.pages ?? null,
          extractor: out.extraction.extractor ?? out.extraction.engine ?? null,
          limited: out.extraction.limited || false,
          chars: out.extraction.chars || 0,
        }
      : null;
  } catch (e) {
    aiFbError.value = "" + (e?.message || e);
  } finally {
    aiFbLoading.value = false;
  }
}

// ---------- Search suggestions (smart keyword chips) ----------
const searchSuggestions = ref([]);

async function loadSearchSuggestions() {
  try {
    const data = await apiGet("/etudiant/search-suggestions");
    searchSuggestions.value = data.suggestions || [];
  } catch {
    searchSuggestions.value = [];
  }
}

function applySearchSuggestion(keyword) {
  if (rapportsQuery.value === keyword) {
    // Second click → clear and reload all
    rapportsQuery.value = "";
  } else {
    rapportsQuery.value = keyword;
  }
  rapportsOffset.value = 0;
  loadRapports();
}

const tab = ref("rapports");
const message = ref("");

const profileTab = ref("infos");
const me = reactive({ id: null, role: "", email: "" });

const annonces = ref([]);
const annoncesLoading = ref(false);

const rapportsLoading = ref(false);
const rapportsError = ref("");
const rapports = ref([]);
const rapportsTotal = ref(0);
const rapportsLimit = ref(10);
const rapportsOffset = ref(0);
const rapportsQuery = ref("");

// Bibliothèque (département)
const biblioLoading = ref(false);
const biblioItems = ref([]);
const biblioTotal = ref(0);
const biblioLimit = ref(10);
const biblioOffset = ref(0);
const biblioQuery = ref("");

const notifsLoading = ref(false);
const notifs = ref([]);

const encadrantsLoading = ref(false);
const encadrants = ref([]);

const encadrantQuickOptions = computed(() =>
 (encadrants.value || []).map((e) => ({
 id: e.id,
 label: `${e.prenom || ""} ${e.nom || ""}`.trim() || e.email || `ID ${e.id}`,
 email: e.email || "",
 }))
);

const rapportModalOpen = ref(false);
const rapportSaving = ref(false);
const rapportForm = reactive({
 titre: "",
 type_rapport: "PFE",
 format_academique: 1,
 id_encadrant: null,
 sujet: "",
 mots_cles: "",
 resume: "",
});

const rapportDetailsOpen = ref(false);
const selectedRapport = ref(null);

// Versions + viewer
const rapportVersions = ref([]);
const versionsLoading = ref(false);
const newVersionFile = ref(null);
const versionUploading = ref(false);

// Version finale
const finalFile = ref(null);
const finalUploading = ref(false);

const viewerOpen = ref(false);
const viewerUrl = ref("");
const viewerTitle = ref("");
const viewerSubtitle = ref("");
const viewerTarget = ref(null); // { kind: "rapport"|"version", id: number }

// Chat
const chatMessages = ref([]);
const chatInput = ref("");
const chatLoading = ref(false);
const chatBoxRef = ref(null);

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

 let blob = await res.blob();
 const ct = (res.headers.get("content-type") || "").toLowerCase();
 if (!blob.type || blob.type === "application/octet-stream") {
 const guessed = ct.includes("pdf") ? "application/pdf" : blob.type;
 if (guessed) blob = new Blob([blob], { type: guessed });
 }
 const cd = res.headers.get("content-disposition") || "";
 // try to extract filename
 let filename = "rapport.pdf";
 const m = cd.match(/filename\*?=([^;]+)/i);
 if (m) {
 filename = m[1].trim().replace(/^UTF-8''/i, "").replace(/^"|"$/g, "");
 try { filename = decodeURIComponent(filename); } catch {}
 }
 return { blob, filename };
}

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

async function viewRapport(r) {
 if (!r?.id) return;
 const { blob } = await apiGetBlob(`/etudiant/rapports/${r.id}/file`);
 await openViewerFromBlob({
 blob,
 title: r.titre || "Rapport",
 subtitle: `Rapport #${r.id}`,
 target: { kind: "rapport", id: r.id },
 });
}

async function downloadRapport(r) {
 if (!r?.id) return;
 const { blob, filename } = await apiGetBlob(`/etudiant/rapports/${r.id}/file?download=1`);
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
 const { blob } = await apiGetBlob(`/etudiant/versions/${v.id}/file`);
 const titre = selectedRapport.value?.titre || "Rapport";
 await openViewerFromBlob({
 blob,
 title: titre,
 subtitle: `Version v${v.numero_version}`,
 target: { kind: "version", id: v.id },
 });
}

async function downloadVersion(v) {
 if (!v?.id) return;
 const { blob, filename } = await apiGetBlob(`/etudiant/versions/${v.id}/file?download=1`);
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
 const r = selectedRapport.value?.id === viewerTarget.value.id ? selectedRapport.value : { id: viewerTarget.value.id, titre: viewerTitle.value };
 await downloadRapport(r);
 } else if (viewerTarget.value.kind === "version") {
 const v = rapportVersions.value.find((x) => String(x.id) === String(viewerTarget.value.id)) || { id: viewerTarget.value.id, numero_version: "" };
 await downloadVersion(v);
 } else if (viewerTarget.value.kind === "final") {
 const it = (biblioItems.value || []).find((x) => String(x.version_finale?.id) === String(viewerTarget.value.id));
 await downloadFinal(it || { version_finale: { id: viewerTarget.value.id }, rapport: { id: "" } });
 }
}
function logout() {
 clearSession();
 router.push("/login");
}
async function apiSendForm(method, path, formData) {
 const token = getToken();
 const res = await fetch(`${API_BASE}${path}`, {
 method,
 headers: {
 ...(token ? { Authorization: `Bearer ${token}` } : {}),
 },
 body: formData,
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

 if (!res.ok) throw new Error(data?.error || data?.message || text || "Erreur API");
 return data;
}
const apiPost = (p, b) => apiSend("POST", p, b);
const apiPut = (p, b) => apiSend("PUT", p, b);

// ---------- Data loading ----------
async function loadMe() {
 const data = await apiGet("/me");
 const payload = data.me || data;
 me.id = payload.id ?? null;
 me.role = payload.role ?? "";
 me.email = payload.email ?? "";
 if (!profile.email) profile.email = me.email || "";
}

async function loadAnnonces() {
 annoncesLoading.value = true;
 try {
 const data = await apiGet("/annonces");
 annonces.value = data.annonces || [];
 } catch (e) {
 toast("" + e.message);
 } finally {
 annoncesLoading.value = false;
 }
}

async function loadEncadrants() {
 encadrantsLoading.value = true;
 try {
 const data = await apiGet("/etudiant/encadrants?limit=100&offset=0");
 encadrants.value = data.items || [];
 } catch (e) {
 toast("" + e.message);
 } finally {
 encadrantsLoading.value = false;
 }
}

async function loadRapports() {
 rapportsLoading.value = true;
 rapportsError.value = "";
 try {
 const q = String(rapportsQuery.value || "").trim();
 const data = q
 ? await apiPost("/ai/search/rapports", { query: q, limit: rapportsLimit.value, offset: rapportsOffset.value })
 : await apiGet(`/etudiant/rapports?q=&limit=${rapportsLimit.value}&offset=${rapportsOffset.value}`);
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
 toast("" + e.message);
 } finally {
 biblioLoading.value = false;
 }
}

async function loadNotifs() {
 notifsLoading.value = true;
 try {
 const data = await apiGet("/etudiant/notifications?limit=50&offset=0");
 notifs.value = data.items || [];
 } catch (e) {
 toast("" + e.message);
 } finally {
 notifsLoading.value = false;
 }
}

async function loadAll() {
 await Promise.all([loadAnnonces(), loadRapports(), loadNotifs()]);
 loadSearchSuggestions(); // non-blocking: chips populate after reports
}

watch(tab, (t) => {
 if (t === "biblio") {
 biblioOffset.value = 0;
 loadBibliotheque();
 }
});

// ---------- Rapports actions ----------
function openCreateRapport() {
 Object.assign(rapportForm, {
 titre: "",
 type_rapport: "PFE",
 format_academique: 1,
 id_encadrant: null,
 sujet: "",
 mots_cles: "",
 resume: "",
 });
 clearRapportFile();
 rapportModalOpen.value = true;
 loadEncadrants();
}

async function createRapport() {
 if (!rapportForm.titre || !rapportForm.type_rapport) return toast("Titre + type obligatoires");
 if (rapportForm.format_academique === null || rapportForm.format_academique === undefined)
 return toast("Format obligatoire");
 if (!rapportForm.id_encadrant) return toast("Encadrant obligatoire");
 if (!rapportFile.value) return toast("Fichier rapport obligatoire");

 rapportSaving.value = true;
 try {
 const fd = new FormData();
 fd.append("titre", rapportForm.titre);
 fd.append("type_rapport", rapportForm.type_rapport);
 fd.append("format_academique", String(rapportForm.format_academique));
 fd.append("id_encadrant", String(rapportForm.id_encadrant));
 if (rapportForm.sujet) fd.append("sujet", rapportForm.sujet);
 if (rapportForm.mots_cles) fd.append("mots_cles", rapportForm.mots_cles);
 if (rapportForm.resume) fd.append("resume", rapportForm.resume);
 if (rapportForm.id_entreprise) fd.append("id_entreprise", String(rapportForm.id_entreprise));
 fd.append("file", rapportFile.value);

 await apiSendForm("POST", "/etudiant/rapports", fd);

 toast("Rapport déposé");
 rapportModalOpen.value = false;
 rapportFile.value = null;
 await loadRapports();
 } catch (e) {
 toast("" + e.message);
 } finally {
 rapportSaving.value = false;
 }
}


function openRapportDetails(r) {
 selectedRapport.value = r;
 rapportDetailsOpen.value = true;
 if (r?.id) loadRapportVersions(r.id);
}

function jumpToRapport(rapportId) {
 tab.value = "rapports";
 const found = (rapports.value || []).find((x) => String(x.id) === String(rapportId));
 if (found) openRapportDetails(found);
 else toast("Rapport non visible dans la page actuelle (utilise la recherche / pagination)");
}

async function loadRapportVersions(rapportId) {
 versionsLoading.value = true;
 try {
 const data = await apiGet(`/etudiant/rapports/${rapportId}/versions`);
 rapportVersions.value = data.items || [];
 } catch (e) {
 rapportVersions.value = [];
 // silencieux (le reste du dashboard doit rester fluide)
 } finally {
 versionsLoading.value = false;
 }
}

function onNewVersionFile(e) {
 newVersionFile.value = e.target.files?.[0] || null;
}

async function uploadNewVersion() {
 if (!selectedRapport.value?.id || !newVersionFile.value) return;
 versionUploading.value = true;
 try {
 const fd = new FormData();
 fd.append("file", newVersionFile.value);
 await apiSendForm("POST", `/etudiant/rapports/${selectedRapport.value.id}/versions`, fd);
 toast("Nouvelle version déposée");
 newVersionFile.value = null;
 await loadRapports();
 // refresh selected item if still visible
 const refreshed = rapports.value.find((x) => String(x.id) === String(selectedRapport.value.id));
 if (refreshed) selectedRapport.value = refreshed;
 await loadRapportVersions(selectedRapport.value.id);
 } catch (e) {
 toast("" + e.message);
 } finally {
 versionUploading.value = false;
 }
}

function onFinalFile(e) {
 finalFile.value = e.target.files?.[0] || null;
}

async function uploadFinalVersion() {
 if (!selectedRapport.value?.id || !finalFile.value) return;
 finalUploading.value = true;
 try {
 const fd = new FormData();
 fd.append("file", finalFile.value);
 const out = await apiSendForm("POST", `/etudiant/rapports/${selectedRapport.value.id}/version-finale`, fd);
 toast("Version finale publiée");
 if (out?.version?.note) toast("" + out.version.note);
 finalFile.value = null;
 await loadRapports();
 const refreshed = rapports.value.find((x) => String(x.id) === String(selectedRapport.value.id));
 if (refreshed) selectedRapport.value = refreshed;
 await loadRapportVersions(selectedRapport.value.id);
 } catch (e) {
 toast("" + e.message);
 } finally {
 finalUploading.value = false;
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

function nextRapportsPage() {
 if (rapportsOffset.value + rapportsLimit.value >= rapportsTotal.value) return;
 rapportsOffset.value += rapportsLimit.value;
 loadRapports();
}
function prevRapportsPage() {
 rapportsOffset.value = Math.max(0, rapportsOffset.value - rapportsLimit.value);
 loadRapports();
}

// ---------- Notifs actions ----------
async function markRead(n) {
 try {
 await apiPut(`/etudiant/notifications/${n.id}/read`, {});
 n.lu = true;
 } catch (e) {
 toast("" + e.message);
 }
}

// ---------- Chatbot ----------
function pushMsg(role, content) {
 chatMessages.value.push({ role, content, time: new Date().toISOString() });
 nextTick(() => {
 const el = chatBoxRef.value;
 if (el) el.scrollTop = el.scrollHeight;
 });
}

async function sendChat() {
 const msg = chatInput.value.trim();
 if (!msg) return;
 chatInput.value = "";
 pushMsg("user", msg);
 chatLoading.value = true;

 try {
 // envoyer l'historique (sans timestamps)
 const history = chatMessages.value
 .filter(m => m.role === "user" || m.role === "assistant")
 .slice(-8)
 .map(m => ({ role: m.role, content: m.content }));

 const out = await apiPost("/ai/chat", { message: msg, history });
 pushMsg("assistant", out.answer || "(réponse vide)");
 } catch (e) {
 pushMsg("assistant", "Erreur chatbot : " + e.message);
 } finally {
 chatLoading.value = false;
 }
}

function clearChat() {
 chatMessages.value = [];
 toast("Chat effacé");
}

// ---------- UI formatting ----------
function fmtDate(d) {
 if (!d) return "—";
 try { return new Date(d).toLocaleString(); } catch { return String(d); }
}
function fmtTime(d) {
 if (!d) return "";
 try { return new Date(d).toLocaleTimeString(); } catch { return ""; }
}
function labelStatut(s) {
 if (s === "en_attente") return "En attente";
 if (s === "valide") return "Validé";
 if (s === "retour") return "Retour";
 return s || "—";
}
function chipClass(s) {
 if (s === "valide") return "ok";
 if (s === "retour") return "warn";
 return "info";
}

const notifsUnread = computed(() => notifs.value.filter(n => !n.lu).length);

// ---------- Profil (local storage) ----------
const profile = reactive({
 fullName: "",
 email: "",
 phone: "",
 bio: "",
 avatarDataUrl: "",
 avatarHue: 210,
 avatarHue2: 280,
});
const security = reactive({ currentPassword:"", newPassword:"", confirmPassword:"" });
const pwSaving = ref(false);
const prefs = reactive({ emailNotifs:true, compactMode:false });

const initials = computed(() => {
 const name = (profile.fullName || "Étudiant").trim();
 const parts = name.split(/\s+/).slice(0, 2);
 return parts.map(p => p[0]?.toUpperCase() || "").join("");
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
 toast(" Nouveau style appliqué");
}
function onAvatarFile(e) {
 const file = e.target.files?.[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = () => {
 profile.avatarDataUrl = String(reader.result || "");
 toast("Photo chargée");
 };
 reader.readAsDataURL(file);
}
function saveProfile() {
 localStorage.setItem("etudiant_profile", JSON.stringify(profile));
 toast("Profil enregistré");
}
function resetProfile() {
 loadProfileFromLocal();
 toast("↩ Annulé");
}
function loadProfileFromLocal() {
 const raw = localStorage.getItem("etudiant_profile");
 if (!raw) return;
 try {
 const p = JSON.parse(raw);
 Object.assign(profile, {
 fullName: p.fullName || "",
 email: p.email || "",
 phone: p.phone || "",
 bio: p.bio || "",
 avatarDataUrl: p.avatarDataUrl || "",
 avatarHue: p.avatarHue ?? 210,
 avatarHue2: p.avatarHue2 ?? 280,
 });
 } catch {}
}
function generatePassword() {
 const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
 let out = "";
 for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
 security.newPassword = out;
 security.confirmPassword = out;
 toast(" Mot de passe généré");
}
async function savePassword() {
 if (pwSaving.value) return;

 if (!security.currentPassword) return toast("Mot de passe actuel obligatoire");
 if (!security.newPassword || security.newPassword.length < 8) return toast("8 caractères minimum");
 if (security.newPassword !== security.confirmPassword) return toast("Confirmation incorrecte");
 if (security.newPassword === security.currentPassword) return toast("Choisis un nouveau mot de passe différent");

 pwSaving.value = true;
 try {
 await apiSend("POST", "/auth/change-password", {
 currentPassword: security.currentPassword,
 newPassword: security.newPassword,
 });

 security.currentPassword = "";
 security.newPassword = "";
 security.confirmPassword = "";
 toast("Mot de passe mis à jour");
 } catch (e) {
 toast("" + (e?.message || "Erreur"));
 } finally {
 pwSaving.value = false;
 }
}
function savePrefs() {
 localStorage.setItem("etudiant_prefs", JSON.stringify(prefs));
 toast("Préférences sauvegardées");
}
function resetPrefs() {
 loadPrefs();
 toast("↩ Réinitialisé");
}
function loadPrefs() {
 const raw = localStorage.getItem("etudiant_prefs");
 if (!raw) return;
 try {
 const p = JSON.parse(raw);
 prefs.emailNotifs = p.emailNotifs ?? true;
 prefs.compactMode = p.compactMode ?? false;
 } catch {}
}
async function copyText(text) {
 if (!text) return toast("Rien à copier");
 try {
 await navigator.clipboard.writeText(text);
 toast(" Copié !");
 } catch {
 toast("Copie impossible");
 }
}

// ---------- Boot ----------
onMounted(async () => {
 const role = getRole();
 const token = getToken();
 if (!token || role !== "ETUDIANT") return router.push("/login");

 loadPrefs();
 loadProfileFromLocal();

 try {
 await loadMe();
 } catch {
 // ok si backend off
 }

 await loadAll();
});

watch(tab, (t) => {
 if (t === "rapports") loadRapports();
 if (t === "annonces") loadAnnonces();
 if (t === "notifs") loadNotifs();
});
</script>

<style scoped>
/* Base style (même vibe que login/admin) */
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
.mono{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

.pill{
 padding:8px 10px; border-radius:999px;
 border:1px solid rgba(37,99,235,.18);
 background:rgba(37,99,235,.055);
 font-size:12px; color:rgba(29,78,216,.95);
}


.btn{
 display:inline-flex;
 align-items:center;
 justify-content:center;
 gap:10px;
 padding:10px 12px;
 border-radius:12px;
 border:1px solid rgba(37,99,235,.40);
 background:#2563eb;
 color:#ffffff;
 font-weight:800;
 cursor:pointer;
 box-shadow:0 6px 18px rgba(37,99,235,.18);
 transition: transform .06s ease, background .15s ease, border-color .15s ease;
}
.btn:hover{ background:#1d4ed8; border-color: rgba(29,78,216,.55); }
.btn:active{ transform: translateY(1px); }

.btn.ghost{
 background:rgba(37,99,235,.06);
 color:#1d4ed8;
 border:1px solid rgba(37,99,235,.18);
 box-shadow:none;
}
.btn.ghost:hover{ background:rgba(37,99,235,.10); border-color: rgba(37,99,235,.28); }

.btn.small{ padding:8px 10px; border-radius:12px; font-weight:800; }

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
.panelHead{ display:flex; justify-content:space-between; align-items:center; gap:10px; }
.panelHead h2{ margin:0; font-size:14px; }
.panelRight{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
.badge{
 padding:8px 10px; border-radius:999px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(15,23,42,.02);
 font-size:12px;
}

.glass{
 border-radius:16px; padding:14px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(15,23,42,.04);
}
.rowActions{ display:flex; gap:10px; flex-wrap:wrap; }

.input{
 width:100%;
 padding:12px; border-radius:14px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(255,255,255,.92);
 color:#0f172a;
 outline:none;
}
.input.slim{ padding:10px 12px; border-radius:12px; min-width:160px; }
.input::placeholder{ color:rgba(15,23,42,.55); }

.list{ display:grid; gap:10px; margin-top:10px; }
.item{
 padding:12px; border-radius:14px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(255,255,255,.92);
}
.itemTitle{ font-weight:900; font-size:13px; }
.itemMeta{ margin-top:4px; font-size:12px; color:rgba(15,23,42,.6); }

.tableWrap{ overflow:auto; border-radius:14px; border:1px solid rgba(15,23,42,.12); margin-top:10px; }
.table{ width:100%; border-collapse:collapse; font-size:13px; }
.table th, .table td{ padding:10px 12px; border-bottom:1px solid rgba(15,23,42,.08); text-align:left; vertical-align:top; }
.table th{ opacity:.8; font-size:12px; }
.actionsCell{ display:flex; gap:8px; }

.pager{
 display:flex; align-items:center; justify-content:flex-end; gap:10px;
 margin-top:10px;
}

.kpiLine{
 display:flex; justify-content:space-between;
 padding:10px 0;
 border-top:1px solid rgba(15,23,42,.10);
}
.kpiLine:first-of-type{ border-top:none; }

/* chips statut */
.chip{
 display:inline-flex; align-items:center; justify-content:center;
 padding:6px 10px;
 border-radius:999px;
 border:1px solid rgba(15,23,42,.14);
 font-size:12px;
 background: rgba(255,255,255,.92);
}
.chip.ok{ border-color: rgba(56,189,248,.35); background: rgba(56,189,248,.10); }
.chip.warn{ border-color: rgba(29,78,216,.35); background: rgba(29,78,216,.10); }
.chip.info{ border-color: rgba(37,99,235,.35); background: rgba(37,99,235,.10); }

/* Chat */
.chatBox{ display:grid; gap:10px; margin-top:10px; }
.chatMessages{
 height: 420px;
 overflow:auto;
 border-radius:16px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(15,23,42,.04);
 padding:12px;
 display:grid;
 gap:10px;
}
.bubble{
 max-width: 860px;
 border-radius:16px;
 padding:10px 12px;
 border:1px solid rgba(15,23,42,.12);
}
.bubble.user{
 justify-self:end;
 background:rgba(37,99,235,.14);
}
.bubble.assistant{
 justify-self:start;
 background:rgba(56,189,248,.12);
}
.bubbleRole{ font-size:12px; opacity:.75; }
.bubbleText{ margin-top:6px; }
.bubbleMeta{ margin-top:6px; font-size:11px; opacity:.6; }
.chatInput{
 display:grid;
 grid-template-columns: 1fr 140px;
 gap:10px;
 align-items:start;
}
@media(max-width:700px){ .chatInput{ grid-template-columns: 1fr; } }

/* Profil layout (repris) */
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

.hint{ margin:8px 0 0; opacity:.75; font-size:12px; }
.form2{ margin-top:12px; display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; }
.form2 .full{ grid-column: 1 / -1; }
.lab{ display:block; font-size:12px; opacity:.8; margin-bottom:6px; }
.actionsRow{ display:flex; gap:10px; flex-wrap:wrap; }

.prefs{ margin-top:12px; display:grid; gap:10px; }
.switch{
 display:flex; align-items:center; gap:10px;
 padding:12px; border-radius:14px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(255,255,255,.92);
}

/* Modal */
.modalBackdrop{
 position:fixed; inset:0; z-index:50;
 background:rgba(15,23,42,.45);
 display:flex; align-items:center; justify-content:center;
 padding:18px;
}
.modal{
 width:min(860px, 96vw);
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
 display:flex;
 align-items:flex-start;
 justify-content:space-between;
 gap:14px;
 margin-bottom:12px;
}
.modalTitle{ font-weight:900; font-size:16px; }
.modalSub{ margin-top:4px; font-size:12px; color:rgba(15,23,42,.65); }

.iconBtn{
 width:38px; height:38px;
 border-radius:12px;
 border:1px solid rgba(15,23,42,.12);
 background:rgba(15,23,42,.02);
 cursor:pointer;
 font-size:18px;
 line-height:1;
 display:grid;
 place-items:center;
}
.iconBtn:hover{ background:rgba(37,99,235,.06); border-color: rgba(37,99,235,.25); }

.dot{
 width:10px; height:10px; border-radius:999px;
 border:1px solid rgba(15,23,42,.18);
 background:rgba(15,23,42,.08);
 display:inline-block;
 margin-right:10px;
 translate: 0 1px;
}
.dot.unread{
 border-color: rgba(37,99,235,.35);
 background: rgba(37,99,235,.55);
}

/* Upload zone */
.uploadZone{
 border:1px dashed rgba(15,23,42,.22);
 background:rgba(15,23,42,.02);
 padding:14px;
 border-radius:16px;
 cursor:pointer;
 user-select:none;
}
.uploadZone.drag{
 border-color: rgba(37,99,235,.45);
 background: rgba(37,99,235,.06);
}
.fileInput{ display:none; }
.uploadTitle{ font-weight:800; }
.uploadHint{ margin-top:6px; font-size:12px; color:rgba(15,23,42,.65); }
.uploadEmpty{ margin-top:10px; font-size:12px; color:rgba(15,23,42,.65); }

.uploadMeta{
 margin-top:12px;
 padding:12px;
 border-radius:14px;
 background: rgba(255,255,255,.92);
 border:1px solid rgba(15,23,42,.12);
 display:grid;
 gap:8px;
}
.uploadName{ font-weight:900; font-size:13px; }
.uploadSize{ font-size:12px; color:rgba(15,23,42,.65); }
.uploadActions{ display:flex; gap:10px; flex-wrap:wrap; }

.searchBanner{margin-bottom:14px;padding:12px 14px;border:1px solid rgba(86,123,255,.2);background:rgba(86,123,255,.08);border-radius:16px;font-weight:700;color:#1f2a44}.searchSnippet{margin-top:8px;font-size:13px;line-height:1.45;color:#334155;background:rgba(148,163,184,.10);padding:8px 10px;border-radius:12px}.searchPages{margin-top:6px;font-size:12px;font-weight:700;color:#2563eb}
.searchReason{margin-top:6px;font-size:12px;line-height:1.45;color:#475569}
.searchMetaLine{margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:#1e3a8a}

/* Smart keyword suggestion chips */
.suggestionBar{
  margin-bottom:14px;
  padding:12px 16px;
  background:rgba(255,255,255,.85);
  border:1px solid rgba(148,163,184,.2);
  border-radius:18px;
  display:flex;
  flex-direction:column;
  gap:10px;
}
.suggestionMeta{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.suggestionLabel{
  display:inline-flex;align-items:center;gap:5px;
  font-size:12px;font-weight:900;
  padding:5px 10px;border-radius:999px;
  background:linear-gradient(135deg,#2563eb,#7c3aed);
  color:#fff;
}
.suggestionChips{display:flex;flex-wrap:wrap;gap:8px}
.chipBtn{
  display:inline-flex;align-items:center;
  padding:6px 14px;border-radius:999px;
  border:1px solid rgba(37,99,235,.25);
  background:#eff6ff;color:#1d4ed8;
  font-size:12px;font-weight:800;
  cursor:pointer;transition:all .15s;
  line-height:1;
}
.chipBtn:hover{background:#dbeafe;border-color:rgba(37,99,235,.5);transform:translateY(-1px)}
.chipBtn.active{background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;border-color:transparent}
.searchBadge{display:inline-flex;align-items:center;padding:4px 8px;border-radius:999px;background:rgba(37,99,235,.12);border:1px solid rgba(37,99,235,.18);font-weight:800}</style>


