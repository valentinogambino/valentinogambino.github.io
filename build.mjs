// Genera los documentos de data/cv.json según GUIA.md (MIT CAPD).
//   Resume (ing, dev): docs/  -> GitHub Pages
//   CV académico:      local/ -> solo en esta compu, no se publica
// Cada documento sale en ES y EN, en HTML y en PDF A4 y Carta.
//   node build.mjs           HTML + PDF + test ATS
//   node build.mjs --no-pdf  solo HTML (más rápido mientras se edita)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, mkdtempSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkSensible } from './scripts/check-sensible.mjs';
import { checkAts, checkText, documentText } from './scripts/check-ats.mjs';
import { resumeDocx } from './scripts/docx.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = { publish: join(ROOT, 'docs'), local: join(ROOT, 'local') };
const LANGS = ['es', 'en'];
const PAPERS = { a4: 'A4', letter: 'letter' };
const MAX_PAGES = { resume: 1, cv: 4 };
const EDGE_PATHS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

const cv = JSON.parse(readFileSync(join(ROOT, 'data/cv.json'), 'utf8'));
// Plantilla del documento MIT (PDF, Word y página del CV académico). La portada web es src/template.html.
const printTemplate = readFileSync(join(ROOT, 'src/print.html'), 'utf8');
const webTemplate = readFileSync(join(ROOT, 'src/template.html'), 'utf8');

const esc = (s) => String(s)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const t = (v, lang) => (v && typeof v === 'object' ? v[lang] : v);
const now = new Date();

const period = (start, end, L) => `${start} – ${end ?? L.present}`;
// MIT pide la fecha de egreso (o de egreso previsto) en vez del período.
const studyDates = (e, L) => (e.expected ? L.expected.replace('{year}', e.expected) : period(e.start, e.end, L));
const decimal = (n, lang) => n.toFixed(2).replace('.', lang === 'es' ? ',' : '.');
const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

function header(lang) {
  const c = cv.contact;
  const parts = [esc(t(c.location, lang)), `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`];
  for (const url of [c.linkedin, c.github].filter(Boolean)) {
    const shown = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    parts.push(`<a href="${esc(url)}">${esc(shown)}</a>`);
  }
  return `<header class="doc-head">
  <h1>${esc(cv.name)}</h1>
  <p class="contact">${parts.join('<span class="sep" aria-hidden="true"> · </span>')}</p>
</header>`;
}

// Resume: la fecha acompaña a la institución. En educación, el lugar va aparte
// para que la extracción del PDF lea la fecha antes de pasar a la línea siguiente.
// CV (Sample CVs de MIT): institución y lugar en una línea, título y fecha en la siguiente.
function entry(kind, { org, place, placeLine, title, when, lines = [], bullets = [] }) {
  const rows = kind === 'resume'
    ? [`<p class="row"><span><b>${esc(org)}</b>${place ? ` | ${esc(place)}` : ''}</span><span class="when">${esc(when)}</span></p>`,
       placeLine && `<p>${esc(placeLine)}</p>`,
       title && `<p><i>${esc(title)}</i></p>`]
    : [`<p class="row"><b>${esc(org)}</b><span class="when">${esc(place ?? '')}</span></p>`,
       `<p class="row"><i>${esc(title ?? '')}</i><span class="when">${esc(when)}</span></p>`];
  return `<article class="entry">
${[...rows, ...lines.map((l) => `<p>${l}</p>`)].filter(Boolean).join('\n')}${bullets.length
    ? `\n<ul>\n${bullets.map((b) => `<li>${esc(b)}</li>`).join('\n')}\n</ul>` : ''}
</article>`;
}

function coursework(e, key, lang) {
  if (key !== 'all') return e.coursework?.[key]?.[lang] ?? [];
  return [...new Set(Object.values(e.coursework ?? {}).flatMap((c) => c[lang] ?? []))];
}

const inDoc = (item, doc) => !item.only || item.only.includes(doc.id);

const languagesLine = (lang) =>
  cv.languages.map((l) => `${t(l.name, lang)} (${t(l.level, lang)})`).join(', ');

