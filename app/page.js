"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useCapturas, hace } from "../lib/useCapturas";
import { useSesion } from "../lib/useSesion";
import { comprimirFoto, mensajeError } from "../lib/publicar";
import MapaPuertos from "./MapaPuertos";
import FotoCaptura from "./FotoCaptura";
import Cuenta from "./Cuenta";

const ESPECIES = ["Atún aleta amarilla", "Dorado", "Pargo", "Corvina", "Picudo", "Albacora", "Camarón", "Concha", "Langosta", "Pulpo", "Otro"];
const LUGARES = ["Playita Mía", "Los Esteros", "Mercado Central", "San Mateo", "Jaramijó", "Santa Marianita"];
const RECORDAR = "pesca:vendedor";
const DESHACER_MS = 5000;
// Same limits as the check constraints in supabase/003_rate_limit.sql.
const MAX = { vendedor: 60, cantidad: 40 };

// Accepts 0991234567, +593 99 123 4567 or 593991234567 and returns 593991234567, else null.
function normalizarWhatsapp(v) {
  const d = v.replace(/\D/g, "");
  if (/^09\d{8}$/.test(d)) return "593" + d.slice(1);
  if (/^5939\d{8}$/.test(d)) return d;
  return null;
}

function validar(f) {
  const e = {};
  const precio = Number(f.precio);
  if (!f.precio || !(precio > 0)) e.precio = "Pon el precio, por ejemplo 2.50.";
  else if (precio >= 1000) e.precio = "El precio debe ser menor a $1000.";
  if (!f.vendedor.trim()) e.vendedor = "Escribe tu nombre para que te reconozcan.";
  else if (f.vendedor.trim().length > MAX.vendedor) e.vendedor = `Máximo ${MAX.vendedor} letras.`;
  if (f.cantidad.trim().length > MAX.cantidad) e.cantidad = `Máximo ${MAX.cantidad} letras.`;
  if (f.whatsapp.trim() && !normalizarWhatsapp(f.whatsapp)) e.whatsapp = "Usa un celular de Ecuador, por ejemplo 0991234567.";
  return e;
}

