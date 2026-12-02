"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  allowsSeasonalDecoration,
  isSeasonActive,
  type SeasonalConfig
} from "@/lib/seasonal/config";
import styles from "./seasonal-experience.module.css";

const characters = ["+", "*", "·", "❄"];
const tree = [
  "          +          ",
  "         /_\\         ",
  "        / * \\        ",
  "       /_·_+_\\       ",
  "      / *   · \\      ",
  "     /_·__+__*_\\     ",
  "    /  +   *   ·\\    ",
  "   /_*___·___+___\\   ",
  "          ║          ",
  "     [=] _║_ [#]     "
];

export function SeasonalExperience({ config }: { config: SeasonalConfig }) {
  const path = usePathname();
  const [active, setActive] = useState(false);
  const [hidden, setHidden] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const optOut = useRef<HTMLInputElement>(null);
  const welcomeKey = "janvier-winter-welcome";

  useEffect(() => {
    const preview =
      process.env.NODE_ENV === "development" &&
      config.previewInDevelopment &&
      new URLSearchParams(window.location.search).get("temporada") === "preview";
    function update() {
      setActive(isSeasonActive(config, new Date(), preview));
    }
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [config, path]);

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!active || path !== "/" || !config.welcome || !element || element.open) return;
    try {
      if (localStorage.getItem(welcomeKey) || sessionStorage.getItem(welcomeKey)) return;
    } catch {
      // The visual remains dismissible when storage is blocked.
    }
    element.showModal();
  }, [active, config.welcome, path]);

  function saveDismissal() {
    try {
      sessionStorage.setItem(welcomeKey, "dismissed");
      if (optOut.current?.checked) localStorage.setItem(welcomeKey, "dismissed");
    } catch {
      // Closing remains available without browser storage.
    }
  }

  if (!active || !allowsSeasonalDecoration(path)) return null;
  return (
    <>
      {config.snow ? (
        <div className={styles.snow} aria-hidden="true" data-paused={hidden}>
          {Array.from({ length: config.intensity === "medium" ? 21 : 12 }, (_, index) => (
            <span
              key={index}
              style={
                {
                  "--x": ((index * 17 + 3) % 97) + "%",
                  "--delay": -((index * 7) % 23) + "s",
                  "--duration": 14 + ((index * 5) % 17) + "s",
                  "--opacity": 0.09 + (index % 4) * 0.035
                } as CSSProperties
              }
            >
              {characters[index % characters.length]}
            </span>
          ))}
        </div>
      ) : null}
      {path === "/" && config.welcome ? (
        <dialog
          className={styles.dialog}
          ref={dialog}
          onClose={saveDismissal}
          aria-labelledby="winter-greeting"
          data-paused={hidden}
        >
          <p>JANVIER / DICIEMBRE</p>
          <pre className={styles.tree} aria-hidden="true">
            {tree.map((row, index) => (
              <span key={row} style={{ "--delay": index * 95 + "ms" } as CSSProperties}>
                {row}
              </span>
            ))}
          </pre>
          <h2 id="winter-greeting">Felices fiestas.</h2>
          <p>Gracias por acompañarnos este año.</p>
          <form method="dialog">
            <label>
              <input type="checkbox" ref={optOut} /> No volver a mostrar esta bienvenida
            </label>
            <button type="submit">Entrar a JANVIER</button>
          </form>
        </dialog>
      ) : null}
    </>
  );
}
