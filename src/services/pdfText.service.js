const fs = require("fs");

function normalizeText(text) {
  return String(text || "")
    .replace(/\u0000/g, " ")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function normalizeSearchText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\u0600-\u06ff]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeQuery(query) {
  return normalizeSearchText(query)
    .split(" ")
    .map((x) => x.trim())
    .filter(Boolean);
}

async function loadPdfJs() {
  const candidates = [
    "pdfjs-dist/legacy/build/pdf.mjs",
    "pdfjs-dist/legacy/build/pdf.min.mjs",
    "pdfjs-dist/build/pdf.mjs",
  ];

  let lastError = null;
  for (const modPath of candidates) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const mod = await import(modPath);
      return mod?.default || mod;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("pdfjs-dist introuvable");
}

async function extractWithPdfJs(buf, maxChars) {
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buf),
    disableWorker: true,
    verbosity: 0,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pages = [];
  let allText = "";

  for (let i = 1; i <= (pdf.numPages || 0); i += 1) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false });
    const strings = (tc?.items || [])
      .map((it) => String(it?.str || "").trim())
      .filter(Boolean);
    const pageText = normalizeText(strings.join(" "));

    pages.push({ page: i, text: pageText });
    if (pageText) {
      allText += `[Page ${i}]\n${pageText}\n\n`;
    }
    if (allText.length >= maxChars + 4000) break;
  }

  return {
    text: normalizeText(allText).slice(0, Math.max(1000, maxChars)),
    pages,
    engine: "pdfjs-dist",
  };
}

async function extractWithPdfParse(buf, maxChars) {
  const pdfParse = require("pdf-parse");
  const data = await pdfParse(buf);
  const text = normalizeText(data?.text || "");
  return {
    text: text.slice(0, Math.max(1000, maxChars)),
    pages: [],
    engine: "pdf-parse",
  };
}

async function extractPdfTextDetailed(absPath, { maxChars = 120000 } = {}) {
  const buf = fs.readFileSync(absPath);
  const attempts = [];

  try {
    const out = await extractWithPdfJs(buf, maxChars);
    if (out.text && out.text.length >= 30) {
      return {
        ok: true,
        text: out.text,
        pages: out.pages || [],
        engine: out.engine,
        chars: out.text.length,
        reason: null,
      };
    }
    attempts.push("pdfjs vide");
  } catch (e) {
    attempts.push(`pdfjs: ${e?.message || "erreur inconnue"}`);
  }

  try {
    const out = await extractWithPdfParse(buf, maxChars);
    if (out.text && out.text.length >= 30) {
      return {
        ok: true,
        text: out.text,
        pages: out.pages || [],
        engine: out.engine,
        chars: out.text.length,
        reason: null,
      };
    }
    attempts.push("pdf-parse vide");
  } catch (e) {
    attempts.push(`pdf-parse: ${e?.message || "erreur inconnue"}`);
  }

  return {
    ok: false,
    text: "",
    pages: [],
    engine: null,
    chars: 0,
    reason: attempts.join(" | ") || "Extraction echouee",
  };
}

async function extractPdfText(absPath, opts = {}) {
  const out = await extractPdfTextDetailed(absPath, opts);
  return out.text || "";
}

async function extractPdfTextPages(absPath, { maxChars = 120000, maxPages = 200 } = {}) {
  const out = await extractPdfTextDetailed(absPath, { maxChars });
  const pages = Array.isArray(out.pages) ? out.pages : [];
  return pages
    .slice(0, Math.max(1, Number(maxPages) || 200))
    .map((p) => ({ page: Number(p.page) || 0, text: normalizeText(p.text || "") }))
    .filter((p) => p.page > 0 && p.text);
}

function searchInPages(query, pages) {
  const terms = tokenizeQuery(query).filter((t) => t.length >= 2);
  if (!terms.length) return { totalScore: 0, totalHits: 0, pageHits: [], bestSnippet: "" };

  const hits = [];
  for (const p of Array.isArray(pages) ? pages : []) {
    const norm = normalizeSearchText(p.text || "");
    if (!norm) continue;

    let count = 0;
    for (const t of terms) {
      if (norm.includes(t)) count += 1;
    }
    if (!count) continue;

    const score = count * 8;
    const rawText = String(p.text || "");
    const idx = rawText.toLowerCase().indexOf(terms[0]);
    const start = idx >= 0 ? Math.max(0, idx - 120) : 0;
    const snippet = rawText.slice(start, start + 280).trim();

    hits.push({ page: p.page, hits: count, score, snippet });
  }

  hits.sort((a, b) => b.score - a.score || a.page - b.page);
  return {
    totalScore: hits.reduce((s, h) => s + h.score, 0),
    totalHits: hits.reduce((s, h) => s + h.hits, 0),
    pageHits: hits.slice(0, 10),
    bestSnippet: hits[0]?.snippet || "",
  };
}

module.exports = {
  extractPdfText,
  extractPdfTextDetailed,
  extractPdfTextPages,
  searchInPages,
  tokenizeQuery,
  normalizeText,
  normalizeSearchText,
};
