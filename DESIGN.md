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

- Nombre centrado en negrita, de 16pt. Debajo, contacto centrado con ciudad,
  email, LinkedIn y GitHub.
- Títulos de sección a todo el ancho, en mayúsculas y negrita, con una regla de
  1px debajo. Sin columnas: es la regla de ATS de MIT.
- En Educación, la institución comparte línea con la fecha. Siguen la
  ubicación y el título con el avance si la carrera está en curso. El detalle,
  el promedio, la nota de estudios previos y las materias van debajo.
- Habilidades con sangría francesa por categoría. Idiomas cierran la sección de
  habilidades, con el nivel entre paréntesis.
- Ingeniería sigue Perfil, Educación, Experiencia, Proyectos, Habilidades
  técnicas y Actividades. Desarrollo sigue Perfil, Habilidades
  técnicas, Proyectos, Experiencia, Educación y Actividades. Ninguno lleva Certificaciones: el FCE figura en Idiomas; el CV académico sí la lleva.
  Se muestran las secciones con contenido.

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
- Márgenes de 0.75in arriba y abajo en A4 y de 0.75in en los cuatro lados del
  CV académico. En los resumes, los laterales de A4 son de 0.625in y Carta usa
  0.625in en los cuatro lados, en PDF y Word (MIT: entre 0.5 y 1in).
- La fecha a la derecha nunca se corta ni baja de línea; si el texto de la
  izquierda es largo, se redistribuye el contenido en las líneas siguientes.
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

| Token | Claro | Oscuro |
|---|---|---|
| `--bg` | #FAFAF7 | #171715 |
| `--ink` | #111111 | #FAFAF7 |
| `--soft` (texto secundario) | #5A5A55 | #B8B8B0 |
| `--body` | #3A3A36 | #D8D8D2 |
| `--rule-soft` (separadores decorativos de las cifras) | #D8D8D2 | #454541 |
| `--accent` | #C8361E | #FF8069 |

- `@media (prefers-color-scheme: dark)` aplica los tokens oscuros. Los
  metadatos `theme-color` siguen la misma preferencia. La impresión de la
  portada aplica tinta negra sobre fondo blanco.
- Tipografía: Archivo autoalojada (400/500/600/800, woff2 subset latin en `docs/fonts/` con su licencia OFL, `@font-face` en `styles.css`, `display=swap`, preload de 400 y 800), con
  Arial y sans-serif de respaldo. Nombre en 800 con `clamp(2.25rem, 11.5vw, 7.5rem)`
  y tracking -0.04em; rótulos de sección y eyebrow en 600, mayúsculas, 0.08em.
- Márgenes laterales: 20px (base), 28px desde 600, 32px desde 1024, siempre con
  `max(<base>, env(safe-area-inset-*))`. Ancho máximo del contenido: 1180px.

### Contraste (WCAG AA)

- Tinta, texto secundario y cuerpo sobre el fondo en claro dan 18.06:1,
  6.63:1 y 10.92:1. En oscuro dan 17.17:1, 8.99:1 y 12.54:1.
- El par acento y fondo da 5.02:1 en claro y 7.30:1 en oscuro. Se usa para
  el rótulo del hero, los estados hover y el texto invertido de los botones.
- Foco visible: contorno de 3px en el acento.

### Componentes y breakpoints

- Encabezado: marca "V. T. Gambino" + nav (Formación, Habilidades, Descargas,
  idioma) con barra inferior negra de 2px. Sin hamburguesa: en celular la marca
  y la nav pasan a dos filas; todos los links miden al menos 44px de alto. Solo
  aparecen las secciones que existen.
- Hero: eyebrow en acento, nombre en dos líneas, bajada de 34ch, botón negro
  (descargar PDF), botón con borde (email) y enlaces a LinkedIn y GitHub. Desde
  1024px es una grilla de 12 columnas (bajada en 7, botones en 4).
- Cifras: lista de 2×2 hasta 1023px, 4 columnas desde 1024px. Salen de
  `documents.<id>.stats`; una cifra sin dato no se muestra.
- Secciones: rótulo arriba en una columna hasta 1023px; desde 1024px grilla de
  12 columnas (rótulo en 3, contenido en 9). Experiencia y Proyectos no se
  renderizan si no hay datos, ni se listan en la nav.
- Habilidades: `dl` en grilla `auto-fit` (1, 2 o 3 columnas según el ancho).
- Descargas: filas con regla negra, de 60px; 1 columna en celular, 2 desde 600px.
  Incluye el link a la otra versión (Ingeniería/Desarrollo).
- Flechas y enlaces de descarga: SVG inline con `currentColor` (los glifos ↓ → los
  dibuja el sistema con fuente de símbolos o emoji y salen con color propio). El
  título de un proyecto con `url` es un enlace.
- Pie: "Actualizado en <mes año>" con `env(safe-area-inset-bottom)`.

### Accesibilidad y metadatos

- HTML semántico (`header`, `nav`, `main`, `section`, `footer`), un solo `h1`,
  skip link, `lang` correcto, `prefers-reduced-motion` respetado.
- `@media print` mínimo: negro sobre blanco, sin nav ni botones. Los PDF
  oficiales no salen de esta hoja.
- Versión indexable: canonical, hreflang es/en/x-default, Open Graph con imagen
  (`docs/og.png`, 1200x630, tipográfica: nombre y titular en Archivo sobre fondo
  claro con filete rojo, sin foto; la genera el build con Edge headless), Twitter
  card `summary_large_image`, JSON-LD `Person` (sin email ni teléfono) y
  favicon SVG "VG". La versión Desarrollo lleva `noindex`, canonical, hreflang y
  los mismos tags Open Graph (se comparte por link), pero no JSON-LD.
- `docs/404.html`: página propia en español con el mismo estilo (encabezado,
  titular grande, botón "Ir al resume"), rutas absolutas a CSS y favicon, sin JS,
  claro y oscuro por `prefers-color-scheme`, `noindex`.
- `docs/robots.txt` (permite todo y declara el sitemap) y `docs/sitemap.xml`
  (solo `/resume/` y `/resume/en/`). La raíz redirige a `/resume/` con
  meta refresh y canonical, sin `noindex`.
