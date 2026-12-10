"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

const VACIO = { email: "", password: "", nombre: "", whatsapp: "", rol: "pescador" };

// Header account button plus the login / sign-up modal.
export default function Cuenta({ user, perfil, abierto, setAbierto }) {
  const ref = useRef(null);
  const [modo, setModo] = useState("entrar");
  const [f, setF] = useState(VACIO);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
    if (abierto) setAviso("");
  }, [abierto]);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setAviso("");
    const { email, password, nombre, whatsapp, rol } = f;
    const { data, error } =
      modo === "entrar"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { data: { nombre, whatsapp, rol } } });
    setEnviando(false);
    if (error) return setAviso(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : error.message);
    if (!data.session) return setAviso("Te enviamos un correo para confirmar tu cuenta. Confírmala y luego entra.");
    setF(VACIO);
    setAbierto(false);
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const registro = modo === "registro";

  return (
    <>
      <div className="cuenta">
        {user ? (
          <>
            <span>👤 {perfil?.nombre || user.email}{perfil?.rol ? ` · ${perfil.rol}` : ""}</span>
            <button onClick={() => supabase.auth.signOut()}>Salir</button>
          </>
        ) : (
          <button onClick={() => setAbierto(true)}>Entrar</button>
        )}
      </div>

      <dialog
        ref={ref}
        className="auth"
        aria-labelledby="auth-titulo"
        onClose={() => setAbierto(false)}
        onClick={(e) => e.target === ref.current && setAbierto(false)}
      >
        <form className="pub" onSubmit={enviar}>
          <h2 id="auth-titulo" className="full">{registro ? "Crear cuenta" : "Entrar"}</h2>
          {registro && (
            <>
              <label>Tu nombre
                <input required value={f.nombre} onChange={set("nombre")} placeholder="Don Pepe" autoComplete="name" />
              </label>
              <label>Soy
                <select value={f.rol} onChange={set("rol")}>
                  <option value="pescador">Pescador (vendo)</option>
                  <option value="comprador">Comprador</option>
                </select>
              </label>
              <label className="full">WhatsApp (con 593)
                <input value={f.whatsapp} onChange={set("whatsapp")} placeholder="593991234567" inputMode="tel" autoComplete="tel" />
              </label>
            </>
          )}
          <label className="full">Correo
            <input required type="email" value={f.email} onChange={set("email")} autoComplete="email" />
          </label>
          <label className="full">Contraseña
            <input required type="password" minLength={6} value={f.password} onChange={set("password")} autoComplete={registro ? "new-password" : "current-password"} />
          </label>
          {aviso && <p className="full aviso" role="alert">{aviso}</p>}
          <button className="btn full" disabled={enviando}>{enviando ? "Un momento…" : registro ? "Registrarme" : "Entrar"}</button>
          <button type="button" className="link full" onClick={() => { setModo(registro ? "entrar" : "registro"); setAviso(""); }}>
            {registro ? "¿Ya tienes cuenta? Entra" : "¿No tienes cuenta? Regístrate"}
          </button>
        </form>
      </dialog>
    </>
  );
}