const sections = {
  profile: (doc, lang) => doc.profile ? `<p>${esc(t(doc.profile, lang))}</p>` : '',

  // educationMerge { origen: destino }: el origen no lleva entrada propia y su
  // mergedNote cierra la entrada de destino (ej. Mecánica UTN dentro de la UCA).
  education: (doc, lang, L) => doc.educationOrder.map((key) => {
    const e = cv.education[key];
    const merged = Object.entries(doc.educationMerge ?? {})
      .filter(([, into]) => into === key).map(([from]) => t(cv.education[from].mergedNote, lang));
    const progress = doc.progress && e.progress && (doc.kind === 'cv' || !e.end)
      && L.progress.replace('{approved}', e.progress.approved).replace('{total}', e.progress.total);
    const inlineProgress = doc.kind === 'resume' && progress;
    const facts = [
      !inlineProgress && progress,
      t(e.detail, lang),
      e.gpa != null && L.gpa.replace('{gpa}', decimal(e.gpa, lang)),
      ...merged,
    ].filter(Boolean).map(sentence).map(esc).join(' ');
    const courses = coursework(e, doc.coursework, lang);
    const label = doc.coursework === 'all' ? L.courseworkAll : L.coursework;
    const place = t(e.location, lang);
    return entry(doc.kind, {
      org: t(e.institution, lang),
      place: doc.kind === 'cv' ? place : undefined,
      title: inlineProgress
        ? `${sentence(t(e.degree, lang))} ${sentence(progress)}`
        : t(e.degree, lang),
      when: studyDates(e, L),
      lines: [
        facts,
        courses.length && `<b>${esc(label)}:</b> ${courses.map(esc).join(', ')}`,
      ].filter(Boolean),
      placeLine: doc.kind === 'resume' ? place : undefined,
    });
  }).join('\n'),

  // En experiencia y proyectos, "only" limita la entrada a esos documentos.
  experience: (doc, lang, L) => cv.experience.filter((x) => inDoc(x, doc)).map((x) => entry(doc.kind, {
    org: t(x.org, lang),
    place: t(x.location, lang),
    title: t(x.role, lang),
    when: period(x.start, x.end, L),
    bullets: t(x.bullets, lang) ?? [],
  })).join('\n'),

  // Sample MIT 2025: "Título | tecnologías" con la fecha a la derecha.
  projects: (doc, lang, L) => cv.projects.filter((p) => inDoc(p, doc)).map((p) => entry(doc.kind, {
    org: t(p.title, lang),
    place: (p.tools ?? []).map((x) => t(x, lang)).join(', '),
    when: p.end ? period(p.start, p.end, L) : p.start,
    bullets: t(p.bullets, lang) ?? [],
  })).join('\n'),

  // Una línea por categoría, sin niveles.
  // Un ítem con "only" sale solo en esos documentos.
  skills: (doc, lang) => {
    const lines = doc.skillOrder.map((key) => {
      const g = cv.skills[key];
      const items = g.items.filter((i) => inDoc(i, doc));
      return `<b>${esc(t(g.label, lang))}:</b> ${items.map((i) => esc(t(i, lang))).join(', ')}`;
    });
    return lines.map((l) => `<p class="hang">${l}</p>`).join('\n');
  },

  languages: (doc, lang) => `<p>${esc(languagesLine(lang))}</p>`,

  certifications: (doc, lang) => cv.certifications
    .map((c) => {
      const name = t(c.name, lang);
      const issuerAndDate = `${c.issuer}, ${t(c.date, lang)}`;
      const line = doc.kind === 'resume' ? `${name}, ${issuerAndDate}` : `${name}. ${issuerAndDate}.`;
      return `<p>${esc(line)}</p>`;
    }).join('\n'),
};

// ---------- Portada web (resumes publicados) ----------

const WEB_ROOT = '/'; // las rutas de la web se resuelven contra la raíz del sitio

