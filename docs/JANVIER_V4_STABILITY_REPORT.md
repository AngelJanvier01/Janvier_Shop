# JANVIER V4 · Estabilidad y forense

**Veredicto: PARTIALLY_IMPLEMENTED. No está preparado para desplegar como solución forense integral.**

## Referencia Git

- Rama: `feature/janvier-v4-integral`.
- SHA inicial: `a3584a3e45ae3e9477c9fc13d2383d1e872649d2`; base `NewV_4.0`: `3f4fa2b540f52190a640c0133dacc79b15b7ef38`.
- SHA del código y pruebas: `c1de35066e2d0c1e25fb9f2c507400065510e8a0`. Este informe se registra en un commit posterior; obtener su SHA con `git rev-parse HEAD`. Un commit no puede contener su propio SHA definitivo.
- Commits de código: `40db533` límite web; `136def6` recuperación del monitor real; `f6161ec` contratos; `c1de350` horas explícitas y conservación del checksum. El historial registra el commit documental posterior.
- Estado antes del commit documental: sólo los tres documentos de esta entrega estaban sin confirmar; la rama estaba cuatro commits por delante de `origin`. No se hizo push.
- En Ubuntu se inspeccionó por SSH el checkout `NewV_3.0` en `3f4fa2b`, que tiene cambios locales y archivos no seguidos de monitor, SICODD y otros. No se alteraron ni mezclaron los cambios de SICODD. El remoto de la rama de trabajo seguía en el SHA inicial al consultarlo.

## Implementado

- **IMPLEMENTED:** Compose limita exclusivamente web a 4 GiB de RAM y 5 GiB de RAM más swap. Antes el repositorio declaraba 512 MiB; durante el incidente se observaron 2 GiB efectivos en Ubuntu. La diferencia no está explicada. Esto mitiga, no identifica ni corrige la causa del crecimiento. Se conservan usuario, read-only, tmpfs, volúmenes, puertos, dependencias, reinicio y CPU.
- **IMPLEMENTED, NOT_VERIFIED EN UBUNTU V4:** se copió el monitor real, su entrada, definición del servicio existente, pruebas y migración del enum. Se respetan claves históricas de outbox; la compatibilidad completa de incidentes históricos todavía no se ha probado. Sin URL válida se omite la comprobación correspondiente en vez de marcar recuperación; excepciones de conexión no se trasladan al correo. El servicio web no tiene Docker socket.
- **IMPLEMENTED, TESTED_LOCALLY, NO INTEGRADO:** clasificadores puros de evidencia de OOM e hipótesis de túnel, y presión de memoria con muestras consecutivas e histéresis. Ningún colector alimenta estas funciones; no hay alerta automática de OOM ni presión. La clasificación confía en una fuente autenticada que todavía no existe.
- **IMPLEMENTED:** documentación y planificación de privacidad, correlación, despliegue futuro y rollback en [forense](JANVIER_INCIDENT_FORENSICS.md), [monitor](OPERATIONS_MONITOR.md) y [runbook](JANVIER_V4_OPERATIONS_RUNBOOK.md).

## Pendiente y riesgos

