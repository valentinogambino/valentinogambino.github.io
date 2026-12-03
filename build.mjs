// Genera los documentos de data/cv.json según GUIA.md (MIT CAPD).
//   Resume (ing, dev): docs/  -> GitHub Pages
//   CV académico:      local/ -> solo en esta compu, no se publica
// Cada documento sale en ES y EN, en HTML y en PDF A4 y Carta.
//   node build.mjs           HTML + PDF + test ATS
//   node build.mjs --no-pdf  solo HTML (más rápido mientras se edita)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, mkdtempSync, readdirSync } from 'node:fs';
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
function entry(kind, { org, url, place, placeLine, title, when, lines = [], bullets = [] }) {
  // El enlace del título hereda color y no se subraya (print.css): el documento no cambia de aspecto.
  const orgHtml = url ? `<a href="${esc(url)}">${esc(org)}</a>` : esc(org);
  const rows = kind === 'resume'
    ? [`<p class="row"><span><b>${orgHtml}</b>${place ? ` | ${esc(place)}` : ''}</span><span class="when">${esc(when)}</span></p>`,
       placeLine && `<p>${esc(placeLine)}</p>`,
       title && `<p><i>${esc(title)}</i></p>`]
    : [`<p class="row"><b>${orgHtml}</b><span class="when">${esc(place ?? '')}</span></p>`,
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
    const gpa = e.gpa != null && L.gpa.replace('{gpa}', decimal(e.gpa, lang));
    // Si el título no lleva más datos, el promedio sube a su línea y la entrada ahorra una.
    const gpaInTitle = inlineProgress && gpa && !t(e.detail, lang) && !merged.length;
    const facts = [
      !inlineProgress && progress,
      t(e.detail, lang),
      !gpaInTitle && gpa,
      ...merged,
    ].filter(Boolean).map(sentence).map(esc).join(' ');
    const courses = coursework(e, doc.coursework, lang);
    const label = doc.coursework === 'all' ? L.courseworkAll : L.coursework;
    const place = t(e.location, lang);
    const org = t(e.institution, lang);
    const when = studyDates(e, L);
    // Resume: el lugar comparte la línea de la institución mientras entre sin que la
    // fecha de la derecha se corte al extraer el PDF; si no, va en su propia línea.
    const placeInRow = doc.kind === 'resume' && org.length + place.length + when.length <= 100;
    return entry(doc.kind, {
      org,
      place: doc.kind === 'cv' || placeInRow ? place : undefined,
      title: inlineProgress
        ? [sentence(t(e.degree, lang)), sentence(progress), gpaInTitle && sentence(gpa)].filter(Boolean).join(' ')
        : t(e.degree, lang),
      when,
      lines: [
        facts,
        courses.length && `<b>${esc(label)}:</b> ${courses.map(esc).join(', ')}`,
      ].filter(Boolean),
      placeLine: doc.kind === 'resume' && !placeInRow ? place : undefined,
    });
  }).join('\n'),

  // En experiencia y proyectos, "only" limita la entrada a esos documentos.
  experience: (doc, lang, L) => cv.experience.filter((x) => inDoc(x, doc)).map((x) => entry(doc.kind, {
    org: t(x.org, lang),
    place: t(x.location, lang),
    title: t(x.role, lang),
    when: period(t(x.start, lang), t(x.end, lang), L),
    bullets: t(x.bullets, lang) ?? [],
  })).join('\n'),

  // Sample MIT 2025: "Título | tecnologías" con la fecha a la derecha.
  projects: (doc, lang, L) => cv.projects.filter((p) => inDoc(p, doc)).map((p) => entry(doc.kind, {
    org: t(p.title, lang),
    url: p.url,
    place: (p.tools ?? []).map((x) => t(x, lang)).join(', '),
    when: p.end ? period(t(p.start, lang), t(p.end, lang), L) : t(p.start, lang),
    bullets: t(p.bullets, lang) ?? [],
  })).join('\n'),

  // Una línea por categoría, sin niveles.
  // Un ítem con "only" sale solo en esos documentos.
  skills: (doc, lang, L) => {
    const lines = doc.skillOrder.map((key) => {
      const g = cv.skills[key];
      const items = g.items.filter((i) => inDoc(i, doc));
      return `<b>${esc(t(g.label, lang))}:</b> ${items.map((i) => esc(t(i, lang))).join(', ')}`;
    });
    // Con languagesInSkills, los idiomas cierran esta sección (GUIA.md §3: son una
    // categoría de habilidades) y el resume se ahorra un título de sección.
    if (doc.languagesInSkills) lines.push(`<b>${esc(L.languages)}:</b> ${esc(languagesLine(lang))}`);
    return lines.map((l) => `<p class="hang">${l}</p>`).join('\n');
  },

  languages: (doc, lang) => `<p>${esc(languagesLine(lang))}</p>`,

  activities: (doc, lang) => (cv.activities ?? []).map((a) => `<p>${esc(t(a, lang))}</p>`).join('\n'),

  certifications: (doc, lang) => cv.certifications
    .map((c) => {
      const name = t(c.name, lang);
      const issuerAndDate = `${c.issuer}, ${t(c.date, lang)}`;
      const line = doc.kind === 'resume' ? `${name}, ${issuerAndDate}` : `${name}. ${issuerAndDate}.`;
      return `<p>${esc(line)}</p>`;
    }).join('\n'),
};

