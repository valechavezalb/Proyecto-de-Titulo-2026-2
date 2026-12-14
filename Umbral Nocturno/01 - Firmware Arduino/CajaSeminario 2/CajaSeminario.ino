// Caja de Seminario. XIAO ESP32-S3 Plus, USB UVC MJPEG con visor Wi-Fi y archivo interno.
// Montaje, ajustes del IDE y pruebas: ver LEEME.txt en el ZIP.
#include <Arduino.h>
#include "soc/soc.h"
#include "soc/usb_serial_jtag_reg.h"
#if !defined(CONFIG_IDF_TARGET_ESP32S3) || !ARDUINO_USB_MODE || !ARDUINO_USB_CDC_ON_BOOT
#error "Usa ESP32S3 Dev Module, USB Mode Hardware CDC and JTAG y USB CDC On Boot Enabled."
#endif

#include <WiFi.h>
#include "SyncConfig.h"
#include <esp_http_client.h>
#include <esp_crt_bundle.h>
#include <time.h>
#include <ESPmDNS.h>

#include <WebServer.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <esp_partition.h>
#include "freertos/semphr.h"
#include "Configuracion.h"
#include "Visor.h"
#include <USB_STREAM.h>
#include <atomic>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"


constexpr int FLASH = 4; // D3: transistor del flash blanco
constexpr uint32_t FLASH_MS = 3000;
constexpr uint32_t BASE_MS = 30000;
bool flashActivo = false;
uint32_t inicioFlash = 0;
constexpr int SENSOR = 2;      // D1 (evita la salida UART de arranque D6)
constexpr int TIRAS = 1;       // D0 -> compuerta del MOSFET
constexpr int LED_ESTADO = 21; // USER LED del XIAO, activo en LOW
constexpr int NIVEL_DETECCION = LOW;
constexpr uint32_t ESPERA_FOTO_MS = 500;
constexpr uint32_t MARGEN_FOTO_MS = 1500;
constexpr uint16_t ANCHO = 640, ALTO = 480;
constexpr size_t TAM_BUFFER = 128 * 1024;
constexpr char TEMPORAL[] = "/captura.tmp";
WebServer web(80);
SemaphoreHandle_t imagenMutex, flashMutex;
uint8_t *vivo, *ultima, *envio;
size_t bytesVivo = 0, bytesUltima = 0;
bool flashLista = false;
uint32_t mayorId = 0;
Preferences secuencia;
bool contadorListo = false;
std::atomic<uint32_t> idUltima(0);
std::atomic<uint32_t> versionFoto(0), versionArchivo(1);
std::atomic<const char*> mensaje("Esperando la primera tarjeta.");
portMUX_TYPE cerrojo = portMUX_INITIALIZER_UNLOCKED;
volatile bool pulso = false;
bool huboEvento = false;
uint32_t ultimoEvento = 0;
void IRAM_ATTR detectar() {
  portENTER_CRITICAL_ISR(&cerrojo);
  pulso = true;
  portEXIT_CRITICAL_ISR(&cerrojo);
}
QueueHandle_t entradas;
std::atomic<bool> camaraVista(false), huboError(false);
std::atomic<uint32_t> ultimoFrame(0), ultimoError(0);
uint32_t ultimaEntrada = 0;
bool luz = false;

// Monitor opcional: adaptador USB-TTL de 3,3 V, RX del adaptador a D4.
// Se deja libre el USB nativo para la camara.
HardwareSerial consola(1);

void marcarError(const char* texto) {
  mensaje.store(texto);
  ultimoError.store(millis());
  huboError.store(true);
  consola.println(texto);
}

// Solo se inicializa automáticamente una partición virgen.
bool particionVirgen() {
  const auto* part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA,
                         ESP_PARTITION_SUBTYPE_DATA_SPIFFS, "spiffs");
  if (!part) return false;
  uint8_t bloque[512];
  for (size_t i = 0; i < part->size; i += sizeof(bloque)) {
    if (esp_partition_read(part, i, bloque, sizeof(bloque)) != ESP_OK) return false;
    for (auto b : bloque) if (b != 0xff) return false;
    if ((i % 65536) == 0) delay(1);
  }
  return true;
}

