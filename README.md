# Family Voice Message Box

## Índice

- [Cómo funciona](#cómo-funciona)
- [Por qué existe](#por-qué-existe)
- [En este repositorio](#en-este-repositorio)
- [Cómo empezar](#cómo-empezar)
  - [Setup](#setup)
  - [Botones GPIO (Raspberry Pi)](#botones-gpio-raspberry-pi)
  - [Configuración](#configuración)
  - [Dependencias del proyecto](#dependencias-del-proyecto)
  - [Ejecutar](#ejecutar)
  - [Arranque automático (Raspberry Pi)](#arranque-automático-raspberry-pi)
- [Licencia](#licencia)

------

![Versión actual de la caja de mensajes de voz](docs/v1.jpg)

Una caja con dos botones. Eso es todo lo que necesita un niño para hablar con su familia.

Pulsa el botón superior para hablar y enviar un mensaje de voz al grupo de Telegram de la familia. Cuando llegan las respuestas, el botón junto al parlante se enciende para escucharlas. Sin pantallas, sin apps, sin depender de un teléfono.

Diseñada para acompañarlo donde esté: funciona con batería y no necesita estar enchufada.

------

## Cómo funciona

Al encenderla, la caja avisa al grupo familiar: *“Family Voice Box lista para comunicarse!”* (solo en producción, ver [Ejecutar](#ejecutar)). A partir de ahí:

1. **Pulsa y mantén** el botón de grabar (su LED se enciende) y habla.
2. **Suéltalo** para enviar el mensaje al grupo familiar.
3. Cuando alguien responde con una nota de voz, la caja suena y el LED de **oír** se enciende; púlsalo para escuchar. El LED se apaga durante toda la reproducción y, al terminar, vuelve a encenderse si quedan más notas pendientes.
4. El botón de oír **siempre suena**: sin mensajes nuevos repite el último audio, las veces que quiera.

Ese comportamiento es el modo **Telegram**, el predeterminado cada vez que arranca la caja. Desde el DM del bot, un administrador puede enviar `/mode loro` para que el botón de grabar reproduzca por el parlante lo que se acaba de grabar, sin enviarlo al grupo. `/mode agent` transcribe la grabación, genera una respuesta con OpenAI y reproduce esa respuesta por el parlante. `/mode telegram` vuelve al comportamiento normal y `/mode` informa el modo activo. Los modos loro y agent no procesan notas de voz recibidas del grupo.

Simple para el niño. Cercano para todos.

------

## Por qué existe

Los más pequeños también quieren estar en contacto — pero un teléfono no es para ellos. Esta caja les da una forma propia de decir “hola”, contar algo o pedir un abrazo a distancia, sin pantallas.

------

## En este repositorio

El software y el diseño de la **Family Voice Message Box**: un proyecto open source pensado para armar en casa, adaptar a tu familia o tomar como punto de partida.

Si te interesa replicarla, colaborar o simplemente charlar sobre la idea, abre un issue o contáctame.

------

## Cómo empezar

### Setup

Necesitas **Node.js ≥ 24.7.0** (TypeScript nativo) y **ffmpeg** (reproduce en la Pi y convierte a OGG/Opus los audios grabados con `arecord` o en Mac).

#### Raspberry Pi (Raspberry Pi OS)

```bash
sudo apt update
sudo apt install -y ffmpeg alsa-utils gpiod
```

- `ffmpeg` — grabación predeterminada, reproducción, y conversión OGG/Opus
- `arecord` — captura ALSA alternativa (`alsa-utils`), seleccionable con `AUDIO_RECORDER=arecord` en `.env`
- `alsa-utils` — `amixer` / `alsamixer` (ganancia del hardware; se reporta al arrancar)  
- `gpiod` — `gpiomon` / `gpioset` para botones y LEDs GPIO  

El usuario tiene que estar en el grupo `audio` (`sudo usermod -aG audio $USER` y reiniciar sesión). El jack de 3,5 mm **no graba**. Enchufa un micrófono o auriculares USB; `npm start` prioriza ese dispositivo (`/proc/asound/pcm`) sobre las placas internas de la Pi (`bcm2835`, HDMI) y no usa el PCM `default` (falla con `pcm_asym` / capture slave is not defined). Para forzar uno: `ALSA_DEVICE=plughw:1,0` en `.env`. Para comparar el inicio de captura, `AUDIO_RECORDER=arecord` selecciona `arecord` (guarda WAV y luego convierte a OGG/Opus); el valor predeterminado es `ffmpeg`. La latencia de cada inicio identifica el grabador usado.

**No uses `apt install nodejs`.** En Raspberry Pi OS eso instala Node 20 (Debian 13 / Trixie) o 18 (Debian 12 / Bookworm). Node 20 no puede ejecutar archivos `.ts`: el stripping de tipos llegó en Node 22.6 (con flag) y es estable sin flag recién en 22.18+ / 24.

Instala Node 24 desde [NodeSource](https://github.com/nodesource/distributions):

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # tiene que ser v24.x
```

Si ya tenías el `nodejs` de apt, este paso lo reemplaza.

#### Botones GPIO (Raspberry Pi)

Hay **dos botones LED** (momentáneos, active-low, pull-up interno):

| Función | Botón (BCM) | Pin físico | LED (BCM) | Pin físico |
|--------|-------------|------------|-----------|------------|
| **Grabar** (mantener pulsado) | 17 | 11 | 27 | 13 |
| **Oír** (última grabación / audio nuevo) | 22 | 15 | 23 | 16 |

- LED de **grabar**: se enciende al detectar la pulsación y permanece encendido mientras está pulsado. En Raspberry Pi, la consola registra cuántos milisegundos tarda en iniciarse la grabación desde la pulsación.
- LED de **oír**: se enciende cuando llega una nota de voz al grupo, junto con el chime (`chimes.mp3`), hasta que se pulsa el botón. Se apaga durante toda la reproducción; al terminar, vuelve a encenderse si quedan audios pendientes. Para comprobar el cableado sin esperar a nadie, `npm start` enciende los dos LEDs 2 segundos al arrancar.
- Si un LED **no enciende cuando debería**, mira el log antes de revisar cables: `journalctl -u family-voice-message-box -b | grep gpioset`. Cada encendido y cada apagado deja una línea `gpioset gpiochip0 23=1 (pid N)`, así que ahí se ve si el software llegó a pedirlo. La línea solo está energizada mientras vive ese proceso, y cualquier final inesperado suyo —permisos, chip equivocado, o que algo externo lo mate— también queda registrado. Si el log muestra el `=1` y el LED sigue apagado, el problema es eléctrico: párala (`sudo systemctl stop family-voice-message-box`) y sostén la línea a mano con `gpioset --chip gpiochip0 23=1`, que se queda bloqueado hasta que le des Ctrl+C.
- GND: los ocho pines de masa (6, 9, 14, 20, 25, 30, 34, 39) son equivalentes, así que cada cable puede ir al que quede más cómodo. El diagrama usa uno distinto para cada masa — grabar en **6** y **9**, oír en **14** y **20** — para no meter dos cables en el mismo agujero. Quedan libres 25, 30, 34 y 39.

Cada botón tiene **4 lengüetas**: izquierda, derecha, inferior y posterior. En el plástico, posterior y derecha suelen decir **COM** y **NO** (el clic). Izquierda e inferior son el LED (si no enciende, intercambialas). ~330 Ω en el GPIO del LED si hace falta.

```text
  Vista desde atrás (lado de los cables; el pulsador queda del otro lado)

  Botón grabar (rojo, en la tapa)
             ┌────────────────┐
             │                │
   L. izq. ──┤    ┼── L. der.: pin 9   (GND)
    pin 13   │                │
   (LED +)   │                │=== L. posterior: pin 11   (GPIO 17)
             └────────┬───────┘
                      │
                  L. inferior: pin 6   (GND, LED −)

  Botón oír (azul, en el lateral junto al parlante)
             ┌────────────────┐
             │                │
   L. izq. ──┤    ┼── L. der.: pin 14   (GND)
    pin 16   │                │
   (LED +)   │                │=== L. posterior: pin 15   (GPIO 22)
             └────────┬───────┘
                      │
                  L. inferior: pin 20   (GND, LED −)

    pares  ->  2  4  6  8 10 12 14 16 18 20 22 24 26 28 30 32 34 36 38 40
               |  |  *  |  |  |  *  *  |  *  |  |  |  |  |  |  |  |  |  |
    impares->  1  3  5  7  9 11 13 15 17 19 21 23 25 27 29 31 33 35 37 39
               |  |  |  |  *  *  *  *  |  |  |  |  |  |  |  |  |  |  |  |
  ┌────────────+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+==+─┐
  │                                                                       │
  │                                                           [USB] [USB] ┼─
  │                                                           [USB] [USB] ┼─
  │                       Raspberry Pi 2 / 3                  [         ] │
  │                                                           [         ] ┼─
  └───┬─────────────────────────────────────────┬────────┬────────────────┘
       PWR                                    HDMI   jack 3,5 mm
```


En Pi 2 / 3 el chip GPIO suele ser `gpiochip0` (el default). En Pi 5 es `gpiochip4` (RP1): si `gpiomon` no ve las líneas, pon `GPIO_CHIP=gpiochip4` en `.env`.

Variables opcionales en `.env`: `GPIO_RECORD_BUTTON`, `GPIO_RECORD_LED`, `GPIO_PLAY_BUTTON`, `GPIO_PLAY_LED`, `GPIO_CHIP`. `GPIO_LINE` sigue valiendo como alias del botón de grabar.

#### macOS

Con [Homebrew](https://brew.sh):

```bash
brew install ffmpeg node
```

Para `npm run dev`, el terminal (o Cursor) necesita permiso de **Accesibilidad**:  
Ajustes del Sistema → Privacidad y seguridad → Accesibilidad.

#### Windows

Con [winget](https://learn.microsoft.com/windows/package-manager/winget/):

```powershell
winget install --id Gyan.FFmpeg -e
winget install --id OpenJS.NodeJS.LTS -e
```

O con [Chocolatey](https://chocolatey.org):

```powershell
choco install ffmpeg nodejs
```

Cierra y abre la terminal después de instalar para que `ffmpeg` y `node` estén en el `PATH`.  
Nota: hoy el modo de desarrollo interactivo (`dev`) está pensado para macOS; en Windows puedes usar las herramientas de setup (`find:group`, `ping:tg`).

### Configuración

#### Bot de Telegram

Crea un bot y ten listo el **grupo de Telegram de la familia** (puedes crear uno nuevo o usar uno existente si tienes acceso).

**Crear el bot**

1. Abre Telegram y habla con [@BotFather](https://t.me/BotFather).
2. Envía `/newbot` y sigue las instrucciones (nombre visible y username que termine en `bot`).
3. BotFather te da un **token** parecido a `123456:ABC-DEF...`. Ese valor va en `TELEGRAM_TOKEN`.
4. Desactiva la privacidad de grupo del bot (necesario para que vea las notas de voz del grupo familiar):
   - En BotFather: `/mybots` → elige tu bot → **Bot Settings** → **Group Privacy** → **Turn off**.
   - También puedes usar `/setprivacy` → elige el bot → **Disable**.

Con `npm start` o `npm run dev` en ejecución, el bot responde `pong` a `ping` (sin distinguir mayúsculas) tanto en un chat privado como en el grupo familiar. Para iniciar un chat privado, primero abre el bot y envíale `/start`.

**Crear el grupo familiar** (si aún no tienes uno)

1. En Telegram, toca el ícono de lápiz / menú y elige **Nuevo grupo** (o *New Group*).
2. Elige al menos un contacto de la familia (Telegram pide al menos otra persona para crear el grupo) y ponle un nombre, por ejemplo “Familia”.
3. Entra al grupo → toca el nombre del grupo arriba → **Añadir miembros** / *Add members*.
4. Busca el username de tu bot (el que termina en `bot`) y agrégalo.

Si el grupo ya existe, solo agrega el bot con los pasos 3–4.

**Cómo obtener el `CHAT_ID` del grupo**

Es un número que identifica al grupo familiar (p. ej. `-1001234567890`). No lo inventes: el proyecto te lo muestra.

1. Ten `TELEGRAM_TOKEN` en tu `.env` (el token de BotFather).
2. Confirma que **Group Privacy** del bot está en **Turn off** (ver arriba).
3. Agrega el bot al grupo familiar (si aún no está).
4. Ejecuta el comando y, **mientras espera**, escribe en el grupo un mensaje al bot (por ejemplo `/start@FamilyVoiceMessageBot` o `@FamilyVoiceMessageBot hola`):

```bash
npm run find:group
```

5. Copia la línea `CHAT_ID=...` que imprima a tu `.env`.
6. Comprueba:

```bash
npm run ping:tg
```

Si llega `pong` al grupo, está bien. Si `CHAT_ID` es un chat privado con el bot, el comando falla y no envía el mensaje.

#### Archivo `.env`

Copia `.env.example` a `.env` y completa el token del bot, el `CHAT_ID` del grupo familiar y `OPENAI_API_KEY`:

```bash
cp .env.example .env
```

Ejemplo:

```env
TELEGRAM_TOKEN=123456:ABC-DEF...
CHAT_ID=-1001234567890
OPENAI_API_KEY=...
# ADMIN_USER_IDS=123456789
```

En un chat privado con el bot, envía `/id` para ver tu ID numérico de Telegram. Ponlo en `ADMIN_USER_IDS` (varios IDs separados por coma) y reinicia la caja. Los comandos `/mode`, `/status`, `/health` y `/logs` solo responden a los IDs autorizados. `ping`, `/help` y `/id` no requieren autorización. `/logs` conserva avisos y errores solo en memoria desde el último arranque.

### Dependencias del proyecto

```bash
npm install
```

### Ejecutar

Hay dos modos, y el proceso **queda corriendo** en ambos. El hardware se detecta solo, así que el modo es lo único que eliges:

| Modo | Comando | Dónde | Entrada |
|------|---------|-------|---------|
| Producción | `npm start` | Solo Raspberry Pi | Botones GPIO, nada más |
| Desarrollo | `npm run dev` | Raspberry Pi o Mac | Teclado, además de los botones si estás en la Pi |

En la Pi, `dev` usa el mismo ffmpeg / ALSA y los mismos LEDs que producción — lo único que agrega es el teclado. Sirve para depurar la caja entera sin cablear botones ni levantar el servicio.

#### Producción

En la Raspberry Pi (botones GPIO + LEDs + ffmpeg sobre ALSA):

- Mantén pulsado **grabar** para hablar; suelta para enviar al grupo (el audio solo vive en `temp/` hasta enviarse).
- Cuando alguien del grupo envía una nota de voz, suena `chimes.mp3` y el LED de **oír** se enciende; púlsalo para escucharla. El LED permanece apagado durante toda la reproducción y vuelve a encenderse al terminar si quedan más audios pendientes. Sin mensajes nuevos, ese mismo botón repite el último audio cuantas veces quieras.
- El chime suena solo en la transición de apagado a encendido, y nunca mientras se está grabando, para no colarse en el mensaje del niño. Si `chimes.mp3` falta o ffmpeg no puede decodificarlo, lo avisa en el log una vez y la caja sigue funcionando en silencio.
- El archivo viene masterizado a -27 LUFS, 13 dB por debajo de las notas de voz, así que se reproduce con `+13 dB` fijos (`CHIME_GAIN_DB` en `lib/chime.ts`) para que quede al mismo volumen que los mensajes. A diferencia de las voces no se usa `loudnorm`: en un clip de dos segundos el filtro bombea el nivel en vez de corregirlo. Si lo quieres más fuerte o más suave, cambia esa constante; por encima de +16 dB empieza a saturar.

```bash
npm start
```

Al arrancar enciende los dos LEDs a la vez durante 2 segundos para que veas si están bien cableados; el que no encienda es un problema de cables, no de software. Después imprime qué micrófono va a usar y con cuánta ganancia:

```text
Micrófono: USB PnP Sound Device (plughw:1,0)
  Ganancia de captura: 12 % — baja. Súbela con `alsamixer -c 1` (F4 = Capture) y guárdala con `sudo alsactl store`.
Parlante: bcm2835 Headphones (plughw:0,0)
  Volumen de salida: 40 % — baja. Súbela con `alsamixer -c 0` (F3 = Playback) y guárdala con `sudo alsactl store`.
```

Cuando todo está listo, **`npm start`** avisa al grupo familiar con un mensaje de texto — **“Family Voice Box lista para comunicarse!”** — así se sabe que la caja está encendida sin tener que preguntar. El aviso espera a que la caja esté **realmente escuchando** el grupo, no solo a que el programa arrancara: al iniciar descarta los mensajes viejos para no reproducirlos, y anunciarse antes de terminar esa limpieza podría tirar a la basura una respuesta inmediata. Si ese envío falla, lo registra en consola pero la caja sigue funcionando igual. `npm run dev` no lo manda: son sesiones de depuración y el grupo recibiría un aviso en cada reinicio.

#### Volumen

Hay dos niveles distintos y conviene no confundirlos.

El **mezclador de ALSA** es la ganancia fija del hardware, y es la causa habitual de que todo suene bajo: muchas placas USB vienen de fábrica cerca de 0 %. Es lo que reporta el arranque. Se ajusta con `alsamixer -c N` —**F4** para las entradas, **F3** para las salidas— y se persiste con `sudo alsactl store`, si no se pierde al reiniciar. La HDMI nunca puede ser la culpable de una grabación baja: `/proc/asound/pcm` en captura no lista las salidas de la Pi (jack y HDMI).

La **normalización por software** es lo que hace este proyecto con ffmpeg en cada audio, porque el mezclador es un valor fijo y el niño habla a distinta distancia cada vez. Al enviar aplica `speechnorm` sobre el clip ya grabado (no en vivo, para no comerse las primeras palabras); al reproducir aplica `loudnorm` a −14 LUFS, para que las notas de voz de la familia lleguen todas al mismo volumen. Si tu ffmpeg no trae alguno de esos filtros, avisa en el log y sigue sin normalizar. Para desactivarlo, `AUDIO_NORMALIZE=off` en `.env`.

Súbelo primero en el mezclador y deja la normalización para lo que el mezclador no puede arreglar. Normalizar una señal muy débil amplifica también el ruido de fondo.

#### Frecuencia de muestreo

Opus, el códec de las notas de voz de Telegram, funciona **siempre** a 48 kHz. Grabar a cualquier otra frecuencia obliga a dos conversiones invisibles: ALSA remuestrea al capturar y ffmpeg vuelve a remuestrear al codificar. Y el remuestreador de la capa `plug` de ALSA es de mala calidad salvo que esté instalado `libasound2-plugins`.

Por eso, al empezar cada grabación, la caja le pregunta al micrófono qué frecuencias admite (`/proc/asound/cardN/stream0` en USB; `plughw` dice que acepta cualquier cosa) y elige 48 kHz si está dentro de su rango. Si el micrófono no llega, graba a la mejor que tenga y deja la única conversión en manos de ffmpeg, cuyo remuestreador es muy superior al de ALSA. El arranque informa cuál eligió y por qué. Para forzarla: `ALSA_RATE=48000` en `.env`.

`npm start` **ignora el teclado**: solo escucha los botones GPIO. Un teclado USB olvidado dentro de la caja, o una placa de sonido USB que se registra como HID, podrían disparar grabaciones fantasma, así que en funcionamiento los botones son la única fuente de pulsaciones.

Además, las grabaciones de **menos de 2 segundos no se envían**: casi siempre son una pulsación fantasma. El audio queda en `temp/` y el motivo se registra en el log, para poder escucharlo y entender qué las dispara.

En la Pi conviene el [arranque automático](#arranque-automático-raspberry-pi) en lugar de lanzar `npm start` a mano.

#### Desarrollo

Espacio (mantener) para grabar y `p` para oír audios del grupo. Pulsa `f` para dejar de escuchar el teclado durante esta ejecución y usar otras aplicaciones sin que espacio inicie grabaciones; reinicia el comando para volver a habilitarlo. Los botones GPIO siguen funcionando en la Pi. Los LEDs de grabar/oír se reflejan en consola (`●`/`○`) con la misma lógica que en la Pi: el de oír se apaga mientras se reproduce un audio y refleja si quedan voces pendientes al terminar:

```bash
npm run dev
```

En la Pi este modo lee el teclado por evdev (`input-event`), que da key-up real. Enchufa un **teclado USB** a la Pi — el de tu sesión SSH no cuenta — y agrega tu usuario al grupo `input`:

```bash
sudo usermod -aG input $USER
```

Cierra sesión o reinicia después. Si no aparece ningún `*-event-kbd`, cae al teclado de la propia terminal SSH, que no tiene key-up y por eso infiere el "soltar" con temporizadores — ahí un toque de `p` deja el LED encendido ~1,5 s, que es lo que tarda en descartar que sea una pulsación mantenida. Para forzar un dispositivo: `EVDEV_KEYBOARD=/dev/input/eventN` en `.env`.

Si el servicio systemd está activo, párala antes (`sudo systemctl stop family-voice-message-box`) o los dos procesos pelearán por las líneas GPIO.

**Calidad de audio en Mac (`dev`):** puede sonar mal — baja calidad, clicks y microcortes. No es un fallo de este proyecto ni del terminal: en macOS, la captura por `ffmpeg` + AVFoundation tiene ese problema conocido. El modo dev sirve para probar el flujo (botón, tiempos, Telegram), no para juzgar la calidad final del micrófono. La calidad real se evalúa en la Raspberry Pi (`npm start`).

Ctrl+C para salir.

Para descubrir el `CHAT_ID` del grupo familiar (mientras el comando espera, envía `/start@TuBot` en el grupo):

```bash
npm run find:group
```

Para enviar un mensaje `pong` al grupo familiar (usa `.env`):

```bash
npm run ping:tg
```

### Arranque automático (Raspberry Pi)

Para que la caja arranque sola al encender la Pi (sin teclado ni `npm start` manual):

1. Completa el [setup](#setup), `.env` y `npm install` en la Pi.
2. Instala y activa el servicio:

```bash
chmod +x scripts/install-boot-service.sh
sudo ./scripts/install-boot-service.sh
```

El `chmod` sobra si clonaste el repo con `git clone` (el bit de ejecución viaja en el commit), pero hace falta si lo bajaste como ZIP o lo copiaste desde Windows o un pendrive FAT. Ejecutarlo igual no molesta.

El script genera `/etc/systemd/system/family-voice-message-box.service` desde `systemd/family-voice-message-box.service`, lo habilita y lo arranca. Usa el usuario que invocó `sudo`, el `node` del `PATH` y el directorio del repo. Antes de iniciar, el servicio intenta `git pull --ff-only` para actualizar el checkout. Si no hay red o el pull no puede avanzar, continúa con la versión instalada; el error queda en el journal.

#### Comprobar que está corriendo

El servicio corre en segundo plano: **no abre ninguna terminal ni muestra nada en pantalla**. Las señales de que arrancó bien son los dos LEDs encendidos 2 segundos y el aviso en el grupo de Telegram; todo lo demás va al journal, no a una pantalla.

```bash
systemctl status family-voice-message-box
```

Mira la línea `Active:`:

| Dice | Significa |
|------|-----------|
| `active (running)` | Todo bien, la caja está escuchando los botones |
| `activating (auto-restart)` o `failed` | Está crasheando y systemd lo reintenta cada 5 s — mira los logs |
| `Unit ... could not be found` | El servicio nunca se instaló (¿corriste el script sin `sudo`? aborta si no eres root) |

Que arranque solo al encender la Pi es algo aparte; se confirma con `systemctl is-enabled family-voice-message-box`, que tiene que responder `enabled`.

Para ver qué hizo desde el último arranque, o seguirlo en vivo mientras pulsas los botones:

```bash
journalctl -u family-voice-message-box -b --no-pager
journalctl -u family-voice-message-box -f
journalctl -u family-voice-message-box -b -p warning   # solo errores y avisos
```

Los errores salen **en rojo** y los avisos en amarillo, tanto en la terminal como en `journalctl`. En la terminal es color ANSI; como servicio no hay terminal, así que se marcan con la prioridad de syslog, que es lo que `journalctl` colorea y lo que hace funcionar el filtro `-p` de arriba.

**No ejecutes `npm start` mientras el servicio corre**: los dos procesos pelearían por las mismas líneas GPIO y `gpiomon` fallaría. Párala primero.

```bash
npm run stop:pi                         # detener el servicio
sudo systemctl restart family-voice-message-box   # después de un git pull
sudo systemctl disable --now family-voice-message-box
```

`npm run stop:pi` puede pedir la contraseña de `sudo`.

El usuario del servicio debe pertenecer a los grupos `audio` y `gpio` (el script lo intenta con `usermod`). Si acabas de agregarlos, reinicia la sesión o la Pi.

#### Actualizar la caja por SSH

No hace falta pantalla, teclado ni ratón. Con la Pi encendida y en la misma red, se entra desde la terminal de la Mac:

```bash
ssh pi@raspberrypi.local
```

Cambia `pi` por tu usuario y `raspberrypi` por el hostname de la Pi. El sufijo `.local` lo resuelve macOS por mDNS, así que no hace falta averiguar la IP; si no responde, búscala en el router y usa `ssh pi@192.168.1.X`. SSH tiene que estar habilitado: se activa al grabar la tarjeta con Raspberry Pi Imager, con `sudo raspi-config` (Interface Options → SSH), o creando un archivo vacío llamado `ssh` en la partición de arranque de la SD.

Ya dentro, actualizar es lo de siempre:

```bash
cd ~/family-voice-message-box
git pull
sudo ./scripts/install-boot-service.sh
```

El `git pull` no pide credenciales porque el remoto es HTTPS público. El instalador vuelve a generar la unidad, la recarga y reinicia el servicio. **No hace falta reiniciar la Pi**. Si el `git pull` tocó `package.json` o `package-lock.json`, corre `npm install` antes del instalador.

El restart repite el test de LEDs y el aviso a Telegram, así que ya sirve de comprobación. Para ver el detalle, deja el `journalctl -f` de [Comprobar que está corriendo](#comprobar-que-está-corriendo) abierto en la sesión SSH mientras pulsas los botones de la caja.

##### En un solo comando desde la Mac

`npm run update:pi` hace todo lo anterior sin abrir una sesión: entra por SSH, actualiza, instala dependencias si cambiaron y te muestra las últimas 25 líneas del log. Para el servicio predeterminado también vuelve a instalar la unidad systemd antes de arrancar, así recoge sus cambios.

Necesita una línea en el `.env` **de la Mac**:

```bash
RASPBERRY_HOST=pi@raspberrypi.local
```

Opcionalmente `RASPBERRY_DIR` (por defecto `family-voice-message-box`, relativo al home de la Pi, o una ruta absoluta) y `RASPBERRY_SERVICE` (por defecto el nombre del servicio).

**No pongas la contraseña en el `.env`.** Con dos comandos, que se corren una sola vez, el comando queda sin pedir nada. El primero copia tu clave SSH a la Pi:

```bash
ssh-keygen -t ed25519   # solo si aún no tienes ~/.ssh/id_ed25519
ssh-copy-id pi@raspberrypi.local
```

El segundo, ya en la Pi, permite reiniciar **solo ese servicio** sin contraseña. Es más seguro que guardar la contraseña, porque no habilita ningún otro `sudo`:

```bash
echo "$USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart family-voice-message-box" | sudo tee /etc/sudoers.d/family-voice-message-box
sudo chmod 440 /etc/sudoers.d/family-voice-message-box
```

Sin esos dos pasos el comando funciona igual, solo que te pedirá la contraseña de SSH y la de `sudo` por terminal.

Si prefieres editar archivos —`.env`, por ejemplo— en vez de pelear con `nano`, la extensión **Remote - SSH** de Cursor o VS Code abre la carpeta de la Pi como si fuera local, con editor y terminal integrada.

------

## Licencia

[MIT](LICENSE)
