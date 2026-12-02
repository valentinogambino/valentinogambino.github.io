# Resume de Valentino Gambino

CV y resume de Valentino Gambino según las guías de MIT CAPD, aptos para ATS.
Sitio publicado con GitHub Pages: <https://valentinogambino.github.io/resume/>

## Build

```
node build.mjs
```

Requiere Node 24+ y Microsoft Edge (imprime los PDF y la imagen Open Graph).
Sin `npm install`. Lee `data/cv.json` y regenera `docs/`: portada web, PDF y Word
en A4 y Carta, `robots.txt`, `sitemap.xml`, `404.html` y `og.png`.
`--no-pdf` saltea los PDF.

- Prueba ATS: en cada build extrae el texto de cada PDF (`pdftotext -layout`) y
  verifica que esté completo, en orden y dentro del máximo de hojas.
  Tiene que terminar en `check-ats: ok`.
- Guardia de datos sensibles: `node scripts/check-sensible.mjs` revisa `docs/` y
  `data/`; el hook `.githooks/pre-commit` revisa el índice
  (`git config core.hooksPath .githooks`).

Las reglas de contenido están en `GUIA.md`; el sistema visual, en `DESIGN.md`.
Archivo (tipografía de la portada) se distribuye con licencia OFL, en `src/fonts/OFL.txt`.
