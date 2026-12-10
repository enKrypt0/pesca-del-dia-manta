// Client helpers for publishing: photo compression and friendly Supabase error messages.

const MAX_LADO = 1280;

// Resizes to max 1280px on the long side and re-encodes as JPEG; returns the original file if that fails or is not smaller.
export async function comprimirFoto(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // e.g. HEIC on browsers that cannot decode it
  }
}

// Messages for the check constraints in supabase/003_rate_limit.sql.
const RESTRICCIONES = {
  capturas_precio_rango: "El precio debe ser mayor a $0 y menor a $1000.",
  capturas_whatsapp_formato: "El WhatsApp debe tener de 10 a 15 números, por ejemplo 593991234567.",
  capturas_especie_largo: "La especie es demasiado larga.",
  capturas_vendedor_largo: "Escribe tu nombre (máximo 60 letras).",
  capturas_lugar_largo: "El lugar es demasiado largo.",
  capturas_cantidad_largo: "La cantidad es demasiado larga (máximo 40 letras).",
  capturas_unidad_largo: "La unidad no es válida.",
  capturas_foto_url: "La foto no es válida.",
  // supabase/004_validaciones.sql
  capturas_especie_valida: "Elige una especie de la lista.",
  capturas_lugar_valido: "Elige un lugar de la lista.",
  capturas_unidad_valida: "Elige libra, kilo, unidad o docena.",
  capturas_whatsapp_ecuador: "Usa un celular de Ecuador, por ejemplo 0991234567.",
};

export function mensajeError(err) {
  const msg = err?.message || "";
  // PT429 = rate limit, PT403 = forbidden change: the database already sends the Spanish text.
  // Storage passes the database text through without the code.
  if (err?.code === "PT429" || err?.code === "PT403" || /Vas muy rápido|Llegaste al límite/.test(msg)) return msg;
  if (err?.code === "23514") {
    const clave = Object.keys(RESTRICCIONES).find((k) => msg.includes(k));
    if (clave) return RESTRICCIONES[clave];
  }
  if (err?.statusCode === "429" || err?.status === 429 || /too many|rate limit/i.test(msg)) {
    return "Hay muchas solicitudes ahora mismo. Espera un minuto e intenta otra vez.";
  }
  if (/failed to fetch|network/i.test(msg)) return "Sin conexión. Revisa tu internet e intenta otra vez.";
  return `Algo salió mal: ${msg || "error desconocido"}`;
}