uint32_t idDeFoto(const char* nombre) {
  if (*nombre == '/') ++nombre;
  if (strlen(nombre) != 12 || strcmp(nombre + 8, ".jpg") != 0) return 0;
  uint32_t id = 0;
  for (int i=0; i<8; ++i) {
    if (nombre[i] < '0' || nombre[i] > '9') return 0;
    id = id*10 + nombre[i]-'0';
  }
  return id;
}

void rutaFoto(uint32_t id, char (&ruta)[20]) {
  snprintf(ruta, sizeof(ruta), "/%08lu.jpg", (unsigned long)id);
}

bool abrirArchivo() {
  if (!LittleFS.begin(false) && !(particionVirgen() && LittleFS.begin(true))) return false;
  LittleFS.remove(TEMPORAL);
  File raiz = LittleFS.open("/");
  if (!raiz) return false;
  for (File f = raiz.openNextFile(); f; f = raiz.openNextFile())
    if (uint32_t id = idDeFoto(f.name())) { if (id > mayorId) mayorId = id; }
  if (mayorId && ultima) {
    char ruta[20]; rutaFoto(mayorId, ruta);
    File f = LittleFS.open(ruta);
    if (f && f.size() <= TAM_BUFFER) {
      const size_t n = f.size();
      if (n && f.read(ultima,n) == n) { bytesUltima = n; versionFoto.store(1); idUltima.store(mayorId); }
    }
  }
  return true;
}

// Llamar con flashMutex tomado. Nunca se borra una foto anterior al llenar la flash.
bool guardarJpeg(const uint8_t* datos, size_t largo, uint32_t id) {
  if (!flashLista || !id) return false;
  if (LittleFS.totalBytes() - LittleFS.usedBytes() < largo + 8192) return false;
  char ruta[20]; rutaFoto(id,ruta);
  if (LittleFS.exists(ruta)) return false;
  File f = LittleFS.open(TEMPORAL, "w");
  if (!f) return false;
  const bool escrito = f.write(datos,largo) == largo;
  f.flush();
  const bool ok = escrito && f.size() == largo && !f.getWriteError();
  f.close();
  if (!ok || !LittleFS.rename(TEMPORAL,ruta)) { LittleFS.remove(TEMPORAL); return false; }
  ++versionArchivo;
  return true;
}

void recibirFrame(uvc_frame_t* frame, void*) {
  if (!frame || !frame->data || frame->data_bytes < 4) return;
  const uint8_t* datos = static_cast<const uint8_t*>(frame->data);
  size_t largo = frame->data_bytes;
  if (largo > TAM_BUFFER || datos[0] != 0xff || datos[1] != 0xd8) return;
  // Algunos modulos rellenan con bytes extra despues del marcador JPEG final.
  while (largo >= 4 && (datos[largo-2] != 0xff || datos[largo-1] != 0xd9)) --largo;
  if (largo < 4) return;

  const uint32_t ahora = millis();
  xSemaphoreTake(imagenMutex,portMAX_DELAY);
  memcpy(vivo,datos,largo);
  bytesVivo = largo;
  xSemaphoreGive(imagenMutex);
  ultimoFrame.store(ahora);
  camaraVista.store(true);
  uint32_t entrada;
  while (xQueuePeek(entradas, &entrada, 0) == pdTRUE) {
    uint32_t edad = ahora - entrada;
    // La insercion pudo ocurrir despues de entrar en este callback.
    if (int32_t(edad) < 0 || edad < ESPERA_FOTO_MS) return;
    xQueueReceive(entradas, &entrada, 0);
    if (edad > ESPERA_FOTO_MS + MARGEN_FOTO_MS) {
      marcarError("Captura vencida: no llego una imagen a tiempo.");
      continue;
    }
    xSemaphoreTake(imagenMutex,portMAX_DELAY);
    uint32_t id = 0;
    if (contadorListo && mayorId < 99999999 && secuencia.putUInt("ultima",mayorId + 1) == sizeof(uint32_t))
      id = ++mayorId;
    idUltima.store(id);
    memcpy(ultima,datos,largo);
    bytesUltima = largo;
    ++versionFoto;
    xSemaphoreGive(imagenMutex);
    xSemaphoreTake(flashMutex,portMAX_DELAY);
    bool guardada = guardarJpeg(datos,largo,id);
    xSemaphoreGive(flashMutex);
    if (guardada) mensaje.store("Foto guardada en la memoria interna.");
    else marcarError("Foto solo en RAM: descarga la ultima tarjeta antes de otra captura o de apagar.");
    return;  // Un fotograma por entrada.
  }
}

