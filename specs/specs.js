// Official Apsis Markdown & EBNF Specification Reader (`/specs/specs.js`)
// Zero external dependencies; HTML-escapes all raw source text prior to token formatting.

const DOCS = [
  {
    id: 'specification',
    title: 'Language Specification',
    file: 'SPECIFICATION.md',
    repoPath: 'docs/SPECIFICATION.md',
    kind: 'markdown',
    diagrams: ['quartet'],
  },
  {
    id: 'architecture',
    title: 'Compiler & Stage-3 Architecture',
    file: 'ARCHITECTURE.md',
    repoPath: 'docs/ARCHITECTURE.md',
    kind: 'markdown',
    diagrams: ['pipeline'],
  },
  {
    id: 'threat-model',
    title: 'Security & Proof TCB Threat Model',
    file: 'THREAT_MODEL.md',
    repoPath: 'docs/THREAT_MODEL.md',
    kind: 'markdown',
    diagrams: [],
  },
  {
    id: 'grammar',
    title: 'Formal Surface Grammar (EBNF)',
    file: 'GRAMMAR.ebnf',
    repoPath: 'docs/GRAMMAR.ebnf',
    kind: 'ebnf',
    diagrams: [],
  },
  {
    id: 'tour',
    title: 'Quickstart & Tour Guide',
    file: 'TOUR.md',
    repoPath: 'docs/TOUR.md',
    kind: 'markdown',
    diagrams: [],
  },
  {
    id: 'pitch',
    title: 'Why Apsis — Periapsis to Apoapsis',
    file: 'PITCH.md',
    repoPath: 'docs/PITCH.md',
    kind: 'markdown',
    diagrams: ['quartet', 'benchmarks', 'pipeline'],
  },
];

const DIAGRAMS = {
  quartet: {
    src: '/assets/diagrams/apsis-quartet.svg',
    alt: 'The Apsis Quartet: Value Exclusivity, Unified Static Physics & Geometry, Epistemic Provenance, and Linear Conservation',
    caption: 'Figure — The Apsis Quartet: four orthogonal type-system laws eliminating lifetime virality, unit/frame bugs, AI hallucination side effects, and resource leaks.',
  },
  pipeline: {
    src: '/assets/diagrams/apsis-pipeline.svg',
    alt: 'Apsis Sovereign Zero-LLVM Compiler Pipeline across 23 direct CPU, eBPF/Solana/EVM, GPU, Quantum, WebAssembly, and ZK targets',
    caption: 'Figure — Sovereign Zero-LLVM Pipeline: 16-byte Struct-of-Arrays ApsisIR lowering directly to 23 native CPU, chain/eBPF, GPU, QPU, and ZK targets.',
  },
  benchmarks: {
    src: '/assets/diagrams/apsis-benchmarks.svg',
    alt: 'Apsis Zero-LLVM Native ARM64 Benchmarks vs Apple Clang -O3 and Rust rustc -O',
    caption: 'Figure — Zero-LLVM Apple Silicon ARM64 execution & 6.5 GB/s SWAR throughput vs. Clang -O3 and Rust.',
  },
};

const FILE_LINK_TO_DOC = {
  'SPECIFICATION.md': 'specification',
  'ARCHITECTURE.md': 'architecture',
  'THREAT_MODEL.md': 'threat-model',
  'GRAMMAR.ebnf': 'grammar',
  'TOUR.md': 'tour',
  'PITCH.md': 'pitch',
};

