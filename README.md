# Estante de Derecho

Web de práctica tipo test con 4.200 preguntas (300 por tema). Es estática: no necesita instalación ni compilación.

## Publicar en GitHub Pages

1. `git add .`, `git commit -m "Web de test"` y `git push -u origin main`.
2. Solo la primera vez, en GitHub: **Settings → Pages → Deploy from a branch → main / (root) → Save**.

La carpeta `teoria/` está en `.gitignore`, así que no se publica.

## Corregir una pregunta

Las preguntas están en `data/temaNN.js`. Campos: `p` enunciado, `o` opciones (la primera es la correcta; la web las baraja), `e` explicación, `c` cita de la teoría, `f` documento y `a` apartado. No cambies el orden de las preguntas: las estadísticas dependen de su posición.
