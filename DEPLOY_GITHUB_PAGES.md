# Guía paso a paso: crear el repo en GitHub Pages y abrirlo en iPhone 17

Esta guía te lleva desde cero hasta tener el link funcionando e instalado como app en el iPhone 17.
Tu proyecto original de Windows (`aniversario.exe`) no se toca en ningún paso.

---

## Paso 1: Crear el repositorio en GitHub

1. Entrá a **[github.com](https://github.com)** e iniciá sesión (si no tenés cuenta, creá una gratis).
2. Hacé clic en el botón **`+`** arriba a la derecha → **New repository** (o entrá directo a [github.com/new](https://github.com/new)).
3. Completá los campos así:
   * **Repository name:** poné un nombre sin espacios, por ejemplo: `para-tochi` *(o algo menos adivinable como `camino-velas-1212`)*.
   * **Description:** opcional (podés dejarlo vacío).
   * **Visibility:** dejalo en **Public** *(en cuentas gratuitas de GitHub, GitHub Pages solo funciona con repos públicos; igual la web tiene bloqueo `noindex` para no salir en buscadores)*.
   * **Add a README file / .gitignore / license:** dejá **todo destildado / en None**.
4. Hacé clic en el botón verde **Create repository**.
5. Te va a llevar a una pantalla con una URL arriba parecida a:
   `https://github.com/TU_USUARIO/para-tochi.git`
   Dejá esa pestaña abierta para copiar esa URL en el Paso 2.

---

## Paso 2: Subir los archivos de `iphone-github-pages`

Tenés **2 formas** (elegí la que te quede más cómoda; ya tenés Git instalado en tu PC, así que la **Opción A** es la más rápida y confiable porque sube las subcarpetas de una sola vez).

### Opción A — Desde PowerShell con Git *(Recomendada)*

1. Abrí **PowerShell** en tu PC.
2. Entrá a la carpeta del proyecto para iPhone:
   ```powershell
   cd "C:\Users\nicov\tochi aniversario\iphone-github-pages"
   ```
3. *(Solo la primera vez si nunca usaste Git en esta PC)* Configurá tu nombre y tu mail de GitHub:
   ```powershell
   git config --global user.name "Tu Nombre"
   git config --global user.email "tu_email@ejemplo.com"
   ```
4. Inicializá el repo y prepará todos los archivos:
   ```powershell
   git init
   git add .
   git commit -m "Regalo aniversario para Tochi"
   git branch -M main
   ```
5. Conectalo con tu repositorio de GitHub *(reemplazá la URL por la que te dio GitHub en el Paso 1)* y subilo:
   ```powershell
   git remote add origin https://github.com/TU_USUARIO/para-tochi.git
   git push -u origin main
   ```
   * Si se abre una ventana de **Sign in to GitHub**, tocá **Sign in with your browser** y autorizá el acceso.
   * Cuando termine de subir, recargá la pestaña de GitHub en tu navegador: tenés que ver `index.html`, `recuerdos.json`, `css`, `js`, `fotos`, `icons`, etc. en la raíz del repo.

### Opción B — Subiendo a mano desde la web *(sin consola)*

1. En la pantalla del repo recién creado en GitHub, hacé clic en el enlace azul **uploading an existing file**.
2. En el Explorador de Windows, entrá **adentro** de `C:\Users\nicov\tochi aniversario\iphone-github-pages\`.
3. Seleccioná **todo lo de adentro** (`Ctrl + A`) — importante: **NO** arrastres la carpeta `iphone-github-pages` desde afuera; `index.html` tiene que quedar suelto en la raíz del repo.
4. Arrastrá todo sobre el recuadro de GitHub y esperá que terminen de cargarse los archivos (son 39 archivos, ~4,7 MB en total).
   * *Nota:* si arrastrás desde Windows y el navegador no te toma el archivo oculto `.nojekyll`, no pasa nada grave, pero si ves que falta alguna carpeta (como `fotos/extras`), la Opción A con Git evita cualquier problema con subcarpetas.
5. Abajo, tocá el botón verde **Commit changes**.

---

## Paso 3: Activar GitHub Pages

1. Dentro de tu repositorio en GitHub, tocá la pestaña **Settings** (arriba a la derecha).
2. En el menú de la izquierda, hacé clic en **Pages**.
3. En la sección **Build and deployment**:
   * **Source:** elegí **Deploy from a branch**.
   * **Branch:** cambiá `None` por **`main`**, dejá la carpeta en **`/ (root)`** y hacé clic en **Save**.
4. Esperá entre **1 y 2 minutos** y recargá esa misma página (`F5`).
5. Arriba va a aparecer un cartel que dice:
   **"Your site is live at `https://TU_USUARIO.github.io/para-tochi/`"**
6. Abrilo primero en tu navegador para confirmar que carga perfecto.

---

## Paso 4: Instalarlo como app en el iPhone 17

1. Mandale (o abrí) el link `https://TU_USUARIO.github.io/para-tochi/` directamente en **Safari** en el iPhone 17 *(no desde el navegador interno de WhatsApp o Instagram)*.
2. Tocá el botón **Compartir** (el cuadrado con la flecha hacia arriba, abajo al centro).
3. Deslizá hacia abajo y tocá **Agregar a inicio** (*Add to Home Screen*) → **Agregar**.
4. Listo: aparece en la pantalla de inicio del iPhone 17 con el ícono de la vela dorada, se abre en pantalla completa sin barras de Safari y funciona incluso sin internet después de la primera vez.

> **Tip de audio:** en el iPhone, la música y los efectos arrancan solos al tocar **"Tocá la pantalla para empezar a caminar juntos"**. Subí el volumen multimedia del teléfono.

---

## Si más adelante querés cambiar una foto, texto o agregar música

Editás el archivo dentro de `C:\Users\nicov\tochi aniversario\iphone-github-pages\` y en PowerShell corrés:
```powershell
cd "C:\Users\nicov\tochi aniversario\iphone-github-pages"
git add .
git commit -m "Actualizacion"
git push
```
En 1 minuto se actualiza solo en GitHub Pages.
