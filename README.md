# 🎉 Trivia del Corillo

Juego estilo Kahoot para jugar en casa: el TV muestra las preguntas, cada quien entra desde su teléfono escaneando un QR (con nombre y foto) y vota por la opción que cree que **más gente del corillo escogió** en la encuesta secreta.

No necesita base de datos ni backend: es una página estática. El TV (tu compu) es el "servidor" de la partida y los teléfonos se conectan directo a él por WebRTC usando [PeerJS](https://peerjs.com).

## Cómo se juega

1. Abre `https://TU-APP.vercel.app/?tv` en la compu conectada al TV.
2. En el editor escribe las preguntas y las opciones (botón **Usar nombres del corillo** las llena rápido).
3. Usa **Copiar para WhatsApp** y mándale las preguntas a cada uno por privado.
4. Cuando te contesten, pon cuántos votos sacó cada opción. La que más votos tenga es la respuesta "correcta" (si hay empate, todas las empatadas cuentan).
5. Activa **Ocultar votos** antes de poner el TV para que nadie vea las respuestas.
6. **Crear sala**: sale el QR. Los panas lo escanean, ponen nombre y foto, y aparecen en pantalla.
7. **¡Empezar!** y a jugar. En el TV puedes avanzar con Enter, Espacio o la flecha →.

### Puntos

* Acertar vale 500 puntos + hasta 500 extra según qué tan rápido contestaste.
* Al final salen tres tablas: **Puntos**, **Más preguntas buenas** y **Más rápidos** (promedio de tiempo en las que acertaste).

## Correr en tu compu

```bash
npm install
npm run dev
```

`npm run dev` ya abre el servidor en tu red local, así que los teléfonos en el mismo WiFi pueden entrar usando la IP de tu Mac (Vite la muestra como "Network", ej. `http://192.168.1.20:5173/?tv`). Con `localhost` los teléfonos no llegan.

## Publicar en GitHub + Vercel

```bash
git init
git add .
git commit -m "Trivia del corillo"
gh repo create corillo-trivia --public --source=. --push   # o créalo en github.com y haz git push
```

Después en [vercel.com/new](https://vercel.com/new) importa el repo. Vercel detecta Vite solo (build `npm run build`, output `dist`). Listo.

## Detalles

* Las preguntas y la partida se guardan en el navegador del TV (localStorage). Si recargas la página del TV, la partida sigue y los teléfonos se reconectan solos.
* Usa **Exportar** para guardar las preguntas en un JSON e **Importar** para cargarlas en otra compu.
* Si una opción se llama igual que un jugador, en el TV sale su foto al lado.
* El servidor público de PeerJS solo se usa para "presentar" los teléfonos con el TV; los datos van directo. Si algún día falla, puedes correr tu propio servidor PeerJS y poner `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH` y `VITE_PEER_SECURE` en las variables de entorno de Vercel.
* Funciona mejor si todos están en el WiFi de la casa.
