# Diseño de Private Office

Propuesta para JAN-AUD-030 y JAN-AUD-031. Alcance exclusivo de diseño. El sitio comercial y Project Room seguirían siendo aplicaciones separadas de la bóveda.

## Acceso y aislamiento

- Servicio independiente con entrada por red privada o un acceso de identidad explícitamente autorizado. La sesión de administración comercial jamás concede acceso automático. Validar OWNER en servidor en cada operación y exigir WebAuthn o MFA equivalente. Reautenticar para exportar datos, eliminar documentos y modificar llaves.
- Base de datos, credencial, almacenamiento, clave de cifrado, copias y alertas separados. Procesar documentos fuera de la aplicación web comercial. Cada documento utiliza una clave de datos protegida por un KMS. El servicio público carece de permisos de lectura sobre la bóveda.
- Sesión corta revocable, cookies seguras y sin dominio compartido, sin indexación ni scripts de medición externos. Servir el documento sólo a través de un endpoint autorizado, con `Cache-Control: no-store`, verificación de integridad y auditoría. El acceso nunca depende de que el identificador sea difícil de adivinar.
- Auditar actor, operación, identificador, fecha y motivo. Evitar importes, RFC, números de cuenta, tokens y contenido de archivos en logs. Monitorizar fallos de autenticación y descargas sin copiar datos personales.

## Entidades propuestas

| Entidad            | Campos y relaciones                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VaultDocument`    | ID, clave de objeto, SHA-256, tipo, tamaño, revisión, fecha de captura y clase de retención. Eventos append-only para versión, lectura y exportación.                                 |
| `FinancialAccount` | ID, titular, institución, moneda y últimos cuatro dígitos. Identificadores bancarios completos cifrados por separado, si son indispensables.                                          |
| `StatementImport`  | Documento, cuenta, periodo, versión de parser, estado, huella del origen y conteos. Un reintento de la misma versión reutiliza el lote.                                               |
| `LedgerEntry`      | Lote, fecha de operación y valor, moneda, importe decimal firmado, saldo opcional, referencia original protegida y posición en la fuente. No deduplicar únicamente por importe y día. |
| `Reconciliation`   | Relaciona uno o varios movimientos con comprobantes. Registra reglas, puntaje, decisión humana y discrepancias sin sobrescribir el movimiento.                                        |
| `TaxObligation`    | Ejercicio, periodo, régimen, tipo de declaración, vencimiento registrado y estado. Conserva el fundamento de cada fecha y revisión.                                                   |
| `TaxFiling`        | Declaración inicial o complementaria, folio, acuse y evidencia de presentación. Las versiones mantienen su vínculo con la obligación.                                                 |
| `TaxPayment`       | Línea de captura cifrada, fecha límite, monto, estado, comprobante, movimientos conciliados y fuente de confirmación.                                                                 |

## Entrada y conciliación

1. Subir PDF, CSV o XLSX a cuarentena privada con límites en el proxy y la aplicación. Validar MIME, firma, número de páginas, filas y límites de expansión. Rechazar archivos protegidos que el flujo no pueda procesar.
2. Parsear en un proceso aislado, con recursos acotados y sin salida de red. CSV/XLSX conservan la fila de origen y se tratan como datos, sin macros, enlaces ni fórmulas ejecutadas. Escapar fórmulas en archivos exportados. Para PDF escaneado, el OCR entrega una propuesta con evidencia visual y confianza por campo.
3. Mostrar las discrepancias antes de registrar los movimientos. Verificar totales y saldos cuando estén disponibles. Las correcciones quedan versionadas. Los vínculos ambiguos requieren revisión.
4. Separar la declaración presentada, el acuse, la línea de captura, el pago reportado y el pago confirmado. Un archivo adjunto por sí solo no acredita el pago. Aceptar solamente estados corroborados por la evidencia o por revisión del propietario. Guardar zona horaria, fuente y última validación de cada vencimiento.

## Dependencias y aceptación

La fase de ejecución requiere decidir proveedor de identidad y recuperación del OWNER, KMS y rotación, residencia y retención de datos, formatos bancarios prioritarios, flujo de revisión fiscal y plan de recuperación independiente. Probar con documentos ficticios acceso de ADMIN y EDITOR, revocación de sesión, lecturas cruzadas, reintentos concurrentes, duplicados reales y legítimos, conciliación parcial, parser de archivos adversos, rotación de clave y recuperación completa de una copia cifrada. Definir con el propietario qué datos son necesarios antes de incorporar documentos o calendarios reales.
