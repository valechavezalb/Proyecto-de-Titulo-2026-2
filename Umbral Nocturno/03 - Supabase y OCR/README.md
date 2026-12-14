# Supabase y OCR | Umbral Nocturno

Código fuente de las Edge Functions exportadas desde Supabase.

## Funciones

- `recibir-foto-xiao/index.ts`: recibe imágenes JPEG mediante POST, autentica el dispositivo mediante `x-device-token`, almacena la fotografía y ejecuta el reconocimiento automático.
- `procesar-tarjeta-ocr/index.ts`: procesa una fotografía almacenada a solicitud de un usuario autenticado. Admite modo de prueba (`guardar: false`).

Ambas funciones utilizan TypeScript, el entorno Edge de Supabase y la API Responses de OpenAI con `gpt-4.1-mini`. Transcriben hasta nueve pendientes, marcan lecturas dudosas, calculan la huella SHA-256 de la imagen y asignan las tareas al día siguiente según America/Santiago.

## Configuración requerida

Configurar en Supabase Secrets, sin publicar los valores:

- `OPENAI_API_KEY`
- `DEVICE_UPLOAD_TOKEN`
- `DEVICE_OWNER_UID`

La función de recepción utiliza también `SUPABASE_URL` y `SUPABASE_SECRET_KEYS` o `SUPABASE_SERVICE_ROLE_KEY`, proporcionadas por Supabase.

## Dependencias de base de datos

- Bucket privado `tarjetas_ocr`, con rutas por usuario.
- Tabla `Pendientes`, con campos `id`, `user_id`, `texto`, `confirmado`, `requiere_revision`, `completado`, `fecha_objetivo`, `huella_ocr` y `posicion_ocr`.
- Políticas RLS y restricción de unicidad para evitar duplicados (su configuración exacta debe recuperarse del proyecto original).

## Despliegue

Los archivos conservan el código exportado. Antes de desplegar en otro proyecto, reproducir las políticas, el esquema y la configuración de autenticación de las funciones originales. La recepción autentica mediante token de dispositivo; el OCR solicitado por la aplicación requiere una sesión de usuario válida.

No se incluyen fotografías, secretos, datos personales ni el esquema SQL original. Esta copia es documental y no se ha desplegado ni probado nuevamente.

Autoría: Valentina Chávez — Proyecto de Título, Diseño Gráfico, 2026.
