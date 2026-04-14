<template>
  <div v-if="open" class="fbBackdrop" @click.self="$emit('close')">
    <div class="fbModal">
      <div class="fbHeader">
        <div>
          <div class="fbTitle">{{ title || 'Analyse IA avancée' }}</div>
          <div class="fbSub">{{ subtitle || 'Diagnostic détaillé du rapport' }}</div>
          <div class="miniMeta">
            <span v-if="model" class="pill soft">Modèle: {{ model }}</span>
            <span v-if="extraction?.totalPages" class="pill soft">{{ extraction.totalPages }} pages</span>
            <span v-if="extraction?.extractor" class="pill soft">Extracteur: {{ extraction.extractor }}</span>
            <span v-if="extraction?.limited" class="pill warn">Analyse partielle</span>
            <span v-if="savedAt" class="pill saved">Sauvegardé en base</span>
            <span v-if="savedAt" class="pill soft">Mis à jour {{ fmtDate(savedAt) }}</span>
          </div>
        </div>
        <div class="fbActions">
          <button class="btn" type="button" :disabled="loading" @click="$emit('generate')">
            {{ loading ? 'Analyse…' : 'Relancer' }}
          </button>
          <button class="btn ghost" type="button" :disabled="!jsonToCopy" @click="copyJson">Copier JSON</button>
          <button class="btn ghost" type="button" :disabled="!markdownToCopy" @click="copyMarkdown">Copier résumé</button>
          <button class="btn ghost" type="button" @click="$emit('close')">Fermer</button>
        </div>
      </div>

      <div class="fbBody">
        <div class="settings">
          <div class="settingsTitle">Pilotage de l'analyse</div>
          <div class="grid">
            <div>
              <label>Langue</label>
              <select :value="language" @change="$emit('update:language', $event.target.value)">
                <option value="fr">Français</option>
                <option value="ar">Arabe</option>
              </select>
            </div>
            <div class="span2">
              <label>Consignes IA</label>
              <textarea
                rows="4"
                :value="rubric"
                @input="$emit('update:rubric', $event.target.value)"
                placeholder="Ex: pointer précisément les pages problématiques, proposer des reformulations académiques, prioriser les corrections..."
              />
              <div class="hint">
                Le moteur exploite le contenu du PDF page par page pour repérer les zones à corriger, proposer des reformulations et prioriser les retouches.
              </div>
            </div>
          </div>
        </div>

        <div v-if="error" class="errorBox">{{ error }}</div>

        <div v-if="loading" class="loadingBox">
          <span class="spinner" aria-hidden="true"></span>
          <div>
            <div class="loadingTitle">Analyse approfondie du rapport…</div>
            <div class="loadingSub">Lecture du PDF, repérage des pages critiques, puis génération d'un plan de correction détaillé.</div>
          </div>
        </div>

        <template v-else>
          <!-- ── Feedback object returned ── -->
          <div v-if="feedback" class="content">

            <!-- Hero: score + health grid -->
            <div class="hero">
              <div class="heroLeft">
                <div class="scoreRing" :style="scoreRingStyle">
                  <div class="scoreValue">{{ feedback.overall_score ?? '—' }}</div>
                  <div class="scoreUnit">/100</div>
                </div>
              </div>
              <div class="heroRight">
                <div class="heroVerdict" :class="verdictClass">{{ feedback.readiness_verdict || 'Diagnostic disponible' }}</div>
                <div class="heroSummary">{{ feedback.summary || '—' }}</div>
                <div class="healthGrid">
                  <div class="healthCard"><span>Structure</span><strong>{{ feedback.document_health?.structure ?? '—' }}</strong></div>
                  <div class="healthCard"><span>Rédaction</span><strong>{{ feedback.document_health?.writing ?? '—' }}</strong></div>
                  <div class="healthCard"><span>Méthodologie</span><strong>{{ feedback.document_health?.methodology ?? '—' }}</strong></div>
                  <div class="healthCard"><span>Résultats</span><strong>{{ feedback.document_health?.results ?? '—' }}</strong></div>
                  <div class="healthCard"><span>Références</span><strong>{{ feedback.document_health?.references ?? '—' }}</strong></div>
                </div>
              </div>
            </div>

            <!-- Priority fixes -->
            <div class="section" v-if="feedback.priority_fixes?.length">
              <div class="sectionTitle">Corrections prioritaires</div>
              <div class="priorityGrid">
                <div v-for="(it, i) in feedback.priority_fixes" :key="'pf'+i" class="priorityCard">
                  <div class="priorityTop">
                    <div class="priorityIndex">{{ i + 1 }}</div>
                    <div class="priorityPages">{{ fmtPages(it.page_start, it.page_end) }}</div>
                  </div>
                  <div class="priorityTitle">{{ it.title || 'Correction prioritaire' }}</div>
                  <div class="priorityText"><strong>Pourquoi :</strong> {{ it.why_it_matters || '—' }}</div>
                  <div class="priorityText"><strong>Impact attendu :</strong> {{ it.expected_impact || '—' }}</div>
                </div>
              </div>
            </div>

            <!-- Strengths + Page focus -->
            <div class="cols2 sectionTop">
              <div class="section">
                <div class="sectionTitle">Points forts</div>
                <ul>
                  <li v-for="(s,i) in (feedback.strengths || [])" :key="'st'+i">{{ s }}</li>
                  <li v-if="!(feedback.strengths && feedback.strengths.length)">—</li>
                </ul>
              </div>
              <div class="section">
                <div class="sectionTitle">Pages à revoir en premier</div>
                <div v-if="feedback.page_focus?.length" class="pageFocusList">
                  <div v-for="(p, i) in feedback.page_focus" :key="'pg'+i" class="pageFocusCard">
                    <div class="pageBadge">Page {{ p.page ?? '—' }}</div>
                    <div class="pageDiag">{{ p.diagnosis || '—' }}</div>
                    <ul>
                      <li v-for="(f, j) in (p.fix_now || [])" :key="'fx'+i+j">{{ f }}</li>
                    </ul>
                  </div>
                </div>
                <div v-else class="muted">—</div>
              </div>
            </div>

            <!-- Issues -->
            <div class="section">
              <div class="sectionTitle">Problèmes détectés et propositions de correction</div>
              <div v-if="feedback.issues && feedback.issues.length" class="issues">
                <details v-for="(it,i) in feedback.issues" :key="'is'+i" class="issue">
                  <summary>
                    <div class="sumMain">
                      <span class="issueTitle">{{ it.title || ('Problème ' + (i + 1)) }}</span>
                      <span class="metaRow">
                        <span v-if="it.category" class="pill">{{ it.category }}</span>
                        <span class="pill soft">{{ fmtPages(it.page_start, it.page_end) }}</span>
                        <span class="sev" :class="'sev-' + (it.severity || 'medium')">{{ it.severity || 'medium' }}</span>
                        <span v-if="it.confidence != null" class="pill soft">Confiance {{ it.confidence }}%</span>
                      </span>
                    </div>
                  </summary>
                  <div class="issueBody">
                    <div class="blk">
                      <div class="blkTitle">Preuve / observation</div>
                      <div class="blkText">{{ it.evidence || '—' }}</div>
                    </div>
                    <div class="blk">
                      <div class="blkTitle">Pourquoi c'est un problème</div>
                      <div class="blkText">{{ it.why_it_is_a_problem || '—' }}</div>
                    </div>
                    <div class="blk">
                      <div class="blkTitle">Comment corriger</div>
                      <div class="blkText">{{ it.how_to_fix || '—' }}</div>
                    </div>
                    <div class="cols2">
                      <div class="blk">
                        <div class="blkTitle">Exemple de reformulation</div>
                        <div class="blkText mono">{{ it.example_rewrite || '—' }}</div>
                      </div>
                      <div class="blk highlight">
                        <div class="blkTitle">Version améliorée proposée</div>
                        <div class="blkText mono">{{ it.revised_text || '—' }}</div>
                      </div>
                    </div>
                  </div>
                </details>
              </div>
              <div v-else class="muted">Aucun problème structuré renvoyé.</div>
            </div>

            <!-- Structure -->
            <div class="section">
              <div class="sectionTitle">Structure recommandée</div>
              <div class="cols2">
                <div class="box">
                  <div class="boxTitle">Sections manquantes</div>
                  <ul>
                    <li v-for="(x,i) in (feedback.structure_feedback?.missing_sections || [])" :key="'ms'+i">{{ x }}</li>
                    <li v-if="!(feedback.structure_feedback?.missing_sections?.length)">—</li>
                  </ul>
                </div>
                <div class="box">
                  <div class="boxTitle">Plan recommandé</div>
                  <ol>
                    <li v-for="(x,i) in (feedback.structure_feedback?.recommended_outline || [])" :key="'ol'+i">{{ x }}</li>
                    <li v-if="!(feedback.structure_feedback?.recommended_outline?.length)">—</li>
                  </ol>
                </div>
              </div>
            </div>

            <!-- Writing quality -->
            <div class="section">
              <div class="sectionTitle">Qualité rédactionnelle</div>
              <div class="cols2 cols3x">
                <div class="box"><div class="boxTitle">Clarté</div><div class="boxText">{{ feedback.writing_feedback?.clarity || '—' }}</div></div>
                <div class="box"><div class="boxTitle">Grammaire & orthographe</div><div class="boxText">{{ feedback.writing_feedback?.grammar_spelling || '—' }}</div></div>
                <div class="box"><div class="boxTitle">Terminologie</div><div class="boxText">{{ feedback.writing_feedback?.terminology || '—' }}</div></div>
                <div class="box"><div class="boxTitle">Ton académique</div><div class="boxText">{{ feedback.writing_feedback?.academic_tone || '—' }}</div></div>
              </div>
            </div>

            <!-- Methodology & Results -->
            <div class="cols2">
              <div class="section"><div class="sectionTitle">Méthodologie</div><div class="boxText">{{ feedback.methodology_feedback || '—' }}</div></div>
              <div class="section"><div class="sectionTitle">Résultats & discussion</div><div class="boxText">{{ feedback.results_discussion_feedback || '—' }}</div></div>
            </div>

            <!-- Bibliography & Final recommendation -->
            <div class="cols2">
              <div class="section"><div class="sectionTitle">Bibliographie</div><div class="boxText">{{ feedback.bibliography_feedback || '—' }}</div></div>
              <div class="section"><div class="sectionTitle">Recommandation finale</div><div class="boxText emphasis">{{ feedback.final_recommendation || '—' }}</div></div>
            </div>

            <!-- Action plan -->
            <div class="section">
              <div class="sectionTitle">Plan d'action</div>
              <ul>
                <li v-for="(x,i) in (feedback.next_steps || [])" :key="'ns'+i">{{ x }}</li>
                <li v-if="!(feedback.next_steps?.length)">—</li>
              </ul>
            </div>
          </div>

          <!-- Raw response fallback (when JSON parsing failed) -->
          <div v-else-if="raw" class="section">
            <div class="sectionTitle">Réponse brute du modèle</div>
            <div class="muted" style="margin-bottom:8px;font-size:12px;">
              Le modèle n'a pas renvoyé de JSON structuré exploitable. Voici la réponse brute :
            </div>
            <pre class="raw">{{ raw }}</pre>
          </div>

          <!-- Empty state -->
          <div v-else class="muted emptyState">Cliquez sur « Relancer » pour obtenir une analyse IA complète du rapport.</div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  open:       { type: Boolean, default: false },
  title:      { type: String,  default: '' },
  subtitle:   { type: String,  default: '' },
  loading:    { type: Boolean, default: false },
  error:      { type: String,  default: '' },
  feedback:   { type: Object,  default: null },
  raw:        { type: String,  default: '' },
  rubric:     { type: String,  default: '' },
  language:   { type: String,  default: 'fr' },
  extraction: { type: Object,  default: null },
  model:      { type: String,  default: '' },
  savedAt:    { type: String,  default: null },
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtPages(start, end) {
  if (start && end && start !== end) return `Pages ${start}-${end}`;
  if (start) return `Page ${start}`;
  return 'Page non déterminée';
}

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