// Ruta relativa entre dos rutas del sitio ("/resume/en/" -> "/resume/x.pdf" = "../x.pdf").
function relHref(from, to) {
  const a = from.split('/').filter(Boolean);
  const b = to.split('/').filter(Boolean);
  const isDir = to.endsWith('/');
  const target = isDir ? b : b.slice(0, -1);
  let i = 0;
  while (i < a.length && i < target.length && a[i] === target[i]) i++;
  const down = target.slice(i).join('/');
  const tail = isDir ? '' : b.at(-1);
  return '../'.repeat(a.length - i) + (down ? `${down}/` : '') + tail || './';
}

// Cifras de la franja: salen de education.*.progress, languages y start/end de la entrada.
// Una cifra sin dato no se renderiza.
function webStats(doc, lang, W) {
  return (doc.stats ?? []).map((s) => {
    if (s.kind === 'progress') {
      const e = cv.education[s.education];
      if (!e?.progress) return null;
      return { value: String(e.progress.approved), unit: `/${e.progress.total}`,
        label: W.statCourses.replace('{degree}', t(e.degree, lang)) };
    }
    if (s.kind === 'language') {
      const l = cv.languages.find((x) => x.name.en === s.language);
      if (!l) return null;
      const [value, ...rest] = t(l.level, lang).split(', ');
      return { value, unit: '', label: rest.length ? `${t(l.name, lang)} · ${rest.join(' ')}` : t(l.name, lang) };
    }
    if (s.kind === 'years') {
      const e = cv.education[s.education];
      const years = Number(e?.end) - Number(e?.start);
      if (!(years > 0)) return null;
      return { value: String(years), unit: '', label: W.statYears };
    }
    return null;
  }).filter(Boolean);
}

function webEntry({ title, meta, when, courses, bullets = [] }, L) {
  return `<article class="entry">
<div class="entry-main">
<h3>${esc(title)}</h3>${meta.filter(Boolean).map((m) => `\n<p>${esc(m)}</p>`).join('')}${courses?.length
    ? `\n<p class="courses"><b>${esc(L.coursework)}:</b> ${courses.map(esc).join(', ')}</p>` : ''}${bullets.length
    ? `\n<ul>\n${bullets.map((b) => `<li>${esc(b)}</li>`).join('\n')}\n</ul>` : ''}
</div>
<p class="when">${esc(when)}</p>
</article>`;
}

const webSections = {
  education: (doc, lang, L) => doc.educationOrder.map((key) => {
    const e = cv.education[key];
    const merged = Object.entries(doc.educationMerge ?? {})
      .filter(([, into]) => into === key).map(([from]) => t(cv.education[from].mergedNote, lang));
    const facts = [t(e.detail, lang), e.gpa != null && L.gpa.replace('{gpa}', decimal(e.gpa, lang)), ...merged]
      .filter(Boolean).map(sentence).join(' ');
    return webEntry({
      title: t(e.degree, lang),
      meta: [t(e.institution, lang), facts],
      when: e.expected ? `${e.start} · ${L.expected.replace('{year}', e.expected)}` : period(e.start, e.end, L),
      courses: coursework(e, doc.coursework, lang),
    }, L);
  }).join('\n'),

  experience: (doc, lang, L) => cv.experience.filter((x) => inDoc(x, doc)).map((x) => webEntry({
    title: t(x.role, lang),
    meta: [[t(x.org, lang), t(x.location, lang)].filter(Boolean).join(' · ')],
    when: period(x.start, x.end, L),
    bullets: t(x.bullets, lang) ?? [],
  }, L)).join('\n'),

  projects: (doc, lang, L) => cv.projects.filter((p) => inDoc(p, doc)).map((p) => webEntry({
    title: t(p.title, lang),
    meta: [(p.tools ?? []).map((x) => t(x, lang)).join(', ')],
    when: p.end ? period(p.start, p.end, L) : p.start,
    bullets: t(p.bullets, lang) ?? [],
  }, L)).join('\n'),

  skills: (doc, lang, L) => {
    const groups = doc.skillOrder.map((key) => {
      const g = cv.skills[key];
      return [t(g.label, lang), g.items.filter((i) => inDoc(i, doc)).map((i) => t(i, lang)).join(', ')];
    });
    groups.push([L.languages, languagesLine(lang)]);
    return `<dl class="skills">\n${groups.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n')}\n</dl>`;
  },
};

