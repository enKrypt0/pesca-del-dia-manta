"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useCapturas, EMOJI, hace, fotoDe } from "../lib/useCapturas";
import { useSesion } from "../lib/useSesion";
import { comprimirFoto, mensajeError } from "../lib/publicar";
import MapaPuertos from "./MapaPuertos";
import Cuenta from "./Cuenta";

const ESPECIES = ["Atún aleta amarilla", "Dorado", "Pargo", "Corvina", "Picudo", "Albacora", "Camarón", "Concha", "Langosta", "Pulpo", "Otro"];
const LUGARES = ["Playita Mía", "Los Esteros", "Mercado Central", "San Mateo", "Jaramijó", "Santa Marianita"];

export default function Home() {
  const { capturas, nuevos, stats } = useCapturas();
  const [filtro, setFiltro] = useState("Todas");
  const [lugar, setLugar] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [form, setForm] = useState({ especie: ESPECIES[0], precio: "", unidad: "lb", cantidad: "", vendedor: "", lugar: LUGARES[0], whatsapp: "" });
  const [foto, setFoto] = useState(null);
  const { user, perfil, rol } = useSesion();
  const [login, setLogin] = useState(false);
  const esAdmin = rol === "admin";

  // Pre-fill seller data from the profile without overwriting what the user typed.
  useEffect(() => {
    if (perfil) setForm((f) => ({ ...f, vendedor: f.vendedor || perfil.nombre, whatsapp: f.whatsapp || perfil.whatsapp || "" }));
  }, [perfil]);

  const visibles = useMemo(
    () => capturas.filter((c) => (filtro === "Todas" || c.especie === filtro) && (!lugar || c.lugar === lugar)),
    [capturas, filtro, lugar]
  );

  const especiesConDatos = ["Todas", ...Array.from(new Set(capturas.map((c) => c.especie)))];

  async function publicar(e) {
    e.preventDefault();
    if (enviando) return;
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
      const { error } = await supabase.from("capturas").insert({ ...form, precio: Number(form.precio), foto_url });
      if (error) throw error;
      setForm({ ...form, precio: "", cantidad: "" });
      setFoto(null);
      setAbierto(false);
    } catch (err) {
      alert(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  // Ref guard blocks double taps before React re-renders; state disables the button.
  const marcandoRef = useRef(new Set());
  const [marcando, setMarcando] = useState(new Set());
  async function agotado(id) {
    if (marcandoRef.current.has(id)) return;
    marcandoRef.current.add(id);
    setMarcando(new Set(marcandoRef.current));
    const { error } = await supabase.from("capturas").update({ disponible: false }).eq("id", id);
    if (error) alert(mensajeError(error));
    marcandoRef.current.delete(id);
    setMarcando(new Set(marcandoRef.current));
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <header>
        <Cuenta user={user} perfil={perfil} abierto={login} setAbierto={setLogin} />
        <h1>🎣 Pesca del Día · Manta</h1>
        <p>Lo que llegó hoy al puerto, directo del pescador. Sin intermediarios.</p>
        <span className="live"><span className="dot" /> En vivo</span>
      </header>

      <main>
        <div className="stats">
          <div className="stat"><b>{stats.total}</b><span>capturas disponibles</span></div>
          <div className="stat"><b>{stats.vendedores}</b><span>pescadores vendiendo</span></div>
          <div className="stat"><b>{stats.atun}</b><span>atún más barato / lb</span></div>
        </div>

        {rol === "pescador" ? (
          <div className="bar">
            <button className="btn" onClick={() => setAbierto(!abierto)}>
              {abierto ? "Cerrar" : "+ Publicar mi pesca"}
            </button>
          </div>
        ) : !user && (
          <div className="bar">
            <button className="btn sec" onClick={() => setLogin(true)}>¿Eres pescador? Entra para publicar</button>
          </div>
        )}

        {abierto && rol === "pescador" && (
          <form className="pub" onSubmit={publicar}>
            <label>Especie
              <select value={form.especie} onChange={set("especie")}>{ESPECIES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label>Lugar
              <select value={form.lugar} onChange={set("lugar")}>{LUGARES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label>Precio (USD)
              <input required type="number" step="0.01" min="0" value={form.precio} onChange={set("precio")} placeholder="2.50" />
            </label>
            <label>Por
              <select value={form.unidad} onChange={set("unidad")}>
                <option value="lb">libra</option><option value="kg">kilo</option><option value="unidad">unidad</option><option value="docena">docena</option>
              </select>
            </label>
            <label>¿Cuánto hay?
              <input value={form.cantidad} onChange={set("cantidad")} placeholder="80 lb" />
            </label>
            <label>Tu nombre
              <input required value={form.vendedor} onChange={set("vendedor")} placeholder="Don Pepe" />
            </label>
            <label>WhatsApp (con 593)
              <input value={form.whatsapp} onChange={set("whatsapp")} placeholder="593991234567" />
            </label>
            <label>Foto
              <input type="file" accept="image/*" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] || null)} />
            </label>
            <button className="btn full" disabled={enviando}>{enviando ? "Publicando…" : "Publicar"}</button>
          </form>
        )}

        <MapaPuertos capturas={capturas} lugar={lugar} onLugar={setLugar} />

        <div className="bar">
          {especiesConDatos.map((x) => (
            <button key={x} className={`chip ${filtro === x ? "on" : ""}`} onClick={() => setFiltro(x)}>{x}</button>
          ))}
        </div>

        {visibles.length === 0 ? (
          <div className="vacio">Todavía no llega nada. ¡Sé el primero en publicar! 🌊</div>
        ) : (
          <div className="grid">
            {visibles.map((c) => {
              const msg = encodeURIComponent(`Hola ${c.vendedor}, vi en Pesca del Día que tienes ${c.especie} a $${Number(c.precio).toFixed(2)}/${c.unidad}. ¿Todavía hay?`);
              return (
                <div key={c.id} className={`card ${nuevos.has(c.id) ? "nuevo" : ""} ${c.disponible ? "" : "agotado"}`}>
                  <div className="foto">
                    {fotoDe(c) ? <img src={fotoDe(c)} alt={c.especie} loading="lazy" /> : EMOJI[c.especie] || "🐠"}
                  </div>
                  <div className="body">
                    {!c.disponible && <span className="tag">AGOTADO</span>}
                    <h3>{c.especie}</h3>
                    <div className="precio">${Number(c.precio).toFixed(2)} <small>/ {c.unidad}</small></div>
                    <div className="meta">📍 {c.lugar} · 👤 {c.vendedor}{c.cantidad ? ` · ${c.cantidad}` : ""}</div>
                    <div className="meta">🕒 {hace(c.created_at)}</div>
                    {c.disponible && (
                      <div className="acciones">
                        {c.whatsapp && <a className="wa" href={`https://wa.me/${c.whatsapp}?text=${msg}`} target="_blank">Lo quiero</a>}
                        {user && (c.user_id === user.id || esAdmin) && (
                          <button className="btn sec" disabled={marcando.has(c.id)} onClick={() => agotado(c.id)}>Se acabó</button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
