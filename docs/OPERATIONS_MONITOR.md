# Monitor operativo

`operations-monitor` comprueba cada minuto:

- `/api/health` dentro de Compose y mediante la URL pública;
- sincronizaciones SICODD en ejecución por más de 30 minutos;
- ausencia de una sincronización programada completa durante más de 30 horas;
- imágenes pendientes por más de dos horas, bloqueadas o agotadas;
- correos pendientes por más de 15 minutos o sin reintentos disponibles.

Cada categoría genera un solo correo mientras permanezca activa. Cuando vuelve a estar
sana, el monitor envía un correo de recuperación. Los avisos se guardan en `EmailOutbox`
y los entrega `email-worker`, usando los destinatarios de `ALERT_RECIPIENTS`.

El monitor interno no puede avisar durante una caída total del host, PostgreSQL o el
proveedor de correo. Para cubrir esos casos debe complementarse con un monitor externo.

## Estado en V4

Estas fuentes se copiaron del checkout local de Ubuntu, que estaba sin integrar en Git. Se mantienen las claves y el formato de `EmailOutbox`; no se ha probado la compatibilidad de todos los incidentes históricos en la base real. La migración `20261106190000_operations_monitor_alert` se copió idéntica; cotejar historial y checksum antes de migrar. Un endpoint sin URL configurada ya no se interpreta como recuperación y se omite el texto arbitrario de excepciones de conexión.

La ruta forense opcional conecta eventos autenticados, estado persistente, presión de memoria y entregas con este mismo worker; queda desactivada sin el override. Para web evita crear simultáneamente avisos legados y forenses, pero la transición de incidentes legados activos todavía necesita reconciliación. Las demás categorías conservan la lógica anterior y sus limitaciones de estado basado en outbox. La caída de PostgreSQL interrumpe el ciclo; el spool host independiente conserva evidencia hasta su límite. Correo en cola no equivale a entrega. No se han medido el consumo del proceso ni los tiempos de recuperación en Ubuntu V4.

Mantener un solo proceso `operations-monitor` al preparar el despliegue. Un monitor externo independiente sigue siendo necesario. Pendientes y diseño en [JANVIER_INCIDENT_FORENSICS.md](JANVIER_INCIDENT_FORENSICS.md).