const docCache = new Map();
const parsedIndex = []; // { docId, docTitle, slug, heading, plainText }
let activeDocId = 'specification';
let spyObserver = null;

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(text, seen) {
  let base = String(text)
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base) base = 'section';
  const count = seen.get(base) || 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function formatInline(raw) {
  // 1. Tokenize inline code spans first so inner characters are never touched by emphasis/link regexes.
  const codeTokens = [];
  const withPlaceholders = String(raw).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${escHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // 2. Escape all HTML characters in non-code prose.
  let safe = escHtml(withPlaceholders);

  // 3. Markdown links `[label](href)` — rewrite sibling `.md`/`.ebnf` links to in-reader tabs!
  safe = safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const cleanHref = href.replace(/^\.\//, '').replace(/^docs\//, '');
    const [filePart, hashPart] = cleanHref.split('#');
    if (FILE_LINK_TO_DOC[filePart]) {
      const targetDoc = FILE_LINK_TO_DOC[filePart];
      const suffix = hashPart ? `/${encodeURIComponent(hashPart)}` : '';
      return `<a href="#${targetDoc}${suffix}" data-spec-jump="${targetDoc}">${label}</a>`;
    }
    if (href.startsWith('http://') || href.startsWith('https://')) {
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
    return `<a href="${href}">${label}</a>`;
  });

  // 4. Bold, italic, and bare https:// URLs (outside existing tags).
  safe = safe
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');

  // 5. Restore escaped `<code>` tokens.
  return safe.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
}

function highlightCode(rawCode, lang) {
  const l = (lang || '').toLowerCase();
  if (l === 'ebnf') {
    return rawCode
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('(*') && trimmed.endsWith('*)')) {
          return `<span class="ebnf-cmt">${escHtml(line)}</span>`;
        }
        let s = escHtml(line);
        s = s.replace(/\(\*.*?\*\)/g, (m) => `<span class="ebnf-cmt">${m}</span>`);
        s = s.replace(/^(\s*[A-Z][A-Za-z0-9_]*)(\s*=)/, '<span class="ebnf-lhs">$1</span><span class="ebnf-op">$2</span>');
        s = s.replace(/&quot;([^&]*?)&quot;/g, '<span class="ebnf-str">&quot;$1&quot;</span>');
        return s;
      })
      .join('\n');
  }
  return escHtml(rawCode);
}