- **BLOCKED PARA REVISIÓN INTEGRAL / NOT IMPLEMENTED:** no hay colector host, suscripción continua Docker, archivos forenses, cifrado, retención, intervalos sin cobertura, muestreo de memoria o informes automáticos. Tampoco hay diagnóstico posrecuperación, resumen diario, panel ADMIN/OWNER, historial o notas de revisión.
- **NOT IMPLEMENTED:** identidad transaccional independiente del outbox, deduplicación ante concurrencia, spool independiente de PostgreSQL, recuperación sin correo, cooldown, escalamiento y entrega final idempotente. El monitor existente depende de DB y EmailOutbox; un fallo DB detiene el ciclo y una cola no equivale a entrega. La limpieza del outbox puede afectar su estado. No está demostrada la continuidad en una recreación.
- **REQUIRES_HOST_SETUP:** cualquier recolector requiere diseño y aprobación de permisos mínimos, almacenamiento privado acotado, cifrado, retención y origen autenticado. No se instaló systemd ni se modificó journald. Se observó directorio persistente de journal y arranques anteriores; no se garantiza retención futura.
- **REQUIRES_DEPLOYMENT / NOT_VERIFIED:** límites efectivos de Docker/cgroup, versión 16.4.5 en Ubuntu, soporte de swap, consumo real del monitor, pruebas de carga, fugas, correo y estabilidad de producción. El OOM no está resuelto ni se conoce el disparador.
- **Base de datos:** se incorporó la migración aditiva existente del enum `ADMIN_OPERATIONS_ALERT`, sin cambios adicionales de esquema. Su archivo en el checkout Ubuntu y la copia inicial local coincidieron en SHA-256 `faaa21d646d5b3c5b73aff7c3ac8f034cbd091ba5283684e2c5fdff75809fd5a`; se fijó LF en Git para preservar bytes entre sistemas. Confirmar historial y checksum reales antes de cualquier migración; si existe el valor sin el registro de migración, detenerse y reconciliar. No se ejecutó ninguna migración productiva ni local para este cambio.
- **Notificaciones:** sólo se portaron alerta/recuperación existentes y el detalle de causa desconocida. No se implementaron correo enriquecido OOM ni informe final. No se enviaron correos.
- **Panel administrativo:** no implementado. No se añadió ruta de descarga ni exposición pública de logs.

## Validación

- **TESTED_LOCALLY:** `docker compose -f compose.production.yaml config --no-interpolate --quiet`, Compose local 5.3.0; Ubuntu reportó Compose 5.6.0. La validación sintáctica no demuestra aplicación de límites en el host.
- **TESTED_LOCALLY:** instalación aislada con `npm ci`, Node 22.20.0, Next.js 16.4.5 y Vitest 4.1.12: `npm run typecheck`, `npm run lint` y `npm test` pasaron (242 pruebas, 5 omitidas; 63 archivos, 2 omitidos). La última modificación del contrato, requisito de zona horaria, se copió y probó en esa instalación.
- **TESTED_LOCALLY:** `npm run build` pasó en la copia aislada con Next.js 16.4.5 y una URL sintética de PostgreSQL. Compiló antes del ajuste posterior que sólo afecta el clasificador puro aún no importado en la aplicación.
- **FALLOS DE VALIDACIÓN RESUELTOS O DE ENTORNO:** el checkout original contenía Next 16.3.5 a pesar del lockfile 16.4.5; su build falló en `next/font`. Una primera ejecución aislada lanzó dos generaciones Prisma simultáneas y falló; la repetición secuencial pasó. Otro build aislado sin `DATABASE_URL` falló; con URL sintética pasó. Estos resultados no demuestran ejecución en Linux.
- **NOT_VERIFIED:** E2E, integración PostgreSQL, prueba de permisos, instalación o ejecución de colector, logs sintéticos y ciclos de correo contra un transporte de prueba para la función forense pendiente. No se ejecutaron pruebas contra producción ni OOM real.

## Despliegue y rollback futuros

No desplegar ahora. Completar las piezas pendientes y pruebas aisladas, después conciliar los cambios locales reales de Ubuntu, auditar el historial de migraciones y ensayar restauración. Para un despliegue futuro expresamente autorizado, conservar imagen y Compose efectivos anteriores, validar un único monitor, límites reales, salud y cobertura; no tocar servicios ajenos. Para rollback, restaurar la imagen y configuración anteriores sin borrar volúmenes ni outbox, y comprobar compatibilidad del enum y datos antes de volver; no revertir enums destructivamente. Los pasos y restricciones están detallados en el [runbook](JANVIER_V4_OPERATIONS_RUNBOOK.md) y [documento forense](JANVIER_INCIDENT_FORENSICS.md).

No se cambiaron producción, Docker, DNS, Cloudflare, secretos ni servicios; no se reinició nada y no se hizo push.
