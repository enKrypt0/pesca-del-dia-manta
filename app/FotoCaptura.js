"use client";

import { useState } from "react";
import { EMOJI, fotosDe } from "../lib/useCapturas";

// Tries each photo in turn (hotlinked ones can fail) and ends on the emoji tile.
export default function FotoCaptura({ c, className }) {
  const fuentes = fotosDe(c);
  const [i, setI] = useState(0);
  return (
    <div className={className}>
      {i < fuentes.length ? (
        <img src={fuentes[i]} alt={c.especie} loading="lazy" decoding="async" onError={() => setI(i + 1)} />
      ) : (
        <span role="img" aria-label={c.especie}>{EMOJI[c.especie] || "🐠"}</span>
      )}
    </div>
  );
}
