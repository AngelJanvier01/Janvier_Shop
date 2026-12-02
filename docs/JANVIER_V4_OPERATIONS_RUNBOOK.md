# JANVIER V4 · Diagnóstico y activación

Para esta continuación, seguir primero los [planes separados de release A y B](JANVIER_V4_RELEASE_PLANS.md): ambos permanecen bloqueados. La unidad forense está deliberadamente bloqueada y no se debe instalar ni habilitar.

## Ubuntu · P0 OPERATIVO / NOT_VERIFIED

El 1 de diciembre de 2026 el kernel registró dos OOM del cgroup de `next-server`; el disparador del crecimiento sigue sin conocerse. El Compose de la rama declaraba antes 512 MiB para `web`, mientras el límite efectivo observado durante el incidente era 2 GiB. La diferencia no está explicada. Ahora el repositorio propone 4 GiB de RAM y 5 GiB combinados de RAM y swap: hasta 1 GiB adicional de swap, sujeto a la configuración efectiva del host. Es una mitigación, no una corrección de una posible fuga. No se ha aplicado. Véase [forense y límites](JANVIER_INCIDENT_FORENSICS.md) y [reporte de estabilidad](JANVIER_V4_STABILITY_REPORT.md).

El monitor recuperado incorpora una ruta forense opcional probada con datos sintéticos, pero todavía requiere validación Linux, revisión de privilegios y las piezas indicadas en el informe. No desplegar esta rama como solución completa de monitorización. Antes de cualquier despliegue futuro autorizado: conciliar el checkout modificado de Ubuntu, conservar la imagen y configuración efectivas, inventariar las migraciones y validar en staging. Estos comandos sólo consultan.

Desde el checkout desplegado, usar el archivo Compose y entorno con los que se inició el proyecto. Conservar la hora aproximada del incidente y recopilar una ventana de diez minutos a cada lado. Revisar y redactar logs en el host antes de compartirlos.

```bash
date --iso-8601=seconds
uptime -s
uptime
free -h
swapon --show
journalctl --list-boots
git rev-parse HEAD
docker compose --env-file .env.production -f compose.production.yaml ps -a
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.MemPerc}} {{.CPUPerc}} {{.PIDs}}'
```

Obtener los IDs de los servicios con `docker compose … ps -aq` y ejecutar sobre cada ID identificado. Sustituir las fechas por instantes completos con zona horaria. Para revisar picos, comparar la serie de métricas del proveedor o repetir `docker stats --no-stream` durante un incidente. `memory.peak` depende de cgroup v2 y mide el contenedor actual.

```bash
docker inspect --format '{{.Name}} {{.Image}} restarts={{.RestartCount}} oom={{.State.OOMKilled}} code={{.State.ExitCode}} started={{.State.StartedAt}} finished={{.State.FinishedAt}} limit={{.HostConfig.Memory}}' "$container_id"
docker events --since "$incident_start" --until "$incident_end" --filter type=container
docker logs --timestamps --since "$incident_start" --until "$incident_end" "$container_id"
journalctl -k --since "$incident_start" --until "$incident_end" -g 'oom|Out of memory|Killed process'
journalctl -u docker --since "$incident_start" --until "$incident_end"
docker exec "$web_id" node -p "require('next/package.json').version"
docker exec "$web_id" cat /sys/fs/cgroup/memory.peak
docker exec "$postgres_id" pg_isready
docker exec "$postgres_id" sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "BEGIN READ ONLY; SELECT now(), pg_postmaster_start_time(); COMMIT;"'
curl -sS -o /dev/null -w '%{http_code} %{time_total}\n' http://127.0.0.1:3001/api/health
curl -sS -o /dev/null -w '%{http_code} %{time_total}\n' https://jaanviieer.com/api/health
```

En una sesión del navegador, registrar versión, hora, Network y Console sin compartir cookies ni cabeceras de autorización. Si el loopback pasa y el público falla, correlacionar ese intervalo con logs del proxy y métricas Cloudflare. Si sólo falla un navegador, comprobar sesión, caché y respuesta del recurso específico. Si se repite `die` o `oom`, comparar límites, memoria del host, contenedores vecinos y logs Node/PostgreSQL antes de proponer ajuste. La aplicación informa un fallo de base en `/sitemap.xml` mediante 503. Vigilar este endpoint además de `/api/health`.

