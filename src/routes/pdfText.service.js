const fs = require("fs");

async function loadPdfJs() {
  const candidates = [
    "pdfjs-dist/legacy/build/pdf.mjs",
    "pdfjs-dist/legacy/build/pdf.min.mjs",
    "pdfjs-dist/build/pdf.mjs",
  ];

  let lastError = null;
  for (const modPath of candidates) {
    try {
      // Dynamic import is required because recent pdfjs-dist versions expose ESM builds.
      // eslint-disable-next-line no-await-in-loop
      const mod = await import(modPath);
      if (typeof mod?.getDocument === "function") return mod;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error("pdfjs-dist introuvable");
}

async function extractWithPdfJs(buf, { maxChars = 120000, perPage = false } = {}) {
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: true,
    disableWorker: true,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  const total = Number(pdf?.numPages || 0) || 0;
  const pages = [];
  const warnings = [];
  let all = "";
  let truncated = false;

  for (let i = 1; i <= total; i += 1) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent({ normalizeWhitespace: true });
    const items = Array.isArray(tc?.items) ? tc.items : [];

    const content = items
      .map((it) => (typeof it?.str === "string" ? it.str : ""))
      .join(" ")
      .replace(/\u0000/g, " ")
      .replace(/[\t\r]+/g, " ")
      .replace(/ +/g, " ")
      .trim();

    if (!content) warnings.push(`Aucun texte détecté sur la page ${i}`);

    if (perPage) {
      pages.push({
        pageNumber: i,
        text: content,
        chars: content.length,
      });
    }

    if (content) {
      const chunk = `[Page ${i}]\n${content}`;
      if (all.length) all += "\n\n";
      all += chunk;
      if (all.length >= maxChars) {
        all = all.slice(0, maxChars);
        truncated = true;
        break;
      }
    }
  }

  try {
    await loadingTask.destroy();
  } catch {
    // ignore
  }

  return {
    text: all.trim(),
    pages,
    totalPages: total,
    truncated,
    extractor: "pdfjs-dist",
    warnings,
  };
}

async function extractWithPdfParse(buf, { maxChars = 120000 } = {}) {
  const pdfParseModule = require("pdf-parse");

  if (typeof pdfParseModule === "function") {
    const data = await pdfParseModule(buf);
    const text = String(data?.text || "")
      .replace(/\u0000/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxChars);

    return {
      text,
      pages: [],
      totalPages: Number(data?.numpages || 0) || 0,
      truncated: text.length >= maxChars,
      extractor: "pdf-parse-v1",
      warnings: [],
    };
  }

  const PDFParse = pdfParseModule?.PDFParse;
  if (typeof PDFParse !== "function") {
    throw new Error("API pdf-parse non supportée");
  }

  const parser = new PDFParse({ data: buf });
  try {
    const result = await parser.getText();
    const text = String(result?.text || "")
      .replace(/\u0000/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxChars);

    return {
      text,
      pages: [],
      totalPages: Number(result?.total || 0) || 0,
      truncated: text.length >= maxChars,
      extractor: "pdf-parse-v2",
      warnings: [],
    };
  } finally {
    try {
      await parser.destroy();
    } catch {
      // ignore
    }
  }
}

function classifyExtraction(out, attempts) {
  const textChars = Number(out?.text?.length || 0);
  const pageCount = Number(out?.totalPages || 0);
  const nonEmptyPages = Array.isArray(out?.pages)
    ? out.pages.filter((p) => String(p?.text || "").trim().length > 0).length
    : null;

  let reason = null;
  let scanLikely = false;

  if (!textChars) {
    reason = "Aucun texte exploitable n'a été extrait du PDF.";
    scanLikely = true;
  } else if (pageCount >= 2 && textChars / Math.max(pageCount, 1) < 35) {
    reason = "Le PDF semble majoritairement scanné ou composé d'images.";
    scanLikely = true;
  } else if (nonEmptyPages != null && pageCount > 0 && nonEmptyPages <= Math.max(1, Math.floor(pageCount * 0.2))) {
    reason = "Très peu de pages contiennent du texte détectable.";
    scanLikely = true;
  }

  return {
    ok: textChars >= 50,
    reason,
    scanLikely,
    chars: textChars,
    totalPages: pageCount,
    nonEmptyPages,
    extractor: out?.extractor || null,
    truncated: Boolean(out?.truncated),
    warnings: Array.isArray(out?.warnings) ? out.warnings.slice(0, 20) : [],
    attempts,
  };
}

async function extractPdfTextDetailed(absPath, opts = {}) {
  const maxChars = Math.min(220000, Math.max(5000, Number(opts?.maxChars || 120000)));
  const perPage = Boolean(opts?.perPage);
  const buf = fs.readFileSync(absPath);
  const attempts = [];

  try {
    const viaPdfJs = await extractWithPdfJs(buf, { maxChars, perPage });
    const status = classifyExtraction(viaPdfJs, attempts);
    attempts.push({ extractor: viaPdfJs.extractor, ok: status.ok, error: null });
    if (status.ok || status.scanLikely) {
      return { ...viaPdfJs, extraction: status };
    }
  } catch (err) {
    attempts.push({ extractor: "pdfjs-dist", ok: false, error: err?.message || String(err) });
  }

  try {
    const viaPdfParse = await extractWithPdfParse(buf, { maxChars });
    const status = classifyExtraction(viaPdfParse, attempts);
    attempts.push({ extractor: viaPdfParse.extractor, ok: status.ok, error: null });
    return { ...viaPdfParse, extraction: status };
  } catch (err) {
    attempts.push({ extractor: "pdf-parse", ok: false, error: err?.message || String(err) });
  }

  const empty = {
    text: "",
    pages: [],
    totalPages: 0,
    truncated: false,
    extractor: null,
    warnings: [],
  };

  return {
    ...empty,
    extraction: {
      ok: false,
      reason: "L'extraction a échoué. Vérifie les dépendances PDF ou utilise un PDF texte/OCR.",
      scanLikely: false,
      chars: 0,
      totalPages: 0,
      nonEmptyPages: 0,
      extractor: null,
      truncated: false,
      warnings: [],
      attempts,
    },
  };
}

async function extractPdfText(absPath, opts = {}) {
  const out = await extractPdfTextDetailed(absPath, { ...opts, perPage: false });
  return out.text;
}

module.exports = {
  extractPdfText,
  extractPdfTextDetailed,
};