bool iniciarCamara() {
  if (!psramFound()) return false;
  // Buffers de ensamblado de imagen. Las transferencias USB de bajo nivel
  // usan los buffers DMA internos reservados por el driver.
  uvc_config_t cfg = {};
  cfg.frame_width = ANCHO;
  cfg.frame_height = ALTO;
  cfg.frame_interval = FRAME_INTERVAL_FPS_15;
  cfg.xfer_buffer_size = TAM_BUFFER;
  cfg.frame_buffer_size = TAM_BUFFER;
  cfg.xfer_buffer_a = (uint8_t*)ps_malloc(TAM_BUFFER);
  cfg.xfer_buffer_b = (uint8_t*)ps_malloc(TAM_BUFFER);
  cfg.frame_buffer = (uint8_t*)ps_malloc(TAM_BUFFER);
  cfg.frame_cb = recibirFrame;
  if (!cfg.xfer_buffer_a || !cfg.xfer_buffer_b || !cfg.frame_buffer) {
    free(cfg.xfer_buffer_a);
    free(cfg.xfer_buffer_b);
    free(cfg.frame_buffer);
    return false;
  }
  esp_err_t error = uvc_streaming_config(&cfg);
  if (error == ESP_OK) error = usb_streaming_start();
  if (error != ESP_OK) consola.printf("Error al iniciar UVC: 0x%x\n", (unsigned)error);
  return error == ESP_OK;
}

bool imagenReciente(uint32_t ahora) {
  if (!camaraVista.load()) return false;
  int32_t edad = int32_t(ahora - ultimoFrame.load());
  return edad < 1500 && edad >= -100;
}

bool autorizado() {
  web.sendHeader("Cache-Control","private, no-store, max-age=0");
  if (strlen(VISOR_CLAVE) < 12) {
    web.send(503,"text/plain","Configura VISOR_CLAVE (12 caracteres o mas) y vuelve a cargar.");
    return false;
  }
  if (web.authenticate(VISOR_USUARIO,VISOR_CLAVE)) return true;
  web.requestAuthentication(DIGEST_AUTH,"CajaSeminario");
  return false;
}

void servirImagen(bool enVivo) {
  if (!autorizado()) return;
  if (!imagenMutex || !envio || (enVivo && !imagenReciente(millis()))) {
    web.send(503,"text/plain","Camara sin imagen reciente"); return;
  }
  xSemaphoreTake(imagenMutex,portMAX_DELAY);
  if (!enVivo && web.hasArg("id") && web.arg("id") != String(idUltima.load())) {
    xSemaphoreGive(imagenMutex); web.send(409,"text/plain","Ya hay otra captura"); return;
  }
  size_t n = enVivo ? bytesVivo : bytesUltima;
  if (n) memcpy(envio,enVivo ? vivo : ultima,n);
  xSemaphoreGive(imagenMutex);
  if (n) web.send_P(200,"image/jpeg",(const char*)envio,n);
  else web.send(404,"text/plain","Aun no hay tarjeta");
}

void listarArchivo() {
  if (!autorizado()) return;
  String json = "[";
  if (flashMutex && flashLista) {
    xSemaphoreTake(flashMutex,portMAX_DELAY);
    File raiz = LittleFS.open("/");
    for (File f = raiz.openNextFile(); f; f = raiz.openNextFile()) {
      uint32_t id = idDeFoto(f.name());
      if (id) {
        if (json.length()>1) json += ',';
        json += String(id);
      }
    }
    raiz.close();
    xSemaphoreGive(flashMutex);
  }
  web.send(200,"application/json",json + "]");
}