// Metadatos para buscadores y redes (Open Graph, Twitter) y el JSON-LD Person (sin email ni teléfono).
// Solo en documentos indexables: la versión Desarrollo se comparte por link y lleva noindex.
function webSeo(doc, lang, L, { title, description }) {
  const url = (l) => cv.siteUrl + doc.path + (l === 'en' ? 'en/' : '');
  const other = lang === 'es' ? 'en' : 'es';
  const og = (p, v) => `<meta property="${p}" content="${esc(v)}">`;
  const tags = [
    og('og:type', 'website'), og('og:site_name', cv.name), og('og:title', title), og('og:description', description),
    og('og:url', url(lang)), og('og:locale', L.web.locale), og('og:locale:alternate', cv.labels[other].web.locale),
    '<meta name="twitter:card" content="summary">',
    `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(description)}">`,
  ];
  const schools = [...new Set(Object.values(cv.education).map((e) => t(e.institution, lang)))];
  const sameAs = [cv.contact.linkedin, cv.contact.github].filter(Boolean);
  const person = {
    '@context': 'https://schema.org', '@type': 'Person', name: cv.name, url: url(lang),
    ...(sameAs.length ? { sameAs } : {}),
    alumniOf: schools.map((name) => ({ '@type': 'EducationalOrganization', name })),
    knowsLanguage: cv.languages.map((l) => t(l.name, lang)),
  };
  const json = JSON.stringify(person).replaceAll('<', String.raw`\u003c`);
  return { tags, jsonld: `<script type="application/ld+json">${json}</script>` };
}

function renderWeb(key, lang, { meta }) {
  const doc = { ...cv.documents[key], id: key };
  const L = cv.labels[lang];
  const W = L.web;
  const other = lang === 'es' ? 'en' : 'es';
  const dir = (id, l) => WEB_ROOT + cv.documents[id].path + (l === 'en' ? 'en/' : '');
  const here = dir(key, lang);
  const root = relHref(here, '/');
  const file = (paper, ext) => relHref(here, `${WEB_ROOT}${doc.path}${doc.file[lang]}-${paper}.${ext}`);

  const parts = cv.name.split(' ');
  const brand = [...parts.slice(0, -1).map((p) => `${p[0]}.`), parts.at(-1)].join(' ');
  const name = `<span>${esc(parts[0])}</span> <span>${esc(parts.slice(1).join(' '))}</span>`;

  const section = (id, html, wrapClass) => html && [id, `<section class="sec" id="s-${id}" aria-labelledby="h-${id}">
<h2 class="sec-label" id="h-${id}">${esc(W.headings[id])}</h2>
<div class="sec-body">
<div class="${wrapClass}">
${html}
</div>
</div>
</section>`];
  const rendered = Object.keys(webSections).filter((id) => doc.sections.includes(id))
    .map((id) => section(id, webSections[id](doc, lang, L), id === 'skills' ? 'plain' : 'entries'));
  const links = [
    [L.pdfA4, file('a4', 'pdf')], [L.pdfLetter, file('letter', 'pdf')],
    [L.docxA4, file('a4', 'docx')], [L.docxLetter, file('letter', 'docx')],
  ].map(([label, href]) => `<a href="${esc(href)}" download>${esc(label)} <span aria-hidden="true">↓</span></a>`);
  if (doc.counterpart) {
    links.push(`<a class="wide" href="${esc(relHref(here, dir(doc.counterpart, lang)))}">${esc(W.versionLink[doc.counterpart])} <span aria-hidden="true">→</span></a>`);
  }
  rendered.push(section('downloads', `<div class="downloads">\n${links.join('\n')}\n</div>`, 'plain'));
  const present = rendered.filter(Boolean);

  const nav = [
    ...present.map(([id]) => `<a href="#s-${id}">${esc(W.headings[id])}</a>`),
    `<a href="${esc(relHref(here, dir(key, other)))}" hreflang="${other}" lang="${other}" aria-label="${esc(L.otherLang)}">${esc(W.otherLangShort)}</a>`,
  ];

  const stats = webStats(doc, lang, W);
  const statsHtml = stats.length ? `<ul class="stats" aria-label="${esc(W.statsLabel)}">\n${stats.map((s) =>
    `<li class="stat"><p class="stat-n">${esc(s.value)}${s.unit ? `<span>${esc(s.unit)}</span>` : ''}</p><p class="stat-l">${esc(s.label)}</p></li>`).join('\n')}\n</ul>` : '';

  const c = cv.contact;
  const actions = [
    `<a class="btn btn-solid" href="${esc(file(W.heroPaper, 'pdf'))}" download><span>${esc(W.downloadCv)}</span> <span aria-hidden="true">↓</span></a>`,
    `<a class="btn btn-line" href="mailto:${esc(c.email)}"><span>${esc(c.email)}</span> <span aria-hidden="true">→</span></a>`,
    (c.linkedin || c.github) && `<div class="social-links">${['linkedin', 'github'].filter((id) => c[id])
      .map((id) => `<a class="text-link" href="${esc(c[id])}" rel="me noopener">${esc(W[id])}</a>`).join(' ')}</div>`,
  ].filter(Boolean).join('\n');

  const date = `${L.months[now.getMonth()]}${lang === 'es' ? ' de ' : ' '}${now.getFullYear()}`;
  const lead = W.lead[key];
  const title = `${cv.name} — ${L.kind[doc.kind]}${L.variant[key]}`;
  const description = `${cv.name}. ${lead}`;
  const seo = doc.index ? webSeo(doc, lang, L, { title, description }) : { tags: [], jsonld: '' };
  const vars = {
    lang, root, title, description,
    meta: [meta, ...seo.tags].join('\n'),
    jsonld: seo.jsonld,
    skip: W.skip, navLabel: W.navLabel, brand,
    nav: nav.join('\n'),
    location: t(c.location, lang), name, lead, actions,
    stats: statsHtml,
    sections: present.map(([, html]) => html).join('\n'),
    updated: W.updatedIn.replace('{date}', date),
  };
  const raw = new Set(['meta', 'jsonld', 'nav', 'name', 'actions', 'stats', 'sections']);
  return webTemplate.replace(/\{\{(\w+)\}\}/g, (_, k) => (raw.has(k) ? vars[k] : esc(vars[k])));
}