// ─── Score ring dynamic colour ────────────────────────────────────────────────

const scoreRingStyle = computed(() => {
  const score = props.feedback?.overall_score;
  if (typeof score !== 'number') return {};
  const pct = Math.max(0, Math.min(100, score));
  const hue = Math.round(pct * 1.2); // 0 → red (0°), 100 → green (120°)
  const color = `hsl(${hue}, 70%, 50%)`;
  return { borderColor: color };
});

const verdictClass = computed(() => {
  const v = props.feedback?.readiness_verdict || '';
  if (v.includes('Non prêt'))           return 'verdict-bad';
  if (v.includes('À retravailler'))     return 'verdict-warn';
  if (v.includes('Presque prêt'))       return 'verdict-ok';
  if (v.includes('Prêt'))              return 'verdict-good';
  return '';
});

// ─── Copy helpers ─────────────────────────────────────────────────────────────

const jsonToCopy = computed(() => {
  if (props.feedback) {
    try { return JSON.stringify(props.feedback, null, 2); } catch { return ''; }
  }
  return props.raw ? String(props.raw) : '';
});

const markdownToCopy = computed(() => {
  if (!props.feedback) return '';
  const f = props.feedback;
  const lines = [];
  lines.push(`# ${props.title || 'Analyse IA du rapport'}`);
  lines.push('');
  lines.push(`- Score: ${f.overall_score ?? '—'}/100`);
  lines.push(`- Verdict: ${f.readiness_verdict || '—'}`);
  lines.push('');
  lines.push(`## Résumé\n${f.summary || '—'}`);
  if (Array.isArray(f.priority_fixes) && f.priority_fixes.length) {
    lines.push('', '## Corrections prioritaires');
    f.priority_fixes.forEach((it, i) => {
      lines.push(`${i + 1}. ${it.title || 'Correction'} — ${fmtPages(it.page_start, it.page_end)}`);
      if (it.why_it_matters)  lines.push(`   - Pourquoi: ${it.why_it_matters}`);
      if (it.expected_impact) lines.push(`   - Impact: ${it.expected_impact}`);
    });
  }
  if (Array.isArray(f.issues) && f.issues.length) {
    lines.push('', '## Problèmes détectés');
    f.issues.forEach((it, i) => {
      lines.push(`${i + 1}. [${it.severity || 'medium'}] ${it.title || 'Problème'} — ${fmtPages(it.page_start, it.page_end)}`);
      if (it.how_to_fix) lines.push(`   - Correction: ${it.how_to_fix}`);
    });
  }
  if (Array.isArray(f.next_steps) && f.next_steps.length) {
    lines.push('', "## Plan d'action");
    f.next_steps.forEach((x, i) => lines.push(`${i + 1}. ${x}`));
  }
  if (f.final_recommendation) {
    lines.push('', '## Recommandation finale', f.final_recommendation);
  }
  return lines.join('\n');
});

