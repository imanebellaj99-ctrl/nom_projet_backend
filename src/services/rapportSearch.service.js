const { extractPdfTextPages, searchInPages, tokenizeQuery } = require('./pdfText.service');
const { absFromStoredPath } = require('./rapportFiles.service');
const { openRouterRerankRapports } = require('./ai.agent');

const STOPWORDS = new Set([
  'a','au','aux','avec','ce','ces','dans','de','des','du','elle','en','et','eux','il','ils','je','la','le','les','leur','leurs','lui','ma','mais','me','meme','mes','moi','mon','ne','nos','notre','nous','on','ou','par','pas','pour','qu','que','qui','sa','se','ses','son','sur','ta','te','tes','toi','ton','tu','un','une','vos','votre','vous','d','l',
  'the','and','for','with','from','that','this','these','those','are','was','were','been','have','has','had','into','about','over','under','between','without','within','using','use','used','can','could','should','would','will','shall','may','might','must','not','only','than','then','also','more','most','less','few','some','any','each','every','other','another','what','which','when','where','why','how'
]);

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\u0600-\u06ff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function meaningfulTermsFromQuery(query) {
  const raw = Array.isArray(query) ? query : tokenizeQuery(query);
  const terms = raw
    .map((t) => normalizeSearchText(t))
    .filter(Boolean)
    .filter((t) => t.length >= 3 || ['ai', 'ml', 'nlp', 'pdf', 'sql'].includes(t))
    .filter((t) => !STOPWORDS.has(t));
  return Array.from(new Set(terms));
}

function countOccurrences(haystack, needle) {
  if (!haystack || !needle) return 0;
  let count = 0;
  let pos = 0;
  while (true) {
    const found = haystack.indexOf(needle, pos);
    if (found < 0) break;
    count += 1;
    pos = found + needle.length;
  }
  return count;
}

function buildMetadataBlob(row) {
  return [
    row?.titre,
    row?.resume,
    row?.sujet,
    row?.mots_cles,
    row?.type_rapport,
    row?.format_academique,
    row?.statut_rapport,
    row?.feedback_encadrant,
    row?.nom_etudiant,
    row?.prenom_etudiant,
    row?.email_etudiant,
    row?.code_etudiant,
    row?.departement,
    row?.filiere,
    row?.nom_entreprise,
    row?.secteur,
    row?.ville,
    row?.nom_encadrant,
    row?.prenom_encadrant,
    row?.type_encadrant,
    row?.latest_original_filename,
  ]
    .filter((v) => v !== null && v !== undefined && String(v).trim())
    .join(' \n ');
}

function scoreMetadataMatch(query, row) {
  const normQuery = normalizeSearchText(query);
  const normText = normalizeSearchText(buildMetadataBlob(row));
  if (!normQuery || !normText) {
    return { score: 0, hits: 0, matchedTerms: 0, exactPhrase: false, titleExact: false };
  }

  const titleNorm = normalizeSearchText(row?.titre || '');
  const terms = meaningfulTermsFromQuery(query);
  const exactPhrase = normQuery.length >= 4 && normText.includes(normQuery);
  const titleExact = normQuery.length >= 3 && titleNorm.includes(normQuery);

  let hits = 0;
  let matchedTerms = 0;
  let score = 0;

  if (exactPhrase) score += 26;
  if (titleExact) score += 12;

  for (const term of terms) {
    const count = countOccurrences(normText, term);
    if (count > 0) {
      hits += count;
      matchedTerms += 1;
      score += Math.min(12, count * 2);
      if (titleNorm.includes(term)) score += 2;
    }
  }

  if (terms.length) {
    const coverage = matchedTerms / terms.length;
    score += Math.round(coverage * 14);
    if (coverage === 1 && terms.length > 1) score += 6;
  }

  return { score, hits, matchedTerms, exactPhrase, titleExact, termsCount: terms.length };
}

function zeroContent() {
  return { totalScore: 0, totalHits: 0, pageHits: [], bestSnippet: '' };
}