// ---------- Portada web (resumes publicados) ----------

// Flechas como SVG con currentColor: los glifos ↓ → los dibuja el sistema con una
// fuente de símbolos o emoji (Archivo no los trae) y salen con color propio.
const arrow = (d) => `<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>`;
const ARROW_DOWN = arrow('M8 2v11M3 8.5l5 5 5-5');
const ARROW_RIGHT = arrow('M2 8h11M8.5 3l5 5-5 5');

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

function webEntry({ title, url, meta, when, courses, bullets = [] }, L) {
  const heading = url ? `<a href="${esc(url)}" rel="noopener">${esc(title)}</a>` : esc(title);
  return `<article class="entry">
<div class="entry-main">
<h3>${heading}</h3>${meta.filter(Boolean).map((m) => `\n<p>${esc(m)}</p>`).join('')}${courses?.length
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
    when: period(t(x.start, lang), t(x.end, lang), L),
    bullets: t(x.bullets, lang) ?? [],
  }, L)).join('\n'),

  projects: (doc, lang, L) => cv.projects.filter((p) => inDoc(p, doc)).map((p) => webEntry({
    title: t(p.title, lang),
    url: p.url,
    meta: [(p.tools ?? []).map((x) => t(x, lang)).join(', ')],
    when: p.end ? period(t(p.start, lang), t(p.end, lang), L) : t(p.start, lang),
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

const OG_URL = `${cv.siteUrl}og.png`;
const OG_ALT = `${cv.name}. ${cv.labels.es.web.lead.ing}`;

// Metadatos para buscadores y redes (Open Graph, Twitter) y el JSON-LD Person (sin email ni teléfono).
// Los tags sirven también a la versión Desarrollo (se comparte por link); el JSON-LD, solo a los indexables.
function webSeo(doc, lang, L, { title, description }) {
  const url = (l) => cv.siteUrl + doc.path + (l === 'en' ? 'en/' : '');
  const other = lang === 'es' ? 'en' : 'es';
  const og = (p, v) => `<meta property="${p}" content="${esc(v)}">`;
  const tags = [
    og('og:type', 'website'), og('og:site_name', cv.name), og('og:title', title), og('og:description', description),
    og('og:url', url(lang)), og('og:locale', L.web.locale), og('og:locale:alternate', cv.labels[other].web.locale),
    og('og:image', OG_URL), og('og:image:width', '1200'), og('og:image:height', '630'), og('og:image:alt', OG_ALT),
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:image" content="${esc(OG_URL)}">`,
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
  ].map(([label, href]) => `<a href="${esc(href)}" download>${esc(label)} ${ARROW_DOWN}</a>`);
  if (doc.counterpart) {
    links.push(`<a class="wide" href="${esc(relHref(here, dir(doc.counterpart, lang)))}">${esc(W.versionLink[doc.counterpart])} ${ARROW_RIGHT}</a>`);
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
    `<a class="btn btn-solid" href="${esc(file(W.heroPaper, 'pdf'))}" download><span>${esc(W.downloadCv)}</span> ${ARROW_DOWN}</a>`,
    `<a class="btn btn-line" href="mailto:${esc(c.email)}"><span>${esc(c.email)}</span> ${ARROW_RIGHT}</a>`,
    (c.linkedin || c.github) && `<div class="social-links">${['linkedin', 'github'].filter((id) => c[id])
      .map((id) => `<a class="text-link" href="${esc(c[id])}" rel="me noopener">${esc(W[id])}</a>`).join(' ')}</div>`,
  ].filter(Boolean).join('\n');

  const date = `${L.months[now.getMonth()]}${lang === 'es' ? ' de ' : ' '}${now.getFullYear()}`;
  const lead = W.lead[key];
  const title = `${cv.name} — ${L.kind[doc.kind]}${L.variant[key]}`;
  const description = `${cv.name}. ${lead}`;
  const seo = webSeo(doc, lang, L, { title, description });
  if (!doc.index) seo.jsonld = '';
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

// ---------- 404 e imagen Open Graph ----------

