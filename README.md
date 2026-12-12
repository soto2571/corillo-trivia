# 🎉 ¿Quién es más propenso?

Juego de fiesta estilo Kahoot para jugar en casa con el corillo. El TV muestra todo y cada quien juega desde su teléfono escaneando un QR.

No necesita base de datos ni backend: es una página estática. El TV (tu compu) es el "servidor" de la partida y los teléfonos se conectan directo a él por WebRTC usando [PeerJS](https://peerjs.com).

## Cómo se juega

1. Abre `https://TU-APP.vercel.app/?tv` en la compu conectada al TV. Sale un QR y un código de sala.
2. Cada quien escanea, pone su nombre y su foto (se queda guardado en su teléfono para la próxima).
3. En el TV ajustas cuántas preguntas escribe cada uno (5 por defecto), cuánto tiempo tienen para escribirlas (4 min) y cuánto para votar (20 s). Dale a **¡Empezar!**
4. **Fase de escribir:** cada quien completa sus "¿Quién es más propenso a…?" y escoge en secreto a quién le toca. El 🎲 da ideas. En el TV se ve el progreso de todos.
5. Cuando todos terminan (o se acaba el tiempo) arranca el juego con las preguntas **al azar**.
6. En cada pregunta todos votan desde el teléfono **menos el que la escribió**.
7. Se revela primero **quién la escribió y a quién escogió**, y después **qué votó la mayoría**.

En el TV puedes avanzar con Enter, Espacio o la flecha →. Cada 5 preguntas sale la tabla de puntos.

### Puntos

* Si votas por la misma persona que escogió el autor: 500 puntos + hasta 500 extra según qué tan rápido votaste.
* Al final salen 4 tablas: **Puntos**, **Más buenas**, **Más rápidos** (promedio de tiempo en las que acertaste) y **Más señalado** (a quién votaron más en toda la partida).

## Correr en tu compu

```bash
npm install
npm run dev
```

`npm run dev` abre el servidor en tu red local, así que los teléfonos en el mismo WiFi pueden entrar usando la IP de tu Mac (Vite la muestra como "Network", ej. `http://192.168.1.20:5173/?tv`). Con `localhost` los teléfonos no llegan.

## Publicar en GitHub + Vercel

```bash
git init
git add .
git commit -m "Quien es mas propenso"
gh repo create corillo-trivia --public --source=. --push   # o créalo en github.com y haz git push
```

Después en [vercel.com/new](https://vercel.com/new) importa el repo. Vercel detecta Vite solo (build `npm run build`, output `dist`). Listo.

## Detalles

* La partida se guarda en el navegador del TV. Si recargas la página del TV, la partida sigue y los teléfonos se reconectan solos.
* Lo que cada quien va escribiendo se guarda en su teléfono, así que si se le cierra la página no lo pierde.
* El servidor público de PeerJS solo se usa para "presentar" los teléfonos con el TV; los datos van directo. Si algún día falla, puedes correr tu propio servidor PeerJS y poner `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH` y `VITE_PEER_SECURE` en las variables de entorno de Vercel.
* Funciona mejor si todos están en el WiFi de la casa.
* Si un teléfono se queda en "Entrando a la sala…" es que no logra conectarse directo con el TV (teléfono en datos, WiFi de invitados o un router que aísla los equipos). Para que funcione igual en esos casos, crea un servidor TURN gratis (por ejemplo en metered.ca) y pon `VITE_TURN_URL`, `VITE_TURN_USERNAME` y `VITE_TURN_CREDENTIAL` en las variables de entorno de Vercel. En `VITE_TURN_URL` puedes poner varias direcciones separadas por coma.

## Archivos

* `src/lib/game.js`: toda la lógica del juego (fases, puntos, sugerencias). Si quieres cambiar cómo se puntúa, es aquí (`revealPick`).
* `src/host/`: pantallas del TV.
* `src/player/Player.jsx`: pantallas del teléfono.
