# Seguridad y despliegue

## Estado

El frontend actual es un prototipo local sin login, backend, control de acceso ni sincronización. localStorage no es un almacén adecuado para expedientes reales. No publicar ni compartir exportaciones JSON: pueden contener datos personales e imágenes.

## Modelo previsto

- Organización como tenant.
- Roles: owner, admin, technician y client.
- RLS en todas las tablas expuestas.
- Bucket privado para evidencias; descargas mediante URL firmada de vida corta.
- service_role solo en backend y nunca en navegador.
- Autorización de cliente restringida a instalaciones/expedientes explícitamente asignados.
- Registro de auditoría para cambios de estado, observaciones, mediciones y documentos emitidos.

## Puertas obligatorias antes de producción

1. Configurar Supabase Auth con confirmación de correo y recuperación de cuenta.
2. Probar aislamiento entre dos organizaciones y dos usuarios de cliente.
3. Verificar que un usuario client no pueda enumerar otros clientes, instalaciones ni expedientes.
4. Revisar permisos de Storage: lectura/escritura por organización y expediente; bucket privado.
5. Añadir límites de tamaño/tipo MIME, análisis de archivos y protección frente a abuso.
6. Definir política de conservación, exportación, rectificación y borrado de datos.
7. Revisar RGPD, contrato de encargado, base jurídica, retención y control de accesos.
8. Ejecutar pruebas de seguridad y revisión independiente antes de introducir datos reales.

La migración inicial es una propuesta para revisión y pruebas; no se considera validada para producción.