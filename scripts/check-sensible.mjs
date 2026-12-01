// Guardia de datos sensibles. Busca PATRONES genéricos, nunca valores literales:
// este archivo es público, así que no puede contener lo que intenta proteger.
//   node scripts/check-sensible.mjs            revisa docs/, local/ y data/
//   node scripts/check-sensible.mjs --staged   revisa lo que está en el índice de git (hook pre-commit)
// Los patrones propios de la persona (prefijo de ciudad, año, calle, etc.) viven en
// scripts/check-sensible.local.json, ignorado por git; ver check-sensible.local.example.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SELF = 'scripts/check-sensible.mjs';
const TEXT_EXT = new Set(['.html', '.css', '.json', '.md', '.mjs', '.js', '.txt', '.xml', '.yml', '']);

// Números de documento y teléfonos: aplican a cualquier archivo de texto.
const NUMBER_PATTERNS = [
  ['número tipo DNI', /\b\d{1,2}\.\d{3}\.\d{3}\b|\b\d{8}\b/],
  ['teléfono', /(?:\+?54[\s-]?)?(?:9[\s-]?)?\b\d{3,4}[\s-]\d{3}[\s-]?\d{4}\b|\b\d{10}\b/],
];
// Palabras que solo tienen sentido en un documento personal: aplican al contenido publicable.
const WORD_PATTERNS = [
  ['domicilio', /domicilio|\bcalle\b/i],
  ['documento', /\bD\.?N\.?I\b|documento de identidad/i],
  ['nacimiento', /nacid[oa] el|fecha de nacimiento|date of birth/i],
];

// Patrones propios de la persona, desde un JSON local ignorado por git:
// { "numberPatterns": [{ "label": "...", "regex": "...", "flags": "" }], "wordPatterns": [...] }
const LOCAL_CONFIG = join(ROOT, 'scripts', 'check-sensible.local.json');
function loadLocalPatterns() {
  if (!existsSync(LOCAL_CONFIG)) {
    console.log('check-sensible: sin scripts/check-sensible.local.json, corre solo con los patrones genéricos');
    return { numbers: [], words: [] };
  }
  const cfg = JSON.parse(readFileSync(LOCAL_CONFIG, 'utf8'));
  const compile = (list = []) => list.map((p) => [p.label || 'patrón local', new RegExp(p.regex, p.flags || '')]);
  return { numbers: compile(cfg.numberPatterns), words: compile(cfg.wordPatterns) };
}
const LOCAL = loadLocalPatterns();
NUMBER_PATTERNS.push(...LOCAL.numbers);
WORD_PATTERNS.push(...LOCAL.words);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function scan(rel, text) {
  const publishable = /^(docs|local|data)\//.test(rel);
  const patterns = publishable ? [...NUMBER_PATTERNS, ...WORD_PATTERNS] : NUMBER_PATTERNS;
  return patterns.filter(([, re]) => re.test(text)).map(([label]) => `${rel}: ${label}`);
}

export function checkSensible({ staged = false } = {}) {
  const problems = [];
  let files;
  if (staged) {
    files = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n').filter(Boolean);
    for (const f of files) if (f.startsWith('fuentes/')) problems.push(`${f}: archivo de fuentes/ en el commit`);
  } else {
    files = ['docs', 'local', 'data'].flatMap((d) => walk(join(ROOT, d))).map((p) => relative(ROOT, p).replaceAll('\\', '/'));
  }
  for (const rel of files) {
    if (rel === SELF || !TEXT_EXT.has(extname(rel))) continue;
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) continue;
    problems.push(...scan(rel, readFileSync(abs, 'utf8')));
  }
  return problems;
}

// Comparación sin distinguir mayúsculas: en Windows la letra de unidad puede venir como c: o C:.
const isMain = process.argv[1]
  && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const problems = checkSensible({ staged: process.argv.includes('--staged') });
  if (problems.length) {
    console.error('Datos sensibles detectados:\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('check-sensible: ok');
}
