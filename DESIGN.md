---
name: Documentos de carrera de Valentino Gambino
description: Resume y CV según MIT CAPD, aptos para ATS, en PDF y Word A4 y Carta, con una portada web propia.
colors:
  ink: "#111111"
  ink-soft: "#555555"
  paper: "#ffffff"
  surround: "#ececec"
  selection: "#dcdcdc"
typography:
  display:
    fontFamily: "Calibri, Carlito, sans-serif"
    fontSize: "16pt"
    fontWeight: 700
    lineHeight: 1.15
  headline:
    fontFamily: "Calibri, Carlito, sans-serif"
    fontSize: "11pt"
    fontWeight: 700
  body:
    fontFamily: "Calibri, Carlito, sans-serif"
    fontSize: "11pt"
    fontWeight: 400
    lineHeight: 1.25
rounded:
  none: "0"
spacing:
  page-margin: "0.75in"
  section: "9pt"
  entry: "5pt"
  cv-label-column: "1.35in"
components:
  text-link:
    textColor: "{colors.ink}"
---

# Sistema visual

Todo sale de `GUIA.md`; este archivo documenta cómo se aplicó. Si algo de
acá contradice la guía, gana la guía.

## Principio

Hay dos sistemas visuales separados. Los documentos imprimibles (PDF y Word, y
la página del CV académico en `local/`) son los de MIT CAPD, sin interpretación
propia: Calibri de 11pt, negro sobre blanco, sin color, íconos, gráficos ni
subrayado (`src/print.html` + `src/print.css`). La web pública de los resumes
es una portada con diseño propio, descripta en "Portada web" más abajo
(`src/template.html` + `src/styles.css`). El HTML imprimible de los resumes
no se publica: el build lo escribe en un directorio temporal para imprimir los
PDF.

## Documento imprimible

### Resume (sample MIT 2025 "UG Resume with Projects")

- Nombre centrado en negrita, de 16pt. Debajo, una línea centrada: ciudad ·
  email · LinkedIn (si existe).
- Títulos de sección a todo el ancho, en mayúsculas y negrita, con una regla de
  1px debajo. Sin columnas: es la regla de ATS de MIT.
- Entrada: "**Institución** | Lugar" con la fecha en cursiva a la derecha;
  debajo, el título en cursiva; después, avance, detalle y promedio en una
  línea, y "**Materias relevantes:** …".
- Habilidades: una línea por categoría, "**Categoría:** a, b, c", con sangría
  francesa. La última línea es "**Idiomas:**", con el nivel entre paréntesis.
- Orden de secciones: Educación, Experiencia, Proyectos, Habilidades técnicas
  e idiomas. Las vacías no aparecen.

### CV (Sample CVs del Career Handbook)

- Mismo encabezado que el resume.
- Etiqueta de sección en negrita en una columna de 1.35in a la izquierda; el
  contenido a la derecha. En móvil la etiqueta pasa arriba.
- Entrada: institución en negrita con el lugar a la derecha; título en cursiva
  con la fecha a la derecha.
- Impresión: número de página "1/N" abajo en la primera hoja; desde la
  segunda, nombre arriba a la izquierda y "n/N" arriba a la derecha.

### Medidas

- Cuerpo 11pt en pantalla y en PDF. MIT pide entre 10 y 12pt: nunca bajar
  de 10.
- Márgenes de 0.75in en A4 y en Carta (MIT: entre 0.5 y 1in).
- La fecha a la derecha nunca se corta ni baja de línea; si el texto de la
  izquierda es largo, se corta él. Si eso hace que la prueba ATS falle, se
  acorta el texto.
- La página del CV académico (local), por debajo de 40rem, pierde la sombra y
  usa 16px de margen lateral con `env(safe-area-inset-*)`. Tiene que entrar a
  402px sin scroll horizontal.

### No hacer

- Color, íconos, barras de nivel, foto, tablas o columnas en el resume.
- Negrita fuera del nombre, los títulos, las instituciones y los rótulos de
  línea.
- Subrayado dentro del documento (los links lo muestran solo al pasar el
  mouse).
- Corte de palabras con guion (`hyphens: manual`).

## Portada web (resumes publicados)

Estilo "Editorial suizo", mobile-first: la base es para 402px y crece con
`min-width` 600 / 768 / 1024 / 1280. Sin JS. Todo el texto sale de `data/cv.json`.

### Tokens

- `--bg` #FAFAF7, `--ink` #111111, `--soft` #5A5A55 (texto secundario),
  `--body` #3A3A36, `--rule-soft` #D8D8D2 (separadores de las cifras),
  `--accent` #C8361E.
- Tipografía: Archivo (Google Fonts, 400/500/600/800, `display=swap`), con
  Arial y sans-serif de respaldo. Nombre en 800 con `clamp(2.25rem, 11.5vw, 7.5rem)`
  y tracking -0.04em; rótulos de sección y eyebrow en 600, mayúsculas, 0.08em.
- Márgenes laterales: 20px (base), 28px desde 600, 32px desde 1024, siempre con
  `max(<base>, env(safe-area-inset-*))`. Ancho máximo del contenido: 1180px.

### Contraste (WCAG AA)

- Acento sobre fondo: 5.02:1 (pasa 4.5:1, así que sirve también para texto chico
  como el eyebrow y el hover). No hace falta una variante más oscura.
- Texto sobre fondo: tinta 18.06:1, gris 6.63:1. Texto claro sobre el acento
  (hover de botones): 5.02:1.
- Foco visible: contorno de 3px en el acento.

### Componentes y breakpoints

- Encabezado: marca "V. T. Gambino" + nav (Formación, Habilidades, Descargas,
  idioma) con barra inferior negra de 2px. Sin hamburguesa: en celular la marca
  y la nav pasan a dos filas; todos los links miden al menos 44px de alto. Solo
  aparecen las secciones que existen.
- Hero: eyebrow en acento, nombre en dos líneas, bajada de 34ch, botón negro
  (descargar PDF), botón con borde (email) y link a LinkedIn si existe. Desde
  1024px es una grilla de 12 columnas (bajada en 7, botones en 4).
- Cifras: lista de 2×2 hasta 1023px, 4 columnas desde 1024px. Salen de
  `documents.<id>.stats`; una cifra sin dato no se muestra.
- Secciones: rótulo arriba en una columna hasta 1023px; desde 1024px grilla de
  12 columnas (rótulo en 3, contenido en 9). Experiencia y Proyectos no se
  renderizan si no hay datos, ni se listan en la nav.
- Habilidades: `dl` en grilla `auto-fit` (1, 2 o 3 columnas según el ancho).
- Descargas: filas con regla negra, de 60px; 1 columna en celular, 2 desde 600px.
  Incluye el link a la otra versión (Ingeniería/Desarrollo).
- Pie: "Actualizado en <mes año>" con `env(safe-area-inset-bottom)`.

### Accesibilidad y metadatos

- HTML semántico (`header`, `nav`, `main`, `section`, `footer`), un solo `h1`,
  skip link, `lang` correcto, `prefers-reduced-motion` respetado.
- `@media print` mínimo: negro sobre blanco, sin nav ni botones. Los PDF
  oficiales no salen de esta hoja.
- Versión indexable: canonical, hreflang es/en/x-default, Open Graph, Twitter
  card `summary` (sin imagen), JSON-LD `Person` (sin email ni teléfono) y
  favicon SVG "VG". La versión Desarrollo lleva `noindex`, canonical y hreflang,
  pero no Open Graph ni JSON-LD.