export default function Home() {
  const { capturas, cargando, error, recargar, enVivo, nuevos, anuncio, stats, agregar, actualizar } = useCapturas();
  const [filtro, setFiltro] = useState("Todas");
  const [lugar, setLugar] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [form, setForm] = useState({ especie: ESPECIES[0], precio: "", unidad: "lb", cantidad: "", vendedor: "", lugar: LUGARES[0], whatsapp: "" });
  const [errores, setErrores] = useState({});
  const [foto, setFoto] = useState(null);
  const { user, perfil, rol } = useSesion();
  const [login, setLogin] = useState(false);
  const esAdmin = rol === "admin";

  // Pre-fill seller data from the profile without overwriting what the user typed.
  useEffect(() => {
    if (perfil) setForm((f) => ({ ...f, vendedor: f.vendedor || perfil.nombre, whatsapp: f.whatsapp || perfil.whatsapp || "" }));
  }, [perfil]);
  const [preview, setPreview] = useState(null);
  const [toast, setToast] = useState(null);
  const [irA, setIrA] = useState(null);
  const toastTimer = useRef(null);
  const pendiente = useRef(null);
  const marcandoRef = useRef(new Set());
  const [marcando, setMarcando] = useState(new Set());
  const fotoInput = useRef(null);

  // Remembered seller details are read after mount so server and client HTML match.
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(RECORDAR));
      if (g) setForm((f) => ({
        ...f,
        vendedor: String(g.vendedor || ""),
        whatsapp: String(g.whatsapp || ""),
        lugar: LUGARES.includes(g.lugar) ? g.lugar : f.lugar,
      }));
    } catch {}
  }, []);

  useEffect(() => {
    if (!foto) return setPreview(null);
    const url = URL.createObjectURL(foto);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  // After publishing, bring the new card into view once it is rendered.
  useEffect(() => {
    const el = irA && document.getElementById(`captura-${irA}`);
    if (!el) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "center" });
    el.focus({ preventScroll: true });
    setIrA(null);
  }, [irA, capturas]);

  // A pending "Se acabó" is saved right away if the page goes away before the undo window ends.
  useEffect(() => {
    const salir = () => confirmarAgotado();
    window.addEventListener("pagehide", salir);
    return () => window.removeEventListener("pagehide", salir);
  }, []);

  const visibles = useMemo(
    () => capturas.filter((c) => (filtro === "Todas" || c.especie === filtro) && (!lugar || c.lugar === lugar)),
    [capturas, filtro, lugar]
  );

  const especiesConDatos = ["Todas", ...Array.from(new Set(capturas.map((c) => c.especie)))];

  function avisar(t) {
    clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), t.ms || 5000);
  }

  function pausarToast() {
    clearTimeout(toastTimer.current);
  }

  function reanudarToast() {
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }

  async function publicar(e) {
    e.preventDefault();
    if (enviando) return;
    const errs = validar(form);
    setErrores(errs);
    const primero = Object.keys(errs)[0];
    if (primero) return document.getElementById(`f-${primero}`)?.focus();

    setEnviando(true);
    try {
      let foto_url = null;
      if (foto) {
        const archivo = await comprimirFoto(foto);
        const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${archivo.type.split("/")[1] || "jpg"}`;
        // Unique names never change, so browsers and the CDN may cache them for a year.
        const { error } = await supabase.storage.from("fotos").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" });
        if (error) throw error;
        foto_url = supabase.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
      }
      const fila = {
        ...form,
        vendedor: form.vendedor.trim(),
        cantidad: form.cantidad.trim() || null,
        whatsapp: form.whatsapp.trim() ? normalizarWhatsapp(form.whatsapp) : null,
        precio: Number(form.precio),
        foto_url,
      };
      const { data, error } = await supabase.from("capturas").insert(fila).select().single();
      if (error) throw error;

      try {
        localStorage.setItem(RECORDAR, JSON.stringify({ vendedor: fila.vendedor, whatsapp: form.whatsapp.trim(), lugar: form.lugar }));
      } catch {}
      agregar(data);
      if ((filtro !== "Todas" && filtro !== data.especie) || (lugar && lugar !== data.lugar)) {
        setFiltro("Todas");
        setLugar(null);
      }
      setIrA(data.id);
      setForm((f) => ({ ...f, precio: "", cantidad: "" }));
      setFoto(null);
      setAbierto(false);
      avisar({ tipo: "ok", texto: "¡Publicado! Ya aparece en el feed." });
    } catch (err) {
      avisar({ tipo: "error", texto: mensajeError(err), ms: 8000 });
    } finally {
      setEnviando(false);
    }
  }

  // Ref guard blocks double taps before React re-renders; state disables the button.
  function marcar(id, si) {
    if (si) marcandoRef.current.add(id);
    else marcandoRef.current.delete(id);
    setMarcando(new Set(marcandoRef.current));
  }

  // "Se acabó" is applied on screen at once and saved when the undo window closes.
  function confirmarAgotado() {
    const p = pendiente.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendiente.current = null;
    supabase.from("capturas").update({ disponible: false }).eq("id", p.id).then(({ error }) => {
      marcar(p.id, false);
      if (!error) return;
      actualizar(p.id, { disponible: true });
      avisar({ tipo: "error", texto: mensajeError(error), ms: 8000 });
    });
  }

  function agotado(c) {
    if (marcandoRef.current.has(c.id)) return;
    marcar(c.id, true);
    confirmarAgotado();
    actualizar(c.id, { disponible: false });
    pendiente.current = { id: c.id, timer: setTimeout(confirmarAgotado, DESHACER_MS) };
    avisar({ tipo: "ok", texto: `${c.especie} marcado como agotado.`, accion: { label: "Deshacer", fn: () => deshacer(c.id) }, ms: DESHACER_MS });
  }

  function deshacer(id) {
    const p = pendiente.current;
    if (p?.id !== id) {
      // Already saved: the database only allows disponible true -> false (003_rate_limit.sql).
      avisar({ tipo: "error", texto: "Ya quedó guardado como agotado y no se puede deshacer.", ms: 8000 });
      return;
    }
    clearTimeout(p.timer);
    pendiente.current = null;
    marcar(id, false);
    actualizar(id, { disponible: true });
    setToast(null);
  }

  function quitarFoto() {
    setFoto(null);
    if (fotoInput.current) fotoInput.current.value = "";
  }

  function verTodo() {
    setFiltro("Todas");
    setLugar(null);
  }

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errores[k]) setErrores({ ...errores, [k]: undefined });
  };

  const campo = (k) => ({
    id: `f-${k}`,
    "aria-invalid": errores[k] ? true : undefined,
    "aria-describedby": errores[k] ? `e-${k}` : undefined,
  });
  const errorDe = (k) => errores[k] && <small id={`e-${k}`} className="err">{errores[k]}</small>;

  const sinDatos = !cargando && error && capturas.length === 0;
  const valor = (v) => (cargando ? <b className="sk" aria-hidden="true" /> : <b>{sinDatos ? "—" : v}</b>);

  return (
    <>
      <header>
        <Cuenta user={user} perfil={perfil} abierto={login} setAbierto={setLogin} />
        <h1><img className="logo" src="/logo.svg" alt="" width="56" height="56" />Pesca del Día · Manta</h1>
        <p>Lo que llegó hoy al puerto, directo del pescador. Sin intermediarios.</p>
        <span className={`live ${enVivo === false ? "off" : ""}`} role="status">
          <span className="dot" /> {enVivo === false ? "Reconectando…" : "En vivo"}
        </span>
      </header>

      <main>
        <p className="sr-only" aria-live="polite">{anuncio}</p>

        {error && (
          <div className="aviso" role="alert">
            <span>No pudimos cargar las capturas. Revisa tu conexión.</span>
            <button className="btn sec" onClick={recargar}>Reintentar</button>
          </div>
        )}

        <div className="stats" aria-busy={cargando}>
          <div className="stat">{valor(stats.total)}<span>capturas disponibles</span></div>
          <div className="stat">{valor(stats.vendedores)}<span>pescadores vendiendo</span></div>
          <div className="stat">{valor(stats.atun)}<span>atún más barato / lb</span></div>
        </div>

        {rol === "pescador" ? (
          <div className="bar">
            <button className="btn" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-controls="publicar">
              {abierto ? "Cerrar" : "+ Publicar mi pesca"}
            </button>
          </div>
        ) : !user && (
          <div className="bar">
            <button className="btn sec" onClick={() => setLogin(true)}>¿Eres pescador? Entra para publicar</button>
          </div>
        )}

        {abierto && rol === "pescador" && (
          <form id="publicar" className="pub" onSubmit={publicar} noValidate>
            <label>Especie
              <select autoFocus value={form.especie} onChange={set("especie")}>{ESPECIES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label>Lugar
              <select value={form.lugar} onChange={set("lugar")}>{LUGARES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label>Precio (USD)
              <input {...campo("precio")} required type="number" inputMode="decimal" step="0.01" min="0" value={form.precio} onChange={set("precio")} placeholder="Ej. 2.50" />
              {errorDe("precio")}
            </label>
            <label>Por
              <select value={form.unidad} onChange={set("unidad")}>
                <option value="lb">libra</option><option value="kg">kilo</option><option value="unidad">unidad</option><option value="docena">docena</option>
              </select>
            </label>
            <label>¿Cuánto hay?
              <input {...campo("cantidad")} maxLength={MAX.cantidad} value={form.cantidad} onChange={set("cantidad")} placeholder="Ej. 80 lb o 3 gavetas" />
              {errorDe("cantidad")}
            </label>
            <label>Tu nombre
              <input {...campo("vendedor")} required autoComplete="name" maxLength={MAX.vendedor} value={form.vendedor} onChange={set("vendedor")} placeholder="Ej. Don Pepe" />
              {errorDe("vendedor")}
            </label>
            <label className="full">WhatsApp
              <input {...campo("whatsapp")} type="tel" inputMode="tel" autoComplete="tel" value={form.whatsapp} onChange={set("whatsapp")} placeholder="Ej. 0991234567" />
              {errorDe("whatsapp") || <small className="hint">Opcional. Los compradores te escriben aquí.</small>}
            </label>
            <div className="full foto-campo">
              <label>Foto (opcional)
                <input ref={fotoInput} type="file" accept="image/*" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] || null)} />
              </label>
              {preview && (
                <div className="preview">
                  <img src={preview} alt="Vista previa de tu foto" />
                  <button type="button" className="chip" onClick={quitarFoto}>Quitar foto</button>
                </div>
              )}
            </div>
            <button className="btn full" disabled={enviando}>{enviando ? "Publicando…" : "Publicar"}</button>
          </form>
        )}

        <MapaPuertos capturas={capturas} lugar={lugar} onLugar={setLugar} />

        {capturas.length > 0 && (
          <div className="bar" role="group" aria-label="Filtros">
            {lugar && (
              <button className="chip on" onClick={() => setLugar(null)} aria-label={`Quitar filtro de puerto: ${lugar}`}>
                📍 {lugar} <span aria-hidden="true">×</span>
              </button>
            )}
            {especiesConDatos.map((x) => (
              <button key={x} className={`chip ${filtro === x ? "on" : ""}`} aria-pressed={filtro === x} onClick={() => setFiltro(x)}>{x}</button>
            ))}
          </div>
        )}

        <section aria-label="Capturas" aria-busy={cargando}>
          {cargando ? (
            <div className="grid" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="card sk-card">
                  <div className="foto sk" />
                  <div className="body">
                    <span className="sk sk-l" />
                    <span className="sk sk-m" />
                    <span className="sk sk-s" />
                  </div>
                </div>
              ))}
            </div>
          ) : sinDatos ? null : visibles.length === 0 ? (
            capturas.length > 0 ? (
              <div className="vacio">
                <p>No hay {filtro === "Todas" ? "capturas" : filtro}{lugar ? ` en ${lugar}` : ""} ahora mismo.</p>
                <button className="chip" onClick={verTodo}>Ver todo</button>
              </div>
            ) : (
              <div className="vacio">Todavía no llega nada. ¡Sé el primero en publicar! 🌊</div>
            )
          ) : (
            <div className="grid">
              {visibles.map((c) => {
                const msg = encodeURIComponent(`Hola ${c.vendedor}, vi en Pesca del Día que tienes ${c.especie} a $${Number(c.precio).toFixed(2)}/${c.unidad}. ¿Todavía hay?`);
                return (
                  <article key={c.id} id={`captura-${c.id}`} tabIndex={-1} className={`card ${nuevos.has(c.id) ? "nuevo" : ""} ${c.disponible ? "" : "agotado"}`}>
                    <FotoCaptura c={c} className="foto" />
                    <div className="body">
                      {!c.disponible && <span className="tag">AGOTADO</span>}
                      <h3>{c.especie}</h3>
                      <div className="precio">${Number(c.precio).toFixed(2)} <small>/ {c.unidad}</small></div>
                      <div className="meta">📍 {c.lugar} · 👤 {c.vendedor}{c.cantidad ? ` · ${c.cantidad}` : ""}</div>
                      <div className="meta">🕒 {hace(c.created_at)}</div>
                      {c.disponible && (
                        <div className="acciones">
                          {c.whatsapp && c.user_id !== user?.id && (
                            <a className="wa" href={`https://wa.me/${c.whatsapp}?text=${msg}`} target="_blank" rel="noopener noreferrer" aria-label={`Lo quiero: escribir a ${c.vendedor} por WhatsApp`}>Lo quiero</a>
                          )}
                          {user && (c.user_id === user.id || esAdmin) && (
                            <button className="btn sec" disabled={marcando.has(c.id)} onClick={() => agotado(c)} aria-label={`Se acabó: marcar ${c.especie} como agotado`}>Se acabó</button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <div className="toasts" role="status" aria-live="polite">
        {toast && (
          <div className={`toast ${toast.tipo}`} onMouseEnter={pausarToast} onMouseLeave={reanudarToast} onFocus={pausarToast} onBlur={reanudarToast}>
            <span>{toast.texto}</span>
            {toast.accion && <button onClick={toast.accion.fn}>{toast.accion.label}</button>}
            <button className="x" aria-label="Cerrar aviso" onClick={() => setToast(null)}>×</button>
          </div>
        )}
      </div>
    </>
  );
}
