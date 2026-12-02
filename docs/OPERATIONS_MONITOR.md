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
