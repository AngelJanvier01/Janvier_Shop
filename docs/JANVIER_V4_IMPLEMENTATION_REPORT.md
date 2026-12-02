# JANVIER V4 · Informe de implementación

**Veredicto** · `READY_FOR_REVIEW`. Código y migraciones revisables en una rama aislada. La autorización de despliegue y las comprobaciones operativas siguen pendientes.

## Referencia y alcance

- Fecha de trabajo · 1 de diciembre de 2026, hora de Ciudad de México.
- Rama · `feature/janvier-v4-integral`.
- Base · `NewV_4.0` en `3f4fa2b540f52190a640c0133dacc79b15b7ef38`.
- SHA final de código, pruebas y runbooks · `e64c0b785245304bfab09d1774e328496afcc411`. Este informe se registra en el commit siguiente.
- Se preservó `docs/JANVIER_MASTER_TECHNICAL_AUDIT.md` como archivo local preexistente. Las pruebas usaron una base desechable, identidades ficticias y proveedores simulados.
- Incidencia Git. Durante el sprint, el reflog local registró actualizaciones por push a `origin/feature/janvier-v4-integral` hasta `1846ca12ce2f28c3c340adf9f975066a47823921`. Fue un efecto fuera de las instrucciones. Se instaló un guard reversible en `.git/hooks/pre-push` que rechaza esa rama y permite otras. Se probó el guard con entradas sintéticas. Los commits posteriores se verificaron como locales. La causa de la automatización sigue sin identificar y la rama remota requiere decisión del propietario.

## Resultados por hallazgo

| Hallazgo                       | Resultado                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JAN-AUD-001, 012               | Parches directos y transitivos aplicados. Las dos vistas de npm audit reportan 0 vulnerabilidades en el lockfile, con las limitaciones del registro. Imagen y versión desplegadas pendientes de inspección.                                                                                                                                                             |
| JAN-AUD-002                    | Contacto y diagnóstico comparten límites, deduplicación transaccional por contenido e identidad y cola de alertas atómica. Honeypot a SPAM, revisión ADMIN/OWNER y auditoría de clasificación y restauración. Turnstile verifica acción y hostname, limita espera a 4 s y ofrece contacto alterno. Requiere activar credenciales reales en ambiente aprobado.           |
| JAN-AUD-004                    | `reviewNotes` interno y `customerMessage` explícitamente visible. Los históricos permanecen en el campo interno. Prueba de HTML y RSC con marcas sintéticas. Los PDF y las notificaciones siguen sin leer esas notas.                                                                                                                                                   |
| JAN-AUD-005                    | Consulta de identidad pública neutral, con límite de solicitudes. Correo y documentación ya no devuelven una señal de cuenta existente. Inicio de sesión voluntario y registro con respuesta de aceptación uniforme.                                                                                                                                                    |
| JAN-AUD-006                    | Límites antes de persistir. CSF hasta 8 MiB y comprobante SPEI hasta 10 MiB, con margen multipart separado. Se comprueban extensión, MIME, firma y perfil. Lectura con tamaño máximo y escritura por bloques. En producción falta revisar el límite del proxy.                                                                                                          |
| JAN-AUD-010                    | Build y operations copian entradas de aplicación explícitas. Los filtros excluyen dumps, archivos de respaldo cifrados, raíces de documentos y credenciales. El destino nuevo queda fuera del checkout. Prueba con nombres señuelo y revisión de Compose. Inspección de layers de una imagen Linux y transición de backups reales pendientes.                           |
| JAN-AUD-013, 014, 026          | Separados inventario positivo, agotado, desconocido y bajo pedido. Sólo se muestran productos publicados. Prioridad SKU/UPC exacto, número de parte, nombre, marca, categoría, descripción y especificaciones con la opción técnica. Conserva orden explícito por precio, nombre y fecha. Calidad de inventario real y rendimiento bajo carga siguen sin verificarse.   |
| JAN-AUD-015, 016, 017          | Slugs publicados conservados. Sitemap XML excluye registros privados y devuelve 503 con `Retry-After` al fallar la base. El registro comercial declara `noindex, nofollow` en HTML y cabecera. Los 404 históricos de la auditoría siguen sin reproducirse con la información entregada.                                                                                 |
| JAN-AUD-018                    | `/proyectos` describe cómo trabaja JANVIER cuando faltan casos publicados. La colección sigue leyendo únicamente proyectos públicos. Para publicar un caso futuro, documentar problema, alcance autorizado, implementación, resultado comprobable y consentimiento para nombre y medios.                                                                                |
| JAN-AUD-019, 027, 028          | Galerías públicas para herramientas y experimentos, con páginas individuales, metadata compartible y vistas estáticas. Calculadora RAID 0/1/5/6/10 y demo original Órbitas ASCII. El registro de experimentos admite identificar otras técnicas para futuras piezas.                                                                                                    |
| JAN-AUD-023                    | Registro de tres pasos con separación entre leyenda y ayuda y foco al avanzar o volver. Chromium en neutral y night de 320 a 1920 px, incluidos zoom CSS al 130 %, teclado, validación y scroll.                                                                                                                                                                        |
| JAN-AUD-029                    | Bienvenida terminal con árbol ASCII, cierre por Escape y exclusión persistente. Nieve ligera en rutas públicas permitidas, pausa al ocultar pestaña y respeto a movimiento reducido. Configuración tipada `OFF`, `AUTO` y `MANUAL` con fechas de México, intensidad y opciones. Producción arranca en `OFF`. Preview local en `/?temporada=preview` durante desarrollo. |
| JAN-AUD-030, 031               | Diseño de Private Office independiente, OWNER, MFA, cifrado, importación y reconciliación, expedientes y documentos fiscales. Esquemas propuestos en [diseño de Private Office](JANVIER_PRIVATE_OFFICE_DESIGN.md).                                                                                                                                                      |
| Propuestas Markdown            | La verificación encontró un conflicto posicional preexistente al autoguardar con secciones retiradas. Se corrigió el reordenamiento transaccional, preservando las secciones y su orden relativo.                                                                                                                                                                       |
| JAN-AUD-003, 033 y estabilidad | Simulaciones de pagos, política pendiente y procedimiento de lectura para Ubuntu y Cloudflare. Causa de reinicios y versión Next del host **P0 OPERATIVO / NOT_VERIFIED**.                                                                                                                                                                                              |

