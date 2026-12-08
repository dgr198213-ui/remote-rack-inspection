# Product Requirements — REMOTE RACK INSPECTION

## Producto

Aplicación independiente para pequeñas empresas que solicitan evaluación remota, técnica asistida o inspección presencial de sistemas de almacenaje.

## Usuarios

- Cliente: solicita el servicio y aporta información/evidencias de sus instalaciones.
- Técnico: revisa documentación, solicita información adicional, registra mediciones/observaciones y determina si es necesaria una visita.
- Administrador: gestiona clientes, instalaciones, usuarios y documentación.

## MVP implementado en modo local

- Clientes e instalaciones.
- Expedientes y modalidades de servicio.
- Lista de control de inspección.
- Evidencias fotográficas clasificadas por módulo.
- Observaciones y mediciones.
- Cola técnica y estados.
- Informe imprimible y copia JSON.

## Siguiente incremento de producto

1. Supabase Auth y onboarding de organización.
2. Persistencia PostgreSQL con RLS y pruebas de aislamiento multi-tenant.
3. Storage privado de evidencias.
4. Portal de cliente con asignación explícita de instalaciones/expedientes.
5. Historial de cambios y control de versiones de informes.
6. Generación PDF en servidor y aprobación técnica antes de emitir.
7. PWA/offline con cola de sincronización, conflictos y reintentos.
8. Pruebas automatizadas de dominio, UI y seguridad.

## Fuera de alcance

Certificación automática, cálculo estructural, clasificación automática por IA, validación de capacidad de carga, firma cualificada, facturación y marketplace.

## Criterios de aceptación del MVP

- Crear cliente, instalación y expediente.
- Capturar evidencias vinculadas a módulo y categoría.
- Registrar checklist, observaciones y mediciones.
- Cambiar estado y asignar técnico.
- Consultar cola técnica y buscar expedientes.
- Exportar/importar una copia local y generar informe imprimible.
- Mostrar claramente las limitaciones del modo remoto.

## Restricciones

El modo actual es local y no es multiusuario. No utilizar con datos reales. La clasificación de riesgo es manual. La ausencia de observaciones no equivale a conformidad. Los documentos generados son borradores, no certificados ni validaciones de uso.