/**
 * Brother QL-600 — cinta 62 mm, Longitud 30 mm, Vertical, Alimentar 3 mm.
 * Diseño legible (como la muestra): 62×30 — QR izquierda, texto derecha.
 * Al imprimir en Vertical se rota a página 30×62.
 */
export const QL600_TAPE_WIDTH_MM = 62;
export const QL600_LENGTH_MM = 30;
export const QL600_FEED_MM = 3;

/** Diseño / PNG: ancho = cinta, alto = longitud. */
export const QL600_LABEL_WIDTH_MM = QL600_TAPE_WIDTH_MM;
export const QL600_LABEL_HEIGHT_MM = QL600_LENGTH_MM;

export const QL600_CONTENT_HEIGHT_MM = QL600_LABEL_HEIGHT_MM;
export const QL600_PAGE_HEIGHT_MM = QL600_LABEL_HEIGHT_MM;

/** Página Vertical del driver. */
export const QL600_PRINT_PAGE_WIDTH_MM = QL600_LENGTH_MM;
export const QL600_PRINT_PAGE_HEIGHT_MM = QL600_TAPE_WIDTH_MM;

export const ETIQUETA_SUB_DERECHA = "AUTOPARTES";
export const ETIQUETA_LOGO_SRC = "/brand/qr-etiqueta-logo.png";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Rota −90° el PNG 62×30 → 30×62 para orientación Vertical. */
export async function rotateEtiquetaPngForVerticalPrint(pngDataUrl: string): Promise<string> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("img"));
    img.src = pngDataUrl;
  });
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = h;
  canvas.height = w;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(0, w);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL("image/png");
}

/** HTML 1 página: imagen ya rotada al tamaño Vertical. */
export function buildEtiquetaProductoQl600HtmlFromPng(pngDataUrl: string, codigo: string): string {
  const c = escHtml(codigo);
  const src = escHtml(pngDataUrl);
  const pageW = QL600_PRINT_PAGE_WIDTH_MM;
  const pageH = QL600_PRINT_PAGE_HEIGHT_MM;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiqueta ${c}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${pageW}mm;
      height: ${pageH}mm;
      overflow: hidden !important;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .hoja {
      width: ${pageW}mm;
      height: ${pageH}mm;
      overflow: hidden;
      page-break-after: avoid;
      page-break-inside: avoid;
      break-after: avoid;
      break-inside: avoid;
    }
    .hoja img {
      display: block;
      width: ${pageW}mm;
      height: ${pageH}mm;
      object-fit: fill;
    }
    @page {
      size: ${pageW}mm ${pageH}mm;
      margin: 0;
    }
    @media print {
      html, body, .hoja, .hoja img {
        width: ${pageW}mm !important;
        height: ${pageH}mm !important;
        overflow: hidden !important;
      }
    }
  </style>
</head>
<body>
  <div class="hoja">
    <img src="${src}" alt="Etiqueta ${c}" />
  </div>
</body>
</html>`;
}

let printLock = false;

function printHtmlDocument(html: string): { ok: true } | { ok: false; message: string } {
  if (typeof document === "undefined") {
    return { ok: false, message: "Impresión no disponible." };
  }
  // Si el lock quedó trabado (Chrome a veces no dispara afterprint), liberar
  if (printLock) {
    const stale = document.getElementById("etiqueta-ql600-print-frame");
    if (!stale) {
      printLock = false;
    } else {
      // Reintentar: quitar iframe viejo y seguir
      try {
        stale.remove();
      } catch {
        /* ignore */
      }
      printLock = false;
    }
  }
  printLock = true;

  const prev = document.getElementById("etiqueta-ql600-print-frame");
  if (prev) prev.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "etiqueta-ql600-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("title", "Impresión etiqueta QL-600");
  iframe.style.cssText = [
    "position:fixed",
    "left:0",
    "top:0",
    `width:${QL600_PRINT_PAGE_WIDTH_MM}mm`,
    `height:${QL600_PRINT_PAGE_HEIGHT_MM}mm`,
    "border:0",
    "opacity:0",
    "pointer-events:none",
    "z-index:-1",
  ].join(";");
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument ?? win?.document;
  if (!win || !doc) {
    iframe.remove();
    printLock = false;
    return { ok: false, message: "No se pudo preparar la impresión." };
  }

  doc.open();
  doc.write(html);
  doc.close();

  let cleaned = false;
  const unlock = () => {
    printLock = false;
  };
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    unlock();
    globalThis.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    }, 800);
  };

  const doPrint = () => {
    try {
      win.focus();
      win.print();
    } catch {
      cleanup();
      return;
    }
    // Chrome en iframe a menudo no dispara afterprint al cancelar
    win.addEventListener("afterprint", cleanup, { once: true });
    // Liberar el candado pronto para poder imprimir de nuevo
    globalThis.setTimeout(unlock, 1200);
    globalThis.setTimeout(cleanup, 45_000);
  };

  const imgs = Array.from(doc.images);
  const wait = imgs.length
    ? Promise.all(
        imgs.map(
          (im) =>
            im.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  im.onload = () => res();
                  im.onerror = () => res();
                })
        )
      )
    : Promise.resolve();

  void wait.then(() => {
    globalThis.requestAnimationFrame(() => {
      globalThis.setTimeout(doPrint, 250);
    });
  });

  return { ok: true };
}

/** Imprime 1 hoja Vertical (diseño 62×30 rotado a 30×62). */
export async function openEtiquetaProductoQl600PrintPng(
  pngDataUrl: string,
  codigo: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const rotated = await rotateEtiquetaPngForVerticalPrint(pngDataUrl);
    return printHtmlDocument(buildEtiquetaProductoQl600HtmlFromPng(rotated, codigo));
  } catch {
    return { ok: false, message: "No se pudo preparar la etiqueta para imprimir." };
  }
}
