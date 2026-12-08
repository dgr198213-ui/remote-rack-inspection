# Arquitectura RRI

## Aplicación

- Next.js App Router, React y TypeScript.
- Interfaz responsive para escritorio y móvil.
- Dominio inicial: clientes, instalaciones, expedientes, checklist, evidencias, observaciones y mediciones.
- Persistencia temporal del MVP: localStorage del navegador con exportación/importación JSON.
- Imágenes: compresión JPEG en el navegador; límite deliberado para evitar agotar el almacenamiento local.

## Arquitectura objetivo

- Next.js como frontend y capa de servidor.
- Supabase Auth para identidad.
- PostgreSQL con RLS para aislamiento multi-tenant.
- Supabase Storage privado para evidencias.
- Vercel para despliegue web, sujeto a revisión de coste y configuración.
- PWA/offline tras diseñar sincronización, idempotencia y resolución de conflictos.

## Fronteras

No se configura proveedor remoto en el MVP. No hay secretos, base de datos ni servicios compartidos con GSA Office. La migración SQL es una propuesta para pruebas, no se ha aplicado a ningún proyecto.