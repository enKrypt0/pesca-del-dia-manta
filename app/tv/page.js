"use client";

import { useCapturas, EMOJI, hace } from "../../lib/useCapturas";

const SITIO = "https://pesca-del-dia-manta.vercel.app";

// Big-screen view meant to be projected during the demo: live feed + QR to join.
export default function TV() {
  const { capturas, nuevos, stats } = useCapturas();
  const disponibles = capturas.filter((c) => c.disponible).slice(0, 8);
  const ultima = capturas[0];

  return (
    <div className="tv">
      <section className="tv-main">
        <div className="tv-head">
          <h1>🎣 Pesca del Día · Manta</h1>
          <span className="live"><span className="dot" /> En vivo desde el puerto</span>
        </div>

        <div className="tv-stats">
          <div><b>{stats.total}</b><span>capturas disponibles</span></div>
          <div><b>{stats.vendedores}</b><span>pescadores vendiendo</span></div>
          <div><b>{stats.atun}</b><span>atún más barato / lb</span></div>
        </div>

        {disponibles.length === 0 ? (
          <div className="tv-vacio">Esperando la primera pesca del día… 🌊</div>
        ) : (
          <div className="tv-grid">
            {disponibles.map((c) => (
              <div key={c.id} className={`tv-card ${nuevos.has(c.id) ? "nuevo" : ""}`}>
                <div className="tv-foto" style={c.foto_url ? { backgroundImage: `url(${c.foto_url})` } : {}}>
                  {!c.foto_url && (EMOJI[c.especie] || "🐠")}
                </div>
                <div className="tv-body">
                  <h3>{c.especie}</h3>
                  <div className="tv-precio">${Number(c.precio).toFixed(2)} <small>/ {c.unidad}</small></div>
                  <div className="tv-meta">📍 {c.lugar} · 👤 {c.vendedor}</div>
                  <div className="tv-meta">🕒 {hace(c.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <aside className="tv-side">
        <h2>¿Eres pescador?</h2>
        <p>Escanea y publica tu pesca en 30 segundos</p>
        <img
          className="tv-qr"
          alt={`Código QR para abrir ${SITIO}`}
          src={`https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=10&data=${encodeURIComponent(SITIO)}`}
        />
        <div className="tv-url">{SITIO.replace("https://", "")}</div>
        {ultima && (
          <div className="tv-ultima" key={ultima.id}>
            <span>Última en llegar</span>
            <b>{EMOJI[ultima.especie] || "🐠"} {ultima.especie}</b>
            <small>{ultima.vendedor} · {ultima.lugar}</small>
          </div>
        )}
      </aside>
    </div>
  );
}