void fotoArchivada(bool borrar) {
  if (!autorizado()) return;
  if (borrar && web.header("X-Caja") != "visor") {
    web.send(403,"text/plain","Solicitud no autorizada"); return;
  }
  String arg = web.arg("id");
  uint32_t id = (uint32_t)arg.toInt();
  if (!id || id > 99999999 || arg != String(id)) {
    web.send(400,"text/plain","Identificador invalido"); return;
  }
  if (!flashLista || !flashMutex || !envio) {
    web.send(503,"text/plain","Archivo no disponible"); return;
  }
  char ruta[20]; rutaFoto(id,ruta);
  xSemaphoreTake(flashMutex,portMAX_DELAY);
  bool existe = LittleFS.exists(ruta), ok = false;
  size_t n = 0;
  if (existe && borrar) {
    ok = LittleFS.remove(ruta);
    if (ok) ++versionArchivo;
  } else if (existe) {
    File f = LittleFS.open(ruta);
    n = f ? f.size() : 0;
    ok = n && n <= TAM_BUFFER && f.read(envio,n) == n;
    f.close();
  }
  xSemaphoreGive(flashMutex);
  if (!existe || !ok) web.send(existe ? 500 : 404,"text/plain","Foto no disponible");
  else if (borrar) web.send(200,"text/plain","Borrada del archivo");
  else web.send_P(200,"image/jpeg",(const char*)envio,n);
}

void tareaRed(void*) {
  const char* host = "umbral-camara";
  WiFi.persistent(false);
  WiFi.setHostname(host);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NOMBRE, WIFI_CLAVE);
  const char* headers[] = {"X-Caja","Authorization"};
  web.collectHeaders(headers,2);
  web.on("/",HTTP_GET,[](){ if (autorizado()) web.send_P(200,"text/html; charset=utf-8",PAGINA); });
  web.on("/estado",HTTP_GET,[](){
    if (!autorizado()) return;
    String s = "{\"video\":";
    s += imagenReciente(millis()) ? "true" : "false";
    s += ",\"foto\":" + String(versionFoto.load()) + ",\"archivo\":" + String(versionArchivo.load());
    s += ",\"id_ultima\":" + String(idUltima.load());
    s += ",\"mensaje\":\""; s += mensaje.load(); s += "\"}";
    web.send(200,"application/json",s);
  });
  web.on("/vivo.jpg",HTTP_GET,[](){servirImagen(true);});
  web.on("/ultima.jpg",HTTP_GET,[](){servirImagen(false);});
  web.on("/archivo",HTTP_GET,listarArchivo);
  web.on("/foto",HTTP_GET,[](){fotoArchivada(false);});
  web.on("/borrar",HTTP_POST,[](){fotoArchivada(true);});
  bool sirviendo = false;
  bool nombreActivo = false;
  uint32_t intentoWifi = millis(), intentoNombre = 0;
  IPAddress ipPublicada;
  for (;;) {
    uint32_t ahora = millis();
    bool conectado = WiFi.status() == WL_CONNECTED;
    IPAddress ip = WiFi.localIP();
    if (sirviendo && (!conectado || ip != ipPublicada)) {
      web.stop();
      if (nombreActivo) MDNS.end();
      sirviendo = nombreActivo = false;
    }
    if (conectado && uint32_t(ip) != 0) {
      if (!sirviendo) {
        web.begin();
        sirviendo = true;
        ipPublicada = ip;
        intentoNombre = ahora - 5000;
        consola.print("Visor: http://"); consola.println(ip);
      }
      if (!nombreActivo && ahora - intentoNombre >= 5000) {
        intentoNombre = ahora;
        nombreActivo = MDNS.begin(host);
        if (nombreActivo) MDNS.addService("http", "tcp", 80);
      }
      web.handleClient();
      intentoWifi = ahora;
    } else if (ahora - intentoWifi >= 20000) {
      intentoWifi = ahora;
      WiFi.reconnect();
    }
    delay(3);
  }
}