async function copyText(value) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const el = document.createElement('textarea');
    el.value = value;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
}

function copyJson()     { return copyText(jsonToCopy.value); }
function copyMarkdown() { return copyText(markdownToCopy.value); }
</script>

<style scoped>
.fbBackdrop{position:fixed;inset:0;background:rgba(15,23,42,.56);display:grid;place-items:center;z-index:9999;padding:18px}
.fbModal{width:min(1240px,96vw);height:min(92vh,960px);background:linear-gradient(180deg,#ffffff,#f8fbff);border:1px solid rgba(148,163,184,.28);border-radius:24px;box-shadow:0 24px 80px rgba(2,6,23,.28);overflow:hidden;display:flex;flex-direction:column}
.fbHeader{padding:16px 18px;background:linear-gradient(180deg,rgba(255,255,255,.98),rgba(248,250,252,.95));border-bottom:1px solid rgba(148,163,184,.22);display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.fbTitle{font-weight:950;letter-spacing:.2px;font-size:18px;color:#0f172a}.fbSub{margin-top:4px;font-size:12px;color:#475569}.miniMeta{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.fbActions{display:flex;gap:8px;flex-wrap:wrap}.btn{border:1px solid rgba(37,99,235,.18);background:linear-gradient(180deg,#2563eb,#1d4ed8);color:#fff;padding:9px 12px;border-radius:12px;font-weight:800;cursor:pointer;box-shadow:0 10px 22px rgba(37,99,235,.18)}.btn:disabled{opacity:.6;cursor:not-allowed}.btn.ghost{background:#fff;color:#0f172a;border:1px solid rgba(148,163,184,.5);box-shadow:none}
.fbBody{padding:16px;overflow:auto;background:radial-gradient(circle at top right, rgba(59,130,246,.08), transparent 24%),linear-gradient(180deg,rgba(248,250,252,.6),rgba(255,255,255,.95))}
.settings,.section,.box,.priorityCard,.pageFocusCard,.healthCard,.hero{background:rgba(255,255,255,.9);backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,.18);box-shadow:0 10px 30px rgba(15,23,42,.06)}
.settings{border-radius:18px;padding:14px;margin-bottom:14px}.settingsTitle,.sectionTitle,.boxTitle,.blkTitle{font-weight:900;color:#0f172a}.grid{display:grid;grid-template-columns:220px 1fr;gap:12px}.span2{grid-column:1 / -1}label{display:block;font-size:12px;font-weight:850;margin-bottom:6px;color:#334155}select,textarea{width:100%;border:1px solid rgba(148,163,184,.45);border-radius:14px;padding:11px 12px;background:#fff;outline:none}textarea{resize:vertical;min-height:96px}.hint{margin-top:8px;font-size:12px;color:#64748b}
.pill{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:800}.pill.soft{background:#eff6ff;color:#334155}.pill.warn{background:#fff7ed;color:#c2410c}.pill.saved{background:#dcfce7;color:#166534}
.sev{display:inline-flex;align-items:center;padding:6px 10px;border-radius:999px;font-size:11px;font-weight:900;text-transform:uppercase}.sev-low{background:#ecfdf5;color:#047857}.sev-medium{background:#eff6ff;color:#1d4ed8}.sev-high{background:#fff7ed;color:#c2410c}.sev-critical{background:#fef2f2;color:#b91c1c}
.errorBox{margin-top:12px;padding:12px 14px;border-radius:14px;border:1px solid rgba(239,68,68,.28);background:#fef2f2;color:#991b1b;font-weight:700}.loadingBox{margin-top:12px;padding:18px;border-radius:18px;display:flex;align-items:center;gap:12px;border:1px solid rgba(59,130,246,.14);background:#eff6ff}.loadingTitle{font-weight:900;color:#0f172a}.loadingSub{font-size:12px;color:#475569;margin-top:4px}.spinner{width:20px;height:20px;border-radius:999px;border:3px solid rgba(37,99,235,.18);border-top-color:#2563eb;display:inline-block;animation:spin 1s linear infinite}
.hero{border-radius:22px;padding:18px;display:grid;grid-template-columns:170px 1fr;gap:18px;margin-bottom:14px}.scoreRing{width:128px;height:128px;border-radius:999px;background:radial-gradient(circle at 30% 30%, #eff6ff, #dbeafe);border:10px solid rgba(37,99,235,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;margin:auto;transition:border-color .4s}.scoreValue{font-size:34px;font-weight:950;color:#0f172a;line-height:1}.scoreUnit{font-size:13px;color:#64748b;font-weight:800;margin-top:4px}.heroVerdict{font-size:20px;font-weight:950;color:#0f172a}.heroSummary{margin-top:8px;color:#334155;line-height:1.6}.healthGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:14px}.healthCard{padding:12px;border-radius:16px;display:flex;flex-direction:column;gap:6px}.healthCard span{font-size:12px;color:#64748b}.healthCard strong{font-size:22px;color:#0f172a}
.verdict-bad{color:#b91c1c}.verdict-warn{color:#c2410c}.verdict-ok{color:#1d4ed8}.verdict-good{color:#047857}
.section{border-radius:18px;padding:14px;margin-bottom:14px}.sectionTitle{margin-bottom:12px;font-size:15px}.sectionTop{align-items:start}.cols2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.cols3x{grid-template-columns:repeat(2,minmax(0,1fr))}
.priorityGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.priorityCard{border-radius:18px;padding:14px}.priorityTop{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.priorityIndex{width:30px;height:30px;border-radius:999px;background:#1d4ed8;color:#fff;display:grid;place-items:center;font-weight:900}.priorityPages{font-size:12px;color:#64748b;font-weight:800}.priorityTitle{font-weight:900;color:#0f172a;margin-bottom:8px}.priorityText{font-size:13px;color:#334155;line-height:1.55}
.pageFocusList{display:grid;gap:10px}.pageFocusCard{border-radius:16px;padding:12px}.pageBadge{display:inline-flex;padding:6px 10px;border-radius:999px;background:#e0e7ff;color:#4338ca;font-size:12px;font-weight:900;margin-bottom:8px}.pageDiag{font-weight:700;color:#0f172a;margin-bottom:8px}
.issues{display:grid;gap:10px}.issue{border:1px solid rgba(148,163,184,.22);border-radius:16px;background:#fff;overflow:hidden}.issue summary{list-style:none;cursor:pointer;padding:14px}.issue summary::-webkit-details-marker{display:none}.sumMain{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}.issueTitle{font-weight:900;color:#0f172a}.metaRow{display:flex;gap:8px;flex-wrap:wrap}.issueBody{padding:0 14px 14px;display:grid;gap:12px}.blk{padding:12px;border-radius:14px;background:#f8fafc;border:1px solid rgba(148,163,184,.16)}.blk.highlight{background:#eff6ff}.blkTitle{font-size:12px;margin-bottom:8px}.blkText{white-space:pre-wrap;color:#334155;line-height:1.6}.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.box{border-radius:18px;padding:14px}.boxTitle{margin-bottom:8px}.boxText,.muted{color:#334155;line-height:1.65}.emphasis{font-weight:700;color:#0f172a}.emptyState{padding:22px;text-align:center}.raw{white-space:pre-wrap;background:#0f172a;color:#e2e8f0;padding:16px;border-radius:16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
ul,ol{margin:0;padding-left:18px}li+li{margin-top:8px}
@keyframes spin{to{transform:rotate(360deg)}}
@media (max-width: 1100px){.priorityGrid,.healthGrid,.cols2,.cols3x,.hero,.grid{grid-template-columns:1fr}.scoreRing{width:112px;height:112px}}
</style>
