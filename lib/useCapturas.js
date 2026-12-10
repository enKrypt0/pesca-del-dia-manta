"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";

export const EMOJI = { "Camarón": "🦐", "Langosta": "🦞", "Pulpo": "🐙", "Concha": "🐚", "Atún aleta amarilla": "🐟", "Albacora": "🐟", "Picudo": "🗡️" };

export function hace(fecha) {
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
}

// Loads catches and keeps them in sync through Supabase Realtime.
export function useCapturas() {
  const [capturas, setCapturas] = useState([]);
  const [nuevos, setNuevos] = useState(new Set());
  const [, tick] = useState(0);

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

  const stats = useMemo(() => {
    const disp = capturas.filter((c) => c.disponible);
    const atun = disp.filter((c) => c.especie.startsWith("Atún")).map((c) => Number(c.precio));
    return {
      total: disp.length,
      vendedores: new Set(disp.map((c) => c.vendedor)).size,
      atun: atun.length ? `$${Math.min(...atun).toFixed(2)}` : "—",
    };
  }, [capturas]);

  return { capturas, nuevos, stats };
}
