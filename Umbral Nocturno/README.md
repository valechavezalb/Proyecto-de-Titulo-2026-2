# 🛠️ Desarrollo técnico | Umbral Nocturno

Este apartado reúne el código fuente y la documentación técnica utilizados para el funcionamiento del prototipo físico-digital Umbral Nocturno, desarrollado como proyecto de título de Diseño Gráfico durante 2026.

## 🔌 Arquitectura del sistema

El sistema integra un dispositivo físico que permite registrar pendientes manuscritos, capturar una fotografía de la tarjeta y transferirla a una plataforma digital para su procesamiento mediante reconocimiento óptico de caracteres (OCR).

## 💻 Tecnologías utilizadas

- Seeed Studio XIAO ESP32-S3 Sense.
- Arduino IDE y C++.
- Flutter y Dart.
- Supabase.
- Reconocimiento óptico de caracteres (OCR).
- Comunicación mediante WiFi y solicitudes HTTP.

## 💡 Organización del código

- **01. Firmware Arduino:** programación del microcontrolador, sensor infrarrojo, iluminación, captura fotográfica y transmisión de imágenes.
- **02. Aplicación Flutter:** interfaces, navegación, registro y organización de pendientes.
- **03. Supabase y OCR:** almacenamiento, procesamiento de imágenes, base de datos e integración físico-digital.

## 🙋🏻‍♀️ Autoría

Valentina Ignacia Chávez Albornoz — Proyecto de Título, Diseño Gráfico, 2026.
