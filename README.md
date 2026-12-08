# REMOTE RACK INSPECTION

Aplicación independiente para gestionar solicitudes de inspección remota, técnica asistida o presencial de estanterías metálicas industriales.

## Estado actual — MVP 0.2

- Alta de clientes e instalaciones.
- Expedientes con modalidad, alcance, responsable y flujo de estados.
- Lista de control de inspección configurable por expediente.
- Captura de evidencias fotográficas con compresión en navegador, categoría y módulo.
- Registro de observaciones, clasificación manual y acciones.
- Registro de mediciones con unidad, método/instrumento y módulo.
- Panel técnico, búsqueda y vista de informe imprimible.
- Exportación e importación JSON para copia de datos.
- Migración inicial propuesta para Supabase con aislamiento por organización y RLS.

## Ejecutar en local

Requisitos: Node.js 20.9 o superior (recomendado: Node.js 22).

    npm install
    npm run dev

Abrir http://localhost:3000.

Comprobaciones: npm run typecheck, npm run lint y npm run build.

## Limitaciones importantes

El MVP funciona en **modo local de navegador**. No tiene autenticación ni sincronización multiusuario; los datos se guardan en localStorage y las imágenes se comprimen en el navegador. No introducir datos reales, personales o confidenciales hasta desplegar autenticación, persistencia y almacenamiento privado.

Los informes son borradores de trabajo. La aplicación no certifica, valida cargas, calcula capacidad resistente, asigna automáticamente niveles de riesgo ni declara una instalación conforme. La clasificación de observaciones es manual y requiere revisión técnica competente. La evaluación remota puede requerir visita presencial.

## Supabase

La migración inicial de Supabase es una base para revisión, no debe ejecutarse en producción sin pruebas. Revisar docs/SECURITY.md, desplegar primero en un proyecto de pruebas y validar las políticas RLS con usuarios de dos organizaciones distintas. No se ha configurado proyecto ni se han utilizado claves.

## Independencia

RRI es un producto y repositorio separado. No comparte código, dependencias, base de datos, secretos, infraestructura ni pipeline con GSA Office.