// ===== SINCRONIZACION NUEVA: LittleFS -> HTTPS -> Supabase + OCR =====
// Tarea separada: el envio nunca se ejecuta dentro del callback de video.
// Mantiene los JPG locales, incluso cuando falla Internet o Supabase.
// Cada JPEG tiene un ID fijo para que los reintentos no creen nuevas fotos.

bool configurarSincronizacion() {
  Preferences p;
  if (!p.begin("syncnube", false)) return false;
  // En el primer arranque con este firmware no procesa todo el archivo antiguo.
  // Solo envia nuevas capturas. En los siguientes arranques reintenta pendientes.
  if (!p.getBool("iniciado", false)) {
    p.putUInt("ultimo", mayorId);
    p.putBool("iniciado", true);
  }
  p.end();
  return true;
}

// Solo se utiliza en la tarea de sincronizacion, nunca en la captura.
uint32_t leerFotoParaNube(uint32_t ultimo, uint8_t* buffer, size_t &largo) {
  largo = 0;
  if (!flashLista || !flashMutex || !buffer) return 0;
  if (xSemaphoreTake(flashMutex, pdMS_TO_TICKS(2000)) != pdTRUE) return 0;
  uint32_t siguiente = 0;
  File raiz = LittleFS.open("/");
  if (raiz) {
    for (File f = raiz.openNextFile(); f; f = raiz.openNextFile()) {
      uint32_t id = idDeFoto(f.name());
      if (id > ultimo && (siguiente == 0 || id < siguiente)) siguiente = id;
      f.close();
    }
    raiz.close();
  }
  if (siguiente) {
    char ruta[20]; rutaFoto(siguiente, ruta);
    File f = LittleFS.open(ruta, "r");
    if (f && f.size() > 3 && f.size() <= TAM_BUFFER) {
      largo = f.size();
      if (f.read(buffer, largo) != largo) largo = 0;
    }
    f.close();
  }
  xSemaphoreGive(flashMutex);
  return largo ? siguiente : 0;
}

bool relojParaTLS() {
  if (time(nullptr) > 1700000000) return true;
  configTime(0, 0, "time.google.com", "pool.ntp.org");
  for (int i = 0; i < 30; ++i) {
    if (time(nullptr) > 1700000000) return true;
    vTaskDelay(pdMS_TO_TICKS(500));
  }
  return false;
}

bool subirFotografia(uint32_t id, const uint8_t* imagen, size_t largo) {
  if (!imagen || !largo || WiFi.status() != WL_CONNECTED || !relojParaTLS())
    return false;
  esp_http_client_config_t config = {};
  config.url = SYNC_URL;
  config.method = HTTP_METHOD_POST;
  config.timeout_ms = 85000; // Incluye el tiempo de OCR de OpenAI.
  config.crt_bundle_attach = esp_crt_bundle_attach; // HTTPS validado, no setInsecure().
  esp_http_client_handle_t cliente = esp_http_client_init(&config);
  if (!cliente) return false;
  char numero[16];
  snprintf(numero, sizeof(numero), "%lu", (unsigned long)id);
  esp_http_client_set_header(cliente, "Content-Type", "image/jpeg");
  esp_http_client_set_header(cliente, "x-device-token", SYNC_TOKEN);
  esp_http_client_set_header(cliente, "x-photo-id", numero);

  bool enviado = false;
  esp_err_t apertura = esp_http_client_open(cliente, (int)largo);
  if (apertura == ESP_OK) {
    size_t posicion = 0;
    while (posicion < largo) {
      size_t bloque = min((size_t)4096, largo - posicion);
      int escritos = esp_http_client_write(cliente,
        (const char*)imagen + posicion, (int)bloque);
      if (escritos <= 0) break;
      posicion += (size_t)escritos;
    }
    if (posicion == largo) {
      esp_http_client_fetch_headers(cliente);
      int status = esp_http_client_get_status_code(cliente);
      char respuesta[768] = {};
      int n = esp_http_client_read_response(cliente, respuesta, sizeof(respuesta) - 1);
      if (n > 0) respuesta[n] = '\0';
      consola.printf("Foto %lu: HTTP %d. %s\n", (unsigned long)id, status, respuesta);
      // Exigir confirmacion de guardado Y reconocimiento, no solo HTTP 200.
      enviado = (status == 200 || status == 201) &&
        strstr(respuesta, "\"ok\":true") &&
        strstr(respuesta, "\"ocr_ok\":true");
    }
  } else {
    consola.printf("Fallo HTTPS foto %lu: %s\n", (unsigned long)id,
      esp_err_to_name(apertura));
  }
  esp_http_client_close(cliente);
  esp_http_client_cleanup(cliente);
  return enviado;
}

