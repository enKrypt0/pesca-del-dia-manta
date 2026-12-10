"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

// Approximate coordinates of Manta's landing sites and markets.
const PUERTOS = {
  "Santa Marianita": [-0.996, -80.831],
  "San Mateo": [-0.959, -80.786],
  "Mercado Central": [-0.948, -80.729],
  "Playita Mía": [-0.943, -80.7155],
  "Los Esteros": [-0.9525, -80.7],
  "Jaramijó": [-0.928, -80.639],
};

export default function MapaPuertos({ capturas, lugar, onLugar }) {
  const caja = useRef(null);
  const mapa = useRef(null);
  const capa = useRef(null);
  const onLugarRef = useRef(onLugar);
  onLugarRef.current = onLugar;

  const conteo = {};
  for (const c of capturas) if (c.disponible) conteo[c.lugar] = (conteo[c.lugar] || 0) + 1;
  const clave = JSON.stringify(conteo) + lugar;

  // Leaflet touches window, so it is loaded only in the browser.
  useEffect(() => {
    let vivo = true;
    import("leaflet").then((L) => {
      if (!vivo || mapa.current) return;
      mapa.current = L.map(caja.current, { scrollWheelZoom: false, attributionControl: true }).setView([-0.955, -80.735], 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(mapa.current);
      capa.current = L.layerGroup().addTo(mapa.current);
      pintar(L);
    });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    if (capa.current) import("leaflet").then(pintar);
  }, [clave]);

  function pintar(L) {
    capa.current.clearLayers();
    for (const [nombre, pos] of Object.entries(PUERTOS)) {
      const n = conteo[nombre] || 0;
      const on = lugar === nombre;
      L.circleMarker(pos, {
        radius: n ? 12 + Math.min(n, 6) * 3 : 7,
        color: "#fff",
        weight: on ? 4 : 2,
        fillColor: on ? "#0b3b5c" : n ? "#e8553a" : "#8a9aa5",
        fillOpacity: 0.95,
      })
        .bindTooltip(`<b>${nombre}</b><br>${n} ${n === 1 ? "captura" : "capturas"}`, { direction: "top", permanent: n > 0, className: "pin-tip" })
        .on("click", () => onLugarRef.current(on ? null : nombre))
        .addTo(capa.current);
    }
  }

  return (
    <figure className="mapa">
      <figcaption>
        <b>Puertos de hoy</b>
        <span>{lugar ? `Mostrando ${lugar}` : "Toca un puerto para filtrar"}</span>
        {lugar && <button className="chip" onClick={() => onLugar(null)}>Ver todos</button>}
      </figcaption>
      <div ref={caja} className="mapa-osm" role="region" aria-label="Mapa de puertos de Manta" />
    </figure>
  );
}