function render(key, lang) {
  const doc = { ...cv.documents[key], id: key };
  const L = cv.labels[lang];
  const other = lang === 'es' ? 'en' : 'es';
  const outRoot = doc.publish ? OUT.publish : OUT.local;
  const path = doc.path + (lang === 'en' ? 'en/' : '');
  const root = '../'.repeat(path.split('/').filter(Boolean).length);
  // Los PDF viven en la carpeta del documento, junto a la página en español.
  const file = (paper) => `${doc.file[lang]}-${paper}.pdf`;
  const pdfHref = (paper) => `${lang === 'en' ? '../' : ''}${file(paper)}`;
  // El resume también sale en Word para los portales que no aceptan PDF.
  const docxFile = (paper) => `${doc.file[lang]}-${paper}.docx`;
  const docxHref = (paper) => `${lang === 'en' ? '../' : ''}${docxFile(paper)}`;

  const body = [
    header(lang),
    ...doc.sections.map((name) => {
      const html = sections[name](doc, lang, L);
      return html && `<section class="sec" aria-labelledby="h-${name}">
<h2 id="h-${name}">${esc(L.headings[doc.kind][name])}</h2>
<div class="sec-body">
${html}
</div>
</section>`;
    }).filter(Boolean),
  ].join('\n');

  const meta = [];
  if (!doc.index) meta.push('<meta name="robots" content="noindex">');
  if (doc.publish) {
    const url = (l) => cv.siteUrl + doc.path + (l === 'en' ? 'en/' : '');
    meta.push(`<link rel="canonical" href="${esc(url(lang))}">`,
      `<link rel="alternate" hreflang="${lang}" href="${esc(url(lang))}">`,
      `<link rel="alternate" hreflang="${other}" href="${esc(url(other))}">`,
      `<link rel="alternate" hreflang="x-default" href="${esc(url('es'))}">`);
  }
  // El CV lleva nombre y número de página desde la segunda hoja, como los Sample CVs.
  if (doc.kind === 'cv') {
    const name = cv.name.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
    meta.push(`<style>
@page { @top-left { content: "${name}"; } @top-right { content: counter(page) "/" counter(pages); } }
@page :first { @top-left { content: none; } @top-right { content: none; } @bottom-center { content: counter(page) "/" counter(pages); } }
</style>`);
  }

  const controls = [
    `<a href="${lang === 'es' ? 'en/' : '../'}" hreflang="${other}" lang="${other}">${esc(L.otherLang)}</a>`,
    `<a href="${pdfHref('a4')}" download>${esc(L.pdfA4)}</a>`,
    `<a href="${pdfHref('letter')}" download>${esc(L.pdfLetter)}</a>`,
    ...(doc.kind === 'resume' ? [
      `<a href="${docxHref('a4')}" download>${esc(L.docxA4)}</a>`,
      `<a href="${docxHref('letter')}" download>${esc(L.docxLetter)}</a>`,
    ] : []),
  ].join('\n');

  const vars = {
    lang,
    title: `${cv.name} — ${L.kind[doc.kind]}${L.variant[key]}`,
    meta: meta.join('\n'),
    root,
    controlsLabel: L.controls,
    controls,
    kind: doc.kind,
    updated: `${L.updated}: ${L.months[now.getMonth()]} ${lang === 'es' ? 'de ' : ''}${now.getFullYear()}`,
    body,
  };
  const raw = new Set(['meta', 'controls', 'body']);
  const fill = (tpl, v) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => (raw.has(k) ? v[k] : esc(v[k])));
  const html = doc.kind === 'resume' ? renderWeb(key, lang, { meta: meta.join('\n') }) : fill(printTemplate, vars);
  const out = join(outRoot, path, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  const docx = doc.kind !== 'resume' ? [] : Object.keys(PAPERS).map((paper) => {
    const docxPath = join(outRoot, doc.path, docxFile(paper));
    const { buffer, text } = resumeDocx(body, { paper, title: vars.title, author: cv.name, lang });
    writeFileSync(docxPath, buffer);
    return { file: docxPath, text };
  });
  return {
    docx,
    key, lang, kind: doc.kind, html: out,
    // El PDF del resume sale de este HTML (en el directorio temporal), no de la página publicada.
    printHtml: doc.kind === 'resume' ? fill(printTemplate, { ...vars, root: '' }) : null,
    text: documentText(body),
    pdfs: Object.keys(PAPERS).map((paper) => ({ paper, file: join(outRoot, doc.path, file(paper)) })),
  };
}

