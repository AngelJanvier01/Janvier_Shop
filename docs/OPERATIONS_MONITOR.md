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

Limitaciones existentes: la identidad y el estado dependen de correos en `EmailOutbox`; una limpieza o configuración sin destinatarios puede impedir reconstruir el estado. El acceso a DB falla el ciclo completo, sin spool independiente. La consulta seguida de inserción no protege contra dos monitores concurrentes. El correo en cola no demuestra entrega. No existe historial forense, captura de métricas del host, suscripción Docker, almacenamiento independiente ni diagnóstico automático. La lógica nueva en `incident-evidence.ts` y `memory-pressure.ts` son **contratos puros no conectados al worker**; no generan alertas por OOM ni presión de memoria. No se han medido aquí el consumo del proceso ni los tiempos de recuperación.

Mantener un solo proceso `operations-monitor` al preparar el despliegue. Un monitor externo independiente sigue siendo necesario. Pendientes y diseño en [JANVIER_INCIDENT_FORENSICS.md](JANVIER_INCIDENT_FORENSICS.md).
