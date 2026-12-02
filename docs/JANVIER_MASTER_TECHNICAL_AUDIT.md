# JANVIER | Auditoría técnica integral

**Corte de evidencia** · 1 de diciembre de 2026, zona America/Mexico_City  
**Rama** · `NewV_4.0` · **SHA** · `3f4fa2b540f52190a640c0133dacc79b15b7ef38`  
**Alcance** · repositorio, compilación local aislada y observación pública de baja frecuencia en `https://jaanviieer.com`

## 1. Resumen ejecutivo

La primera prioridad es identificar qué versión de Next.js ejecuta producción y aprobar una actualización de seguridad. El lockfile y el artefacto standalone generado para esta auditoría contienen Next.js **16.3.5**, dentro de rangos de avisos críticos. El dominio está operativo y sus cabeceras coinciden sustancialmente con el código inspeccionado. Eso no identifica el SHA ni la versión exacta del servidor. Tampoco hay evidencia de explotación.

El dominio raíz sirve la portada por HTTP con estado 200, sin redirigir a HTTPS. El propio procedimiento de despliegue coloca respaldos privados bajo una ruta que entra al contexto de Docker. SPEI presenta al cliente una nota que el panel llama interna, y los flujos de pago no tienen una política única para intentos pendientes entre canales. Contacto y diagnóstico comparten un formulario con honeypot y límites. El código carece de verificación antiautomatización y la deduplicación se apoya en conteos separados de la inserción. El spam es un incidente reportado por la operación, sin medición de volumen en esta auditoría.

El sitemap desplegado **sí incluye productos**. Tiene **2,519 URLs únicas**, de las que **2,506** corresponden a fichas. No se encontraron duplicados exactos. Las 12 fichas muestreadas respondieron 200 y conservaron su canonical, incluidas cuatro con doble guion. Se observaron 327 slugs con ese patrón. El 404 histórico queda **NOT_REPRODUCED en esta muestra**. Falta el listado del auditor anterior para cotejar casos específicos.

El hallazgo visual sí se reprodujo. En el segundo paso de registro, la leyenda y la ayuda se superponen aproximadamente **12 px en vertical** en los seis anchos solicitados, en neutral y night. El problema está en el formulario. En la muestra con scroll, el encabezado translúcido siguió siendo legible.

La compilación, TypeScript, lint y **214 pruebas unitarias** aprobaron. Prettier encontró siete archivos. La suite Playwright del proyecto inventaría 55 pruebas. En producción se hicieron verificaciones propias de solo lectura, con métodos de escritura y analítica bloqueados. Las integraciones, permisos efectivos entre cuentas, conciliación bancaria, estado de migraciones y restauración real quedaron pendientes de comprobación.

El inventario agrupa **19 módulos**. La matriz contiene **33 registros** — **1 P0, 12 P1, 14 P2 y 6 P3**. Incluye hallazgos confirmados, riesgos, limitaciones y oportunidades, con estados explícitos.

## 2. Estado actual del proyecto

| Plano                      | Evidencia                                                                                                                                                                                                                                               | Estado                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `REPOSITORY_STATE`         | `git status --short --branch` limpio al inicio. SHA completo en encabezado. `HEAD...origin/NewV_4.0` devolvió 0/0. `git ls-remote` confirmó el mismo SHA en `NewV_4.0` y `NewV_3.0`.                                                                    | **CONFIRMED**                                                                        |
| Etiquetas                  | La más reciente por fecha local y la etiqueta visible en remoto es `release-v2.0.2`, creada el 5 de agosto de 2026, apunta a `0f0297b`. `package.json` mantiene `janvier-v2@0.1.0`. Rama, etiqueta y versión del paquete son identificadores distintos. | **CONFIRMED**                                                                        |
| Historial próximo al corte | `3f4fa2b` del 13 de octubre de 2026, seguido de `e1f5dbd` revisión de catálogo y rescrape, `25e5d94` seguimiento de imágenes, `4c99089` identidad SICODD, `7597eca` conservación de agotados y `75e4468` descubrimiento del catálogo.                   | **CONFIRMED**                                                                        |
| `DEPLOYED_STATE`           | Dominio público, Cloudflare, TLS/HSTS, CSP, páginas y `/api/health` observados. La CSP de la muestra reproduce las directivas principales del repositorio. Sin inventario de host, SHA ni digest de la imagen activa.                                   | Público **CONFIRMED**. Versión, imágenes y configuración operativa **NOT_VERIFIED**. |
| `DATABASE_SCHEMA_STATE`    | 62 modelos en el esquema y 43 archivos de migración. El último en orden es `20260923203000_catalog_quality_review`. `/api/health` comprueba `SELECT 1`. No se leyó `_prisma_migrations` de producción.                                                  | Esquema versionado **CONFIRMED**. Esquema aplicado y deriva **NOT_VERIFIED**.        |

**Arquitectura observada.** Next.js App Router 16.3.5, React 19.2.8, TypeScript 5.9.3, Prisma y adapter PG 7.10.0, `pg` 8.22.0. Lockfile npm y `npm ci` en imágenes. La máquina de auditoría usó Node 22.20.0 y npm 10.9.3. El mínimo declarado es Node 22.12.0 y npm 10. Docker usa `node:22-alpine` y PostgreSQL `16-alpine`. Vitest 4.1.11, Playwright 1.62.1, Zod 4.4.3, Sharp 0.35.4, Nodemailer 10.0.10, PDFKit 0.20.2 y Mercado Pago React SDK 1.0.7. Los paquetes citados para el entorno de prueba coincidieron con el lockfile.

El árbol tiene 698 archivos bajo control de Git, 44 archivos `page.tsx`, 35 handlers `route.ts` y 53 componentes/archivos TSX con directiva de cliente en `app` y `components`. Páginas, layout y acceso a Prisma usan servidor. Controles de tema, navegación, filtros, modales y formularios interactivos usan componentes cliente. Operaciones como diagnósticos, revisión de catálogo, pedidos y propuestas usan Server Actions. APIs dedicadas reciben autenticación, documentos, webhooks y eventos. Hay un backend Express/SQLite heredado fuera de la imagen V2.

La aplicación tiene eventos de seguridad, propuestas, pagos, analítica y trabajos. Las integraciones que aparecen de forma efectiva en el código son SICODD, servicio Python de imágenes con Hugging Face, Mercado Pago, Gmail OAuth/Gmail API, SMTP heredado, WhatsApp, IndexNow, Google Analytics/GTM opcionales y Cloudflare en la infraestructura pública. Su presencia en el código no demuestra activación o configuración desplegada.

## 3. Inventario de funcionalidades

La madurez califica lo disponible en la revisión auditada. **FUNCTIONAL** indica un flujo construido con evidencia local o pública parcial. **PRODUCTION_READY** exige comprobación suficiente para su alcance concreto. **FOUNDATION** identifica infraestructura o presentación sin el producto operativo completo. **LEGACY** identifica el sistema anterior. Cada fila agrupa responsabilidades y evita contar cada endpoint como un módulo.

| # / módulo                                 | Propósito y entrada                                                                                                                    | Componentes, servicios y modelos                                                                                                                                                                      | Dependencias                                  | Madurez, riesgo y pruebas                                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Sitio editorial y navegación            | Descubrimiento, marca y contacto. `/`, `/estudio`, `/soluciones`, `/acerca`.                                                           | `HomePage`, `InformationPage`, `SiteHeader`, `MobileNavigation`, `ThemeBootstrap`; sin modelo propio.                                                                                                 | Next, React, CSS, fuentes y ASCII.            | **FUNCTIONAL**. Riesgo de foco y carga visual. `stability`, `index-hero-monogram`, `footer-admin-access`; prueba pública parcial.                               |
| 2. SEO y legales                           | Sitemap, robots, metadata, `/aplicacion`, `/privacidad`, `/terminos`.                                                                  | `lib/seo`, metadata routes, Open Graph, IndexNow; `Product`, `Project`.                                                                                                                               | Next, PostgreSQL, Cloudflare, buscadores.     | **FUNCTIONAL**; respaldo silencioso del sitemap. `site-launch-audit`, `legal-pages`, `application-page`, muestra pública.                                       |
| 3. Contacto y diagnóstico                  | Captación y calificación. `/contacto`, `/diagnostico`, `/admin/diagnosticos`.                                                          | `ContactForm`, action `submitDiagnosticRequest`, tablero, `DiagnosticRequest`, `RequestRateLimit`, `EmailOutbox`.                                                                                     | Zod, Prisma, WhatsApp, correo.                | **FUNCTIONAL**. Spam y deduplicación. `diagnostic-request`, `contact-form`, `diagnostic-pipeline`.                                                              |
| 4. Identidad administrativa                | Login, sesión y cambio de contraseña. `/admin/acceso`, `/admin/seguridad`, `/api/admin/auth/*`.                                        | `admin-session`, `current-admin`, `admin-access`, `AdminUser`, `AdminSession`, `AdminAuditEvent`.                                                                                                     | scrypt, cookies, Prisma.                      | **FUNCTIONAL**. MFA y matriz de acceso pendientes. `password`, `request-guard`, `admin-sensitive-access`, E2E de superficies admin.                             |
| 5. Registro y cuenta comercial             | Registro, verificación, aprobación y acceso. `/suministro/registro`, `/suministro/acceso`, `/suministro/mi-cuenta`, `/admin/clientes`. | `CustomerEnrollmentForm`, `enrollment`, `customer-session`; `CustomerAccount`, `CustomerUser`, `CustomerSession`, `CustomerEmailVerification`, `CustomerEmailDelivery`, `CustomerEnrollmentDocument`. | Zod, disco privado, outbox.                   | **FUNCTIONAL**. Carga, UI y recuperación. Pruebas `customer-*`, E2E indirectos; entrega real omitida.                                                           |
| 6. Catálogo público y fichas               | Descubrimiento, facetas, ficha, PDF y solicitudes. `/suministro`, `/suministro/catalogo/[slug]`, `/api/catalog/products/*`.            | `CatalogFilterPanel`, tarjeta, `catalog-facets`, `spanish-search`, `product-pdf`; `Product`, taxonomía SICODD y derivados.                                                                            | PostgreSQL, PDFKit, fuentes e imágenes.       | **FUNCTIONAL**. Stock/relevancia y protección de solicitudes. `catalog`, `catalog-taxonomy-filters`, `product-pdf`; HTTP público medido.                        |
| 7. Administración de catálogo e inventario | Edición, publicación, cambios por lote y kardex. `/admin/catalogo`, `/[productId]/kardex`.                                             | `CatalogManagementToolbar`, `catalog-quality`, actions; `Product`, `SicoddSyncProductRecord`, `ProductImageExclusion`.                                                                                | Prisma, sincronización e imágenes.            | **FUNCTIONAL**. Divergencia de stock, calidad y propiedad de campos. `catalog-quality`, `catalog-publishing`, `admin-catalog-image-review`.                     |
| 8. SICODD                                  | Importación, programación y precios/stock por proveedor. `/admin/sincronizacion`, `/admin/ajustes/sucursales`.                         | `lib/sicodd`, worker; `SicoddSyncSettings`, `SicoddSyncRun`, `SicoddImportCandidate`, `SicoddWarehouse`, familia/subcategoría.                                                                        | API/web SICODD, Prisma, correo.               | **FUNCTIONAL**. Parser y volumen real no verificados. `sicodd-client`, parser, ubicaciones, fingerprints y notificaciones.                                      |
| 9. Procesamiento de imágenes               | Generar derivados, publicar versiones y seleccionar proveedor/original. `/api/product-images/*`.                                       | `CatalogImageReview`, `product-images/{processor,queue,worker,storage}`, FastAPI; `ProductImageDerivative`, `ProductImageExclusion`.                                                                  | Sharp, Pillow/PyTorch, modelo, disco.         | **FUNCTIONAL**. Carga, coste y calidad. `product-image-pipeline`, `image-frame-color`, pruebas Python en repo.                                                  |
| 10. Carrito, cotización y pedidos          | Selección, snapshots, restauración y gestión. `/suministro/carrito`, `/admin/pedidos`, PDF de pedido.                                  | `commerce-actions`, `order-pdf`; `CommerceCart`, `CommerceCartItem`, `CommerceOrder`, `CommerceOrderItem`.                                                                                            | Prisma, PDFKit, autenticación.                | **FUNCTIONAL**. Confirmación manual y consistencia de transiciones. `commerce-cart-restore`, `commerce-order-*`, `catalog`.                                     |
| 11. Pagos y conciliación                   | Tarjeta, SPEI, comprobante, expiración, webhook. `/suministro/pagos/[reference]`, `/admin/pagos`, ajustes, APIs de pagos.              | `MercadoPagoCardPayment`, `payment-core`, reconciliación y PDF; `CommercePayment`, `CommercePaymentEvent`, `CommercePaymentWebhook`, `CommerceSpeiQuote*`, `CommerceSpeiBankAccount`.                 | Mercado Pago, banco, disco privado.           | **FUNCTIONAL** en código. Riesgo de estados y notas. `commerce-payments`, `mercado-pago-credential-isolation`, checkout sin proveedor.                          |
| 12. Recuperación de carritos y analítica   | Medición agregada, interés por producto y seguimiento. `/admin/analitica`, `/admin/carritos-abandonados`, `/api/analytics/*`.          | `WebAnalyticsTracker`, `ThirdPartyAnalytics`, `lib/analytics`; `WebAnalyticsEvent`, `ProductEngagementEvent`, `CommerceCartRecovery`.                                                                 | Prisma, GA/GTM opcional, outbox.              | **FUNCTIONAL**. Consentimiento, retención y confiabilidad de métricas. `web-analytics`, `product-engagement`, `abandoned-carts`.                                |
| 13. Proyectos y portafolio                 | Alta administrativa y publicación selectiva. `/proyectos`, `/proyectos/[slug]`, `/admin/proyectos`.                                    | `PortfolioProjectList`, action de alta, `Project`, `Client`.                                                                                                                                          | Prisma y metadata.                            | **FUNCTIONAL** en modelo. Cero fichas en sitemap público. Pruebas de lanzamiento y flujo de propuestas.                                                         |
| 14. Proposal Studio y motor comercial      | Edición Markdown, historial, costos, opciones, cronograma, pagos y vista previa. `/admin/propuestas/[proposalId]`.                     | `lib/proposals/markdown`, `commercial-dto`, `preview`; `Proposal`, `ProposalRevision`, `ProposalMarkdownSource`, checkpoints, opciones, partidas y fases.                                             | Remark, Zod, Prisma, activos.                 | **FUNCTIONAL**. Validar matriz de roles y concurrencia con DB. Pruebas parser, freeze, persistencia, comercial, render y preview.                               |
| 15. Project Room y activos privados        | Invitaciones, decisiones y acceso a documentos. `/propuesta/[token]`, `/api/proposals/assets/*`.                                       | `invite-access`, `proposal-state`, `assets/storage`; `ProposalInvite`, `ProposalInviteViewer`, `ProposalEvent`, `ProposalAcceptance`, `ProposalAssetBlob`.                                            | Cookie firmada, hash, PostgreSQL, filesystem. | **FUNCTIONAL**. Falta evidencia runtime de multiusuario y restauración. `project-room*`, `proposal-private-assets`, `proposal-snapshot`.                        |
| 16. Gmail y notificaciones                 | Provisionar proveedor, plantillas, despacho/reintento y reportes. `/admin/ajustes/correo`, `/api/admin/settings/email/*`.              | `google-oauth-adapter`, vault, `dispatch`, worker; `NotificationDeliveryConfiguration`, `GoogleOAuthAuthorizationAttempt`, `EmailOutbox`.                                                             | Google, SMTP, JOSE, Node Crypto.              | **FUNCTIONAL** en código. Configuración/entrega pendiente de evidencia. `google-oauth-delivery`, `notifications`, `customer-email-delivery`.                    |
| 17. Laboratorio                            | Presentación de recursos técnicos. `/laboratorio`.                                                                                     | `InformationPage`, copy y CTA; sin modelos/herramientas específicos.                                                                                                                                  | Next y CSS.                                   | **FOUNDATION**. Página visible, funciones prometidas ausentes. Pruebas de rutas públicas.                                                                       |
| 18. Infraestructura y operación            | Build, health, despliegue, backup, restore y workers.                                                                                  | Dockerfile, Compose, Bash y systemd; almacenamiento PostgreSQL y volúmenes.                                                                                                                           | Node, Docker, Ubuntu, age, Cloudflare.        | **FUNCTIONAL** en diseño. Empaquetado de respaldos y recuperación. `health`, `production-operational-security`, `production-compose-runtime-cache`, build real. |
| 19. Aplicación heredada                    | Sitio estático anterior y Express/SQLite, bajo `backend/` y rutas estáticas históricas.                                                | `backend/app.js`, `backend/db.js`, assets/HTML; SQLite separado.                                                                                                                                      | Express, sqlite3, Multer.                     | **LEGACY**. No forma parte de imagen V2. Audit de lockfile separado, sin prueba runtime.                                                                        |

