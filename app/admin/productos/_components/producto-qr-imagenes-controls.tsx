import {
  ETIQUETA_LOGO_SRC,
  openEtiquetaProductoQl600PrintPng,
  QL600_LABEL_HEIGHT_MM,
  QL600_LABEL_WIDTH_MM,
} from "@/lib/reportes/etiqueta-producto-ql600";
import { ChevronLeft, ChevronRight, Download, Images, Printer, QrCode, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

const btnQrAction =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-800/90 px-3 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/40 hover:bg-slate-800";

/** Primeros `n` caracteres (incluye espacios). */
function takeChars(raw: string, n: number): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, n);
}

/** Recorta una línea para que quepa en maxWidth (con …). */
function fitTextWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ell = "…";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + ell).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? ell : `${text.slice(0, lo)}${ell}`;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("img"));
    img.src = src;
  });
  return img;
}

/**
 * Formato etiqueta 62×30 mm @ 300 dpi:
 * QR izq. | código centrado+grueso · desc(22) · medida(10) · repuesto · logo OSK abajo.
 */
async function renderEtiquetaQl600Png(
  qrDataUrl: string,
  meta: {
    codigo: string;
    descripcion: string | null;
    medida?: string | null;
    repuesto?: string | null;
  }
): Promise<string> {
  const img = await loadImage(qrDataUrl);
  let logo: HTMLImageElement | null = null;
  try {
    logo = await loadImage(ETIQUETA_LOGO_SRC);
  } catch {
    logo = null;
  }

  const DPI = 300;
  const mm = (v: number) => Math.round((v / 25.4) * DPI);
  const LABEL_W = mm(QL600_LABEL_WIDTH_MM); // 62
  const LABEL_H = mm(QL600_LABEL_HEIGHT_MM); // 30
  const PAD = mm(0.9);
  const GAP = mm(1.2);

  const canvas = document.createElement("canvas");
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-ctx");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "alphabetic";

  // Marco QR sólido (relleno): en térmica el stroke fino casi no se ve
  const border = Math.max(5, mm(0.95));
  const qrOuter = Math.min(mm(23), LABEL_H - PAD * 2);
  const gapIn = Math.max(2, mm(0.4));
  const qrInner = qrOuter - border * 2 - gapIn * 2;
  const qrX = PAD + mm(0.7);
  const qrY = (LABEL_H - qrOuter) / 2;
  ctx.fillStyle = "#000000";
  ctx.fillRect(qrX, qrY, qrOuter, qrOuter);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(
    qrX + border,
    qrY + border,
    qrOuter - border * 2,
    qrOuter - border * 2
  );
  ctx.drawImage(img, qrX + border + gapIn, qrY + border + gapIn, qrInner, qrInner);
  ctx.fillStyle = "#000000";

  const textX = qrX + qrOuter + GAP;
  const textW = LABEL_W - textX - PAD;
  const textCenterX = textX + textW / 2;

  // ID grande arriba; descripción/medida/repuesto centrados al medio (como antes)
  const codeFontPx = Math.max(40, mm(9.0));
  const descFontPx = Math.max(12, mm(2.35));
  const pieFontPx = Math.max(10, mm(2.05));
  const descLineH = Math.round(descFontPx * 1.08);
  const pieLineH = Math.round(pieFontPx * 1.1);

  const descLine = takeChars(meta.descripcion?.trim() || "—", 22).toLocaleUpperCase("es");
  const medidaLine = takeChars(meta.medida ?? "", 10).toLocaleUpperCase("es");
  const repuestoLine = takeChars(meta.repuesto ?? "", 20).toLocaleUpperCase("es");
  const metaLines = [medidaLine, repuestoLine].filter(Boolean);
  const metaBlockH = metaLines.length > 0 ? mm(0.25) + metaLines.length * pieLineH : 0;

  // ID arriba
  const idY = PAD + codeFontPx * 0.86 + mm(1.0);
  ctx.font = `900 ${codeFontPx}px Arial Black, Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  const codeStr = fitTextWidth(ctx, meta.codigo.trim() || "—", textW);
  ctx.lineWidth = Math.max(1.5, mm(0.28));
  ctx.strokeStyle = "#000000";
  ctx.strokeText(codeStr, textCenterX, idY);
  ctx.fillText(codeStr, textCenterX, idY);

  // Letras un poco más abajo del centro
  const restH = descLineH + metaBlockH;
  let y = Math.max(
    idY + mm(0.45) + descFontPx * 0.3,
    (LABEL_H - restH) / 2 + descFontPx * 0.85 + mm(1.4)
  );

  ctx.font = `700 ${descFontPx}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText(fitTextWidth(ctx, descLine, textW), textX, y);
  y += descLineH + mm(0.25);

  ctx.font = `700 ${pieFontPx}px Arial, Helvetica, sans-serif`;
  for (const ln of metaLines) {
    if (y > LABEL_H - PAD) break;
    ctx.fillText(fitTextWidth(ctx, ln, textW), textX, y);
    y += pieLineH;
  }

  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    const ratio = logo.naturalWidth / logo.naturalHeight;
    const maxH = mm(5.6);
    const maxW = Math.min(textW, mm(16));
    let lh = maxH;
    let lw = lh * ratio;
    if (lw > maxW) {
      lw = maxW;
      lh = lw / ratio;
    }
    const lx = textX + (textW - lw) / 2 + mm(2.2);
    const ly = LABEL_H - PAD - lh - mm(1.6);
    ctx.drawImage(logo, lx, ly, lw, lh);
  }

  return canvas.toDataURL("image/png");
}

