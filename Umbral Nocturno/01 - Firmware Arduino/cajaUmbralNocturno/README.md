# CajaSeminario

Firmware de captura local mediante cámara USB UVC MJPEG y visor WiFi.

## Configuración

1. Copiar `Configuracion.h.example` como `Configuracion.h` y completar los valores locales.
2. Abrir `CajaSeminario.ino` en Arduino IDE. El código requiere ESP32S3 Dev Module, USB Mode Hardware CDC and JTAG, USB CDC On Boot Enabled y la biblioteca USB_STREAM.
3. `SyncConfig.h.example` documenta la configuración prevista para Supabase; esta versión del sketch no la utiliza ni implementa el envío remoto.

No publicar archivos con credenciales reales. Esta copia no ha sido compilada ni probada nuevamente.