## 4. Hallazgos confirmados

Los hallazgos usan los estados solicitados. **CONFIRMED** puede referirse a una condición de código o de dependencia demostrada localmente, a un comportamiento público medido, o a ambos. Los detalles explicitan el plano. La prioridad es de decisión, independiente de la certeza de la incidencia en producción.

### JAN-AUD-001 · Seguridad de dependencias · P0 · CONFIRMED

**Descripción y evidencia.** Next.js **16.3.5** figura en `package-lock.json` y en `.next/standalone/node_modules/next/package.json` de la compilación auditada. El proveedor publica avisos para esa versión, entre ellos generación de imágenes, optimización y Server Actions. El repo contiene `app/opengraph-image.tsx`, componentes con `next/image` y Server Actions públicas. La imagen social usa contenido propio estático. La activación de otras precondiciones y la versión efectiva del host siguen pendientes, sin intento de explotación. [Aviso ImageResponse](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) · [Aviso de optimización](https://github.com/advisories/GHSA-2464-fhr4-w9xw) · [Aviso de Server Actions](https://github.com/advisories/GHSA-p3m5-59mp-jv5r).

**Causa e impacto.** Dependencia de aplicación fijada antes de estos avisos. Una imagen que la contenga puede quedar expuesta según ruta, configuración y tipo de aviso.  
**Solución y dependencias.** Inventariar versión/SHA/digest del host y elegir una revisión 16.x que cubra el conjunto vigente de avisos. Reconstruir de forma reproducible con el lockfile revisado.  
**Riesgo de corregir.** Cambios en App Router, standalone, CSP, metadatos, caché y Server Actions. Requiere revisar compatibilidad React/Next y despliegue autorizado.  
**Aceptación.** Auditoría de dependencias y manifest del artefacto concuerdan. Smoke de OG, catálogo, login, administración y propuestas. Staging confirma la ausencia de la versión identificada y el rollback conserva integridad.

### JAN-AUD-002 · Formularios públicos · P1 · CONFIRMED

**Descripción y evidencia.** `app/contacto/actions.ts:22–133` recibe ambos formularios con Zod, honeypot y límites, cuenta registros recientes y después crea `DiagnosticRequest`; el outbox se encola con `after`. No se encontraron widget, Siteverify ni estado SPAM en el código V2 inspeccionado. El spam es un reporte operativo del propietario, sin cuantificación de registros ni verificación de reglas Cloudflare.  
**Causa e impacto.** El límite duradero se construye con origen y correo, el conteo por huella es condicional, y el par conteo/inserción no es atómico. La llave de correo de la notificación identifica la fila, no el contenido duplicado. Esto aumenta carga de revisión y puede multiplicar notificaciones.  
**Solución y dependencias.** Turnstile verificado en servidor, controles por varias dimensiones, deduplicación transaccional y cola SPAM revisable. Requiere claves, política de revisión y proxy de confianza.  
**Riesgo de corregir.** Falsos positivos y dependencia del servicio de validación.  
**Aceptación.** Flujos legítimos pasan al tablero, envíos duplicados generan un único resultado estable, y la revisión puede recuperar solicitudes clasificadas incorrectamente. Ver diseño de §6.

### JAN-AUD-004 · Privacidad de pagos · P1 · CONFIRMED

**Descripción y evidencia.** El panel pide “NOTA INTERNA / AUDITORÍA” en `app/(admin)/admin/pagos/page.tsx:278–284`. La action de conciliación la guarda como `reviewNotes` y `app/suministro/pagos/[reference]/page.tsx:91,307–310` selecciona y muestra ese campo al cliente del pedido. Confirmado en el código, sin leer notas reales.  
**Causa e impacto.** Éste es un único campo usado para dos audiencias. Riesgo de mostrar motivos, datos operativos o instrucciones privadas al cliente que corresponde al pedido. El alcance de otros clientes es una verificación distinta.  
**Solución y dependencias.** Separar nota interna de mensaje explícitamente comunicable, excluir la primera del DTO y revisar disposición de históricos con el propietario.  
**Riesgo de corregir.** Podrían ocultarse instrucciones legítimas que se hayan escrito en el campo ambiguo.  
**Aceptación.** Con una nota interna y otra pública sintéticas, sólo la segunda aparece en HTML, RSC y documentos para el cliente. Prueba además la lectura desde el panel privilegiado.

### JAN-AUD-005 · Privacidad de cuentas · P1 · CONFIRMED

**Descripción y evidencia.** `app/api/catalog/products/[slug]/access-check/route.ts:26–64` responde de modo distinto para un correo de usuario activo y verificado, incluso si el visitante no inicia sesión. Los handlers `email` y `documentation-request` mantienen negociación de identidad parecida. No se consultaron correos reales.  
**Causa e impacto.** La ayuda de acceso utiliza existencia de la cuenta como señal pública. El límite por correo reduce frecuencia, pero la respuesta sigue revelando estado comercial vinculado a la identidad.  
**Solución y dependencias.** Unificar respuestas públicas, trasladar decisiones a verificación privada de correo o sesión, y aplicar límites de entrada y auditoría de señales. Revisar UX invitado/cliente.  
**Riesgo de corregir.** Aumenta un paso para algunos visitantes.  
**Aceptación.** Identidades sintéticas en estados distintos reciben el mismo contrato anónimo. Una cuenta que demuestra control puede continuar sin perder el producto.

### JAN-AUD-006 · Cargas de archivos · P1 · CONFIRMED

**Descripción y evidencia.** `app/api/customer-enrollment/route.ts:31–94,106–140` materializa multipart antes del rate limit y revisa el tamaño explícito de la CSF dentro de la rama persona con factura. Más adelante acepta un `File` presente. En SPEI se autentica y limita antes de `formData()`, pero `app/api/commerce/spei-quotes/[reference]/proof/route.ts` convierte el archivo a bytes antes de `validateSpeiProof`. Los límites efectivos del proxy y cualquier abuso quedan sin verificar.  
**Causa e impacto.** Los controles del archivo no están todos antes del parseo ni regidos por la misma política de adjuntos. Puede subir consumo de memoria y persistencia fuera de la intención de negocio.  
**Solución y dependencias.** Límite de cuerpo en frontera de confianza y parser, validar campos/rol/perfil, tamaño y firma antes de persistir, y probar la capacidad con fixtures desechables.  
**Riesgo de corregir.** Rechazos de formularios legítimos con CSF válida si el límite no contempla overhead multipart.  
**Aceptación.** Validación común de tipos, tamaños y perfiles, respuesta estable para archivos no admitidos, y sin estados persistidos cuando falla la validación.

### JAN-AUD-010 · Infraestructura y secretos · P1 · CONFIRMED

**Descripción y evidencia.** `scripts/unix/production-deploy.sh:154–183` guarda respaldos bajo `backups/pre-deploy` antes de construir. `production-backup.sh:8–39` también ofrece un destino bajo el repo y genera dump/archivos privados. `.gitignore` excluye `backups/`, pero `.dockerignore` no lo excluye. El `COPY . .` de `Dockerfile:24` y `FROM build AS operations` de la línea 35 incorporan el contexto al build y a operaciones. Es una incompatibilidad comprobada entre scripts y reglas. No se inspeccionaron layers ni respaldos de producción.  
**Causa e impacto.** Exclusiones de Git y Docker divergentes. Un backup en la ruta prevista puede quedar en contexto, stage de build, caché o imagen de mantenimiento, incluso si el target web final copia sólo artefactos seleccionados.  
**Solución y dependencias.** Sacar backups del árbol de build, excluirlos explícitamente, limitar `COPY` y revisar huellas/cachés/imágenes existentes con acceso autorizado.  
**Riesgo de corregir.** Un filtro demasiado amplio puede quitar assets necesarios. El manejo de copias existentes exige inventario y autorización.  
**Aceptación.** Un respaldo señuelo sintético no aparece en contexto ni layers de web/operations. La restauración y el pre-deploy siguen localizando los backups fuera del contexto.

### JAN-AUD-012 · Dependencias de aplicación y herramientas · P1 · CONFIRMED

**Descripción y evidencia.** Audit del lockfile principal completo — 21 paquetes reportados (2 críticos, 9 altos, 10 moderados). Vista `--omit=dev` — 11 (2 críticos, 8 altos, 1 moderado). Además de Next, hay entradas para Sharp, Zod, Nodemailer, dependencias de CLI Prisma y transitivas. `cross-spawn` figura en la cadena local de ESLint, no apareció en la raíz standalone. Next, Sharp y `source-map-js` sí se observaron allí. Zod/Nodemailer pueden estar empaquetados en chunks aunque carezcan de directorio propio en el artefacto. [Aviso de Sharp](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) · [Aviso de Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

**Causa e impacto.** Rango afectado en dependencias directas y transitivas. El clasificador de npm no equivale a alcanzabilidad web. Sharp procesa formatos externos y Zod valida solicitudes. SMTP depende de configuración. ESLint, Vitest y el CLI Prisma normalmente corresponden a desarrollo, build u operaciones.  
**Solución y dependencias.** Separar SBOM por target, revisar prerequisitos y rutas de ejecución, actualizar parches y revisar `overrides`. Validar también compatibilidad de binarios Linux.  
**Riesgo de corregir.** Cambios de parser, arrays, validaciones y formato de correo. La sugerencia automática observada para Prisma baja a otra versión mayor y no debe aplicarse ciegamente.  
**Aceptación.** Informe de diferencias antes/después por target, pruebas de imágenes, validaciones, correo con proveedor simulado y pruebas de migración aislada en una fase autorizada.

### JAN-AUD-033 · Transporte y dominio canónico · P1 · CONFIRMED

**Descripción y evidencia.** GET de Node con redirects manuales y HEAD de curl devolvieron 200 en `http://jaanviieer.com/` y `https://www.jaanviieer.com/`, sin `Location`, con servidor Cloudflare y canonical al dominio raíz HTTPS. HTTPS raíz también responde 200. No se inspeccionaron reglas del edge y no se enviaron formularios.  
**Causa probable e impacto.** Falta de redirección efectiva en los hosts/esquemas muestreados. HSTS recibido por HTTP no se aplica en clientes compatibles. Un cliente sin política HSTS establecida puede recibir la portada por texto plano; `www` duplica de forma navegable el contenido. [RFC 6797](https://www.rfc-editor.org/rfc/rfc6797#section-7.2).  
**Solución y dependencias.** Unificar redirección en el edge al origen HTTPS canónico y conservar ruta y query. Auditar subdominios y dependencias de OAuth/webhooks antes de modificar. [Documentación de HTTPS en Cloudflare](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/).  
**Riesgo de corregir.** Bucles o redirección de dominios que necesiten reglas específicas.  
**Aceptación.** GET/HEAD anónimos sin HSTS previo para HTTP y `www` redirigen de forma permanente y controlada al destino HTTPS canónico. Mantener HSTS en HTTPS, validar rutas y ausencia de bucles.

### JAN-AUD-013 · Disponibilidad del catálogo · P2 · CONFIRMED

**Descripción y evidencia.** `app/suministro/catalogo/page.tsx:303–317,576–579` interpreta “CON EXISTENCIAS” con `specialOrder=false`, sin predicado `stockTotal > 0`. La tarjeta en `catalog-product-card.tsx:116–124` representa cantidades cero y desconocidas.  
**Causa e impacto.** Se usa un indicador de modo de venta como sustituto de existencias, mezclando estados que el usuario distingue. Reduce confianza en el filtro.  
**Solución y dependencias.** Definir con operación estados para positivo, cero, sin lectura y bajo pedido, junto con precedencia y edad de stock.  
**Riesgo de corregir.** Ocultar productos cotizables si se aplica el filtro al catálogo completo.  
**Aceptación.** Fixtures con cantidades positiva, cero y nula y ambas banderas producen resultados coherentes en facetas, tarjetas y ficha sin perder visibilidad de cotizables.

### JAN-AUD-015 · Integridad de slugs · P2 · CONFIRMED

**Descripción y evidencia.** En el sitemap se cuentan 327 slugs de producto con doble guion, sin espacios, caracteres percent-encoded ni otras anomalías según la expresión revisada. Cuatro de cuatro muestras de ese conjunto respondieron 200 y con canonical a sí mismas. `lib/sicodd/sync.ts:121–129` quita guiones extremos antes de cortar a 64 caracteres y añade un sufijo con otro guion.  
**Causa e impacto.** El corte puede dejar un guion al final del prefijo. Es inconsistencia de formato e identidad, sin evidencia de un 404 por ese motivo.  
**Solución y dependencias.** Normalizar después del corte para nuevos registros. Conservar rutas existentes o definir alias 301 si se aprueba una migración de URL.  
**Riesgo de corregir.** Cambiar slugs indexados sin redirección pierde enlaces.  
**Aceptación.** Cobertura de límites/truncado, unicidad, URLs existentes todavía válidas y canonicals coherentes.

### JAN-AUD-018 · Credibilidad de proyectos · P2 · CONFIRMED

**Descripción y evidencia.** `/proyectos` promete una selección y resultados. El sitemap servido tiene cero fichas de proyectos. El código sólo consulta `isPublic: true`, `PortfolioProjectList` devuelve vacío si no hay filas, y la ficha selecciona título, resumen y fecha. La página observada muestra el contenido editorial.  
**Causa e impacto.** El copy presenta un portafolio poblado y la capacidad de fichas hoy es acotada. Puede generar una expectativa sin evidencia pública.  
**Solución y dependencias.** Publicar únicamente casos autorizados o ajustar el mensaje al inventario público. Definir estructura de casos con campos opcionales.  
**Riesgo de corregir.** Exponer información de clientes si se reutilizan registros privados sin aprobación.  
**Aceptación.** Contenido concordante en estado vacío y con casos, autorización rastreable por caso y un enlace verificable por ficha en sitemap.

### JAN-AUD-019 · Laboratorio · P2 · CONFIRMED

**Descripción y evidencia.** `app/laboratorio/page.tsx` anuncia guías y calculadoras pero renderiza únicamente `InformationPage` con texto y CTA. No se encontraron páginas de herramientas ni lógica de calculadora en ese módulo. Se comprobó la página pública.  
**Causa e impacto.** Superficie editorial anterior a la entrega del producto. Los visitantes no pueden calcular ni comparar desde allí.  
**Solución y dependencias.** Ajustar expectativa o lanzar una primera herramienta verificada con URL propia. Revisar reglas técnicas con un responsable de dominio.  
**Riesgo de corregir.** Producir resultados engañosos si no se declaran unidades y supuestos.  
**Aceptación.** Cada herramienta anunciada abre una ruta utilizable, con resultado reproducible y referencias de cálculo.

### JAN-AUD-022 · Calidad de repositorio · P2 · CONFIRMED

**Descripción y evidencia.** `npm run format` devuelve código 1 en siete rutas. Son `app/(admin)/admin/catalogo/[productId]/page.module.css`, `app/(admin)/admin/catalogo/[productId]/page.tsx`, `app/(admin)/admin/catalogo/actions.ts`, `app/(admin)/admin/catalogo/page.tsx`, `components/admin/catalog-management-toolbar.tsx`, `tests/unit/catalog-quality.test.ts` y `tests/unit/sicodd-catalog-parser.test.ts`. TypeScript, ESLint y Vitest separados pasaron.  
**Causa e impacto.** Deriva de formato en archivos de catálogo. La cadena `check` corta antes de ejecutar Vitest. No se halló workflow CI versionado en las rutas convencionales consultadas.  
**Solución y dependencias.** PR exclusivamente de formato y comprobación en CI con etapas separadas visibles.  
**Riesgo de corregir.** Conflictos innecesarios si se reformatea fuera de las rutas afectadas.  
**Aceptación.** `npm run check` termina completo y el diff de normalización no cambia comportamiento.

### JAN-AUD-023 · UX de registro comercial · P2 · CONFIRMED

**Descripción y evidencia.** En `/suministro/registro` público, se avanzó al segundo paso con datos ficticios locales en el navegador, sin enviar el formulario. El cuadro de `legend` intersecta el párrafo de ayuda 12 px verticales y aproximadamente 225 px horizontales en Chromium. Se comprobó en 320, 360, 390, 768, 1280 y 1920 px en neutral y night. La captura temporal a 390 px muestra el texto encimado. `components/commerce/customer-enrollment-form.tsx:225–227` y `.module.css`, reglas `.step` y `.step > p`, contienen la estructura y margen negativo relevantes.  
**Causa probable e impacto.** Margen superior negativo del párrafo combinado con el layout especial de `fieldset/legend`. Dificulta leer el paso de empresa sin que exista overflow horizontal.  
**Solución y dependencias.** Separar semántica del fieldset y layout de la ayuda, validar el espaciado y mapeo del foco al avanzar. Preservar tema e identidad.  
**Riesgo de corregir.** Cambios de altura y scroll al navegar el asistente.  
**Aceptación.** Cero intersección de rectángulos en los tres pasos, los seis anchos, dos temas, zoom 200 % y alturas móviles. El foco y nombre semántico del paso se mantienen.

## 5. Hallazgos con alcance parcial y verificaciones pendientes

### JAN-AUD-003 · Estados y concurrencia de pagos · P1 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `app/api/commerce/payments/mercado-pago/route.ts:95–180` consulta el pedido antes de adquirir el lock. Comprueba estado/pago en la lectura anterior y busca sólo intentos Mercado Pago pendientes en los últimos 15 minutos. `app/(admin)/admin/pagos/actions.ts:63–164` lee el pago antes del lock y, al conciliar SPEI, busca otro pago aprobado, no pendiente. `app/(admin)/admin/pedidos/actions.ts:33–65` actualiza estado operativo por ID sin participar en la misma máquina de estados. El webhook verifica firma, consulta al proveedor y compara datos, y existe llave por intento.  
**Causa e impacto.** Las exclusiones e invariantes se aplican por operación, no de forma común por pedido. Una operación en curso puede competir con un cambio de estado u otro canal. El riesgo es cobro doble o conciliación inconsistente. No se observó un cobro duplicado.  
**Solución y dependencias.** Política única de intentos activos, lectura tras lock, transiciones explícitas, estados inciertos, reintentos con identidad estable y reconciliación de eventos tardíos. Decidir si se bloquea cambiar de método, en qué casos vence y cómo intervenir.  
**Riesgo de corregir.** Clientes bloqueados por estados inciertos y migración de intentos existentes.  
**Aceptación.** En fixtures, dos solicitudes simultáneas, cancelación concurrente y confirmación tardía de otro canal dejan un resultado consistente y trazable. Verificar primero con adaptadores simulados y después con sandbox autorizado. Ningún ensayo con dinero real.

### JAN-AUD-007 · Registro y recuperación · P1 · ARCHITECTURAL_RISK

**Descripción y evidencia.** El handler registra usuario/verificación antes de comprobar la firma del archivo y completar la escritura del documento y el encolado. Maneja indisponibilidad de correo como 202 con `verificationQueued: false`; el cliente muestra que se recibió y que habrá contacto. `lib/customer-accounts/enrollment.ts:164–230,389–453` tiene confirmación inicial y transacción de activación. No se encontró recuperación de contraseña autoservicio en la entrada comercial ni reenvío explícito en UI.  
**Causa e impacto.** La orquestación de cuenta, filesystem y entrega es parcial y la compensación cubre una parte. Un fallo intermedio puede dejar una solicitud pendiente sin el documento o sin instrucciones accionables. Usuarios que pierden acceso dependen de asistencia.  
**Solución y dependencias.** Estados y reintentos explícitos, archivo validado antes de orquestar, compensación e idempotencia. Flujo de recuperación con token efímero, respuesta uniforme, revocación de sesiones y soporte verificable. Alinear el texto con el estado real.  
**Riesgo de corregir.** Activaciones dobles o pérdida de continuidad con cuentas ya pendientes.  
**Aceptación.** Fixtures de falla de almacenamiento, correo apagado, reenvío concurrente y recuperación repetida conservan coherencia y muestran el siguiente paso.

### JAN-AUD-008 · Identidad y permisos administrativos · P1 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `lib/auth/admin-session.ts` fija 24 h y `app/(admin)/admin/seguridad/actions.ts` invalida todas las sesiones de la cuenta al cambiar contraseña. La base tiene `OWNER`, `ADMIN`, `EDITOR`. Documentos fiscales, ajustes y conciliación tienen privilegio explícito. Varias acciones de diagnósticos, edición/compartición de propuestas y proyectos sólo piden `requireCurrentAdmin`. No se encontró MFA/passkey, step-up ni recuperación administrativa de autoservicio en código. Un control en el proxy externo podría complementar la identidad.  
**Causa e impacto.** Roles parciales por módulo y sesiones de un solo factor en aplicación. Un acceso administrativo o una asignación de rol equivocada tiene efectos comerciales. El permiso esperado para cada tarea de `EDITOR` requiere confirmación humana.  
**Solución y dependencias.** Tabla de capacidades aprobada y política server-side común. MFA resistente a phishing para propietario/admin, recuperación ensayada y autenticación reciente para acciones financieras o credenciales. Verificar política de proxy.  
**Riesgo de corregir.** Bloquear operaciones editoriales o al único propietario sin recuperación.  
**Aceptación.** Matriz de roles con cuentas ficticias para cada handler/action, revocación y recuperación, y pruebas de permisos por cuenta. Sin confiar en la visibilidad de un botón.

### JAN-AUD-009 · Identidad del despliegue y esquema · P1 · NOT_VERIFIED

**Descripción y evidencia.** Se vieron cabeceras equivalentes y health 200 en la superficie pública. `app/api/health/route.ts:5–20` consulta `SELECT 1` y no atestigua commit, imagen ni versión de esquema. No se dispuso de acceso operativo de solo lectura al host ni a la base productiva. Los servicios, versiones, credenciales, workers, Google y Mercado Pago activos y los estados de migración quedan sin confirmar.  
**Causa probable e impacto.** Falta una evidencia privada que correlacione revisión, artefacto y esquema. Ante una alerta, no puede atribuirse con certeza la exposición ni certificar un rollback.  
**Solución y dependencias.** Capturar por vía autorizada SHA, digest web/operaciones, versiones y migraciones aplicadas, sin exportar secretos. Mantener registro privado por release y señales básicas de cola.  
**Riesgo de corregir.** Publicar datos operativos innecesarios si la verificación se añade a health público.  
**Aceptación.** Un operador puede correlacionar los tres planos por revisión y detectar deriva, sin ampliar información pública.

### JAN-AUD-011 · Continuidad y consistencia de backups · P1 · NOT_VERIFIED

**Descripción y evidencia.** `production-backup.sh` valida tabla de contenidos, tar y SHA-256 de PostgreSQL, propuestas, CSF e imágenes. El flujo cifrado empaqueta una copia de entorno con age y el restore cuenta con validaciones. Cada volumen se copia después del dump, por separado. No se inspeccionaron timers, último backup, descifrado, secret escrow ni restore de producción.  
**Causa probable e impacto.** Archivos y DB capturados sin una barrera común pueden corresponder a momentos distintos. Un backup listado o con checksum no demuestra coherencia de datos ni recuperabilidad.  
**Solución y dependencias.** Definir RPO/RTO, manifiesto de registros y hashes, destino separado, retención, custodia de claves y restauración aislada de una muestra permitida. Coordinar corte o snapshots coherentes según carga.  
**Riesgo de corregir.** Pérdida de escrituras o degradación si se congela el sitio sin procedimiento.  
**Aceptación.** Restore periódico en host separado valida referencias, conteos, hashes, permisos UID/GID y cola inactiva; se registra el RTO/RPO obtenido.

### JAN-AUD-014 · Búsqueda y rendimiento del catálogo · P2 · PARTIALLY_CONFIRMED

**Descripción y evidencia.** Los tres GET con `specs=1` fueron más lentos que su pareja normal en esta muestra (576–1,033 ms frente a 307–363 ms). `app/suministro/catalogo/page.tsx:245–403` busca `ILIKE` sobre JSON convertido a texto, materializa IDs y luego vuelve a filtrar por `IN`. Los índices trigramas cubren varias columnas directas en `20260917020000_harden_commerce_catalog`, sin equivalencia confirmada para esas expresiones ni plan medido.  
**Causa probable e impacto.** Más trabajo por búsqueda técnica, incluidos round trips y arrays intermedios. Sin plan, caché y repetición controlada no se atribuye toda la diferencia a PostgreSQL.  
**Solución y dependencias.** Medir planes y cardinalidad con datos sintéticos representativos, ordenar por intención, medir Facets/COUNT y evaluar campo normalizado, GIN/trigramas de expresión o búsqueda textual.  
**Riesgo de corregir.** Cambios de relevancia, selectividad y tiempo de escritura del proveedor.  
**Aceptación.** Comparativa p50/p95 de una muestra acordada con datos representativos, y resultados revisados para SKU, marcas, unidad/plural y consultas técnicas.

### JAN-AUD-016 · Sitemap y 404 históricos · P2 · NOT_REPRODUCED

**Descripción y evidencia.** El XML público tuvo 2,519 URLs, todas únicas y del origen indicado. Doce productos se consultaron: ocho en distintos puntos del XML y cuatro con doble guion. Hubo 0 HTTP 404, 0 redirecciones y 0 señales del marcador de fallback de Next en esas 12 respuestas. Las 12 tuvieron canonical propio.  
**Causa probable e impacto.** No se puede reconstruir la causa histórica sin el XML/listado, hora o URLs que vio el auditor anterior. Podrían intervenir cambio de publicación, revisiones distintas o caché. No se extrapola a las 2,506 fichas.  
**Solución y dependencias.** Pedir el listado anterior, cotejarlo contra estado histórico y actual y añadir comprobación controlada por muestra y por cambios.  
**Riesgo de corregir.** Una corrección masiva de slugs podría romper URLs válidas.  
**Aceptación.** El conjunto reportado se clasifica por URL con estado actual e histórico, canonical, tipo de redirección y resolución comercial.

### JAN-AUD-017 · Contrato de indexación · P2 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `app/sitemap.ts:28–67` es dinámico, consulta todos los publicados y devuelve sólo 13 rutas generales si falla PostgreSQL, sin señal específica. `app/robots.ts` y `next.config.ts` usan exclusiones e `X-Robots-Tag`. En registro, la respuesta pública contiene `X-Robots-Tag: noindex` y meta del layout `index, follow`.  
**Causa e impacto.** Los mecanismos se configuran en capas independientes. Se puede perder cobertura de producto temporalmente de forma silenciosa y difundir señales confusas. El bloqueo de rastreo limita que un robot lea una directiva interna.  
**Solución y dependencias.** Contrato de indexación explícito por ruta, monitoreo de tamaño/cantidad, snapshot válido o señal manejada cuando falle DB. Alinear header y metadata. [Directivas de Google sobre noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing).  
**Riesgo de corregir.** Indexar rutas privadas o desindexar catálogo si se alteran reglas globales.  
**Aceptación.** Pruebas para raíces privadas sin login, producto publicado, archivado, inexistente, DB indisponible y entorno sin indexación. Toda ruta indexable tiene canonical y sitemap de origen único.

### JAN-AUD-020 · Privacidad de formularios y medición · P2 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `lib/diagnostics/request.ts:52–70` prellena WhatsApp con nombre, organización, correo, teléfono y mensaje al pulsar el vínculo. `app/layout.tsx` monta el tracker propio y el componente de terceros. `ThirdPartyAnalytics` usa consentimiento local para GA/GTM. `WebAnalyticsTracker` asigna un identificador en sessionStorage y registra por un camino distinto. No se verificaron configuración ni plazos efectivos.  
**Causa e impacto.** Consentimiento y finalidad son específicos de cada canal. Parte del texto de diagnóstico puede llegar a un tercero por la navegación que el usuario decida iniciar. “Continuar sin medir” puede entenderse con un alcance más amplio que el switch de terceros.  
**Solución y dependencias.** Minimizar el mensaje externo y distinguir medición propia de opcional. Revisar plazos, borrado y control de preferencias con el propietario y sus responsables de privacidad.  
**Riesgo de corregir.** Menos contexto en WhatsApp y pérdida de comparabilidad histórica de métricas.  
**Aceptación.** Auditar tráfico y datos almacenados por estado de consentimiento y revisar vista previa de datos que se enviarán a WhatsApp. No incluir mensajes libres de forma predeterminada.

### JAN-AUD-021 · Outbox, entrega y retención · P2 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `lib/notifications/dispatch.ts:110–154,230–318` reclama con `FOR UPDATE SKIP LOCKED`, recupera leases, reintenta con backoff y escribe el resultado después de la entrega. `message-id.ts` genera un ID estable y `EmailOutbox.dedupeKey` es único. Existen timer, worker y despacho puntual desde algunos endpoints. El registro de diagnósticos encola tras la respuesta.  
**Causa e impacto.** El proveedor y PostgreSQL no comparten transacción. Un fallo después de entregar puede duplicar el envío al reintentar. Un fallo antes de encolar con `after` puede dejar diagnóstico sin aviso. Message-ID sirve de correlación. No se comprobó deduplicación efectiva en Gmail.  
**Solución y dependencias.** Persistir intención junto al evento cuando sea relevante, fencing por lease, política de resultado incierto y observación de edad de cola/reintentos/errores permanentes. Definir un solo despachador periódico por entorno y retención.  
**Riesgo de corregir.** Eventos atascados o doble despacho al cambiar de mecanismo.  
**Aceptación.** Pruebas de fallos simulados antes/después de un envío, dos trabajadores aislados y purga verificable sin pérdida de trazabilidad necesaria.

### JAN-AUD-024 · Gmail OAuth y rotación · P2 · TECHNICAL_DEBT

**Descripción y evidencia.** `lib/settings/google-oauth-{config,state,adapter}.ts` enlaza state de un solo uso a sesión/admin, usa nonce para identidad y política de cuenta permitida. `encrypted-settings-vault.ts` cifra con AES-256-GCM y AAD, formato v1 y llave única. No se encontró PKCE ni keyring.  
**Causa e impacto.** El diseño cubre linkage y cifra, pero una sustitución brusca de llave puede inutilizar refresh tokens. El flujo de autorización puede ganar defensa adicional y eventos de verificación más explícitos.  
**Solución y dependencias.** Añadir PKCE si se aprueba la actualización de OAuth. Versionar llaves activas y previas con recifrado, estrategia de revocación y pruebas de restauración.  
**Riesgo de corregir.** Desconectar al remitente o introducir regresión en callbacks/reconexión.  
**Aceptación.** Con OAuth simulado, la llave nueva abre tokens recifrados y conserva revocación; el cambio y rollback se prueban sin credenciales reales.

### JAN-AUD-025 · Stack heredado · P2 · ARCHITECTURAL_RISK

**Descripción y evidencia.** `backend/app.js` sirve Express/SQLite y archivos estáticos. `.dockerignore` excluye `backend` y Compose V2 no lo referencia. Audit del lockfile legado en vista producción — 13 paquetes reportados, incluidos dos críticos según el registro npm. No se verificó si existe otra instancia desplegada fuera de este Compose.  
**Causa e impacto.** Dos stacks en el mismo repo pueden confundirse en mantenimiento o enrutamiento. Los avisos afectan el lockfile legado y requieren evaluación si existe una instancia activa.  
**Solución y dependencias.** Inventario privado de hosts y rutas. Etiquetar y aislar dependencias legadas en CI y administración. Decidir conservar, archivar o retirar con alcance explícito.  
**Riesgo de corregir.** Perder datos históricos si se retira la aplicación anterior sin inventario/exportación.  
**Aceptación.** El despliegue V2 nunca incluye backend/SQLite y los datos históricos autorizados tienen una ruta de consulta o respaldo documentada.

### JAN-AUD-026 · Calidad real del inventario · P2 · NOT_VERIFIED

**Descripción y evidencia.** Hay SKU y slug únicos en `Product`, una migración de identidad SICODD, comparación de identificadores, campos manuales, hashes e indicadores de calidad, en `lib/sicodd/sync.ts`, `lib/commerce/catalog-quality.ts` y edición admin. El XML sólo cuenta URLs de publicados. Duplicados semánticos, stock vigente por almacén, garantías, ausencias de imágenes/documentos, archivados y validez de PDF a escala no se midieron sobre base productiva.  
**Causa probable e impacto.** Variaciones de proveedor y ausencia de un informe de calidad verificable con datos reales. Confundir SKU, UPC, parte y variante puede causar fusiones indebidas o catálogo inconsistente.  
**Solución y dependencias.** Exportación agregada de solo lectura autorizada y muestreo estratificado por identidad, fuente, familia, estado y stock. Mantener evidencia de proveedor y corrección manual separadas.  
**Riesgo de corregir.** Falsas fusiones, garantías inventadas o pérdida de enlaces.  
**Aceptación.** Clasificar duplicación visual, variante, distribuidor distinto y redundancia por reglas revisables. Revisión humana de excepciones. Evidencia de procedencia antes de publicar correcciones.

**Otras afirmaciones en revisión.** La pérdida de legibilidad del encabezado no se reprodujo en las muestras revisadas. Una latencia recurrente de “cuatro segundos” no se reprodujo en los GET limitados. Cobros, acceso entre empresas, verificación de documentos, firma de invitaciones, consumo de Gmail y ejecución real del scraper quedaron **NOT_VERIFIED** en producción. Esto no cambia los controles existentes de código ni les atribuye funcionamiento efectivo.

## 6. Seguridad, formularios y privacidad

### Identidades y fronteras

| Actor                 | Controles presentes en código                                                                                                                                                                                                                   | Verificación o frontera pendiente                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OWNER` / `ADMIN`     | Contraseña scrypt, sesión aleatoria hasheada en DB, cookie HttpOnly/SameSite=Lax/Secure en producción, expiración de 24 h, login con límite e invalidación en logout/cambio de contraseña. Guardas de privilegio en correo, pagos y documentos. | MFA, step-up, recuperación y actividad central de verificación. Confirmar si existe una barrera externa. ADMIN no debe heredar un futuro permiso OWNER.                           |
| `EDITOR`              | Layout privado y control en acciones específicas. Fiscal, conciliación y ajustes tienen roles explícitos.                                                                                                                                       | Definir y probar accesos de lectura y escritura por operación, en especial propuestas, diagnóstico, catálogos y proyectos.                                                        |
| Usuario comercial     | Cookies separadas, sesión de hasta 14 días con 60 min de inactividad, cuenta aprobada y usuario activo, queries de carrito/pedidos por `accountId`.                                                                                             | Aislamiento multiempresa y descargas con dos cuentas ficticias. Revisar permisos de roles de usuario comercial sobre acciones de recuperación y pago antes de ampliar membresías. |
| Invitado Project Room | Token/clave almacenados como hashes, cookie firmada vinculada a invitación/visor, caducidad, revocación y limitación de intentos. Control por invitación/revisión al servir assets.                                                             | Probar concurrencia, invitación rotada y sesiones de diferentes cuentas. Revisar si el registro del visor verifica identidad al nivel requerido para aceptación comercial.        |

La consulta pública de producto usa selects acotados. El DTO comercial de propuestas usa allowlist con costos excluidos en `lib/proposals/commercial-dto.ts`. Los hosts de imágenes de producto se acotan a HTTPS y se revalidan al seguir redirecciones manuales. En el cliente SICODD el origen se toma de configuración y las peticiones siguen redirects, por lo que conviene validar destinos y egress en operación, sin asumir una SSRF activa. Las consultas raw muestreadas emplean parámetros Prisma o SQL fijo. Markdown se renderiza como árbol seguro, con tratamiento de URLs y assets. No se demostró inyección SQL, XSS, traversal ni acceso entre cuentas.

En formularios, Zod opera después de parsear cuerpo en Route Handlers. Las mutaciones cubiertas por `assertSameOriginMutation` comprueban Origin/Referer/Fetch Metadata cuando están presentes. Server Actions añaden su control del framework. Ambas capas requieren verificar host y forwarding del proxy. `TRUST_PROXY_CLIENT_IP` pasa de un origen compartido a cabeceras normalizadas sólo si se habilita. Para habilitarlo, el proxy debe controlar cabeceras de cliente y los límites deben separar cuenta, origen y volumen global. `form-action 'self'`, `frame-ancestors 'none'`, HSTS y `nosniff` se observaron o están configurados. La CSP global permite scripts inline y orígenes específicos de terceros. Una reducción de superficie por ruta y nonces debe evaluarse con smoke de checkout y salida estática.

Los documentos usan claves de almacenamiento y nombres normalizados, acceso privado y adjuntos, con bitácora para descargas administrativas. Los assets de propuestas validan formatos raster y usan límites de píxeles y sandbox. Las firmas de PDF/JPG/PNG de CSF/SPEI no constituyen un análisis completo de contenido. No se abrieron archivos reales. Conviene definir cuarentena y retención, mantener destinos fuera del webroot y evitar que logs, colas o manifests incluyan cuerpos o valores sensibles. `.env` real, claves y archivos privados no se inspeccionaron. Las variables públicas encontradas corresponden a origen y metadata de medición, y la llave pública de pago sale como prop cuando el checkout está habilitado. La revisión no incluye inventario completo de secretos históricos ni escaneo remoto de bundles para valores reales. Véase el riesgo específico de Docker en JAN-AUD-010.

### Captación pública y antispam

| Superficie                   | Persistencia y protección observadas                                                                                                                                                                                                                                                                                                         | Consecuencia                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/contacto` y `/diagnostico` | Comparten `ContactForm` y `submitDiagnosticRequest`. Zod normaliza correo y acota textos. El honeypot es obligatorio vacío mediante esquema. Rate limit duradero 3/h por llave, conteo 3/h por huella si el proxy es confiable y 3/24h por correo. Inserción, revalidación del tablero y outbox diferido. WhatsApp es continuación optativa. | Entrada visible en `/admin/diagnosticos`. No hay dedupe por contenido, clasificación SPAM ni bloqueo atómico de los conteos auxiliares. Las dos páginas comparten pipeline. |
| `/suministro/registro`       | Honeypot y marca temporal del cliente, límite por correo/origen, Zod, verificación y aprobación. CSF condicionada al perfil/CFDI. Puede guardar solicitud sin correo disponible.                                                                                                                                                             | Cuenta pendiente y responsabilidad de seguimiento. Correlación con email/documento requiere estados explícitos.                                                             |
| Solicitudes de producto      | `access-check`, `email` y `documentation-request` con Zod, comprobación de origen y límites por correo. Deduplicación de salida por producto, destinatario y ventana de un minuto; existen flujos que envían correo a invitado.                                                                                                              | Riesgos de señal de identidad y uso automatizado de cola, incluso si el catálogo es público.                                                                                |
| Login, propuestas y carritos | Límites/controles específicos del login admin y cliente, de códigos de invitación y acciones por cuenta. Selección de un invitado de tienda se resuelve en navegador.                                                                                                                                                                        | Aplicar control según actor; evitar añadir CAPTCHA indiscriminadamente a sesiones autenticadas.                                                                             |

**Diseño propuesto para contacto y diagnóstico.**

1. Conservar Zod y honeypot. Generar un identificador de envío y aplicar límites independientes al origen confiable, a una clave de contacto normalizada y al volumen de la ruta, con expiración definida y límites de cuerpo. Utilizar Turnstile accesible en el punto de envío y ofrecer alternativa de contacto si la validación externa no está disponible.
2. En el servidor, validar token con Siteverify sobre TLS, timeout breve, respuesta acotada, `success`, `hostname` y `action` esperados por ruta. `idempotency_key` estable para reintento de esa verificación. Token de un solo uso y vigencia de cinco minutos según Cloudflare. Mantener la clave secreta sólo en servidor y evitar registrar tokens. Extender CSP únicamente a recursos necesarios tras aprobar la integración. [Validación server-side de Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
3. Aplicar idempotencia comercial aparte. Normalizar servicio/contacto/mensaje, generar hash con secreto aislado y reservar la llave o ventana dentro de la transacción que inserta la solicitud. La notificación debe deduplicarse con la identidad comercial, no con un ID nuevo en cada intento. Controlar recursos de IDs/huellas para evitar acumulación.
4. Mantener una carpeta SPAM/quarantena con razón, fuente, clasificador, fecha, actor humano y transiciones auditadas. Recuperar una solicitud legítima con el mismo identificador, notificar una sola vez después de recuperación y expirar descartes según política. Usar señales operativas, nunca Gmail, idioma o país como criterio de rechazo.
5. Medir proporciones de aceptadas, desafiadas, clasificadas, recuperadas, errores de proveedor y tiempos del formulario. Ensayar con fixtures sintéticos de validación, expiración, duplicidad concurrente y accesibilidad. Separar los flujos de contacto, registro y petición de ficha mediante configuración reversible.

## 7. Base de datos e integridad

PostgreSQL 16 aparece en Compose. Prisma define 62 modelos con separación lógica por identidad: `CustomerAccount/CustomerUser` y sesiones, asignación de proyectos/propuestas a `Client`, y transacciones/cotizaciones vinculadas a cuenta. SKU y slug son únicos. El carrito activo tiene índice único parcial por cuenta y las partidas tienen unicidad por carrito/producto. Hay unicidades para recepción de webhooks, referencias, outbox e invitaciones. Los importes persistidos usan Decimal, con conversión en ciertos bordes de cálculo. No se detectaron políticas PostgreSQL RLS en las migraciones consultadas. La frontera multiempresa se implementa en aplicación y necesita pruebas negativas sistemáticas.

Hay GIN trigramas para texto directo de producto y B-tree de estado, categoría, identificadores y marcas temporales. Diagnósticos tienen índices por correo/huella y fecha. Las funciones de locks de carrito/advisory y reclamos atómicos de notificaciones son buenas bases para flujos concurrentes. La secuencia de lectura y bloqueo debe revisarse por transacción. También debe medirse el número de pools y conexiones reales al escalar web y workers. `lib/database.ts` usa un singleton en desarrollo, adapter PG por proceso en producción y configuración por entorno.

Las 43 migraciones están versionadas. Las migraciones con DDL, índices o transformación de identidades merecen validación de ida y rollback de código con esquemas compatibles. Quedaron sin medir tamaño de tablas, bloqueos, bloat, estadísticas de autovacuum, `pg_stat_statements`, planes y deriva. El número de consultas del catálogo se puede estimar por código, no extraer con certeza sin instrumentación. Para la siguiente fase, medir consultas anónimas/autenticadas, caliente/fría, filtrar con índices y usar `EXPLAIN`/planes en datos desechables de escala comparable. Los resultados no requieren exportar filas privadas.

## 8. Catálogo, suministro e inventario

### Rendimiento observado del listado público

Cada fila mide un GET secuencial por modalidad desde la máquina de auditoría. Incluye red y lectura de HTML, con Cloudflare en el camino. Son observaciones puntuales, no p95 ni métricas de base de datos.

| Consulta | Normal · coincidencias / tiempo | Incluye especificaciones · coincidencias / tiempo |
| -------- | ------------------------------: | ------------------------------------------------: |
| laptop   |                     80 / 363 ms |                                     82 / 1,033 ms |
| cable    |                    526 / 307 ms |                                      835 / 576 ms |
| silla    |                     38 / 335 ms |                                       38 / 717 ms |

`/suministro/catalogo` sin búsqueda devolvió 200 en 237 ms y unos 211 KB de HTML descomprimido. El paginado observado muestra 25 fichas. `publicSearchWhere` cruza palabras con equivalentes español singular/plural y columnas de producto. En la rama técnica un término puede dar coincidencias válidas por compatibilidad, así que un título distinto del término no demuestra un falso positivo. No se midió precisión de resultados ni ranking contra juicios humanos. Relevancia sugerida para una fase aprobada: SKU o número de parte exacto, después nombre/marca, después categoría/descripción, finalmente especificaciones. Medir sensibilidad a sinónimos, acentos y plural, con SKU que incluyan guiones.

La consulta usa COUNT, facetas públicas caché de 300 s, subcategoría, marcas contextuales y listado con OFFSET/LIMIT. Para sesión comercial consulta carrito. En búsquedas técnicas añade ronda por IDs. El número exacto depende de caché, taxonomía, sesión y estrategia de Prisma para relaciones. La ordenación por precio y la condición comercial deben probarse juntas para cuentas con descuento. El catálogo público limita a publicados, fichas por slug exacto y stock observado sujeto a sincronización. Stock no equivale a reserva. Confirmar la política de venta bajo pedido y backorder antes de que el estado de un pedido habilite cobro.

SICODD descubre catálogo completo mediante lectura de inventario/CSV, vincula UPC y clave, conserva agotados y usa fingerprints para actualizaciones selectivas. Hay estado de procesamiento, reintentos, exclusión de fuentes, informes y campo manual protegido. No hubo importación ni conexión durante la auditoría. Usar el kardex para contrastar volumen, freshness, discrepancias de garantías y fallos por familia sin crear stock ficticio. Para duplicación, separar similitud visual, variantes/presentaciones, distintos proveedores y redundancia real. Una URL única y un SKU único no certifican unicidad comercial.

La ficha y PDF tienen procedencia y estructura para garantía, identificadores, fecha de disponibilidad e imágenes. Las pruebas unitarias de PDF, especificaciones y pipeline pasaron. No se verificó visualmente un PDF servido por el sitio ni el recorte de todo el catálogo. Mantener revisión de fondo/transparencia y tamaños en ambos temas con fotos autorizadas, midiendo errores de 404, versión del derivado y omisiones. Validar por separado la nitidez de origen y del resultado procesado.

## 9. SEO, sitemap y URLs públicas

| Observación medida     | Resultado                                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sitemap público        | HTTP 200, XML de 595,487 bytes decodificados, `Cache-Control: public, max-age=0, must-revalidate`, Cloudflare `DYNAMIC` en la muestra.                                                                              |
| Conteo                 | 2,519 entradas y 2,519 URLs únicas. 13 rutas generales, 2,506 fichas, 0 detalles de proyectos. 0 orígenes ajenos.                                                                                                   |
| Forma del slug         | 327 dobles guiones. No se observaron otras anomalías según el patrón de URL examinado. Doble guion admite resolución.                                                                                               |
| Muestra HTTP           | 12 fichas (ocho estratificadas por posición en XML y cuatro del conjunto de doble guion), 12 respuestas 200, 12 canonicals propios, 0 redirects y 0 HTTP 404.                                                       |
| Robots                 | HTTP 200. Referencia a sitemap canónico, reglas de la app y bloque gestionado por Cloudflare. `cf-cache-status: EXPIRED` en la observación inicial del archivo robots.                                              |
| Alternativas de origen | HTTP raíz y HTTPS `www` entregan 200 sin redirigir. Las dos respuestas apuntan al HTTPS raíz mediante canonical. Véase JAN-AUD-033.                                                                                 |
| Recursos sociales      | `/opengraph-image` y `/twitter-image` HTTP 200, `image/png`, 46,133 bytes cada uno. Manifest HTTP 200 con tipo de contenido de manifest.                                                                            |
| Metadata pública       | Las páginas informativas muestreadas tienen un H1, descripción, canonical y Open Graph. Inicio publica origin como canonical. El registro privado para indexación tiene header noindex pero meta heredada distinta. |
| Publicados/archivados  | 2,506 URLs publicadas observadas leídas desde XML. Total de registros por estado, incluidos archivados, **NOT_VERIFIED**.                                                                                           |

La discrepancia histórica se explica en parte por la diferencia de revisión: la rama auditada tiene un generador con catálogo y proyectos, y el XML productivo contiene catálogo. No se encontró sitemap estático alternativo versionado. Artefactos antiguos, purgas, redirecciones del edge y el informe original no se pudieron verificar. `lib/seo.ts` centraliza canonical, Open Graph y fallback de origen. `/suministro/catalogo/[slug]` usa `notFound()` para fuera de alcance y selección publicada; el sitemap no emite `DRAFT`/ARCHIVED por diseño. No se probó despublicación real.

No reescribir los slugs que ya resuelven sólo por formato. Comparar las URLs reportadas previamente con código, inventario, edge y buscadores. Puede conservarse sitemap dinámico con señal de degradación y caché controlada. Cuando el volumen lo exija, separar catálogo por lotes y expandir mediante índice. Tratar paginación, facetas y canonical como contrato de descubrimiento. Google admite hasta 50,000 URLs o 50 MB sin comprimir por sitemap individual. [Guía de sitemaps de Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

## 10. Experiencia visual, accesibilidad y rendimiento web

**Flujo comprobado.** En registro se abrió el menú con Enter, se aplicó night, Escape cerró el menú y devolvió el foco, y datos sintéticos en los campos locales permitieron avanzar al paso dos. Se interceptó toda solicitud de escritura, analítica y origen externo. No hubo envío, sesión comercial ni WhatsApp. Se comprobó `reduced-motion: reduce` en esa sesión. La interacción pasó con consola sin errores de página y sin fallos HTTP observados. El solapamiento reapareció al inspeccionar el paso dos en ambos temas.

| Superficie                                                               | Alcance visual                                                                                    | Resultado                                                                                                                             |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio y catálogo                                                        | Chromium, 320/360/390/768/1280/1920 px. Vista inicial, jerarquía de títulos y controles visibles. | Sin overflow horizontal global. Quedan foco avanzado, modales privados, gestos táctiles y navegación completa del catálogo.           |
| Registro                                                                 | Mismos seis anchos. neutral y night, paso siguiente, captura temporal y DOM.                      | Leyenda/ayuda se superponen. Campos del primer paso alcanzables en muestra móvil. Tercer paso y envío end-to-end no ensayados.        |
| Encabezado                                                               | 390×844, night, scroll 320 px, menú por teclado y captura.                                        | Sticky a y=0, 68 px de altura, blur 16 px. Etiquetas y logo legibles en esa muestra. Contraste WCAG sobre todos los fondos no medido. |
| Acceso, carrito, legales, contacto, diagnóstico, laboratorio y proyectos | Inspección pública puntual de render y título/metadata.                                           | Contenido presente. Login, errores, envío, estados de cuenta y recuperación no ensayados.                                             |

**MEASURED.** Build aislado produjo 111 archivos JS con 1,396,871 bytes sin comprimir, 35 CSS con 338,816 bytes y 30 WOFF2 con 299,772 bytes en `.next/static`. Total de artefactos, no carga de una página. Una visita a registro en Chromium de escritorio, con tiempos observados antes de cambiar anchos y tráfico restringido, registró un candidato LCP de **3,316 ms** y CLS observado de **0** durante la ventana capturada. Una visita de interacción móvil registró Resource Timing de **144,378 bytes JS**, **20,615 CSS**, **104,360 fuentes** en tamaños codificados de recursos completados. Los bloqueos y el orden de navegación limitan comparabilidad de esos valores.

**ESTIMATED.** Fuentes locales, hero y ASCII, blur sticky y galerías contribuyen de forma distinta a la ruta crítica. Los carruseles usan hooks de visibilidad/pausa y hay reglas reduced-motion en componentes editoriales. JS y CSS del sitio se dividen por ruta. No se atribuye lógicamente el LCP a un recurso sin trace. Verificar zoom, contraste efectivo sobre fondos, navegación y foco de modal, animación durante interacción, inputs y error asociado al campo.

**NOT_MEASURED.** INP, p75 de Core Web Vitals real, CrUX, percentiles de tráfico, CPU móvil de gama baja, bytes totales por ruta y duración completa de recursos con terceros. Medir con Lighthouse/trace reproducible en staging y telemetría de campo agregada siguiendo la política de medición. Separar laboratorio de tráfico real. [Referencia de Web Vitals](https://web.dev/articles/vitals).

## 11. Sistemas comerciales, Project Room y propuestas

**Carrito y pedidos.** Existe selección para visitante y persistencia para cuenta aprobada. La cotización guarda ficha, cantidades, stock y precios en snapshot. Recuperación e idempotencia base usan lock por cuenta y restricciones parciales. Conversión a pedido y PDF trabajan sobre referencia y cuenta. La secuencia de aprobación manual permite revisar entrega, vigencia y existencia. La app no muestra una reserva de stock transaccional. Se deben ensayar pedidos repetidos, productos despublicados, precios que cambian y múltiples miembros de cuenta.

**Pagos.** Mercado Pago separa credenciales por modo; crea intentos con monto recalculado desde líneas y llave de idempotencia. El webhook verifica firma, deduplica recepción y reconcilia directamente con el proveedor. SPEI emite cotización/documento con vencimiento, y reportar o adjuntar no equivale a pago conciliado. La conciliación necesita revisión humana. El sistema registra eventos y auditoría de descargas. Faltan verificación de entorno, estados inciertos entre canales, manejo de intentos heredados y separación de notas. Antes de ampliar cobros, decidir vigencia, FIFO de confirmación, devoluciones y reconciliación bancaria. No se consultaron datos bancarios ni se hizo transacción.

**Project Room y Proposal Studio.** DRAFT tiene fuente Markdown, AST, checkpoints, edición optimista por hash/versión y validación. Compartir construye la versión cerrada, snapshot de parámetros comerciales y manifest de assets con SHA-256, y cambia a SENT. La apertura autorizada registra VIEWED/visor. Las acciones permiten selección de alternativa, comentarios, CHANGES_REQUESTED, ACCEPTED o DECLINED según la máquina en `proposal-state.ts`. Las revisiones nuevas permiten conservar el documento anterior. Existen expiración, rotación, borrado lógico de acceso, preview/simulación y validación de alternativas, cronogramas e importes. La aceptación congela datos de documento, selección y hashes en `ProposalAcceptance` y añade trazabilidad. Hay ruta de legado para revisiones anteriores que merece una matriz de compatibilidad.

En la revisión estática el DTO público excluye costos internos, pero se debe afirmar esa propiedad también sobre HTML, RSC, PDF, logs y varias clases de asset. Las pruebas unitarias en este corte cubren parser, DTO, freeze, aceptación, acceso y storage. Los E2E de invitación, revisión locked, preview sin persistencia y aislamiento están definidos. No se crearon propuestas ni se cambiaron estados para esta auditoría. Pruebas pendientes: dos editores en paralelo y conflicto visible, activación/revocación mientras se acepta, vieja versión pública frente a cambio de precio/costo y cruce de tokens/activos con dos proyectos.

**Proyectos.** La infraestructura de campos `isPublic`, slug y resumen existe. La presentación permite A) publicar casos reales documentados si hay permisos, B) ajustar el texto a metodología mientras falte evidencia, C) ampliar cada caso con necesidad, implementación, resultado verificable, límites de difusión y assets autorizados. En las etapas A/C, una decisión editorial debe distinguir cliente identificable, caso anónimo y material privado. El vínculo de proyecto con propuestas privadas no otorga permiso de publicación.

## 12. Gmail OAuth y notificaciones

El flujo es server-side, con `openid`, `email`, `profile` para identificar la cuenta y `gmail.send` para correo. La única autorización Gmail observada es envío. Usar `profile` sólo si se conserva el nombre para el estado de conexión. State/nonce fuertes, expiración, consumo atómico y vínculo a sesión, verificación de audiencia, identidad y cuenta admitida; reconexión puede conservar el secreto anterior bajo comprobaciones. El vault cifra refresh token con AES-256-GCM y AAD de contexto. Desconexión intenta revocar y elimina el acceso local. Se contemplan estados del proveedor, error permanente y `invalid_grant`, con SMTP como modo heredado. [Scopes oficiales de Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes).

Hay worker continuo en Compose, scripts de despacho, reportes, previews y timer heredado. Outbox reclama con lock sin esperar filas ya reclamadas, registra intentos y usa demoras crecientes. Mantener alerta por edad de cola, dead-letter, pérdida de proveedor, circuit breaker y diferencias entre “registrado”, “encolado” y “enviado”. `prune-email-outbox.ts` estimaría SENT de más de 30 días y DEAD de más de 90 días y sólo borra con `--apply`; ejecución, retención efectiva y automatización no verificadas. Proteger datos del contenido, adjuntos y resultados de error.

`/aplicacion` y aviso de privacidad describen que se usa Google para enviar correo administrativo, no para leer mensajes. `/terminos` remite a privacidad y contempla proveedores. Son consistentes con el alcance `gmail.send` del código. Revisar la coherencia operativa de privacidad con WhatsApp, analítica propia, GA/GTM y retención. La observación pública de dichas páginas demuestra publicación, no conexión. No hubo OAuth, autenticación Google ni correo de prueba.

## 13. Infraestructura, operación y mantenimiento

Compose separa web, base, imagen, importación, expiración de pagos y correo. El servicio web de producción es standalone, UID/GID 1001, raíz sólo lectura, puerto loopback y tmpfs para caché Next. La base y el servicio de imágenes tienen healthchecks específicos. PostgreSQL tiene volumen, imágenes accesibles en RO desde web y volúmenes dedicados para propuestas y documentos. Web y DB declaran 512 MiB cada uno, worker de imágenes 1 GiB y remoción de fondo 3 GiB. Revisar presión de CPU/memoria/swap durante importaciones, timeouts de archivos, leases obsoletos, pinning por digest y SBOM separado Node/Python. Las dependencias Python están fijadas en `services/background-removal/requirements.txt` y el modelo tiene revisión configurable. No se verificaron wheel/image, modelo en ejecución ni avisos del artefacto Python.

Scripts Ubuntu implementan verificación, build, migración, creación de respaldo, rollback por código y restauración. El backup cifra fuera del repo de código en el camino con age. Debe corregirse el flujo de respaldo local que entra al contexto Docker. Separa producción de Docker local, conservación de volúmenes e inicializador de permisos. `db:bootstrap` concatena migración, backfill y seed y requiere revisar sus efectos antes de una release. La restauración se valida sobre una instalación distinta. El código no acredita ni salud de workers, ni migraciones desplegadas, ni RPO/RTO.

Monitoreo recomendado para una fase autorizada. Ejecutar smoke de pocas rutas, health de conexión, último éxito por worker, edad de cola, errores de Google/MP, volumen y deriva de base, número de fichas/sitemap y estado de backup/restauración. Correlacionar por identificadores y marcas temporales sanitizados. Conservar logs operativos fuera de entornos de acceso público. La evidencia pública confirma Cloudflare, HSTS y respuesta HTTP sin redirección en la portada. Quedan sin comprobar WAF, sanitización de cabeceras y timers Ubuntu.

**Mantenimiento de dependencias.** Separar web standalone, imagen de operaciones, herramientas de desarrollo, servicio Python y backend legado. Priorizar parches Next y librerías que procesan entrada/raster. Confirmar alcance de SMTP y dependencias transitivas por el bundle y cada worker. Para avisos de herramientas de Windows relegados a dev/build, limitar exposición de servidores de desarrollo y separar ejecución de PRs sin confianza. Hacer upgrades reproducibles con lockfile y validaciones por capa. Evitar downgrades automáticos de Prisma. El diagnóstico de npm del 1 de diciembre se registra aparte de la seguridad comprobada del host.

## 14. Funcionalidades futuras

Esta sección evalúa posibilidades. Todas las entradas tienen estado **FUTURE_OPPORTUNITY** y requieren una decisión antes de implementarse.

### JAN-AUD-027 · Herramientas técnicas · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** Laboratorio es editorial y ya tiene navegación, metadata y lenguaje visual reutilizables. Proponer `/laboratorio/herramientas` y `/[slug]` con un registro tipado para nombre, slug, versión de fórmula, supuestos, etiquetas y metadata.  
**Causa y oportunidad.** Un primer grupo convierte intención técnica en una decisión útil. Empezar por capacidad, redundancia RAID, TB/TiB y pérdida utilizable, con advertencias sobre fallos soportados y backup. Seguir con potencia/energía, capacidad de infraestructura, comparadores y guías con fuentes.  
**Solución y dependencias.** Lógica pura y testeable, inputs con unidades y redondeos explícitos. Cómputo local, ruta SSR con guía/metadata y cliente acotado, sin dependencia de datos privados.  
**Riesgo.** Supuestos incorrectos, conversiones, uso fuera de escala.  
**Aceptación.** Fixtures revisados por responsable técnico, entradas inválidas y valores extremos tratados, URL compartible, teclado, móvil, legibilidad sin JS y sin persistir datos por defecto.

### JAN-AUD-028 · Arte generativo y experimentos · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** Ya existen hero y animaciones ASCII en inicio, recursos estáticos y pruebas de estabilidad. No existe galería ni ruta individual detectada. Proponer `/laboratorio/experimentos` y `/[slug]`.  
**Causa y oportunidad.** Separar piezas creativas de la ruta crítica de comercio. Ofrecer ASCII, Canvas, WebGL, partículas o geometrías como experiencias optativas.  
**Solución y dependencias.** Catálogo editorial con autoría, licencia, descripción alternativa, cartel OG estático y fallback. Motor por pieza cargado bajo demanda, pausa fuera de vista, control de densidad/píxeles y recuperación tras pérdida de contexto WebGL. Sólo obras propias o autorizadas.  
**Riesgo.** CPU, batería y fallos GPU en móvil.  
**Aceptación.** URL comparte mensaje y vista previa, fallback funciona con JS/GPU restringidos, contexto recupera o degrada, reduced motion disponible y licencia comprobable.

### JAN-AUD-029 · Arte estacional · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** Temas neutral/night, infraestructura de ASCII y ajustes de otros módulos existen. No se encontró un gestor general de flags ni decoraciones estacionales.  
**Causa y oportunidad.** La temporada puede adoptar identidad JANVIER sin modificar navegación, SEO ni superficie privada.  
**Solución y dependencias.** Configuración tipada `OFF`, `AUTO`, `MANUAL` con zona horaria, ventanas, intensidad, versión y vista previa privada. Calcula fechas en servidor. Capa decorativa no interactiva, invisible a lector de pantalla, fuera de impresión y rutas privadas, fallback estático para reduced motion. Árbol ASCII incremental y nieve opcional con presupuesto de CPU y apagado inmediato.  
**Riesgo.** Distracción, solapamiento, CLS y fatiga. Mantener calendario, tema y pruebas al cambiar piezas implica mantenimiento recurrente.  
**Aceptación.** Límites de calendario reproducibles, OFF sin descargar animación, modo manual y previsualización independiente, temas/móvil verificados, sin desplazar contenido.

### JAN-AUD-030 · Private Office y finanzas · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** Hay OWNER, auditoría, storage privado, PDF de salida y cifrado de settings. No existe dominio personal ni parser de extractos. Los módulos comerciales no son una frontera de privacidad personal suficiente.  
**Causa y oportunidad.** Un libro personal ayuda si conserva procedencia, precisión y separación frente a comercial.  
**Solución y dependencias.** Montar frontera OWNER exclusiva, comprobada en servidor con autenticación reforzada, sesión de corta vida, servicio/rol de BD y almacenamiento privados separados, llaves y retención propios. Importación local PDF/CSV/XLSX con límite, cuarentena, hash y adaptadores versionados. Revisar extracción/OCR con datos sintéticos. CSV/XLSX se tratan como datos, las fórmulas/macros quedan inertes. Normalizar cuenta, moneda, fechas, signo, importe exacto, referencia de origen, importación y página/fila.  
**Impacto y riesgo.** Dedupe por hash de archivo y clave lógica con revisión de colisiones. Detectar transferencias internas por par sin borrar movimientos. Conciliar con saldo inicial/final y revisiones humanas. Luego categorías, obligaciones, presupuestos, deudas, patrimonio y proyección explícitamente hipotética. Incompatibilidad de formatos, identificación errónea y fuga son riesgos de alto impacto.  
**Aceptación.** ADMIN/EDITOR/clientes/invitados quedan fuera; fixtures de reimportación no duplican, saldo y divisa coinciden, se puede corregir una extracción sin perder historial y el restore privado conserva hashes/permisos.

### JAN-AUD-031 · Expediente fiscal SAT · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** CSF de registro y PDF/comprobante SPEI pueden aportar patrones de almacenamiento y descarga. No hay expediente fiscal personal ni conexión SAT.  
**Causa y oportunidad.** Conviene modelar por ejercicio, periodo y obligación, con versiones original/complementaria y documentación revisable.  
**Solución y dependencias.** Usar la frontera OWNER del Office, registro de fuente y hash, importación local segura de XML/PDF, sin DTD ni acceso de red desde el parser. Guardar declaración, acuse, CFDI, línea de captura, pagos y evidencia como objetos separados con permisos y retención. Importe, vencimiento y vigencia son campos vinculados, no deducidos de la mera existencia de un PDF. Alertas configurables por calendario y estado, sin información sensible en notificación.  
**Riesgo.** Confundir acuse con pago o duplicar obligaciones complementarias. El resultado automatizado necesita revisión profesional cuando corresponda.  
**Aceptación.** Con datos ficticios, una declaración presentada con importe, línea vencida, pago reportado y pago conciliado se distinguen. Subir comprobante no confirma pago. Histórico de complementarias y conciliación son auditables.

Máquina sugerida, con estado de presentación, exigibilidad y pago registrados por separado:

| Estado                                                 | Evidencia o transición                                                                                           |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `PENDIENTE` → `PRESENTADA`                             | Acuse registrado y fecha revisada.                                                                               |
| `PRESENTADA` → `SIN_PAGO_REQUERIDO` / `PAGO_PENDIENTE` | Decisión según obligación revisada, importe y línea si aplica.                                                   |
| `PAGO_PENDIENTE` → `PAGO_REPORTADO`                    | Pago anotado por propietario o se adjunta evidencia, todavía pendiente de conciliación.                          |
| `PAGO_REPORTADO` → `CONCILIADA`                        | Persona autorizada verifica importe, referencia, fecha y evidencia externa a la mera presencia del archivo.      |
| `VENCIDA` / `REQUIERE_REVISION`                        | Vencimiento sin cierre comprobado o evidencia inconsistente. La corrección mantiene estado anterior en bitácora. |

### JAN-AUD-032 · Automatización de despliegues vía SSH · P3 · FUTURE_OPPORTUNITY

**Descripción y evidencia.** Windows tiene scripts locales y Ubuntu scripts de deploy/restore/rollback. No se encontró pipeline de release versionado ni ejecución SSH desde Windows aprobada en esta tarea.  
**Causa y oportunidad.** Operaciones repetitivas pueden volverse trazables y comprobables.  
**Solución y dependencias.** Primero SHA/digest, build reproducible, backup fuera del contexto y restore. Luego SSH con host key fijada, credencial de mínimo privilegio en vault, comando remoto acotado, preflight de espacio/branch/estado, registro de revisión y confirmación del operador antes de promoción. Separar inventario/plan de ejecución y conservar rollback de código compatible con esquema.  
**Riesgo.** Automatizar una acción irreversible o dirigirla al host equivocado.  
**Aceptación.** Staging con comandos de solo lectura y release de prueba aprobada. Auditoría de salida redactada, detección de divergencia y recuperación ensayada sin tocar datos reales.

## 15. Matriz de riesgos y oportunidades

Prioridad de atención: P0 crítico o de verificación inmediata, P1 impacto significativo, P2 mejora o deuda relevante, P3 evolución. Esfuerzo ordinal de XS a XL, sin duración prometida. **Migr.** puede indicar cambio de esquema o datos. **Ext.** indica coordinación/configuración de terceros o de host. **Aprobación** identifica la decisión concreta. **Rollback** se refiere a la solución propuesta.

| ID  | P / estado             | Impacto o resultado                         | Esfuerzo | Riesgo de cambio | Dependencia                      | Migr.                       | Ext.                   | Aprobación                    | Rollback                                   |
| --- | ---------------------- | ------------------------------------------- | -------- | ---------------- | -------------------------------- | --------------------------- | ---------------------- | ----------------------------- | ------------------------------------------ |
| 001 | P0 CONFIRMED           | Next en rango crítico                       | M        | Alto             | Artefacto, compatibilidad        | No                          | Host                   | Parche y release              | Imagen compatible, evitar versión afectada |
| 002 | P1 CONFIRMED           | Spam/deduplicación                          | M        | Medio            | Origen confiable, cola           | Sí                          | Turnstile              | Clasificación y fallback      | Apagar por ruta, conservar eventos         |
| 003 | P1 ARCHITECTURAL_RISK  | Consistencia de cobro                       | L        | Alto             | Reglas y sandbox                 | Probable                    | MP/banco               | Vigencia, bloqueo y reembolso | Desactivar método, reconciliar             |
| 004 | P1 CONFIRMED           | Nota privada expuesta                       | S        | Medio            | Campos y auditoría               | Probable                    | No                     | Históricos y mensaje público  | Mantener campo interno sin publicar        |
| 005 | P1 CONFIRMED           | Señal de identidad pública                  | M        | Medio            | UX de invitado                   | Posible                     | Correo                 | Política de verificación      | Feature flag sin señal pública             |
| 006 | P1 CONFIRMED           | Límites tardíos de cargas                   | M        | Medio            | Proxy y contratos                | No                          | Posible proxy          | Tamaños y formatos            | Ajustar umbrales                           |
| 007 | P1 ARCHITECTURAL_RISK  | Registro atascado y acceso                  | M        | Alto             | Correo, storage                  | Probable                    | Correo                 | Rescate de pendientes         | Revertir interfaz, conservar eventos       |
| 008 | P1 ARCHITECTURAL_RISK  | Permisos y MFA                              | L        | Alto             | Matriz de roles                  | Sí                          | Posible IdP            | Capacidades/recuperación      | Excepción controlada con expiración        |
| 009 | P1 NOT_VERIFIED        | Identidad y deriva del host                 | S        | Bajo             | Read-only productivo             | No                          | Host                   | Acceso/operador               | Retirar colector                           |
| 010 | P1 CONFIRMED           | Respaldos en build context                  | S        | Medio            | Docker y rutas                   | No                          | Host                   | Inventario y manejo de capas  | Mantener backup fuera                      |
| 011 | P1 NOT_VERIFIED        | Recuperación de datos                       | M        | Medio            | Copias, storage y claves         | No                          | Destino                | RPO/RTO y custodia            | Volver al backup previo validado           |
| 012 | P1 CONFIRMED           | Dependencias directas/CLI                   | M        | Medio            | SBOM y lockfile                  | No                          | Registry               | Revisión por target           | Artefactos validados                       |
| 013 | P2 CONFIRMED           | Disponibilidad coherente                    | S        | Medio            | Semántica comercial              | No                          | No                     | Estados cotizables            | Revertir filtro                            |
| 014 | P2 PARTIALLY_CONFIRMED | Latencia y relevancia                       | L        | Medio            | Dataset representativo           | Posible                     | No                     | Objetivos y ranking           | Conservar búsqueda previa                  |
| 015 | P2 CONFIRMED           | Slugs uniformes                             | S        | Medio            | Listado de URLs                  | Sólo si se cambia histórico | No                     | Política de URL               | Alias permanentes                          |
| 016 | P2 NOT_REPRODUCED      | 404 histórico                               | S        | Bajo             | Listado externo                  | No                          | Posible Search Console | Acceso a evidencia            | Sólo medición                              |
| 017 | P2 ARCHITECTURAL_RISK  | Sitemap coherente y visible                 | M        | Medio            | SEO y edge                       | No                          | Posible                | Rutas indexables              | Recuperar XML válido                       |
| 018 | P2 CONFIRMED           | Credibilidad de proyectos                   | M        | Medio            | Casos autorizados                | Si amplía ficha             | Clientes               | Publicación por caso          | Ocultar ficha/despublicar                  |
| 019 | P2 CONFIRMED           | Promesa de Laboratorio                      | XS       | Bajo             | Copy real                        | No                          | No                     | Enfoque editorial             | Revertir copy                              |
| 020 | P2 ARCHITECTURAL_RISK  | Privacidad y medición                       | M        | Medio            | Política, WhatsApp, datos        | Posible                     | GA/GTM                 | Alcance y retención           | Apagar medición optativa                   |
| 021 | P2 ARCHITECTURAL_RISK  | Entrega y recuperación de cola              | M        | Medio            | Worker, idempotencia y proveedor | Posible                     | Correo                 | Entrega incierta/retención    | Revertir worker sin perder cola            |
| 022 | P2 CONFIRMED           | Gate de calidad consistente                 | XS       | Bajo             | Formato y CI                     | No                          | CI opcional            | Alcance de PR                 | Reversión del PR                           |
| 023 | P2 CONFIRMED           | Legibilidad del registro                    | S        | Bajo             | CSS/editorial                    | No                          | No                     | Aceptación visual             | Revertir módulo CSS                        |
| 024 | P2 TECHNICAL_DEBT      | Rotación y OAuth                            | M        | Alto             | Vault y recovery                 | Posible                     | Google                 | Llaves/continuidad            | Llave anterior durante transición          |
| 025 | P2 ARCHITECTURAL_RISK  | Segregación heredada                        | M        | Medio            | Inventario de host               | No                          | Host                   | Conservación de datos         | Mantener copia separada                    |
| 026 | P2 NOT_VERIFIED        | Calidad real de catálogo                    | M        | Bajo             | Agregados de solo lectura        | No en análisis              | Proveedor              | Muestra y criterios           | Sólo medición                              |
| 027 | P3 FUTURE_OPPORTUNITY  | Herramientas útiles                         | M        | Bajo             | Responsable técnico              | No inicial                  | No                     | Fórmulas y unidades           | Ocultar ruta                               |
| 028 | P3 FUTURE_OPPORTUNITY  | Experimentos compartibles                   | L        | Medio            | Autoría y rendimiento            | No inicial                  | Posible CDN            | Arte/licencia                 | Ocultar pieza                              |
| 029 | P3 FUTURE_OPPORTUNITY  | Temporadas configurables                    | M        | Medio            | Temas y calendario               | Posible                     | No                     | Fechas e intensidad           | OFF                                        |
| 030 | P3 FUTURE_OPPORTUNITY  | Finanzas personales                         | XL       | Alto             | OWNER, cifrado, dominio          | Sí, aislada                 | No inicial             | Frontera y retención          | Deshabilitar acceso, conservar vault       |
| 031 | P3 FUTURE_OPPORTUNITY  | Expediente SAT privado                      | XL       | Alto             | Office y revisión fiscal         | Sí, aislada                 | No inicial             | Política de conciliación      | Deshabilitar módulo                        |
| 032 | P3 FUTURE_OPPORTUNITY  | Releases reproducibles vía SSH              | L        | Alto             | Staging, backup, digest          | No                          | Host/CI                | Operador, host, permisos      | Mantener camino manual                     |
| 033 | P1 CONFIRMED           | HTTP sirve contenido y `www` duplica origen | S        | Medio            | Cloudflare, hosts y webhooks     | No                          | Edge                   | Origen y regla canónica       | Restaurar regla por host                   |

**Diez riesgos para revisar primero.**

1. **001** Next.js afectado en el artefacto de la rama.
2. **010** Respaldos privados potencialmente incluidos al construir imágenes de operaciones.
3. **033** Portada servida por HTTP.
4. **003** Transiciones e intentos de pago entre canales.
5. **004** Nota interna visible en la cuenta de cliente.
6. **002** Spam y duplicidad de solicitudes.
7. **005** Señal pública de existencia de cuenta.
8. **006** Comprobación de carga y límites posterior al parseo.
9. **009** SHA, imagen y esquema productivos sin correlación verificada.
10. **008** Permisos de alto impacto sin MFA de aplicación.

**Diez oportunidades que se pueden ordenar después del riesgo urgente.**

1. **014** Mejorar relevancia y latencia de búsqueda técnica.
2. **013** Hacer que filtros y disponibilidad reflejen decisiones comerciales.
3. **017** Hacer observable el contrato sitemap/canonical/estado.
4. **018** Acreditar el trabajo con casos reales autorizados.
5. **027** Lanzar una calculadora útil y verificable.
6. **028** Galería de experimentos con rutas y fallback.
7. **029** Arte estacional con apagado inmediato.
8. **030** Private Office con libro financiero aislado.
9. **031** Expediente de obligaciones, evidencias y conciliación.
10. **032** Release vía SSH con control operativo verificable.

## 16. Roadmap de implementación propuesto

| Fase                      | Alcance y dependencia                                                                                                                                                                      | Separación y reversión                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| A. Seguridad inmediata    | Autorizar inventario productivo, parches 001/012, aislar backups 010 y cerrar la redirección HTTPS 033. Obtener evidencia de 009/011. El P0 adelanta esta fase al orden temático original. | Release de dependencias con smoke, backup fuera de contexto y artefacto compatible. Redirección independiente de la release. |
| B. Entrada confiable      | Contacto/diagnóstico con Turnstile, idempotencia, carpeta SPAM, métricas, y límites públicos 002/005/006. Aprobar recuperación 007 como subfase.                                           | Activación por ruta. Conservar datos y clasificación al revertir proveedor.                                                  |
| C. Integridad comercial   | Separar notas, definir transiciones de pedido/pago y disponibilidad. Evaluar permisos y MFA en paralelo con recuperación previamente definida.                                             | Cambios de DTO y banderas de pago separados. Conciliar pendientes antes de cambiar proveedor o estado.                       |
| D. SEO y rendimiento      | Resolver evidencia histórica, observar sitemap y canonicals. Medir búsquedas y SQL, cerrar prioridades 014–017/026.                                                                        | Cambios de URL, query y caché desplegables por separado. Conservar aliases e índices reversibles.                            |
| E. UX y credibilidad      | Arreglar registro, revisar foco y responsive. Ajustar proyectos y Laboratorio al contenido real y publicar casos autorizados.                                                              | CSS, accesibilidad, copy y fichas en revisiones separadas.                                                                   |
| F. Laboratorio            | Herramienta inicial con fórmulas. Experimentos y galerías por rutas. Arte estacional con flag e intensidad.                                                                                | Cada pieza optativa tiene fallback y se deshabilita sola.                                                                    |
| G. Private Office         | Diseñar frontera, enrolamiento OWNER y restore. Lector de archivos y conciliación de finanzas. Expediente SAT se habilita después.                                                         | Servicio, storage y DB de dominio separados. Revertir acceso sin retirar documentos ni contaminar comercio.                  |
| H. Operación automatizada | Staging, CI y SSH acotado. Tras demostrar backup y release/rollback, automatizar la promoción y señales operativas. Medición esencial empieza en A.                                        | Conservar el procedimiento manual validado y un punto de control por release.                                                |

Fases y prioridades esperan autorización. Todo cambio debe tener una prueba de aceptación y un rollback documentado. Los cambios de datos o seguridad se implementan con alcance independiente del rediseño visual.

## 17. Validaciones y limitaciones

### Ejecutadas

| Validación                                                     | Resultado                                                                                                                                                                                                                     | Duración / alcance                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git local y `git ls-remote`                                    | Rama/HEAD, limpio al inicio, 0/0 respecto a remoto, etiqueta visible.                                                                                                                                                         | Consultas de segundos, sin mutación de referencias.                                                                                                                                                                                                                                                                                           |
| Copia temporal desde `git archive HEAD`                        | Source exacto más dependencias ya presentes copiadas. Sin archivos de entorno privados.                                                                                                                                       | Preparación aproximada de 10 s; no hubo instalación.                                                                                                                                                                                                                                                                                          |
| `npm run prisma:generate`                                      | PASS, cliente 7.10.0.                                                                                                                                                                                                         | 359–399 ms de generación. Sólo artefactos temporales.                                                                                                                                                                                                                                                                                         |
| TypeScript `tsc --noEmit --incremental false` y `npm run lint` | PASS / PASS.                                                                                                                                                                                                                  | 10.00 s y 12.61 s en repetición aislada.                                                                                                                                                                                                                                                                                                      |
| `npm run format`                                               | FAIL, siete archivos de código/pruebas reportados.                                                                                                                                                                            | 5.32 s. Se conservaron los siete archivos.                                                                                                                                                                                                                                                                                                    |
| `npm run test`                                                 | PASS, 54 archivos y 214 tests.                                                                                                                                                                                                | 3.63 s reportados por Vitest. PostgreSQL remoto, proveedor y correo excluidos de la ejecución.                                                                                                                                                                                                                                                |
| `npm run build`                                                | PASS. 46 páginas estáticas generadas, salida standalone y rutas dinámicas identificadas.                                                                                                                                      | Compilación 12.8 s, TypeScript 8.5 s, prerender 1.44 s, más recolección de datos/traces. Aviso de nueva versión Prisma; sin actualización.                                                                                                                                                                                                    |
| `npm audit --package-lock-only --json`                         | 21 paquetes reportados, código 1.                                                                                                                                                                                             | Lockfile, no ejecuta fix.                                                                                                                                                                                                                                                                                                                     |
| `npm audit --omit=dev --package-lock-only --json`              | 11 en raíz y 13 en legado, código 1.                                                                                                                                                                                          | Lockfiles por separado, sin afirmar exposición de todos los avisos.                                                                                                                                                                                                                                                                           |
| Playwright `test --list`                                       | 55 casos en 23 archivos.                                                                                                                                                                                                      | Enumeración, 3.69 s en la invocación.                                                                                                                                                                                                                                                                                                         |
| Playwright Chromium en dominio público                         | 12 rutas con contenido/status 200 y sin errores `pageerror` ni 4xx/5xx de los recursos permitidos en esa pasada. Geometría de 6 anchos en inicio/catálogo/registro. Interacción night y teclado. Se confirma el solapamiento. | Navegador integrado ausente; Chromium local disponible. Navegación secuencial, sin métodos mutadores, service workers, analítica, prefetch ni terceros. Captura temporal revisada y retirada. Un primer intento de selector sensible a encoding y un intento de alternar tema en ancho desktop se repitieron corrigiendo el script de prueba. |
| GET/HEAD públicos SEO, seguridad y búsqueda                    | Sitemap/robots/health, 12 fichas, 6 consultas, portada por esquemas/hosts, recursos OG/manifest y cabeceras.                                                                                                                  | Pausas ~650 ms entre GET principales, sin rastreo masivo ni navegación de áreas privadas.                                                                                                                                                                                                                                                     |

**Omitidas.** E2E del repositorio que autentican, crean registros o mutan estados; Docker local sin daemon disponible y sin evidencia de PostgreSQL desechable preparado. El entorno de pruebas tenía un destino de DB sintético e inaccesible. Ninguna migración fue ejecutada. Tampoco se hicieron `EXPLAIN ANALYZE`, consultas a la base pública, escaneo de hosts, reproducción de avisos de seguridad, cargas/enlaces productivos, OAuth, correo, pruebas de tarjeta/SPEI, conexiones SICODD, visita a documentos privados, restore, publicación, configuración de servicios ni medición de campo. No se generó cobertura porcentual. Test unitario con mock no equivale a verificación del proveedor. Las cifras observadas de navegador no equivalen a Lighthouse completo.

## 18. Decisiones que requiere el propietario

1. Quién puede obtener SHA/digest, versión Next y esquema aplicado del host por acceso de solo lectura. Qué ventana se autorizaría para un parche y quién valida la redirección HTTPS en Cloudflare.
2. Qué operaciones corresponden a OWNER, ADMIN y EDITOR, quién custodia recuperación MFA y si hay una barrera de acceso externa.
3. Política de spam, revisión, retención, canal si Turnstile falla, y qué notificaciones pueden esperar recuperación humana.
4. Qué texto de conciliación puede ver el cliente, quién lo decide y cómo se manejan notas históricas.
5. Cuándo un pedido admite venta sin stock, qué política aplica entre pago pendiente en un canal y uso del siguiente, quién concilia y cómo se autoriza un reembolso.
6. Qué archivos fiscales/comerciales necesita el registro en realidad, cuándo se recolectan y por cuánto tiempo.
7. Qué objetivo de latencia, relevancia, vigencia del inventario e informe de calidad se usará. Obtener muestra del anterior informe SEO.
8. Qué proyectos pueden publicar marca, fechas, alcance, capturas y resultados sustentados. Definir primera herramienta de Laboratorio.
9. Qué información viaja a WhatsApp, qué medición es opcional y cómo se administra su ciclo de vida.
10. Destino de backups, RPO/RTO, evidencia de restauración, inventario legado y operador de despliegue.
11. Si se desea Private Office, quién será el único propietario autorizado y quién valida criterios de conciliación/documentos fiscales. Definir separación en infraestructura antes de recopilar archivos.

## 19. Recomendación final

Obtener un inventario autorizado de la imagen activa y preparar el parche de Next.js. En la misma etapa de seguridad, separar respaldos del contexto de build y redirigir al origen HTTPS canónico. Atender enseguida notas privadas, estados de pago y control antispam. El problema visual del registro admite una revisión pequeña independiente que preserve la identidad editorial. Para SEO, repetir los casos históricos antes de tocar URLs válidas. Priorizar medición y contratos de negocio antes de ampliar Laboratorio, arte o módulos financieros.

**Estado final del árbol de trabajo** · `git status --short`

```text
?? docs/JANVIER_MASTER_TECHNICAL_AUDIT.md
```

JANVIER MASTER TECHNICAL AUDIT COMPLETED

No se modificó la aplicación.  
No se realizaron despliegues.  
No se ejecutaron migraciones.  
No se enviaron correos.  
La auditoría está lista para revisión y planificación.
