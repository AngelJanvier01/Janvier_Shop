"use client";

import { useState } from "react";
import {
  calculateRaidCapacity,
  raidLevels,
  toTebibytes,
  type RaidLevel
} from "@/lib/laboratory/raid";
import styles from "../../laboratory.module.css";

const format = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });

export function RaidCalculator() {
  const [level, setLevel] = useState<RaidLevel>("5");
  const [disks, setDisks] = useState("4");
  const [capacity, setCapacity] = useState("4");
  const result = calculateRaidCapacity(level, Number(disks), Number(capacity));
  const rules = raidLevels[level];

  return (
    <section className={styles.instrument} aria-label="Cálculo de capacidad">
      <div className={styles.inputs}>
        <label>
          Nivel de RAID
          <select
            value={level}
            onChange={(event) => setLevel(event.target.value as RaidLevel)}
          >
            {Object.keys(raidLevels).map((value) => (
              <option key={value} value={value}>
                RAID {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          Número de discos
          <input
            type="number"
            value={disks}
            min={rules.minimum}
            max={64}
            step={level === "10" ? 2 : 1}
            onChange={(event) => setDisks(event.target.value)}
          />
        </label>
        <label>
          Capacidad por disco (TB)
          <input
            type="number"
            value={capacity}
            min={0.001}
            max={512}
            step="any"
            onChange={(event) => setCapacity(event.target.value)}
          />
        </label>
      </div>
      <p>
        Se requieren al menos {rules.minimum} discos
        {level === "10" ? " y un número par" : ""}. {rules.failure}
      </p>
      <div aria-live="polite">
        {result ? (
          <dl className={styles.results}>
            {[
              ["Capacidad bruta", result.rawTb],
              ["Capacidad útil teórica", result.usableTb],
              ["Capacidad para redundancia", result.redundancyTb]
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {format.format(Number(value))} TB{" "}
                  <small>{format.format(toTebibytes(Number(value)))} TiB</small>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>
            Revisa el número de discos y escribe una capacidad mayor que cero y de hasta
            512 TB por disco.
          </p>
        )}
      </div>
      <p>
        La estimación supone discos iguales y excluye metadatos, formato y discos de
        reserva. Mantén una copia de seguridad independiente para recuperar archivos
        borrados, dañados o perdidos.
      </p>
    </section>
  );
}
