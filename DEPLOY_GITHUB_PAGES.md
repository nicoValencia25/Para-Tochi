# Cómo subir "Para Tochi" a GitHub Pages y abrirlo en iPhone 17

Esta carpeta (`iphone-github-pages`) es completamente independiente del programa de Windows (`aniversario.exe`) y ya está lista para publicarse en **GitHub Pages** y usarse como app en un **iPhone 17**.

---

## Opción rápida: publicar con Git desde PowerShell

1. Creá un repositorio nuevo en [github.com/new](https://github.com/new) (por ejemplo: `para-tochi`, dejalo vacío sin README ni .gitignore).
   > **Nota sobre privacidad:** GitHub Pages en cuentas gratuitas requiere que el repositorio sea **Público** (con GitHub Pro puede ser Privado). Igual la app incluye `noindex, nofollow` para que no aparezca en Google; si elegís un nombre difícil de adivinar (ej. `camino-12-12-tochi`), solo quien tenga el link la va a abrir.
2. Abrí PowerShell **dentro de esta carpeta** (`iphone-github-pages`) y ejecutá:
   ```powershell
   git init
   git add .
   git commit -m "Regalo aniversario para Tochi"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/TU_REPO.git
   git push -u origin main
   ```
3. En GitHub, entrá al repositorio → **Settings** → **Pages** (en el menú izquierdo):
   * En **Source**, elegí **Deploy from a branch**.
   * En **Branch**, elegí **`main`** y carpeta **`/ (root)`** → tocá **Save**.
4. Esperá 1 a 2 minutos y arriba va a aparecer el link listo, tipo:
   `https://TU_USUARIO.github.io/TU_REPO/`

---

## Opción sin consola (subiendo desde la web de GitHub)

1. Creá el repositorio nuevo en [github.com/new](https://github.com/new).
2. Tocá **uploading an existing file**.
3. Arrastrá **todo el contenido de adentro** de la carpeta `iphone-github-pages` (`index.html`, `.nojekyll`, `manifest.webmanifest`, `recuerdos.json`, `sw.js`, y las carpetas `css`, `js`, `icons`, `fotos`, `musica`).
4. Tocá **Commit changes** y activá **Settings → Pages → Branch: `main` / `(root)` → Save**.

---

## Cómo dejarlo instalado como app en el iPhone 17

1. Abrí el link de GitHub Pages en **Safari** (importante: usá Safari, no el navegador interno de WhatsApp/Instagram).
2. Tocá el botón **Compartir** (el cuadrado con la flecha hacia arriba, abajo al centro).
3. Tocá **Agregar a inicio** (*Add to Home Screen*) → **Agregar**.
4. Listo: queda con el ícono de la vela dorada en la pantalla de inicio del iPhone 17, se abre en **pantalla completa** (sin barra de Safari), respeta el **Dynamic Island**, corre fluido a **120Hz ProMotion** y funciona incluso **sin internet** después de abrirlo la primera vez.

> **Sonido en iPhone:** la música y los efectos arrancan solos al tocar **"Tocá la pantalla para empezar a caminar juntos"**. Subí el volumen multimedia del iPhone para disfrutar la melodía ambiental y los efectos.

---

## Probarlo antes en tu PC (opcional)

Si usás **VS Code** con la extensión **Live Server**, abrí esta carpeta `iphone-github-pages` y hacé clic en **Go Live** (con F12 → vista móvil podés simular un iPhone 17 en vertical y horizontal).

*(No hace falta instalar nada para publicarlo: subiéndolo directo a GitHub Pages ya anda en el iPhone y en cualquier navegador.)*