En SICODD, el indicador actual de pedido especial puede venir de inventario cero o desconocido. La ficha y los filtros respetan ese contrato. Un producto agotado sigue en el catálogo publicado y admite el flujo comercial que ya tenía. La medición sintética no valida la exactitud del proveedor ni los plazos de entrega.

Fórmulas RAID verificadas con discos de igual tamaño. RAID 10 usa pares y un mínimo de cuatro discos para el arreglo de franjas sobre espejos. TB usa base decimal y TiB base binaria. [Capacidad de arreglos IBM](https://www.ibm.com/docs/en/power10/9043-MRX?topic=overview-estimating-disk-array-capacities) · [Prefijos binarios NIST](https://physics.nist.gov/cuu/Units/binary.html).

## Parches de dependencias

| Paquete               | Base    | V4     |
| --------------------- | ------- | ------ |
| Next.js / ESLint Next | 16.3.5  | 16.4.5 |
| React y React DOM     | 19.2.8  | 19.2.8 |
| Sharp                 | 0.35.4  | 0.35.5 |
| Zod                   | 4.4.3   | 4.6.6  |
| Nodemailer            | 10.0.10 | 10.1.4 |
| Prisma                | 7.10.0  | 7.10.0 |
| Vitest                | 4.1.11  | 4.1.12 |
| Vite                  | 8.2.0   | 8.2.6  |
| TypeScript ESLint     | 8.65.0  | 8.74.0 |

Se fijaron parches compatibles de `cross-spawn` 7.1.0, `effect` 3.22.6, `fast-uri` 3.1.9, `source-map-js` 1.2.2 y `brace-expansion` para sus ramas 1.x y 5.x. El lockfile resolvió también una versión parcheada de minimatch a través de TypeScript ESLint. La auditoría original informó 21 entradas totales y 11 sin dev. Los avisos corresponden a paquetes y condiciones concretas. [Seguridad Next.js](https://github.com/advisories/GHSA-rhh4-g77r-r9qj) · [Sharp](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) · [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) · [Nodemailer](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8) · [Vite](https://github.com/advisories/GHSA-698v-4r3x-3vcv) · [Brace-expansion](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) · [Minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249).

## Migraciones

Se aplicaron 45 migraciones a PostgreSQL 16.16 desechable. Las dos migraciones nuevas son aditivas:

- `20261201000100_spei_customer_message` añade una columna pública anulable para el mensaje SPEI. No promueve notas históricas.
- `20261201000200_diagnostic_spam` añade estado, fuente y eventos de auditoría, motivo de spam y huella de deduplicación indexada. El rollback se prueba con filas de ambos valores nuevos.

## Verificación local

- TypeScript, ESLint y `git diff --check` pasan. Prettier pasa para los archivos modificados. La comprobación global conserva los siete avisos de formato documentados del catálogo y sus pruebas.
- Vitest · **237 pruebas aprobadas en 63 archivos** con los escenarios de PostgreSQL habilitados. Incluye cuerpos y firmas de archivos, respuestas sin enumeración, configuración Turnstile, timeout y rechazo por hostname/acción, deduplicación concurrente, outbox y fórmulas RAID.
- Compilación `next build --webpack` y runtime standalone con PostgreSQL de pruebas. Playwright · **71 aprobadas, 1 reservada para desarrollo**. Los escenarios incluyen Open Graph, rutas dinámicas, login, administración, Project Room, propuestas, catálogo, carrito, restauración SPAM, HTML/RSC de SPEI y respuesta HIT de la caché de Next Image.
- La prueba estacional corre aparte bajo Next en desarrollo. Pasó la salida por Escape, exclusión persistente, preferencia de movimiento reducido y ausencia de decoración en registro.
- Los servidores y PostgreSQL temporales se cerraron al terminar. Se verificó que los puertos de prueba quedaron libres.
- `docker compose --env-file .env.production.example -f compose.production.yaml config -q`, `bash -n` de scripts editados y exclusiones con señuelos pasan. El daemon Linux de Docker Desktop no estaba disponible para construir e inspeccionar los targets web y operations.
- La primera corrida E2E del registro detectó un selector ambiguo. Se acotó al campo Empresa y se repitió la matriz. Una frase obsoleta en la prueba de catálogo ya difería de la rama base y se alineó al contrato existente. El lector YAML de una prueba se ajustó para resolver el merge que Compose interpreta. npm 10 falló al _resolver_ el lockfile de desarrollo con `edgesOut`. npm 11.21.3 generó el lockfile reproducible y ambas auditorías posteriores pasaron. La instalación limpia con `npm ci --ignore-scripts` pasó con npm 10.9.3 en la copia aislada..
- El autoguardado devolvió un conflicto en corridas intermitentes. La instrumentación local identificó `P2002` en `ProposalSection_revisionId_position_key` al aplicar el desplazamiento fijo. Se reemplazó por posiciones temporales libres y compactación de las secciones restantes. El caso de navegador agrega una sección histórica en la posición 1,001 y comprueba que sigue retirada y que las posiciones son contiguas después de guardar. Se corrigió una aserción que asumía una única sección previa. El flujo corregido pasó ocho repeticiones consecutivas.
- Una compilación inicial dentro del directorio del PostgreSQL portátil detectó dos lockfiles y eligió la raíz equivocada para el tracing. Se repitió en un directorio hermano independiente y la prueba standalone sirvió los artefactos correctamente.

### Medición del catálogo

PostgreSQL local de pruebas, 4,000 filas sintéticas más registros dirigidos, 20 repeticiones tras una ejecución de calentamiento. Consulta `cámaras` y misma cardinalidad de 2,002 coincidencias. Se midió conteo y lectura de la primera página con identificadores. Los valores incluyen viajes locales a la base y excluyen renderizado, red pública y carga de imágenes.

| Implementación                      |      p50 |      p95 |
| ----------------------------------- | -------: | -------: |
| Filtro anterior y orden alfabético  | 15.57 ms | 16.55 ms |
| V4 con normalización y priorización | 44.51 ms | 45.72 ms |

V4 exige más CPU para normalizar y ordenar. La búsqueda técnica limita los IDs recuperados a la página en PostgreSQL. Se comprobaron coincidencias exactas y acentos, exclusión de archivados y JSON de especificaciones con fixtures dirigidos. Medir consultas representativas de carga, filtros combinados y serialización de fichas antes de cambiar los índices o estimar capacidad para 10,000 productos.

## Decisiones del propietario y riesgos

- **Pagos.** Dos intentos de tarjeta simultáneos dejan un intento activo. Un timeout de verificación conserva el identificador del proveedor y devuelve pendiente. Con SPEI pendiente, la tarjeta todavía puede iniciar otro intento. Una entrega repetida de webhook se reconoce y una notificación diferente puede aprobar posteriormente un intento cancelado. Definir exclusividad entre canales, ventana de espera, quién autoriza excepciones y cuándo pasar a revisión, reintegro o pago confirmado. Se conservaron las transiciones comerciales existentes. Autorizar la política antes de habilitar cobros de ambos canales.
- **Formularios.** Acordar retención y responsables de cuarentena. La deduplicación usa ventana de 24 h y el límite por dirección depende de un proxy de confianza. Una clasificación manual pausa alertas pendientes o en reintento. El correo en proceso o ya enviado puede haber salido. Si cambia la clave de huella, los envíos nuevos ya no se comparan con huellas anteriores.
- **Backups y despliegue.** Inventariar copias anteriores, restaurar una muestra y validar ubicación, permisos y espacio. Revisar Docker en staging, volumen de caché, contexto y layers de ambos targets. Las dependencias nativas de imagen requieren validación en Linux.
- **Operación.** Ubuntu y Cloudflare se revisan con el propietario. Primero confirmar versiones, OOM y tiempos de respuesta. Luego decidir el dominio canónico y configurar un widget real de Turnstile en el entorno de prueba. Las instrucciones de activación, verificación y retorno están en el [runbook operativo](JANVIER_V4_OPERATIONS_RUNBOOK.md).
- **Rollback.** Conservar imagen anterior y copia cifrada verificada. Mantener las columnas aditivas. Si ya existen filas SPAM o DIAGNOSTIC_FORM, usar una compilación anterior que entienda esos valores o probar una compilación intermedia compatible. Volver a `TURNSTILE_MODE=off` si el widget bloquea contactos legítimos. Las reglas de Cloudflare se revierten por sus IDs y configuración registrada.
- **Aprobaciones.** Revisión de rama y de la incidencia remota, activación del widget, cambios de Cloudflare, apertura de pagos, publicación de casos y fase de construcción de Private Office. La edición estacional permanece apagada hasta aprobación.

## Commits

El commit que incorpora este informe se añade después del SHA de implementación indicado arriba.

```text
3e253d7 fix(security): patch vulnerable runtime dependencies
415c1d3 fix(payments): keep SPEI review notes internal
b07c8ff fix(docker): exclude private backups from builds
bfbfdec fix(security): stop disclosing commercial account existence
e20a236 fix(security): bound private uploads and normalize enrollment responses
17d4d66 feat(forms): add Turnstile and diagnostic spam quarantine
3d96bd0 fix(commerce): repair enrollment step layout
0a3672f fix(catalog): clarify inventory and rank product searches
95415ff fix(marketing): describe project methodology before publishing cases
9bc3f4f feat(laboratory): add RAID calculator and creative experiments
d20de6d fix(seo): report sitemap failures without partial listings
1846ca1 feat(seasonal): add optional Christmas ASCII experience
31abfda test(docker): verify context exclusions and runtime-only credentials
052466e fix(forms): suppress queued spam alerts and prevent duplicate restoration
17b62c3 fix(catalog): match accented terms and measure ranked search
1bfcf12 test(payments): characterize pending and late simulated payments
7ea9127 test(ui): cover responsive enrollment and seasonal preview
552f4d5 docs(private-office): design isolated financial vault
7bafbd2 docs(operations): prepare runtime and Cloudflare diagnostics
de62562 fix(security): patch development dependency advisories
91b2e2c fix(seo): align commercial registration indexing signals
6a9568d test(catalog): record percentile timings for ranked search
f2fdbd3 fix(proposals): reorder markdown sections without position collisions
e64c0b7 test(proposals): verify compact ordering across archived sections
```

## Git y lista de archivos

Al incorporar este documento, la rama `feature/janvier-v4-integral` queda trece commits por delante de su referencia de seguimiento remota. La auditoría previa es el único archivo sin seguimiento. La rama base permanece en el SHA auditado. La lista incluye todos los archivos de implementación y este informe.

```text
M	.dockerignore
M	.env.example
M	.env.production.example
M	Dockerfile
M	app/(admin)/admin/diagnosticos/actions.ts
M	app/(admin)/admin/diagnosticos/page.tsx
M	app/(admin)/admin/pagos/actions.ts
M	app/(admin)/admin/pagos/page.tsx
M	app/api/catalog/products/[slug]/access-check/route.ts
M	app/api/catalog/products/[slug]/documentation-request/route.ts
M	app/api/catalog/products/[slug]/email/route.ts
M	app/api/commerce/spei-quotes/[reference]/proof/route.ts
M	app/api/customer-enrollment/route.ts
M	app/contacto/actions.ts
M	app/contacto/page.tsx
M	app/diagnostico/page.tsx
A	app/laboratorio/experimentos/[slug]/orbit-demo.tsx
A	app/laboratorio/experimentos/[slug]/page.tsx
A	app/laboratorio/experimentos/page.tsx
A	app/laboratorio/herramientas/page.tsx
A	app/laboratorio/herramientas/raid/calculator.tsx
A	app/laboratorio/herramientas/raid/page.tsx
A	app/laboratorio/lab-page.tsx
A	app/laboratorio/laboratory.module.css
M	app/laboratorio/page.tsx
M	app/layout.tsx
M	app/proyectos/page.tsx
D	app/sitemap.ts
A	app/sitemap.xml/route.ts
M	app/suministro/catalogo/[slug]/page.tsx
M	app/suministro/catalogo/catalog-filter-panel.tsx
M	app/suministro/catalogo/catalog-product-card.tsx
M	app/suministro/catalogo/page.tsx
M	app/suministro/pagos/[reference]/page.tsx
M	app/suministro/registro/page.tsx
M	components/admin/diagnostic-request-board.tsx
M	components/commerce/customer-enrollment-form.module.css
M	components/commerce/customer-enrollment-form.tsx
M	components/commerce/product-information-actions.tsx
M	components/marketing/contact-form.tsx
A	components/marketing/turnstile-challenge.tsx
A	components/seasonal/seasonal-experience.module.css
A	components/seasonal/seasonal-experience.tsx
M	compose.production.yaml
M	compose.yaml
A	docs/JANVIER_PRIVATE_OFFICE_DESIGN.md
A	docs/JANVIER_V4_OPERATIONS_RUNBOOK.md
M	lib/analytics/report.ts
A	lib/commerce/catalog-availability.ts
A	lib/commerce/catalog-search.ts
M	lib/commerce/spei-documents.ts
M	lib/customer-accounts/documents.ts
A	lib/diagnostics/intake.ts
A	lib/diagnostics/turnstile.ts
A	lib/laboratory/experiments.ts
A	lib/laboratory/raid.ts
M	lib/notifications/outbox.ts
M	lib/notifications/reports.ts
M	lib/proposals/assets/storage.ts
M	lib/proposals/markdown/drafts.ts
A	lib/seasonal/config.ts
A	lib/security/request-body.ts
M	next.config.ts
M	package-lock.json
M	package.json
A	prisma/migrations/20261201000100_spei_customer_message/migration.sql
A	prisma/migrations/20261201000200_diagnostic_spam/migration.sql
M	prisma/schema.prisma
A	scripts/unix/production-backup-location.sh
M	scripts/unix/production-backup.sh
M	scripts/unix/production-deploy.sh
M	tests/e2e/catalog.spec.ts
M	tests/e2e/diagnostic-pipeline.spec.ts
A	tests/e2e/enrollment-indexing.spec.ts
M	tests/e2e/payment-checkout.spec.ts
M	tests/e2e/proposal-markdown-draft.spec.ts
A	tests/e2e/seasonal-preview.spec.ts
A	tests/e2e/v4-public-ui.spec.ts
A	tests/integration/payment-orchestration-fixtures.test.ts
A	tests/integration/v4-catalog-and-diagnostics.test.ts
A	tests/unit/catalog-account-privacy.test.ts
A	tests/unit/catalog-availability.test.ts
A	tests/unit/diagnostic-turnstile.test.ts
M	tests/unit/dockerignore-secrets.test.ts
A	tests/unit/private-upload-boundaries.test.ts
M	tests/unit/production-compose-runtime-cache.test.ts
A	tests/unit/public-sitemap.test.ts
A	tests/unit/raid-capacity.test.ts
A	tests/unit/seasonal-config.test.ts
A	docs/JANVIER_V4_IMPLEMENTATION_REPORT.md
```
