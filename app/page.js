"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

const ESPECIES = ["Atún aleta amarilla", "Dorado", "Pargo", "Corvina", "Picudo", "Albacora", "Camarón", "Concha", "Langosta", "Pulpo", "Otro"];
const LUGARES = ["Playita Mía", "Los Esteros", "Mercado Central", "San Mateo", "Jaramijó", "Santa Marianita"];
const EMOJI = { "Camarón": "🦐", "Langosta": "🦞", "Pulpo": "🐙", "Concha": "🐚", "Atún aleta amarilla": "🐟", "Albacora": "🐟", "Picudo": "🗡️" };

function hace(fecha) {
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return `hace ${h} h`;
}

export default function Home() {
  const [capturas, setCapturas] = useState([]);
  const [nuevos, setNuevos] = useState(new Set());
  const [filtro, setFiltro] = useState("Todas");
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [, tick] = useState(0);
  const [form, setForm] = useState({ especie: ESPECIES[0], precio: "", unidad: "lb", cantidad: "", vendedor: "", lugar: LUGARES[0], whatsapp: "" });
  const [foto, setFoto] = useState(null);

  useEffect(() => {
    supabase
      .from("capturas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => setCapturas(data || []));

    const canal = supabase
      .channel("capturas-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "capturas" }, (p) => {
        if (p.eventType === "INSERT") {
          setCapturas((c) => [p.new, ...c.filter((x) => x.id !== p.new.id)]);
          setNuevos((s) => new Set(s).add(p.new.id));
        } else if (p.eventType === "UPDATE") {
          setCapturas((c) => c.map((x) => (x.id === p.new.id ? p.new : x)));
        } else if (p.eventType === "DELETE") {
          setCapturas((c) => c.filter((x) => x.id !== p.old.id));
        }
      })
      .subscribe();

    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => {
      supabase.removeChannel(canal);
      clearInterval(t);
    };
  }, []);

  const visibles = useMemo(
    () => capturas.filter((c) => filtro === "Todas" || c.especie === filtro),
    [capturas, filtro]
  );

  const stats = useMemo(() => {
    const disp = capturas.filter((c) => c.disponible);
    const atun = disp.filter((c) => c.especie.startsWith("Atún")).map((c) => Number(c.precio));
    return {
      total: disp.length,
      vendedores: new Set(disp.map((c) => c.vendedor)).size,
      atun: atun.length ? `$${Math.min(...atun).toFixed(2)}` : "—",
    };
  }, [capturas]);

  const especiesConDatos = ["Todas", ...Array.from(new Set(capturas.map((c) => c.especie)))];

  async function publicar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      let foto_url = null;
      if (foto) {
        const ruta = `${Date.now()}-${foto.name.replace(/[^a-zA-Z0-9.]/g, "")}`;
        const { error } = await supabase.storage.from("fotos").upload(ruta, foto);
        if (!error) foto_url = supabase.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
      }
      const { error } = await supabase.from("capturas").insert({ ...form, precio: Number(form.precio), foto_url });
      if (error) throw error;
      setForm({ ...form, precio: "", cantidad: "" });
      setFoto(null);
      setAbierto(false);
    } catch (err) {
      alert("No se pudo publicar: " + err.message);
    } finally {
      setEnviando(false);
    }
  }

  async function agotado(id) {
    await supabase.from("capturas").update({ disponible: false }).eq("id", id);
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <header>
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

        <div className="bar">
          <button className="btn" onClick={() => setAbierto(!abierto)}>
            {abierto ? "Cerrar" : "+ Publicar mi pesca"}
          </button>
        </div>

        {abierto && (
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
                  <div className="foto" style={c.foto_url ? { backgroundImage: `url(${c.foto_url})` } : {}}>
                    {!c.foto_url && (EMOJI[c.especie] || "🐠")}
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
                        <button className="btn sec" onClick={() => agotado(c.id)}>Se acabó</button>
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
