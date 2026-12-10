"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";

export const EMOJI = { "Camarón": "🦐", "Langosta": "🦞", "Pulpo": "🐙", "Concha": "🐚", "Atún aleta amarilla": "🐟", "Albacora": "🐟", "Picudo": "🗡️" };

// Real species photos from Wikimedia Commons, used when the seller uploads none.
const WM = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
const FOTO = {
  "Atún aleta amarilla": "3/39/Thunnus_albacares_-_Almcglashan_-_207078977.jpeg",
  "Dorado": "0/07/Common_Dolphinfish_Monterey_Bay.jpg",
  "Pargo": "5/54/Lutjanus_peru_Panama.jpg",
  "Corvina": "d/d9/Cynoscion_arenarius.jpg",
  "Picudo": "d/dc/Istiophorus_platypterus_101956558.jpg",
  "Albacora": "1/1e/Thon_germon_%28Thunnus_alalunga%29_%28Ifremer_00764-87615%29.jpg",
  "Camarón": "1/1a/Litopenaeus_vannamei_specimen.jpg",
  "Concha": "f/f6/Naturalis_Biodiversity_Center_-_ZMA.MOLL.411462_-_Anadara_tuberculosa_%28Sowerby%2C_1833%29_-_Arcidae_-_Mollusc_shell.jpeg",
  "Langosta": "f/f5/Langosta_verde_-_Panulirus_gracilis.jpg",
  "Pulpo": "5/57/Octopus2.jpg",
};

// Photo candidates in order of preference: the seller's own, then the species reference.
export function fotosDe(c) {
  const f = FOTO[c.especie];
  return [c.foto_url, f && `${WM}${f}/500px-${f.split("/").pop()}`].filter(Boolean);
}

export function hace(fecha) {
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
}

// Loads catches and keeps them in sync through Supabase Realtime.
export function useCapturas() {
  const [capturas, setCapturas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  // null while connecting, true when subscribed, false after the channel dropped.
  const [enVivo, setEnVivo] = useState(null);
  const [nuevos, setNuevos] = useState(new Set());
  const [anuncio, setAnuncio] = useState("");
  const [, tick] = useState(0);
  const cayo = useRef(false);
  const activo = useRef(false);

  // Merges by id, so rows that arrived via Realtime while the fetch ran are kept, not overwritten.
  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from("capturas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (!activo.current) return;
    if (error) setError(error.message);
    else {
      setError(null);
      setCapturas((c) => {
        const ids = new Set(data.map((x) => x.id));
        return [...c.filter((x) => !ids.has(x.id)), ...data];
      });
    }
    setCargando(false);
  }, []);

  const recargar = useCallback(() => {
    setCargando(true);
    cargar();
  }, [cargar]);

  const agregar = useCallback((fila) => {
    setCapturas((c) => [fila, ...c.filter((x) => x.id !== fila.id)]);
    setNuevos((s) => new Set(s).add(fila.id));
  }, []);

  const actualizar = useCallback((id, cambios) => {
    setCapturas((c) => c.map((x) => (x.id === id ? { ...x, ...cambios } : x)));
  }, []);

  // Runs once per mount: one Realtime channel, subscribed before the first fetch.
  useEffect(() => {
    activo.current = true;
    const canal = supabase
      .channel("capturas-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "capturas" }, (p) => {
        if (p.eventType === "INSERT") {
          setCapturas((c) => [p.new, ...c.filter((x) => x.id !== p.new.id)]);
          setNuevos((s) => new Set(s).add(p.new.id));
          setAnuncio(`Nueva captura: ${p.new.especie} a $${Number(p.new.precio).toFixed(2)} por ${p.new.unidad} en ${p.new.lugar}.`);
        } else if (p.eventType === "UPDATE") {
          setCapturas((c) => c.map((x) => (x.id === p.new.id ? p.new : x)));
        } else if (p.eventType === "DELETE") {
          setCapturas((c) => c.filter((x) => x.id !== p.old.id));
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          // Changes made while disconnected never arrive, so refetch after a drop.
          if (cayo.current) cargar();
          cayo.current = false;
          setEnVivo(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          cayo.current = true;
          setEnVivo(false);
        }
      });
    cargar();

    const offline = () => {
      cayo.current = true;
      setEnVivo(false);
    };
    window.addEventListener("offline", offline);
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => {
      activo.current = false;
      supabase.removeChannel(canal);
      window.removeEventListener("offline", offline);
      clearInterval(t);
    };
  }, [cargar]);

  const stats = useMemo(() => {
    const disp = capturas.filter((c) => c.disponible);
    const atun = disp.filter((c) => c.especie.startsWith("Atún")).map((c) => Number(c.precio));
    return {
      total: disp.length,
      vendedores: new Set(disp.map((c) => c.vendedor)).size,
      atun: atun.length ? `$${Math.min(...atun).toFixed(2)}` : "—",
    };
  }, [capturas]);

  return { capturas, cargando, error, recargar, enVivo, nuevos, anuncio, stats, agregar, actualizar };
}