// Edge imprime una copia temporal de la página con el tamaño de hoja fijado;
// <base> hace que la hoja de estilos se resuelva igual que en la página real.
function printPdf(htmlFile, paper, pdfFile, tmp, kind) {
  const edge = EDGE_PATHS.find(existsSync);
  if (!edge) throw new Error('No encontré Microsoft Edge para generar los PDF.');
  const margins = kind === 'resume' && paper === 'a4' ? ' margin-left: 0.625in; margin-right: 0.625in;' : '';
  const page = readFileSync(htmlFile, 'utf8').replace('<head>',
    `<head>\n<base href="${pathToFileURL(dirname(htmlFile)).href}/">`)
    .replace('</head>', `<style>@page { size: ${PAPERS[paper]};${margins} }</style>\n</head>`);
  const tmpHtml = join(tmp, `${Math.random().toString(36).slice(2)}.html`);
  writeFileSync(tmpHtml, page);
  rmSync(pdfFile, { force: true });
  execFileSync(edge, [
    '--headless=new',
    '--disable-gpu',
    `--user-data-dir=${join(tmp, 'edge')}`,
    '--no-pdf-header-footer',
    '--virtual-time-budget=8000',
    `--print-to-pdf=${pdfFile}`,
    pathToFileURL(tmpHtml).href,
  ], { stdio: 'ignore', env: { ...process.env, TEMP: tmp, TMP: tmp } });
  if (!existsSync(pdfFile)) throw new Error(`Edge no generó ${pdfFile}`);
  scrubPdfInfo(pdfFile);
}

