import Host from './host/Host.jsx'
import Player from './player/Player.jsx'

export default function App() {
  const params = new URLSearchParams(window.location.search)

  // TV / anfitrión:  /?tv
  if (params.has('tv')) return <Host />

  // Jugadores:  /?sala=ABCD   (o la raíz, donde pueden escribir el código)
  return <Player initialCode={(params.get('sala') || '').toUpperCase()} />
}
