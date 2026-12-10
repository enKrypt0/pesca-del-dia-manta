"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Current Supabase Auth user plus their row in `profiles` (nombre, whatsapp, rol).
export function useSesion() {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = user?.id;
  useEffect(() => {
    setPerfil(null);
    if (!uid) return;
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle().then(({ data }) => setPerfil(data));
  }, [uid]);

  return { user, perfil, rol: perfil?.rol ?? null };
}