## Cloudflare · dominio canónico

1. Revisar DNS del apex y `www`, certificado de borde, certificado válido del origen, modo TLS y redirecciones vigentes. Confirmar que las dos entradas que atenderá Cloudflare tengan proxy y cobertura de certificado. Validar origen antes de considerar Full (strict).
2. En SSL/TLS → Edge Certificates, activar **Always Use HTTPS**. En Rules → Redirect Rules → Single Redirects, agregar regla para `http.host eq "www.jaanviieer.com"`. Usar destino dinámico `concat("https://jaanviieer.com", http.request.uri.path)`, código 301 y **Preserve query string** activado. Revisar el orden y retirar una regla conflictiva sólo si el propietario aprueba su sustitución. El destino es un host fijo.
3. Verificar con `curl -IL --max-redirs 4` contra `http://jaanviieer.com/suministro/catalogo?q=camaras`, `http://www.jaanviieer.com/suministro/catalogo?q=camaras`, `https://www.jaanviieer.com/suministro/catalogo?q=camaras` y la URL canónica. Todas deben terminar en el dominio HTTPS sin `www` y conservar la consulta. Verificar además los canonicals, robots y sitemap. No activar una regla de caché de HTML para admin, cuenta, carrito, checkout o propuestas.
4. Anotar el ID y la configuración anterior de cada regla. Para revertir, desactivar la regla nueva y restaurar sólo el ajuste anterior si fuera necesario. Revisar el caché de redirecciones desde una sesión nueva.

[Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) · [Redirección de WWW a apex](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/) · [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/)

## Turnstile · contacto y diagnóstico

`TURNSTILE_MODE=off` conserva el honeypot, límites, deduplicación y cuarentena. Para activar, crear un widget de tipo Managed en Cloudflare que permita el hostname público exacto. Guardar `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` y `TURNSTILE_HOSTNAME` en el entorno del servicio web y verificar que ese hostname sea el dominio canónico. Usar primero un ambiente de pruebas. Cuando la configuración esté completa, establecer `TURNSTILE_MODE=required`. El script comprueba formato y ausencia de claves de prueba antes de desplegar. Las credenciales y la asociación de dominio se verifican con una solicitud real autorizada en el ambiente aprobado.

Validar formulario de contacto y diagnóstico, widget responsivo, token vencido, origen incorrecto, error temporal y la alternativa de WhatsApp. Un error de verificación no crea solicitud ni envío. Comprobar que la CSP permite el widget. Siteverify exige hostname, acción específica y un token de un solo uso. Verificar que la carpeta spam es exclusiva de OWNER y ADMIN y que restaurar emite una sola alerta. Si una solicitud legítima queda impedida, documentar el motivo y volver al modo `off` mientras se corrige. La clasificación humana de una solicitud ya notificada no revoca un correo enviado.

[Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) · [Claves oficiales para pruebas](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) · [CSP](https://developers.cloudflare.com/turnstile/get-started/content-security-policy/)

## Respaldos y rollback

El respaldo nuevo usa `JANVIER_BACKUP_ROOT` o el directorio hermano `janvier-backups`. Preparar permisos restrictivos, espacio, cifrado y restauración de muestra. Inventariar los respaldos históricos en su ubicación actual y actualizar tareas externas, sin borrar ni mover copias existentes antes de hacer un inventario y verificar su restauración. El script rechaza ubicaciones dentro del checkout y ancestros del checkout.

Antes de publicar, conservar imagen y SHA anteriores, revisar las dos migraciones aditivas y probar restaurar PostgreSQL en un entorno desechable. Para revertir la aplicación, volver a una imagen compatible con la columna aditiva. Después de usar SPAM o la fuente DIAGNOSTIC_FORM, la versión anterior podría no entender los valores nuevos. Probar rollback con filas que los usen o preparar una imagen intermedia capaz de leerlos. Conservar datos y documentos. No improvisar un downgrade del enum ni una restauración destructiva. Confirmar previamente el impacto sobre transacciones comerciales y copias.