function splitTableRow(line) {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  const cells = [];
  let cur = '';
  let inBacktick = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '`') {
      inBacktick = !inBacktick;
      cur += ch;
    } else if (ch === '\\' && i + 1 < t.length && t[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (ch === '|' && !inBacktick) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function renderDiagramsHtml(keys) {
  if (!keys || keys.length === 0) return '';
  const items = keys
    .map((k) => DIAGRAMS[k])
    .filter(Boolean)
    .map(
      (d) => `<figure class="specs-diagram-card">
        <img src="${d.src}" alt="${escHtml(d.alt)}" loading="lazy">
        <figcaption>${escHtml(d.caption)}</figcaption>
      </figure>`
    )
    .join('');
  return items ? `<div class="specs-diagram-grid">${items}</div>` : '';
}

function renderEbnfDoc(doc, rawText) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const toc = [];
  const seen = new Map();
  const blocks = [];
  let curTitle = 'Top-Level Productions';
  let curSlug = slugify(`${doc.id}-${curTitle}`, seen);
  let curLines = [];

  const flushSection = () => {
    if (curLines.length === 0) return;
    const code = curLines.join('\n').trim();
    if (!code) return;
    toc.push({ slug: curSlug, text: curTitle, level: 2 });
    blocks.push(
      `<h2 id="${curSlug}" tabindex="-1"><a class="specs-heading-anchor" href="#${doc.id}/${curSlug}">${escHtml(curTitle)}</a></h2>` +
        renderCodeBlock(code, 'ebnf')
    );
    curLines = [];
  };

  for (const line of lines) {
    const secMatch = line.match(/^\(\*\s*---\s*(.+?)\s*---\s*\*\)\s*$/);
    if (secMatch) {
      flushSection();
      curTitle = secMatch[1];
      curSlug = slugify(`${doc.id}-${curTitle}`, seen);
    } else {
      curLines.push(line);
    }
  }
  flushSection();

  return {
    html: blocks.join('\n'),
    toc,
  };
}

let codeBlockSeq = 0;
function renderCodeBlock(code, lang) {
  const id = `spec-code-${++codeBlockSeq}`;
  const label = lang ? lang.toUpperCase() : 'TEXT';
  return `<div class="specs-code-block">
    <div class="specs-code-bar">
      <span>${escHtml(label)}</span>
      <button type="button" class="specs-copy-btn" data-copy-target="${id}">Copy</button>
    </div>
    <pre><code id="${id}">${highlightCode(code, lang)}</code></pre>
  </div>`;
}

function renderMarkdownDoc(doc, rawText) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const toc = [];
  const seen = new Map();
  let insertedLeadDiagrams = false;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fence = trimmed.match(/^```([A-Za-z0-9_+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || 'apsis';
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push(renderCodeBlock(buf.join('\n'), lang));
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      if (!insertedLeadDiagrams && doc.diagrams.length > 0) {
        out.push(renderDiagramsHtml(doc.diagrams));
        insertedLeadDiagrams = true;
      } else {
        out.push('<hr>');
      }
      i++;
      continue;
    }

    // Headings (`#` top title skipped or rendered as lead h2 so page keeps a single `<h1>`)
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const rawLevel = hMatch[1].length;
      const rawHeading = hMatch[2].trim();
      const plainHeading = rawHeading.replace(/`([^`]+)`/g, '$1').replace(/\*+/g, '');
      if (rawLevel === 1) {
        const slug = slugify(`${doc.id}-overview`, seen);
        out.push(`<h2 id="${slug}" tabindex="-1"><a class="specs-heading-anchor" href="#${doc.id}/${slug}">${formatInline(rawHeading)}</a></h2>`);
        toc.push({ slug, text: plainHeading, level: 2 });
      } else {
        const tag = rawLevel === 2 ? 'h2' : rawLevel === 3 ? 'h3' : 'h4';
        const slug = slugify(`${doc.id}-${plainHeading}`, seen);
        out.push(`<${tag} id="${slug}" tabindex="-1"><a class="specs-heading-anchor" href="#${doc.id}/${slug}">${formatInline(rawHeading)}</a></${tag}>`);
        if (rawLevel <= 3) {
          toc.push({ slug, text: plainHeading, level: rawLevel });
        }
      }
      i++;
      continue;
    }

    // Pipe table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|\s*:?-{2,}/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(lines[i]);
      const plainHeaders = headers.map((h) => h.replace(/`([^`]+)`/g, '$1').replace(/\*+/g, ''));
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const thHtml = headers.map((h) => `<th scope="col">${formatInline(h)}</th>`).join('');
      const trHtml = rows
        .map(
          (r) =>
            `<tr>${r
              .map((cell, idx) => {
                const lbl = escHtml(plainHeaders[idx] || '');
                return `<td data-label="${lbl}">${formatInline(cell)}</td>`;
              })
              .join('')}</tr>`
        )
        .join('');
      out.push(
        `<div class="specs-table-wrap" tabindex="0" role="region" aria-label="${escHtml(doc.title)} table">` +
          `<table class="specs-table"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table>` +
          `</div>`
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qbuf = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qbuf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote><p>${formatInline(qbuf.join(' '))}</p></blockquote>`);
      continue;
    }

    // Unordered or ordered list
    const ulMatch = trimmed.match(/^([*-])\s+(.+)$/);
    const olMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (ulMatch || olMatch) {
      const isOrdered = Boolean(olMatch);
      const listTag = isOrdered ? 'ol' : 'ul';
      const items = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        const m = isOrdered ? curTrim.match(/^\d+\.\s+(.+)$/) : curTrim.match(/^[*-]\s+(.+)$/);
        if (m) {
          let itemText = m[1];
          i++;
          // Fold indented sub-bullets / continuation lines cleanly
          const subBullets = [];
          while (i < lines.length && /^\s{2,}([*-]|\d+\.)\s+/.test(lines[i])) {
            subBullets.push(lines[i].trim().replace(/^([*-]|\d+\.)\s+/, ''));
            i++;
          }
          let subHtml = '';
          if (subBullets.length > 0) {
            subHtml = `<ul>${subBullets.map((sb) => `<li>${formatInline(sb)}</li>`).join('')}</ul>`;
          }
          items.push(`<li>${formatInline(itemText)}${subHtml}</li>`);
        } else {
          break;
        }
      }
      out.push(`<${listTag}>${items.join('')}</${listTag}>`);
      continue;
    }

    // Standard paragraph
    const pbuf = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('|') &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^([*-]|\d+\.)\s+/.test(lines[i].trim())
    ) {
      pbuf.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${formatInline(pbuf.join(' '))}</p>`);
  }

  if (!insertedLeadDiagrams && doc.diagrams.length > 0) {
    out.unshift(renderDiagramsHtml(doc.diagrams));
  }

  return {
    html: out.join('\n'),
    toc,
  };
}