void tareaSincronizar(void*) {
  if (strstr(SYNC_URL, "REEMPLAZA_EL_ID") ||
      strlen(SYNC_TOKEN) < 40 || strstr(SYNC_TOKEN, "PEGA_AQUI")) {
    consola.println("SINCRONIZACION: configura SyncConfig.h antes de utilizarla.");
    vTaskDelete(nullptr);
    return;
  }
  Preferences subidas;
  if (!subidas.begin("syncnube", false)) {
    consola.println("SINCRONIZACION: error al abrir preferencias.");
    vTaskDelete(nullptr);
    return;
  }
  uint8_t* imagen = (uint8_t*)ps_malloc(TAM_BUFFER);
  if (!imagen) {
    consola.println("SINCRONIZACION: sin PSRAM para foto.");
    subidas.end();
    vTaskDelete(nullptr);
    return;
  }
  uint32_t ultimo = subidas.getUInt("ultimo", 0);
  uint32_t fallos = 0;
  for (;;) {
    if (WiFi.status() != WL_CONNECTED || !flashLista) {
      vTaskDelay(pdMS_TO_TICKS(5000));
      continue;
    }
    size_t largo = 0;
    uint32_t id = leerFotoParaNube(ultimo, imagen, largo);
    if (!id) {
      vTaskDelay(pdMS_TO_TICKS(4000));
      continue;
    }
    consola.printf("SINCRONIZACION: enviando foto %lu (%u bytes).\n",
      (unsigned long)id, (unsigned)largo);
    if (subirFotografia(id, imagen, largo)) {
      // Registrar el exito solo tras la confirmacion del OCR.
      if (subidas.putUInt("ultimo", id) == sizeof(uint32_t)) {
        ultimo = id;
        fallos = 0;
        mensaje.store("Tarjeta sincronizada con Supabase y OCR.");
      }
      vTaskDelay(pdMS_TO_TICKS(2000));
    } else {
      marcarError("Foto en LittleFS, sincronizacion pendiente. Reintentando.");
      fallos = min((uint32_t)fallos + 1, (uint32_t)6);
      uint32_t espera = min((uint32_t)120000, (uint32_t)(10000 * (1u << (fallos - 1))));
      vTaskDelay(pdMS_TO_TICKS(espera));
    }
  }
}

// El PC emite SOF sin necesidad de abrir el monitor. Una camara UVC es
// dispositivo y espera a que el XIAO inicie el bus como host.
bool pcConectadoAlArrancar() {
  const uint32_t inicio = millis();
  uint32_t anterior = REG_READ(USB_SERIAL_JTAG_FRAM_NUM_REG) & 0x7ff;
  unsigned cambios = 0;
  while (millis() - inicio < 5000) {
    delay(10);
    uint32_t actual = REG_READ(USB_SERIAL_JTAG_FRAM_NUM_REG) & 0x7ff;
    if (actual != anterior) {
      anterior = actual;
      if (++cambios == 3) return true;
    }
  }
  return false;
}