async function downloadQrSheetPng(
  qrDataUrl: string,
  meta: {
    codigo: string;
    descripcion: string | null;
    medida?: string | null;
    repuesto?: string | null;
  }
): Promise<void> {
  const safe = meta.codigo.replace(/[^\w.-]+/g, "_").slice(0, 80) || "producto";
  const out = await renderEtiquetaQl600Png(qrDataUrl, meta);
  const a = document.createElement("a");
  a.href = out;
  a.download = `etiqueta-ql600-${safe}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export type ProductoQrImagenesControlsProps = {
  codigo: string;
  qrPayload: string;
  /** Texto del producto (se muestra al imprimir / descargar junto al QR). */
  descripcion?: string | null;
  medida?: string | null;
  /** Campo `repuesto` del producto (reemplaza marca en la etiqueta). */
  repuesto?: string | null;
  imagenesUrls: string[];
  size?: "sm" | "md";
  /** Ej.: `e.stopPropagation()` en filas clicables del catálogo */
  onOpenInteraction?: (e: React.MouseEvent) => void;
};

export function ProductoQrImagenesControls({
  codigo,
  qrPayload,
  descripcion = null,
  medida = null,
  repuesto = null,
  imagenesUrls,
  size = "md",
  onOpenInteraction,
}: ProductoQrImagenesControlsProps) {
  const uid = useId();
  const qrTitleId = `${uid}-qr-title`;
  const imgTitleId = `${uid}-img-title`;

  const btnIcon =
    size === "sm"
      ? "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/15 bg-slate-900/80 text-slate-200 hover:border-sky-500/40 hover:bg-sky-950/50 hover:text-sky-100"
      : "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-slate-900/80 text-slate-200 hover:border-sky-500/40 hover:bg-sky-950/50 hover:text-sky-100";

  const [qrModal, setQrModal] = useState<{
    codigo: string;
    payload: string;
    descripcion: string | null;
    medida: string | null;
    repuesto: string | null;
  } | null>(null);
  const [imgModal, setImgModal] = useState<{ codigo: string; urls: string[] } | null>(null);
  const [imgIndex, setImgIndex] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrGenError, setQrGenError] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const payloadEfectivo = (qrPayload || codigo).trim() || codigo;

  useEffect(() => {
    if (!qrModal) {
      setQrDataUrl(null);
      setQrGenError(false);
      return;
    }
    let cancelled = false;
    setQrDataUrl(null);
    setQrGenError(false);
    QRCode.toDataURL(qrModal.payload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrGenError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl(null);
          setQrGenError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [qrModal]);

  useEffect(() => {
    if (!qrModal && !imgModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQrModal(null);
        setImgModal(null);
        return;
      }
      if (!imgModal || imgModal.urls.length <= 1) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setImgIndex((i) => (i - 1 + imgModal.urls.length) % imgModal.urls.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setImgIndex((i) => (i + 1) % imgModal.urls.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [qrModal, imgModal]);

  /** Evita que el contenido “salte” al ocultarse la barra de scroll del body. */
  useEffect(() => {
    if (!qrModal && !imgModal) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const gap = typeof window !== "undefined" ? window.innerWidth - document.documentElement.clientWidth : 0;
    document.body.style.overflow = "hidden";
    if (gap > 0) {
      document.body.style.paddingRight = `${gap}px`;
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [qrModal, imgModal]);

  const openQr = (e: React.MouseEvent) => {
    onOpenInteraction?.(e);
    setQrModal({
      codigo,
      payload: payloadEfectivo,
      descripcion: descripcion?.trim() ? descripcion.trim() : null,
      medida: medida?.trim() ? medida.trim() : null,
      repuesto: repuesto?.trim() ? repuesto.trim() : null,
    });
  };

  const openImg = (e: React.MouseEvent) => {
    onOpenInteraction?.(e);
    setImgIndex(0);
    setImgModal({ codigo, urls: imagenesUrls });
  };

  const imgPrev = () => {
    if (!imgModal || imgModal.urls.length <= 1) return;
    setImgIndex((i) => (i - 1 + imgModal.urls.length) % imgModal.urls.length);
  };

  const imgNext = () => {
    if (!imgModal || imgModal.urls.length <= 1) return;
    setImgIndex((i) => (i + 1) % imgModal.urls.length);
  };

  const overlayClass =
    "fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm";

  const qrOverlay =
    mounted &&
    qrModal &&
    createPortal(
      <div className={overlayClass} role="presentation" onClick={() => setQrModal(null)}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={qrTitleId}
          className="relative my-auto w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-xl"
          onClick={(ev) => ev.stopPropagation()}
        >
          <button
            type="button"
            className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={() => setQrModal(null)}
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
          <h2 id={qrTitleId} className="pr-8 text-sm font-semibold text-white">
            QR · {qrModal.codigo}
          </h2>
          <p className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Código de barra
          </p>
          <p className="text-center font-mono text-sm font-semibold text-sky-200">{qrModal.codigo}</p>
          <p className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Descripción
          </p>
          <p className="max-h-24 max-w-full overflow-y-auto text-center text-xs leading-snug text-slate-300">
            {qrModal.descripcion ?? "—"}
          </p>
          <div className="mt-4 flex w-full flex-col items-center gap-3">
            {/* Caja fija para que el modal no se mueva al cargar el PNG */}
            <div className="flex h-[296px] w-[296px] shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
              {qrGenError ? (
                <p className="px-2 text-center text-sm text-rose-400">No se pudo generar el código QR.</p>
              ) : qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt=""
                  width={280}
                  height={280}
                  className="rounded-lg border border-white/10 bg-white p-2"
                />
              ) : (
                <p className="text-sm text-slate-500">Generando QR…</p>
              )}
            </div>
            <p className="max-w-full break-all text-center font-mono text-[11px] text-slate-400">
              {qrModal.payload}
            </p>
            {qrDataUrl && !qrGenError ? (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className={btnQrAction}
                  onClick={() => {
                    void downloadQrSheetPng(qrDataUrl, {
                      codigo: qrModal.codigo,
                      descripcion: qrModal.descripcion,
                      medida: qrModal.medida,
                      repuesto: qrModal.repuesto,
                    }).catch(() => {
                      window.alert("No se pudo generar la imagen para descargar.");
                    });
                  }}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  Descargar PNG
                </button>
                <button
                  type="button"
                  className={btnQrAction}
                  onClick={() => {
                    void (async () => {
                      try {
                        const png = await renderEtiquetaQl600Png(qrDataUrl, {
                          codigo: qrModal.codigo,
                          descripcion: qrModal.descripcion,
                          medida: qrModal.medida,
                          repuesto: qrModal.repuesto,
                        });
                        const pr = await openEtiquetaProductoQl600PrintPng(png, qrModal.codigo);
                        if (!pr.ok) window.alert(pr.message);
                      } catch {
                        window.alert("No se pudo preparar la etiqueta para imprimir.");
                      }
                    })();
                  }}
                >
                  <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  Imprimir QL-600
                </button>
              </div>
            ) : null}
            {qrDataUrl && !qrGenError ? (
              <div className="max-w-[22rem] space-y-1.5 text-left text-[10px] leading-snug text-slate-500">
                <div className="max-w-[22rem] space-y-1.5 text-left text-[10px] leading-snug">
                  <p className="font-semibold text-amber-200/90">
                    Formato: QR · código · desc(22) · medida(10) · repuesto. 1 hoja.
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-slate-500">
                    <li>
                      Preferencias: Longitud <span className="text-slate-300">30 mm</span>, Alimentar{" "}
                      <span className="text-slate-300">3 mm</span>,{" "}
                      <span className="text-slate-300">Vertical</span>, Copias{" "}
                      <span className="text-slate-300">1</span>, Cortar cada{" "}
                      <span className="text-slate-300">1</span>
                    </li>
                    <li>
                      Chrome: Escala <span className="text-slate-300">100</span>, márgenes Ninguno
                    </li>
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>,
      document.body
    );

  const imgOverlay =
    mounted &&
    imgModal &&
    createPortal(
      <div
        className="fixed inset-0 z-[200] flex flex-col bg-black/90 backdrop-blur-sm"
        role="presentation"
        onClick={() => setImgModal(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={imgTitleId}
          className="relative flex min-h-0 flex-1 flex-col"
          onClick={(ev) => ev.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <h2 id={imgTitleId} className="text-sm font-semibold text-white sm:text-base">
              Imágenes · {imgModal.codigo}
              {imgModal.urls.length > 1 ? (
                <span className="ml-2 font-normal text-slate-400">
                  ({imgIndex + 1} de {imgModal.urls.length})
                </span>
              ) : null}
            </h2>
            <button
              type="button"
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              onClick={() => setImgModal(null)}
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {imgModal.urls.length === 0 ? (
            <p className="flex flex-1 items-center justify-center text-sm text-slate-500">
              Este producto no tiene imágenes cargadas.
            </p>
          ) : (
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 py-4 sm:px-14">
              {imgModal.urls.length > 1 ? (
                <button
                  type="button"
                  className="absolute left-1 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/90 p-2.5 text-white shadow-lg transition hover:border-sky-500/50 hover:bg-slate-800 sm:left-4 sm:p-3"
                  onClick={(e) => {
                    e.stopPropagation();
                    imgPrev();
                  }}
                  aria-label="Imagen anterior"
                >
                  <ChevronLeft className="h-6 w-6 sm:h-8 sm:w-8" strokeWidth={2} />
                </button>
              ) : null}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={imgModal.urls[imgIndex]}
                src={imgModal.urls[imgIndex]}
                alt={`Imagen ${imgIndex + 1} de ${imgModal.codigo}`}
                className="max-h-[calc(100dvh-7rem)] max-w-[min(100%,calc(100dvw-5rem))] object-contain"
              />

              {imgModal.urls.length > 1 ? (
                <button
                  type="button"
                  className="absolute right-1 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/90 p-2.5 text-white shadow-lg transition hover:border-sky-500/50 hover:bg-slate-800 sm:right-4 sm:p-3"
                  onClick={(e) => {
                    e.stopPropagation();
                    imgNext();
                  }}
                  aria-label="Imagen siguiente"
                >
                  <ChevronRight className="h-6 w-6 sm:h-8 sm:w-8" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          )}

          {imgModal.urls.length > 1 ? (
            <p className="shrink-0 pb-3 text-center text-xs text-slate-500">
              Flechas del teclado ← → para cambiar de imagen
            </p>
          ) : null}
        </div>
      </div>,
      document.body
    );

  return (
    <>
      <div className="flex items-center justify-center gap-0.5">
        <button type="button" title="Ver código QR" className={btnIcon} onClick={openQr}>
          <QrCode className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
        </button>
        <button type="button" title="Ver imágenes" className={btnIcon} onClick={openImg}>
          <Images className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
        </button>
      </div>
      {qrOverlay}
      {imgOverlay}
    </>
  );
}