function indexDocumentForSearch(doc, rawText, toc) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let currentHeading = doc.title;
  let currentSlug = toc[0] ? toc[0].slug : '';
  let headingIdx = 0;
  let chunk = [];

  const flush = () => {
    const plain = chunk.join(' ').replace(/\s+/g, ' ').trim();
    if (plain.length > 0) {
      parsedIndex.push({
        docId: doc.id,
        docTitle: doc.title,
        slug: currentSlug,
        heading: currentHeading,
        plainText: plain,
      });
    }
    chunk = [];
  };

  for (const line of lines) {
    const h = line.trim().match(/^(#{1,3})\s+(.+)$/);
    const ebnfSec = line.trim().match(/^\(\*\s*---\s*(.+?)\s*---\s*\*\)$/);
    if (h || ebnfSec) {
      flush();
      const title = (h ? h[2] : ebnfSec[1]).replace(/`([^`]+)`/g, '$1').replace(/\*+/g, '').trim();
      currentHeading = title;
      const matchToc = toc.find((t, idx) => idx >= headingIdx && t.text === title);
      if (matchToc) {
        currentSlug = matchToc.slug;
        headingIdx = toc.indexOf(matchToc) + 1;
      }
    } else {
      chunk.push(line);
    }
  }
  flush();
}

async function preloadAllDocs() {
  await Promise.all(
    DOCS.map(async (doc) => {
      const res = await fetch(`/specs/content/${doc.file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${doc.file}`);
      const rawText = await res.text();
      const rendered =
        doc.kind === 'ebnf' ? renderEbnfDoc(doc, rawText) : renderMarkdownDoc(doc, rawText);
      const lineCount = rawText.split('\n').length;
      docCache.set(doc.id, { ...rendered, rawText, lineCount });
      indexDocumentForSearch(doc, rawText, rendered.toc);
    })
  );
}

function setupScrollspy() {
  if (spyObserver) {
    spyObserver.disconnect();
    spyObserver = null;
  }
  const tocList = document.getElementById('specs-toc-list');
  const links = Array.from(tocList.querySelectorAll('a[href^="#"]'));
  if (links.length === 0) return;

  const linkBySlug = new Map();
  const headings = [];
  for (const a of links) {
    const slug = a.getAttribute('data-slug');
    if (!slug) continue;
    linkBySlug.set(slug, a);
    const el = document.getElementById(slug);
    if (el) headings.push(el);
  }

  const setActive = (slug) => {
    for (const [s, a] of linkBySlug.entries()) {
      const active = s === slug;
      a.classList.toggle('target-current', active);
      if (active) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };

  if (headings[0]) setActive(headings[0].id);

  if ('IntersectionObserver' in window && headings.length > 0) {
    spyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-10% 0px -76% 0px', threshold: 0 }
    );
    headings.forEach((h) => spyObserver.observe(h));
  }
}

function activateDoc(docId, optionalSlug, pushHash = true) {
  const doc = DOCS.find((d) => d.id === docId) || DOCS[0];
  const cached = docCache.get(doc.id);
  if (!cached) return;
  activeDocId = doc.id;

  // Update ARIA tab states + roving tabindex
  const tabs = Array.from(document.querySelectorAll('.specs-tab'));
  for (const t of tabs) {
    const sel = t.dataset.doc === doc.id;
    t.setAttribute('aria-selected', String(sel));
    t.tabIndex = sel ? 0 : -1;
  }
  const panel = document.getElementById('specs-panel');
  panel.setAttribute('aria-labelledby', `tab-${doc.id}`);

  // Update toolbar badges & links
  document.getElementById('specs-file-badge').textContent = doc.repoPath;
  document.getElementById('specs-stats-badge').textContent = `${cached.lineCount.toLocaleString()} lines · ${cached.toc.length} sections`;
  document.getElementById('specs-raw-url').href = `/specs/content/${doc.file}`;
  document.getElementById('specs-gh-url').href = `https://github.com/apsislang/apsis/blob/main/${doc.repoPath}`;

  // Inject rendered content
  const article = document.getElementById('specs-article');
  article.innerHTML = cached.html;

  // Build sticky TOC
  const tocList = document.getElementById('specs-toc-list');
  document.getElementById('specs-toc-title').textContent = `${doc.title}`;
  tocList.innerHTML = cached.toc
    .map(
      (item) =>
        `<li><a href="#${item.slug}" data-slug="${item.slug}" class="${item.level === 3 ? 'toc-h3' : 'toc-h2'}">${escHtml(item.text)}</a></li>`
    )
    .join('');

  // Responsive TOC collapse on mobile click
  const tocDetails = document.getElementById('specs-toc-details');
  const desktopMq = window.matchMedia('(min-width: 961px)');
  tocDetails.open = desktopMq.matches;
  tocList.querySelectorAll('a[data-slug]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const slug = a.getAttribute('data-slug');
      const target = document.getElementById(slug);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        target.focus({ preventScroll: true });
        history.replaceState(null, '', `#${doc.id}/${slug}`);
      }
      if (!desktopMq.matches) tocDetails.open = false;
    });
  });

  // Wire copy buttons & inter-doc links inside prose
  article.querySelectorAll('.specs-copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const codeEl = document.getElementById(btn.dataset.copyTarget);
      if (!codeEl) return;
      try {
        await navigator.clipboard.writeText(codeEl.textContent || '');
        btn.textContent = 'Copied ✓';
        setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1400);
      } catch (_) {
        btn.textContent = 'Failed';
      }
    });
  });

  article.querySelectorAll('a[data-spec-jump]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      activateDoc(a.dataset.specJump, null, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  setupScrollspy();

  if (optionalSlug) {
    const target = document.getElementById(optionalSlug);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.focus({ preventScroll: true });
    }
    if (pushHash) history.replaceState(null, '', `#${doc.id}/${optionalSlug}`);
  } else if (pushHash) {
    history.replaceState(null, '', `#${doc.id}`);
  }
}

