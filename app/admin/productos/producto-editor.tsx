import { ProductoImagenesUrlsField } from "@/app/admin/productos/_components/producto-imagenes-urls-field";
import { ProductoPreciosUtilidadFields } from "@/app/admin/productos/_components/producto-precios-utilidad-fields";
import { ProductoCreateDraftPersist } from "@/app/admin/productos/_components/producto-create-draft-persist";
import { createProductoAction, updateProductoAction } from "@/app/admin/productos/actions";
import { getProducto, getProductoUltimaCompraPrecio, listProductoImagenes } from "@/lib/data/productos";
import { getUltimoTipoCambio } from "@/lib/data/tipo-cambio";
import { notFound } from "next/navigation";

const field =
  "mt-1 w-full rounded-lg border border-white/10 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/40";

export async function ProductoEditor({
  mode,
  id,
}: {
  mode: "create" | "edit";
  id?: number;
}) {
  const product = mode === "edit" && id ? await getProducto(id) : null;
  if (mode === "edit" && id && !product) {
    notFound();
  }
  const imagenes = mode === "edit" && id ? await listProductoImagenes(id) : [];
  const ultimaCompra = mode === "edit" && id ? await getProductoUltimaCompraPrecio(id) : null;
  const tipoCambio = mode === "edit" ? await getUltimoTipoCambio() : null;
  const action = mode === "create" ? createProductoAction : updateProductoAction;
  const createFormId = "nuevo-producto-form";

  const unidadDefault =
    product?.unidad === "JGO" || product?.unidad === "PZA" ? product.unidad : "PZA";

  return (
    <div className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-slate-900/40 p-6">
      <form id={createFormId} action={action} className="space-y-4">
        <ProductoCreateDraftPersist
          formId={createFormId}
          storageKey="admin:nuevo-producto:borrador"
          enabled={mode === "create"}
        />
        {mode === "edit" && product ? <input type="hidden" name="id" value={product.id} /> : null}
        {mode === "create" ? (
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-100/90">
            El <strong className="font-medium text-emerald-200">código</strong> y el{" "}
            <strong className="font-medium text-emerald-200">QR</strong> se generan solos al crear (mismo
            número, sin ceros a la izquierda; ej. 9967).
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="codigo" className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Código *
              </label>
              <input
                id="codigo"
                name="codigo"
                required
                defaultValue={product?.codigo ?? ""}
                className={field}
              />
            </div>
            <div>
              <label
                htmlFor="qr_payload"
                className="text-xs font-medium uppercase tracking-wider text-slate-500"
              >
                QR payload
              </label>
              <input
                id="qr_payload"
                name="qr_payload"
                defaultValue={product?.qr_payload ?? ""}
                className={field}
                placeholder="Si vacío, se usa el código"
              />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="descripcion" className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Descripción *
          </label>
          <input
            id="descripcion"
            name="descripcion"
            required
            defaultValue={product?.descripcion?.trim() || product?.nombre || ""}
            className={field}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="codigo_pieza"
              className="text-xs font-medium uppercase tracking-wider text-slate-500"
            >
              Código pieza
            </label>
            <input
              id="codigo_pieza"
              name="codigo_pieza"
              defaultValue={product?.codigo_pieza ?? ""}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="marca_auto" className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Marca auto
            </label>
            <input
              id="marca_auto"
              name="marca_auto"
              defaultValue={product?.marca_auto ?? ""}
              className={field}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="repuesto" className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Repuesto
            </label>
            <input id="repuesto" name="repuesto" defaultValue={product?.repuesto ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="unidad" className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Unidad
            </label>
            <select id="unidad" name="unidad" className={field} defaultValue={unidadDefault}>
              <option value="PZA">PZA</option>
              <option value="JGO">JGO</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="procedencia" className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Procedencia
          </label>
          <input
            id="procedencia"
            name="procedencia"
            defaultValue={product?.procedencia ?? ""}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="proveedor" className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Proveedor
          </label>
          <input
            id="proveedor"
            name="proveedor"
            defaultValue={product?.proveedor_nombre ?? ""}
            className={field}
            placeholder="Nombre del proveedor"
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="medida" className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Medida
          </label>
          <input id="medida" name="medida" defaultValue={product?.medida ?? ""} className={field} />
        </div>
        <div>
          <label
            htmlFor="especificacion"
            className="text-xs font-medium uppercase tracking-wider text-slate-500"
          >
            Especificación
          </label>
          <textarea
            id="especificacion"
            name="especificacion"
            rows={2}
            defaultValue={product?.especificacion ?? ""}
            className={field}
          />
        </div>
        {mode === "edit" && product ? (
          <ProductoPreciosUtilidadFields
            fieldClass={field}
            initialPrecioVentaBs={product.precio_venta_lista_bs ?? ""}
            initialPrecioVentaUsd={product.precio_venta_lista_usd ?? ""}
            initialPorcentajeUtilidad={product.porcentaje_utilidad ?? ""}
            initialPuntoTope={product.punto_tope ?? ""}
            precioCompraBs={ultimaCompra?.precio_compra_unitario_bs ?? null}
            precioCompraUsd={ultimaCompra?.precio_compra_unitario_usd ?? null}
            tipoCambio={tipoCambio?.valor_bs_por_usd ?? null}
          />
        ) : null}
        <div>
          <label htmlFor="estado" className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Estado
          </label>
          <select
            id="estado"
            name="estado"
            className={field}
            defaultValue={product?.estado ?? "activo"}
          >
            <option value="activo">Activo</option>
            <option value="inactivo">Inactivo</option>
          </select>
        </div>
        {mode === "edit" ? <ProductoImagenesUrlsField initialUrls={imagenes} /> : null}
        <div className="space-y-2">
          <label
            htmlFor="imagen_archivos"
            className="text-xs font-medium uppercase tracking-wider text-slate-500"
          >
            {mode === "edit" ? "Agregar imágenes (archivos)" : "Subir imágenes"}
          </label>
          <input
            id="imagen_archivos"
            name="imagen_archivos"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            className={`${field} py-2 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-200 hover:file:bg-slate-600`}
          />
          <p className="text-xs text-slate-500">JPG, PNG, WebP o GIF, hasta 5 MB por archivo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500"
          >
            {mode === "create" ? "Crear producto" : "Guardar cambios"}
          </button>
          {mode === "create" ? (
            <button
              type="button"
              data-clear-producto-draft={createFormId}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              Limpiar borrador
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
