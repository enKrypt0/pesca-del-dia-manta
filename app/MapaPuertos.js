"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

// Approximate coordinates of Manta's landing sites and markets. Mercado Central,
// Playita Mía and Los Esteros sit within ~2 km, so their labels point away from each other.
const PUERTOS = {
  "Santa Marianita": { pos: [-0.996, -80.831], dir: "top" },
  "San Mateo": { pos: [-0.959, -80.786], dir: "top" },
  "Mercado Central": { pos: [-0.948, -80.729], dir: "bottom" },
  "Playita Mía": { pos: [-0.9503, -80.7125], dir: "top" },
  "Los Esteros": { pos: [-0.9525, -80.7], dir: "bottom" },
  "Jaramijó": { pos: [-0.928, -80.639], dir: "top" },
};
const HACIA = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };

export default function MapaPuertos({ capturas, lugar, onLugar }) {
  const caja = useRef(null);
  const mapa = useRef(null);
  const capa = useRef(null);
  const encuadrado = useRef(false);
  const foco = useRef(null);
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

  function elegir(nombre) {
    onLugarRef.current(lugar === nombre ? null : nombre);
  }

  function pintar(L) {
    capa.current.clearLayers();
    for (const [nombre, { pos, dir }] of Object.entries(PUERTOS)) {
      const n = conteo[nombre] || 0;
      const on = lugar === nombre;
      const radio = n ? 12 + Math.min(n, 6) * 3 : 7;
      const [dx, dy] = HACIA[dir];
      const m = L.circleMarker(pos, {
        radius: radio,
        color: "#fff",
        weight: on ? 4 : 2,
        fillColor: on ? "#0b3b5c" : n ? "#e8553a" : "#8a9aa5",
        fillOpacity: 0.95,
      })
        .bindTooltip(`<b>${nombre}</b><br>${n} ${n === 1 ? "captura" : "capturas"}`, {
          direction: dir,
          offset: [dx * (radio + 2), dy * (radio + 2)],
          permanent: n > 0,
          className: "pin-tip",
        })
        .on("click", () => elegir(nombre))
        .addTo(capa.current);

      // Circle markers are plain SVG paths; make them reachable by keyboard.
      const el = m.getElement();
      el.setAttribute("tabindex", "0");
      el.setAttribute("role", "button");
      el.setAttribute("aria-pressed", String(on));
      el.setAttribute("aria-label", `${nombre}: ${n} ${n === 1 ? "captura" : "capturas"}`);
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        foco.current = nombre;
        elegir(nombre);
      });
      if (foco.current === nombre) {
        el.focus({ preventScroll: true });
        foco.current = null;
      }
    }

    // Frame the ports that have catches once, when the first data arrives.
    const conDatos = Object.keys(PUERTOS).filter((p) => conteo[p]);
    if (!encuadrado.current && conDatos.length) {
      const puntos = (conDatos.length > 1 ? conDatos : Object.keys(PUERTOS)).map((p) => PUERTOS[p].pos);
      // Padding leaves room for the permanent labels around the outer pins.
      mapa.current.fitBounds(puntos, { padding: [60, 70], maxZoom: 14 });
      encuadrado.current = true;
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
