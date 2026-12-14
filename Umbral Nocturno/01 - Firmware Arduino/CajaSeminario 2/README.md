# Firmware Arduino — sincronización directa

Versión del sketch CajaSeminario con cámara USB UVC, sensor IR, iluminación, visor WiFi, almacenamiento LittleFS y envío HTTPS a Supabase mediante una tarea FreeRTOS. El código identifica la placa como XIAO ESP32-S3 Plus.

## Configuración
- Copiar Configuracion.h.example a Configuracion.h y SyncConfig.h.example a SyncConfig.h localmente; completar valores reales y ajustar niveles de iluminación según el montaje.
- Conservar los ajustes de placa, USB, PSRAM y particiones del prototipo operativo y la biblioteca USB_STREAM.
- Configurar la Edge Function recibir-foto-xiao y sus secretos en Supabase. El token del dispositivo debe coincidir con DEVICE_UPLOAD_TOKEN. No publicar credenciales.
- El primer arranque omite fotografías antiguas. Las nuevas se envían por HTTPS con validación TLS y se reintentan cuando falla la conexión. Se conservan los JPEG locales y se registra éxito solo con confirmación de OCR.

## Alcance
Sketch recuperado del paquete de sincronización; Visor.h y configuración de ejemplo recuperados de la copia anterior. Esta combinación no se ha compilado ni probado aquí. El código del servidor se documenta en la carpeta Supabase y OCR del repositorio.