function parseLocationHash() {
  const raw = location.hash.replace(/^#/, '').trim();
  if (!raw) return { docId: 'specification', slug: null };
  const [first, second] = raw.split('/');
  if (DOCS.some((d) => d.id === first)) {
    return { docId: first, slug: second || null };
  }
  // Direct slug link
  for (const d of DOCS) {
    if (first.startsWith(`${d.id}-`)) {
      return { docId: d.id, slug: first };
    }
  }
  return { docId: 'specification', slug: null };
}

function runSearch(query) {
  const panel = document.getElementById('specs-search-results');
  const countEl = document.getElementById('specs-search-count');
  const listEl = document.getElementById('specs-hit-list');
  const q = query.trim();
  if (q.length < 2) {
    panel.hidden = true;
    listEl.innerHTML = '';
    return;
  }

  const lower = q.toLowerCase();
  const hits = [];
  for (const entry of parsedIndex) {
    const hPos = entry.heading.toLowerCase().indexOf(lower);
    const bPos = entry.plainText.toLowerCase().indexOf(lower);
    if (hPos !== -1 || bPos !== -1) {
      const score = (hPos !== -1 ? 10 : 0) + (entry.docId === activeDocId ? 2 : 0);
      let snippet = entry.plainText;
      if (bPos !== -1) {
        const start = Math.max(0, bPos - 55);
        const end = Math.min(entry.plainText.length, bPos + q.length + 85);
        snippet = (start > 0 ? '…' : '') + entry.plainText.slice(start, end) + (end < entry.plainText.length ? '…' : '');
      } else {
        snippet = entry.plainText.slice(0, 140) + (entry.plainText.length > 140 ? '…' : '');
      }
      hits.push({ entry, score, snippet });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  const topHits = hits.slice(0, 18);

  countEl.textContent = `${hits.length} section match${hits.length === 1 ? '' : 'es'} across all 6 documents`;
  const escRe = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  listEl.innerHTML = topHits
    .map(({ entry, snippet }) => {
      const safeSnippet = escHtml(snippet).replace(escRe, '<mark>$1</mark>');
      return `<li>
        <button type="button" class="specs-hit-btn" data-hit-doc="${entry.docId}" data-hit-slug="${entry.slug}">
          <div class="specs-hit-meta"><span>${escHtml(entry.docTitle)}</span> &middot; <span>${escHtml(entry.heading)}</span></div>
          <div class="specs-hit-snippet">${safeSnippet}</div>
        </button>
      </li>`;
    })
    .join('');

  listEl.querySelectorAll('.specs-hit-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      panel.hidden = true;
      activateDoc(btn.dataset.hitDoc, btn.dataset.hitSlug, true);
    });
  });
  panel.hidden = false;
}

async function initSpecsReader() {
  const tabs = Array.from(document.querySelectorAll('.specs-tab'));
  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateDoc(tab.dataset.doc, null, true));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx !== -1) {
        e.preventDefault();
        tabs[nextIdx].focus();
        activateDoc(tabs[nextIdx].dataset.doc, null, true);
      }
    });
  });

  const searchInput = document.getElementById('specs-search');
  const clearBtn = document.getElementById('specs-search-clear');
  searchInput.addEventListener('input', () => runSearch(searchInput.value));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      searchInput.value = '';
      runSearch('');
      searchInput.blur();
    }
  });
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    runSearch('');
  });
  document.addEventListener('keydown', (e) => {
    if (
      (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
      document.activeElement !== searchInput &&
      !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')
    ) {
      e.preventDefault();
      searchInput.focus();
    }
  });

  try {
    await preloadAllDocs();
    const { docId, slug } = parseLocationHash();
    activateDoc(docId, slug, false);
    window.addEventListener('hashchange', () => {
      const next = parseLocationHash();
      if (next.docId !== activeDocId || next.slug) {
        activateDoc(next.docId, next.slug, false);
      }
    });
  } catch (err) {
    document.getElementById('specs-article').innerHTML =
      `<p>Failed loading specification documents: <code>${escHtml(err.message)}</code></p>`;
  }
}

initSpecsReader();