// Edge escribe su user-agent (SO y versión) en /Creator y /Producer. Se pisan con
// texto del mismo largo para no correr los offsets de la tabla xref del PDF.
function scrubPdfInfo(pdfFile) {
  const pdf = readFileSync(pdfFile).toString('latin1');
  const clean = pdf.replace(/\/(Creator|Producer) \(((?:\\.|[^\\)])*)\)/g, (_, key, inner) =>
    inner.length < 2 ? `/${key} (${' '.repeat(inner.length)})` : `/${key} (${'CV'.padEnd(inner.length, ' ')})`);
  writeFileSync(pdfFile, Buffer.from(clean, 'latin1'));
}

for (const dir of Object.values(OUT)) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}
// docs/ lleva la portada web; local/ (CV académico) sigue con la hoja del documento MIT.
copyFileSync(join(ROOT, 'src/styles.css'), join(OUT.publish, 'styles.css'));
copyFileSync(join(ROOT, 'src/favicon.svg'), join(OUT.publish, 'favicon.svg'));
copyFileSync(join(ROOT, 'src/print.css'), join(OUT.local, 'styles.css'));
writeFileSync(join(OUT.publish, '.nojekyll'), '');
// La raíz del sitio queda para el portfolio; mientras tanto redirige al resume.
writeFileSync(join(OUT.publish, 'index.html'), `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(cv.name)}</title>
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${esc(cv.home)}">
<link rel="canonical" href="${esc(cv.siteUrl + cv.home)}">
</head>
<body><p><a href="${esc(cv.home)}">${esc(cv.name)}</a></p></body>
</html>
`);

const pages = [];
for (const key of Object.keys(cv.documents)) {
  for (const lang of LANGS) pages.push(render(key, lang));
}
console.log(`HTML: ${pages.length} páginas`);

// El Word sale del mismo HTML: tiene que traer todo el texto de la página, en orden.
const docxFailures = pages.flatMap((p) => p.docx.flatMap(({ file, text }) =>
  checkText(text, p.text).map((f) => `${relative(ROOT, file)}: ${f}`)));
if (docxFailures.length) {
  console.error('check-docx falló:\n  ' + docxFailures.join('\n  '));
  process.exit(1);
}
console.log(`Word: ${pages.reduce((n, p) => n + p.docx.length, 0)} archivos`);

// La guardia corre sobre los HTML antes de imprimir: los PDF salen de esos mismos
// HTML (y comprimidos no se pueden revisar con regex). Si falla, se borran docs/ y
// local/ para que nada sensible quede en una carpeta que se publica o se comparte.
const problems = checkSensible();
if (problems.length) {
  for (const dir of Object.values(OUT)) rmSync(dir, { recursive: true, force: true });
  console.error('Datos sensibles detectados (docs/ y local/ borrados):\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('check-sensible: ok');

if (!process.argv.includes('--no-pdf')) {
  const tmp = mkdtempSync(join(ROOT, '.cv-build-'));
  const failures = [];
  try {
    copyFileSync(join(ROOT, 'src/print.css'), join(tmp, 'styles.css'));
    for (const p of pages) {
      let source = p.html;
      if (p.printHtml) {
        source = join(tmp, `${p.key}-${p.lang}.html`);
        writeFileSync(source, p.printHtml);
      }
      for (const { paper, file } of p.pdfs) {
        printPdf(source, paper, file, tmp, p.kind);
        failures.push(...checkAts(file, p.text, MAX_PAGES[p.kind], { order: p.kind === 'resume' }).map((f) => `${relative(ROOT, file)}: ${f}`));
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
  console.log(`PDF: ${pages.length * Object.keys(PAPERS).length} archivos`);
  if (failures.length) {
    console.error('check-ats falló:\n  ' + failures.join('\n  '));
    process.exit(1);
  }
  console.log('check-ats: ok');
}
