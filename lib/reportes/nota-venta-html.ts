import { descripcionPrimerosNParaImpresion } from "@/lib/impresion-descripcion-corta";
import { montoBolivianosEnLetras } from "@/lib/monto-bolivianos-letras";

export type NotaVentaLinea = {
  codigo: string;
  nombre: string;
  medida?: string | null;
  cantidad: number;
  precioUnitarioBs: number;
  totalLineaBs: number;
};

export type NotaVentaData = {
  ventaId: number;
  sucursalNombre: string;
  fecha: string;
  clienteNombre: string | null;
  clienteNit: string | null;
  vendedorNombre: string;
  cajeroUsername: string;
  tipoPagoLabel: string;
  totalBs: number;
  lineas: NotaVentaLinea[];
};

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n: number, dec = 2): string {
  return n.toLocaleString("es-BO", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function fmtFechaHora(raw: string): { fecha: string; hora: string } {
  const d = raw ? new Date(raw) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return {
      fecha: now.toLocaleDateString("es-BO", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/La_Paz",
      }),
      hora: now.toLocaleTimeString("es-BO", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/La_Paz",
      }),
    };
  }
  return {
    fecha: d.toLocaleDateString("es-BO", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "America/La_Paz",
    }),
    hora: d.toLocaleTimeString("es-BO", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/La_Paz",
    }),
  };
}

export function buildNotaVentaHtml(data: NotaVentaData): string {
  const titulo = escHtml(`Nota de Venta Nru. ${data.ventaId}`);
  const { fecha, hora } = fmtFechaHora(data.fecha);
  const tienda = data.sucursalNombre.trim() ? escHtml(data.sucursalNombre.trim()) : "";
  const cliente = data.clienteNombre?.trim() ? escHtml(data.clienteNombre.trim()) : "—";
  const nit = data.clienteNit?.trim() ? escHtml(data.clienteNit.trim()) : "";
  const pago = escHtml(data.tipoPagoLabel);
  const total = fmtNum(data.totalBs);
  const son = escHtml(montoBolivianosEnLetras(data.totalBs));
  const vendedor = escHtml(data.vendedorNombre);
  const cajero = escHtml(data.cajeroUsername);

  const filas = data.lineas
    .map((ln) => {
      const desc = descripcionPrimerosNParaImpresion(ln.nombre, 20);
      return `<tr>
      <td class="cod">${escHtml(ln.codigo)}</td>
      <td class="desc">${escHtml(desc)}</td>
      <td class="num">${fmtNum(ln.cantidad, ln.cantidad % 1 === 0 ? 0 : 2)}</td>
      <td class="num">${fmtNum(ln.precioUnitarioBs)}</td>
      <td class="num">${fmtNum(ln.totalLineaBs)}</td>
    </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${titulo}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10pt;
      font-weight: 600;
      color: #000;
      margin: 0;
      padding: 1mm 2mm 3mm;
      line-height: 1.25;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 4px;
    }
    .marca { font-weight: 700; font-size: 11pt; }
    .hora { font-size: 9.5pt; font-weight: 600; }
    .titulo {
      text-align: center;
      font-weight: 700;
      font-size: 11pt;
      margin: 4px 0 2px;
      text-transform: uppercase;
    }
    .fecha { text-align: right; font-size: 9.5pt; margin-bottom: 4px; font-weight: 600; }
    .meta { margin-bottom: 3px; font-size: 9.5pt; font-weight: 600; }
    .sep {
      border: 0;
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    table.items { width: 100%; border-collapse: collapse; margin-top: 2px; }
    table.items th, table.items td {
      border: 1px solid #000;
      padding: 3px 4px;
      vertical-align: top;
      font-weight: 600;
    }
    table.items th {
      font-size: 8pt;
      text-transform: uppercase;
      text-align: center;
      font-weight: 700;
    }
    table.items td.cod { width: 14%; font-size: 9pt; }
    table.items td.desc { font-size: 9pt; word-break: break-word; }
    table.items td.num { text-align: right; white-space: nowrap; font-size: 9pt; width: 12%; }
    .total {
      margin-top: 8px;
      font-weight: 700;
      font-size: 12pt;
      display: flex;
      justify-content: space-between;
      border-top: 2px solid #000;
      padding-top: 6px;
    }
    .son { margin-top: 4px; font-size: 9.5pt; font-weight: 600; }
    .pie { margin-top: 10px; font-size: 9pt; font-weight: 600; }
    .gracias {
      text-align: center;
      margin-top: 10px;
      font-size: 9.5pt;
      font-weight: 700;
      text-transform: uppercase;
    }
    @page {
      size: 80mm auto;
      margin: 0;
    }
    @media print {
      html, body {
        margin: 0 !important;
        padding: 0 !important;
      }
      body {
        padding: 1mm 2mm 2mm !important;
      }
    }
  </style>
</head>
<body>
  <div class="top">
    ${tienda ? `<div class="marca">${tienda}</div>` : "<div></div>"}
    <div class="hora">${escHtml(hora)}</div>
  </div>
  <div class="titulo">${titulo}</div>
  <div class="fecha">${escHtml(fecha)}</div>
  <div class="meta"><strong>Cliente :</strong> ${cliente}</div>
  ${nit ? `<div class="meta"><strong>NIT :</strong> ${nit}</div>` : ""}
  <div class="meta"><strong>Pago :</strong> ${pago}</div>
  <hr class="sep" />
  <table class="items">
    <thead>
      <tr>
        <th>Codigo</th>
        <th>Descripcion</th>
        <th>Cant</th>
        <th>Unit.</th>
        <th>Total</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>
  <div class="total">
    <span>TOTAL Bs.</span>
    <span>${total}</span>
  </div>
  <div class="son">Son : ${son} Bolivianos.</div>
  <div class="pie">Vendedor : ${vendedor}</div>
  <div class="pie">Cajero : ${cajero}</div>
  <div class="gracias">¡Gracias por su compra!</div>
</body>
</html>`;
}

/** Impresión por iframe (mismo patrón que nota de entrega / Elgin 80 mm). */
export function openNotaVentaPrint(
  data: NotaVentaData
): { ok: true } | { ok: false; message: string } {
  if (typeof document === "undefined") {
    return { ok: false, message: "Impresión no disponible." };
  }

  const html = buildNotaVentaHtml(data);
  const prev = document.getElementById("nota-venta-print-frame");
  if (prev) prev.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "nota-venta-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("title", "Impresión nota de venta");
  iframe.style.cssText = [
    "position:fixed",
    "left:0",
    "top:0",
    "width:80mm",
    "height:160mm",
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
    return { ok: false, message: "No se pudo preparar la impresión." };
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    globalThis.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    }, 1000);
  };

  const doPrint = () => {
    try {
      win.focus();
      win.print();
    } catch {
      cleanup();
      return;
    }
    win.addEventListener("afterprint", cleanup, { once: true });
    globalThis.setTimeout(cleanup, 60_000);
  };

  globalThis.requestAnimationFrame(() => {
    globalThis.setTimeout(doPrint, 250);
  });

  return { ok: true };
}
