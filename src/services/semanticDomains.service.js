const { normalizeSearchText, tokenizeQuery } = require("./pdfText.service");

const STOPWORDS = new Set([
  "a","au","aux","avec","ce","ces","dans","de","des","du","elle","en","et","eux","il","ils","je","la","le","les","leur","leurs","lui","ma","mais","me","meme","mes","moi","mon","ne","nos","notre","nous","on","ou","par","pas","pour","qu","que","qui","sa","se","ses","son","sur","ta","te","tes","toi","ton","tu","un","une","vos","votre","vous","d","l",
  "the","and","for","with","from","that","this","these","those","are","was","were","been","have","has","had","into","about","over","under","between","without","within","using","use","used","can","could","should","would","will","shall","may","might","must","not","only","than","then","also","more","most","less","few","some","any","each","every","other","another","what","which","when","where","why","how"
]);

const DOMAIN_SYNONYMS = {
  medecine: [
    "sante", "medical", "medicaux", "patient", "patients", "diagnostic", "traitement",
    "clinique", "biomedical", "hopital", "soins", "maladie", "recherche medicale",
    "systeme de sante", "analyse medicale", "dossier medical", "imagerie medicale"
  ],
  sante: [
    "medical", "medecine", "patient", "soins", "hopital", "clinique", "therapie",
    "diagnostic", "traitement", "epidemiologie", "biomedical"
  ],
  "intelligence artificielle": [
    "ia", "machine learning", "apprentissage automatique", "deep learning", "reseau de neurones",
    "nlp", "traitement du langage naturel", "vision par ordinateur", "computer vision",
    "agent intelligent", "llm", "modele de langage", "classification", "prediction"
  ],
  ia: [
    "intelligence artificielle", "machine learning", "deep learning", "nlp", "vision",
    "llm", "agent", "modelisation", "apprentissage", "classification"
  ],
  finance: [
    "banque", "comptabilite", "audit", "investissement", "risque", "gestion financiere",
    "analyse financiere", "marche financier", "credit", "tresorerie", "budget", "fiscalite"
  ],
  cybersecurite: [
    "securite informatique", "forensic", "malware", "attaque", "defense", "chiffrement",
    "authentification", "reseau", "vulnerabilite", "intrusion", "zero trust", "soc"
  ],
  education: [
    "pedagogie", "enseignement", "apprentissage", "formation", "evaluation", "eleve",
    "etudiant", "plateforme educative", "didactique"
  ],
  droit: [
    "juridique", "conformite", "reglementation", "contrat", "litige", "norme", "gouvernance"
  ],
  data: [
    "donnees", "data science", "analyse de donnees", "big data", "bi", "entrepot de donnees",
    "tableau de bord", "visualisation", "etl"
  ],
  energie: [
    "electrique", "renouvelable", "solaire", "eolien", "efficacite energetique", "reseau intelligent"
  ],
  agriculture: [
    "agronomie", "culture", "irrigation", "sol", "rendement", "agritech"
  ]
};

function uniqueTerms(values = []) {
  const out = [];
  const seen = new Set();
  for (const value of values) {
    const norm = normalizeSearchText(value);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
  }
  return out;
}

function meaningfulTerms(query) {
  return uniqueTerms(tokenizeQuery(query))
    .filter((term) => term.length >= 2)
    .filter((term) => !STOPWORDS.has(term));
}

function buildLocalExpansion(query) {
  const terms = meaningfulTerms(query);
  const domainMatches = [];
  const expanded = [];

  for (const [domain, synonyms] of Object.entries(DOMAIN_SYNONYMS)) {
    const domainNorm = normalizeSearchText(domain);
    const matchesDomain = terms.some((term) => domainNorm.includes(term) || term.includes(domainNorm));
    const matchesSynonym = synonyms.some((synonym) => {
      const synonymNorm = normalizeSearchText(synonym);
      return terms.some((term) => synonymNorm.includes(term) || term.includes(synonymNorm));
    });

    if (!matchesDomain && !matchesSynonym) continue;

    domainMatches.push(domainNorm);
    expanded.push(domainNorm, ...synonyms);
  }

  return {
    intent: "semantic_hybrid_search",
    domains: uniqueTerms(domainMatches),
    terms,
    expandedTerms: uniqueTerms([...terms, ...expanded]).slice(0, 24),
    source: "local-domain-map",
  };
}

function mergeSemanticAnalyses(base, aiAnalysis = null) {
  if (!aiAnalysis || typeof aiAnalysis !== "object") return base;

  return {
    intent: aiAnalysis.intent || base.intent,
    domains: uniqueTerms([...(base.domains || []), ...(aiAnalysis.domains || [])]).slice(0, 8),
    terms: uniqueTerms([...(base.terms || []), ...(aiAnalysis.terms || [])]).slice(0, 16),
    expandedTerms: uniqueTerms([...(base.expandedTerms || []), ...(aiAnalysis.expandedTerms || [])]).slice(0, 32),
    source: aiAnalysis.source ? `local+${aiAnalysis.source}` : base.source,
  };
}

module.exports = {
  DOMAIN_SYNONYMS,
  meaningfulTerms,
  buildLocalExpansion,
  mergeSemanticAnalyses,
  uniqueTerms,
};