async function enrichRowsWithHybridSearch(rows, query, opts = {}) {
  const { maxChars = 180000, maxPages = 180 } = opts;
  const normQuery = normalizeSearchText(query);
  const out = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const metadata = scoreMetadataMatch(query, row);
    let content = zeroContent();

    const absPath = row?.latest_file_path ? absFromStoredPath(row.latest_file_path) : null;
    if (absPath) {
      try {
        const pages = await extractPdfTextPages(absPath, { maxChars, maxPages });
        content = searchInPages(query, pages);

        if (normQuery && pages.length) {
          const exactPage = pages.find((p) => normalizeSearchText(p.text).includes(normQuery));
          if (exactPage) {
            content.totalScore += 22;
            content.totalHits += 1;
            if (!content.pageHits.some((x) => x.page === exactPage.page)) {
              content.pageHits = [{ page: exactPage.page, score: 22, hits: 1, snippet: content.bestSnippet || '' }, ...content.pageHits].slice(0, 5);
            }
          }
        }
      } catch {
        content = zeroContent();
      }
    }

    const hybridScore = Number(metadata.score || 0) + Number(content.totalScore || 0);
    out.push({ row, metadataScore: metadata.score, metadata, content, hybridScore });
  }

  return out;
}

function toRerankCandidate(item) {
  const row = item?.row || {};
  return {
    id: row.id_rapport || row.id,
    titre: row.titre,
    resume: row.resume,
    sujet: row.sujet,
    mots_cles: row.mots_cles,
    etudiant: row.prenom_etudiant || row.nom_etudiant ? `${row.prenom_etudiant || ''} ${row.nom_etudiant || ''}`.trim() : null,
    entreprise: row.nom_entreprise || null,
    snippet: item?.content?.bestSnippet || null,
    page_hits: (item?.content?.pageHits || []).map((p) => p.page),
    fts_rank: item?.metadataScore || 0,
    hybridScore: item?.hybridScore || 0,
  };
}

async function rankRapportRowsHybrid({ rows, query, role, userId, limit = 20, offset = 0 }) {
  const enriched = await enrichRowsWithHybridSearch(rows, query);
  const filtered = enriched
    .filter((x) => Number(x.hybridScore || 0) > 0 || Number(x?.content?.totalHits || 0) > 0)
    .sort((a, b) => {
      const byScore = Number(b.hybridScore || 0) - Number(a.hybridScore || 0);
      if (byScore) return byScore;
      return new Date(b?.row?.updated_at || 0) - new Date(a?.row?.updated_at || 0);
    });

  const reranked = await openRouterRerankRapports({
    role,
    userId,
    query,
    candidates: filtered.slice(0, 25).map(toRerankCandidate),
  });

  let ranked = filtered;
  if (Array.isArray(reranked?.orderedIds) && reranked.orderedIds.length) {
    const order = new Map();
    reranked.orderedIds.forEach((id, index) => order.set(String(id), index));
    ranked = [...filtered].sort((a, b) => {
      const aiA = order.has(String(a?.row?.id_rapport || a?.row?.id)) ? order.get(String(a?.row?.id_rapport || a?.row?.id)) : Number.MAX_SAFE_INTEGER;
      const aiB = order.has(String(b?.row?.id_rapport || b?.row?.id)) ? order.get(String(b?.row?.id_rapport || b?.row?.id)) : Number.MAX_SAFE_INTEGER;
      if (aiA !== aiB) return aiA - aiB;
      return Number(b.hybridScore || 0) - Number(a.hybridScore || 0);
    });
  }

  const safeOffset = Math.max(Number(offset) || 0, 0);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);

  return {
    total: ranked.length,
    rows: ranked.slice(safeOffset, safeOffset + safeLimit),
    ai: {
      configured: Boolean(reranked?.configured),
      model: reranked?.model || null,
      note: reranked?.note || 'Classement hybride métadonnées + texte PDF + rerank IA',
    },
    searchMode: 'hybrid_pdf_ai',
  };
}

module.exports = {
  normalizeSearchText,
  meaningfulTermsFromQuery,
  scoreMetadataMatch,
  enrichRowsWithHybridSearch,
  rankRapportRowsHybrid,
};