bool modoPC = false;
void setup() {
  pinMode(FLASH, OUTPUT);
  digitalWrite(FLASH, !FLASH_ENCENDIDO);
  pinMode(TIRAS, OUTPUT);
  digitalWrite(TIRAS, !BASE_ENCENDIDA);
  pinMode(LED_ESTADO, OUTPUT);
  digitalWrite(LED_ESTADO, HIGH);
  pinMode(SENSOR, INPUT_PULLUP);
  Serial.begin(115200);
  modoPC = pcConectadoAlArrancar();
  attachInterrupt(digitalPinToInterrupt(SENSOR), detectar, FALLING);
  if (modoPC) return;
  Serial.end(); // Libera el controlador serie antes de iniciar el host UVC.
  consola.begin(115200, SERIAL_8N1, 6, 5);  // RX D5 sin conectar, TX D4.
  imagenMutex = xSemaphoreCreateMutex();
  flashMutex = xSemaphoreCreateMutex();
  entradas = xQueueCreate(8,sizeof(uint32_t));
  if (psramFound()) {
    vivo = (uint8_t*)ps_malloc(TAM_BUFFER);
    ultima = (uint8_t*)ps_malloc(TAM_BUFFER);
    envio = (uint8_t*)ps_malloc(TAM_BUFFER);
  }
  flashLista = abrirArchivo();
  contadorListo = secuencia.begin("cajacartas",false);
  if (contadorListo) {
    uint32_t anterior = secuencia.getUInt("ultima",0);
    if (anterior > mayorId) mayorId = anterior;
  }
  if (!configurarSincronizacion())
    marcarError("No se pudo inicializar la sincronizacion.");
  if (!flashLista) marcarError("Archivo interno no disponible: revisa la particion SPIFFS.");
  if (xTaskCreate(tareaRed,"visor",8192,nullptr,1,nullptr) != pdPASS)
    marcarError("Sin memoria para el visor.");
  if (!imagenMutex || !flashMutex || !entradas || !vivo || !ultima || !envio || !iniciarCamara())
    marcarError("Revisa OPI PSRAM, alimentacion y compatibilidad UVC MJPEG.");
  if (xTaskCreate(tareaSincronizar, "sync", 12288, nullptr, 1, nullptr) != pdPASS)
    marcarError("No se pudo crear la tarea de sincronizacion.");
}

void loop() {
  const uint32_t ahora = millis();
  portENTER_CRITICAL(&cerrojo);
  bool evento = pulso;
  pulso = false;
  portEXIT_CRITICAL(&cerrojo);
  const bool tarjeta = evento && (!huboEvento || ahora - ultimoEvento >= 1500);
  int tecla = modoPC && Serial.available() ? Serial.read() : -1;
  if (tarjeta || tecla == 'a' || tecla == 'A') {
    digitalWrite(FLASH, FLASH_ENCENDIDO);
    flashActivo = true;
    inicioFlash = ahora;
  }
  if (tarjeta || tecla == 'b' || tecla == 'B') {
    digitalWrite(TIRAS, BASE_ENCENDIDA);
    luz = true;
    ultimaEntrada = ahora;
  }
  const bool video = imagenReciente(ahora);
  if (tarjeta) {
    ultimoEvento = ahora;
    huboEvento = true;
    if (!modoPC) {
      if (!video) marcarError("Tarjeta detectada sin imagen de camara.");
      else if (xQueueSend(entradas, &ahora, 0) != pdTRUE) marcarError("Cola de fotos llena.");
    }
  }
  if (flashActivo && ahora - inicioFlash >= FLASH_MS) {
    digitalWrite(FLASH, !FLASH_ENCENDIDO);
    flashActivo = false;
  }
  if (luz && ahora - ultimaEntrada >= BASE_MS) {
    digitalWrite(TIRAS, !BASE_ENCENDIDA);
    luz = false;
  }
  if (modoPC) {
    static uint32_t ultimoInforme = 0;
    if (tecla == '?' || ahora - ultimoInforme >= 1000) {
      ultimoInforme = ahora;
      Serial.printf("Modo PC | D1=%d | flash=%d | base=%d | PSRAM=%d\n",
                    digitalRead(SENSOR),flashActivo,luz,psramFound());
    }
    delay(2);
    return;
  }
  // Luz fija: preparada. Parpadeo lento: falta video. Rapido: error reciente.
  bool errorReciente = huboError.load() &&
                       uint32_t(ahora - ultimoError.load()) < 2500;
  bool encender = errorReciente ? ((ahora / 120) % 2 == 0)
                  : (!video ? ((ahora / 600) % 2 == 0) : true);
  digitalWrite(LED_ESTADO, encender ? LOW : HIGH);
  delay(2);
}
