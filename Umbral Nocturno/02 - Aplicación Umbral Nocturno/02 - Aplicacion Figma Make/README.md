# Umbral Nocturno | Aplicación web

Código fuente exportado de Figma Make del proyecto de título Umbral Nocturno (2026), de Valentina Chávez.

## Tecnologías
React 19, TypeScript, Tailwind CSS 4, Vite 8 y Supabase JS.

## Funcionalidades
- Inicio de sesión y gestión de sesión.
- Consulta y organización de pendientes mediante calendario y registro.
- Pantallas de dispositivo y configuración.
- Consulta de fotografías en el bucket `tarjetas_ocr` y solicitud de procesamiento OCR mediante `procesar-tarjeta-ocr`.

## Estructura
- `src/App.tsx`: interfaces y lógica de interacción.
- `src/index.css`: estilos.
- `src/lib/supabase.ts`: cliente de Supabase.
- `utils/supabase/info.tsx`: configuración pública mediante variables de entorno.
- `public/`: recursos visuales necesarios.
- `supabase/functions/server/`: servidor auxiliar de Figma Make (health check y utilidades clave-valor).

## Ejecución local
Requisitos: Node.js 22 (versión compatible con Vite 8) y pnpm 10.
1. Copiar `.env.example` a `.env.local` y completar con el identificador de un proyecto Supabase y su clave pública anon.
2. Ejecutar `pnpm install --frozen-lockfile`.
3. Ejecutar `pnpm dev`.
4. Para compilar: `pnpm build`.

La aplicación necesita un proyecto Supabase configurado con autenticación, tabla `Pendientes`, bucket `tarjetas_ocr`, políticas de acceso y la función `procesar-tarjeta-ocr`. El código de dicha función, la función `recibir-foto-xiao` y las migraciones completas de la base de datos no están incluidos en esta exportación. No se ha verificado una ejecución local de esta copia.

## Seguridad
No publicar claves service_role, tokens del dispositivo, contraseñas ni archivos .env.local. La clave anon es pública por diseño, pero se ha retirado de esta copia junto con el identificador del proyecto para no vincular directamente el repositorio a la instancia operativa. Configurar políticas RLS y de Storage apropiadas.
