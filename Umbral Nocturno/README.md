# 🔮 Umbral Nocturno

### Sistema físico-digital para la externalización de pendientes antes del descanso.

<p align="center">
  <img src="./umbral-nocturno.jpg" alt="Prototipo Umbral Nocturno" width="100%">
</p>

**Proyecto de Título · Diseño Gráfico · 2026**  
Desarrollado por Valentina Chávez Albornoz.

## ✨ Sobre el proyecto

Umbral Nocturno es un sistema físico-digital diseñado para favorecer la transición entre las actividades cotidianas y el descanso nocturno, mediante la externalización de pendientes y la disminución de la carga mental.

La propuesta integra la escritura manuscrita, un dispositivo electrónico y una aplicación digital, permitiendo registrar, digitalizar y organizar los pendientes sin necesidad de interactuar directamente con una pantalla durante el ritual nocturno.

## 🔌 Funcionamiento

1. El usuario escribe sus pendientes en una tarjeta física de nueve casillas.
2. La tarjeta se introduce en el dispositivo Umbral Nocturno.
3. El sensor infrarrojo detecta su inserción y activa la secuencia de funcionamiento del dispositivo.
4. La cámara captura una fotografía de la tarjeta.
5. La imagen se almacena localmente y se transmite mediante WiFi a Supabase.
6. El sistema procesa la escritura manuscrita mediante reconocimiento óptico de caracteres (OCR).
7. Los pendientes digitalizados se almacenan en la base de datos y se asignan al día siguiente.
8. El usuario puede consultar, revisar, editar y organizar sus pendientes desde la aplicación.

## ⚙️ Arquitectura del sistema

El desarrollo técnico se estructura en tres módulos interconectados:

### 🪛 01. Firmware Arduino

Responsable de la interacción física y del funcionamiento electrónico del dispositivo.

- Detección de tarjetas mediante sensor infrarrojo.
- Control de iluminación LED.
- Captura fotográfica mediante cámara USB UVC.
- Almacenamiento local mediante LittleFS.
- Comunicación mediante WiFi y HTTPS.
- Sincronización automática de imágenes con Supabase.
- Reintentos de transmisión ante errores de conexión.

### 📱 02. Aplicación Figma Make

Aplicación web desarrollada mediante Figma Make, orientada a la consulta y organización de los pendientes digitalizados.

- Inicio de sesión.
- Visualización de pendientes.
- Calendario y navegación temporal.
- Registro de tarjetas.
- Edición y confirmación de pendientes.
- Seguimiento de tareas completadas.
- Comunicación con Supabase.

### 🔒 03. Supabase y OCR

Infraestructura responsable del almacenamiento, procesamiento y sincronización de la información.

- Base de datos PostgreSQL.
- Autenticación de usuarios.
- Almacenamiento privado de fotografías.
- Edge Functions.
- Reconocimiento de escritura manuscrita mediante GPT-4.1 mini.
- Prevención de registros duplicados.
- Asignación automática de fechas.
- Identificación de textos que requieren revisión.
- Políticas de seguridad Row Level Security (RLS).

## 🔗 Tecnologías utilizadas

| Área | Tecnología |
|---|---|
| Microcontrolador | Seeed Studio XIAO ESP32-S3 Plus, según el firmware recuperado |
| Programación electrónica | Arduino IDE / C++ |
| Almacenamiento local | LittleFS |
| Comunicación | WiFi / HTTPS |
| Desarrollo de aplicación | Figma Make |
| Frontend | React / TypeScript |
| Estilos | Tailwind CSS |
| Compilación | Vite |
| Backend | Supabase |
| Base de datos | PostgreSQL |
| Funciones del servidor | TypeScript / Deno |
| Reconocimiento manuscrito | OpenAI GPT-4.1 mini |

## 📌 Organización del repositorio

- **01 - Firmware Arduino:** código fuente del dispositivo electrónico y configuración de ejemplo.
- **02 - Aplicacion Figma Make:** código fuente, interfaces, componentes y recursos de la aplicación.
- **03 - Supabase y OCR:** funciones del servidor, procesamiento de imágenes y estructura SQL de la base de datos.

Cada apartado contiene documentación específica sobre su funcionamiento y configuración.

## ⚙️ Configuración y ejecución

### 🗳️ Dispositivo

1. Abrir el archivo `CajaSeminario.ino` mediante Arduino IDE.
2. Instalar las dependencias correspondientes al microcontrolador y a los componentes utilizados.
3. Crear los archivos de configuración a partir de los ejemplos proporcionados.
4. Configurar la conexión WiFi y las credenciales de sincronización.
5. Compilar y cargar el firmware en el dispositivo compatible.

### 📱 Aplicación

1. Acceder a la carpeta correspondiente a la aplicación.
2. Instalar las dependencias mediante `pnpm install`.
3. Configurar las variables de entorno a partir del archivo `.env.example`.
4. Ejecutar `pnpm dev` para iniciar el entorno de desarrollo local.

### 🗃️ Supabase

1. Configurar un proyecto de Supabase.
2. Revisar la estructura SQL documentada en `schema.sql`.
3. Configurar las tablas, el almacenamiento y las políticas de seguridad.
4. Configurar las credenciales mediante Supabase Secrets.
5. Desplegar las Edge Functions `recibir-foto-xiao` y `procesar-tarjeta-ocr`.

## 🔐 Privacidad y seguridad

Las credenciales privadas, contraseñas, tokens de autenticación y claves de acceso han sido excluidos de los archivos preparados para este repositorio.

No se incluyen fotografías personales, registros manuscritos de usuarios ni datos privados de la base de datos.

## 🔍 Estado del proyecto

Umbral Nocturno corresponde a un prototipo físico-digital funcional desarrollado en el contexto de un proyecto de título.

El presente repositorio documenta los principales códigos y configuraciones empleados durante su materialización. Las copias preparadas para su publicación requieren configurar nuevamente las credenciales correspondientes y no han sido sometidas a una nueva validación integral.

El archivo SQL constituye una reconstrucción documentada de la estructura consultada, no un respaldo completo de la infraestructura original.

## 🙋🏻‍♀️ Autoría

**Valentina Ignacia Chávez Albornoz**

Proyecto de Título — Diseño Gráfico  
2026

Profesores guía: Sergio Majluf y Simón Gallardo.

---

*Umbral Nocturno propone transformar el acto de registrar pendientes en un ritual de cierre cotidiano, facilitando la transición entre la actividad y el descanso.*