// 404 propio: rutas absolutas (se sirve desde cualquier URL inexistente), sin JS.
function render404() {
  const root = WEB_ROOT + cv.home;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Página no encontrada — ${esc(cv.name)}</title>
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#FAFAF7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#171715" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/archivo-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="site-head">
<div class="wrap">
<div class="bar">
<a class="brand" href="${root}">${esc(cv.name)}</a>
</div>
</div>
</header>
<main>
<div class="wrap">
<section class="hero">
<p class="eyebrow">Error 404</p>
<h1><span>Página</span> <span>no encontrada</span></h1>
<p class="lead">La dirección no existe o cambió de lugar.</p>
<div class="actions">
<a class="btn btn-solid" href="${root}"><span>Ir al resume</span> ${ARROW_RIGHT}</a>
</div>
</section>
</div>
</main>
</body>
</html>
`;
}

// Imagen 1200x630 tipográfica (nombre y titular, sin foto) en estilo suizo, impresa con Edge headless.
function makeOgImage() {
  const edge = EDGE_PATHS.find(existsSync);
  if (!edge) throw new Error('No encontré Microsoft Edge para generar la imagen og.');
  const tmp = mkdtempSync(join(ROOT, '.cv-build-'));
  try {
    const fontUrl = (w) => pathToFileURL(join(ROOT, `src/fonts/archivo-latin-${w}-normal.woff2`)).href;
    const [first, ...rest] = cv.name.split(' ');
    const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: A; font-weight: 400; src: url(${fontUrl(400)}); }
@font-face { font-family: A; font-weight: 800; src: url(${fontUrl(800)}); }
html, body { margin: 0; width: 1200px; height: 630px; background: #FAFAF7; color: #111; font-family: A, Arial, sans-serif; overflow: hidden; }
.box { box-sizing: border-box; width: 1200px; height: 630px; padding: 64px 72px; border-top: 16px solid #C8361E; display: flex; flex-direction: column; justify-content: space-between; }
h1 { margin: 0; font-size: 132px; line-height: 0.95; font-weight: 800; letter-spacing: -0.04em; }
h1 span { display: block; }
p { margin: 0; max-width: 900px; font-size: 38px; line-height: 1.3; }
.rule { border-top: 2px solid #111; padding-top: 28px; }
</style><div class="box"><h1><span>${esc(first)}</span><span>${esc(rest.join(' '))}</span></h1><div class="rule"><p>${esc(cv.labels.es.web.lead.ing)}</p></div></div>`;
    const file = join(tmp, 'og.html');
    writeFileSync(file, html);
    const png = join(OUT.publish, 'og.png');
    execFileSync(edge, ['--headless=new', '--disable-gpu', `--user-data-dir=${join(tmp, 'edge')}`, '--hide-scrollbars',
      '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=5000',
      `--screenshot=${png}`, pathToFileURL(file).href], { stdio: 'ignore', env: { ...process.env, TEMP: tmp, TMP: tmp } });
    if (!existsSync(png)) throw new Error('Edge no generó og.png');
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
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
  // Resumes: A4 a 0,625" en los laterales (arriba y abajo quedan en 0,75" de print.css);
  // Carta a 0,625" en los cuatro lados. El CV académico no se toca (0,75" de print.css).
  const margins = kind !== 'resume' ? ''
    : paper === 'a4' ? ' margin-left: 0.625in; margin-right: 0.625in;' : ' margin: 0.625in;';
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
mkdirSync(join(OUT.publish, 'fonts'));
for (const f of readdirSync(join(ROOT, 'src/fonts'))) copyFileSync(join(ROOT, 'src/fonts', f), join(OUT.publish, 'fonts', f));
// La raíz del sitio queda para el portfolio; mientras tanto redirige al resume.
writeFileSync(join(OUT.publish, 'index.html'), `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(cv.name)}</title>
<meta http-equiv="refresh" content="0; url=${esc(cv.home)}">
<link rel="canonical" href="${esc(cv.siteUrl + cv.home)}">
</head>
<body><p><a href="${esc(cv.home)}">${esc(cv.name)}</a></p></body>
</html>
`);

// robots.txt y sitemap.xml: solo las portadas indexables (Desarrollo lleva noindex y no se lista).
const indexable = Object.values(cv.documents).filter((d) => d.publish && d.index);
const sitemapUrls = indexable.flatMap((d) => LANGS.map((l) => cv.siteUrl + d.path + (l === 'en' ? 'en/' : '')));
writeFileSync(join(OUT.publish, 'robots.txt'), `User-agent: *
Allow: /

Sitemap: ${cv.siteUrl}sitemap.xml
`);
writeFileSync(join(OUT.publish, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(OUT.publish, '404.html'), render404());
makeOgImage();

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
