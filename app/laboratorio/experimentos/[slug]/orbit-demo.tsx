"use client";

import { useEffect, useState } from "react";
import { orbitFrame } from "@/lib/laboratory/experiments";
import styles from "../../laboratory.module.css";

export function OrbitDemo({ preview }: { preview: string }) {
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stopIfReduced = () => {
      if (reduced.matches) setPlaying(false);
    };
    stopIfReduced();
    reduced.addEventListener("change", stopIfReduced);
    const timer = window.setInterval(() => {
      if (!document.hidden && !reduced.matches) setPhase((value) => (value + 1) % 288);
    }, 160);
    return () => {
      window.clearInterval(timer);
      reduced.removeEventListener("change", stopIfReduced);
    };
  }, [playing]);

  return (
    <div className={styles.instrument}>
      <pre className={styles.terminal} aria-hidden="true">
        {phase ? orbitFrame(phase) : preview}
      </pre>
      <div>
        <button type="button" onClick={() => setPlaying((value) => !value)}>
          {playing ? "Pausar animación" : "Reproducir animación"}
        </button>
      </div>
      <small>Con la opción de movimiento reducido, la pieza permanece estática.</small>
    </div>
  );
}
