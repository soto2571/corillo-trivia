import { useEffect, useReducer, useRef, useState } from 'react'
import Peer from 'peerjs'
import { DROP_AFTER_MS, EMPTY_GAME, ICE_GRACE_MS, OFFLINE_AFTER_MS, PEER_PREFIX, expectedVoters, isComplete, makeCode, peerOptions, reducer, rosterFor, rosterKey, viewFor } from '../lib/game.js'
import { load, save } from '../lib/utils.js'
import Lobby from './Lobby.jsx'
import WritingScreen from './WritingScreen.jsx'
import { useBots } from './bots.js'
import { QuestionScreen, RevealPickScreen, RevealVotesScreen, ScoresScreen, FinalScreen } from './GameScreens.jsx'

export default function Host() {
  const [game, dispatch] = useReducer(reducer, null, () => {
    const saved = load('corillo_game2', {})
    return { ...EMPTY_GAME, ...saved, settings: { ...EMPTY_GAME.settings, ...(saved.settings || {}) } }
  })
  const [peerStatus, setPeerStatus] = useState('off') // off | connecting | ready
  const conns = useRef(new Map()) // playerId -> DataConnection
  const gameRef = useRef(game)
  gameRef.current = game

  useEffect(() => save('corillo_game2', game), [game])

  useBots(game, gameRef, dispatch)

  // La sala se crea sola la primera vez
  useEffect(() => {
    if (!game.code) dispatch({ type: 'openLobby', code: makeCode() })
  }, [game.code])

  // ---------- Servidor de la sala (PeerJS / WebRTC) ----------
  useEffect(() => {
    if (!game.code) return
    let dead = false
    let peer = null
    let retryTimer = null

    const dropConn = (conn) => {
      if (conn.playerId && conns.current.get(conn.playerId) === conn) {
        conns.current.delete(conn.playerId)
        dispatch({ type: 'disconnect', id: conn.playerId })
      }
    }

    // Llegó algo de este teléfono: si estaba marcado desconectado, vuelve a verde
    const markSeen = (conn) => {
      conn.lastSeen = Date.now()
      if (conn.offline && conn.playerId && conns.current.get(conn.playerId) === conn) {
        conn.offline = false
        dispatch({ type: 'online', id: conn.playerId })
      }
    }

    const handleConn = (conn) => {
      conn.lastSeen = Date.now()
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return
        if (msg.type === 'ping') conn.sendsPings = true
        if (msg.type === 'bye') {
          dropConn(conn)
          conn.close()
          return
        }
        if (msg.type === 'join' && typeof msg.id === 'string') {
          const old = conns.current.get(msg.id)
          if (old && old !== conn) old.close()
          conn.playerId = msg.id
          conn.rosterKey = null
          conn.offline = false
          conn.lastSeen = Date.now()
          conns.current.set(msg.id, conn)
          const name = String(msg.name || 'Sin nombre').trim().slice(0, 20) || 'Sin nombre'
          const photo = typeof msg.photo === 'string' && msg.photo.length < 300000 ? msg.photo : null
          dispatch({ type: 'join', id: msg.id, name, photo })
          setTimeout(() => sendTo(conn, gameRef.current), 50)
          return
        }
        markSeen(conn)
        if (msg.type === 'answer' && conn.playerId) {
          dispatch({ type: 'answer', id: conn.playerId, option: String(msg.option), now: Date.now() })
        } else if (msg.type === 'draft' && conn.playerId) {
          dispatch({ type: 'draft', id: conn.playerId, items: msg.items, done: msg.done })
        } else if (msg.type === 'again' && conn.playerId && gameRef.current.phase === 'final') {
          dispatch({ type: 'reset' })
        }
      })
      conn.on('close', () => dropConn(conn))
    }

    // ¿Sigue ahí cada teléfono? Se mira el latido y el estado de la conexión WebRTC.
    // Solo se marca gris en el TV; la conexión NO se corta (si el teléfono sigue vivo, vuelve a verde solo).
    // Se cierra de verdad únicamente si lleva mucho rato sin dar señales.
    const sweep = setInterval(() => {
      const now = Date.now()
      for (const conn of [...conns.current.values()]) {
        const ice = conn.peerConnection?.iceConnectionState
        if (['disconnected', 'failed', 'closed'].includes(ice)) conn.iceDownSince = conn.iceDownSince || now
        else conn.iceDownSince = 0
        const iceDown = conn.iceDownSince && now - conn.iceDownSince > ICE_GRACE_MS
        const silent = conn.sendsPings && now - conn.lastSeen > OFFLINE_AFTER_MS
        if ((iceDown || silent) && !conn.offline) {
          conn.offline = true
          dispatch({ type: 'disconnect', id: conn.playerId })
        }
        if (conn.offline && now - conn.lastSeen > DROP_AFTER_MS) {
          dropConn(conn)
          try { conn.close() } catch { /* nada */ }
        }
      }
    }, 2000)

    // El servidor de PeerJS solo sirve para que los teléfonos nuevos encuentren al TV. Si se pierde,
    // PeerJS deja vivas las conexiones con los teléfonos que ya entraron: solo hay que reconectarse a él.
    // (Antes se destruía todo y todos los teléfonos salían en "Reconectando".)
    const reconnectSoon = () => {
      if (dead) return
      setPeerStatus('connecting')
      clearTimeout(retryTimer)
      retryTimer = setTimeout(() => {
        if (dead) return
        if (peer.destroyed) start()
        else if (peer.disconnected) {
          try { peer.reconnect() } catch { reconnectSoon() }
        }
      }, 3000)
    }

    const start = () => {
      if (dead) return
      setPeerStatus('connecting')
      peer = new Peer(PEER_PREFIX + game.code, peerOptions())
      peer.on('open', () => setPeerStatus('ready'))
      peer.on('connection', handleConn)
      peer.on('disconnected', reconnectSoon)
      peer.on('error', (err) => {
        if (dead) return
        if (peer.destroyed || peer.disconnected) reconnectSoon()
        else console.warn('[peer]', err.type, err)
      })
    }
    start()

    return () => {
      dead = true
      clearTimeout(retryTimer)
      clearInterval(sweep)
      try { peer && peer.destroy() } catch { /* nada */ }
      conns.current.clear()
      setPeerStatus('off')
    }
  }, [game.code])

  // ---------- Mandar el estado a cada teléfono cuando cambia algo ----------
  useEffect(() => {
    for (const conn of conns.current.values()) sendTo(conn, game)
  }, [game])

  // ---------- Fase de escribir: se acaba el tiempo o todos terminaron ----------
  useEffect(() => {
    if (game.phase !== 'writing') return
    const t = setTimeout(() => dispatch({ type: 'startGame', now: Date.now() }), Math.max(0, game.writeEndsAt - Date.now()))
    return () => clearTimeout(t)
  }, [game.phase, game.writeEndsAt])

  useEffect(() => {
    if (game.phase !== 'writing') return
    const online = Object.values(game.players).filter((p) => p.connected)
    if (online.length && online.every((p) => game.drafts[p.id]?.done && game.drafts[p.id].items.some(isComplete))) {
      const t = setTimeout(() => dispatch({ type: 'startGame', now: Date.now() }), 1500)
      return () => clearTimeout(t)
    }
  }, [game])

  // ---------- Pregunta: se acaba el tiempo o todos votaron ----------
  useEffect(() => {
    if (game.phase !== 'question') return
    const t = setTimeout(() => dispatch({ type: 'revealPick' }), Math.max(0, game.endsAt - Date.now()))
    return () => clearTimeout(t)
  }, [game.phase, game.qIndex, game.endsAt])

  useEffect(() => {
    if (game.phase !== 'question') return
    const voters = expectedVoters(game)
    if (voters.every((p) => game.answers[p.id])) {
      const t = setTimeout(() => dispatch({ type: 'revealPick' }), 900)
      return () => clearTimeout(t)
    }
  }, [game])

  // ---------- Teclado: Enter / Espacio / → para avanzar ----------
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'BUTTON', 'SELECT'].includes(document.activeElement?.tagName)) return
      if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      advance(gameRef.current, dispatch)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const next = () => advance(game, dispatch)

  // Sacar a alguien: se le avisa al teléfono para que no se vuelva a conectar solo
  const kick = (id) => {
    const conn = conns.current.get(id)
    conns.current.delete(id)
    if (conn) {
      try { if (conn.open) conn.send({ type: 'kicked' }) } catch { /* nada */ }
      setTimeout(() => { try { conn.close() } catch { /* nada */ } }, 300)
    }
    dispatch({ type: 'kick', id })
  }

  switch (game.phase) {
    case 'lobby':
      return (
        <Lobby
          game={game}
          peerStatus={peerStatus}
          onSettings={(patch) => dispatch({ type: 'settings', patch })}
          onStart={() => dispatch({ type: 'startWriting', now: Date.now() })}
          onKick={kick}
        />
      )
    case 'writing':
      return <WritingScreen game={game} onKick={kick} onStartNow={() => dispatch({ type: 'startGame', now: Date.now() })} />
    case 'question':
      return <QuestionScreen game={game} onReveal={() => dispatch({ type: 'revealPick' })} />
    case 'revealPick':
      return <RevealPickScreen game={game} onNext={() => dispatch({ type: 'revealVotes' })} />
    case 'revealVotes':
      return (
        <RevealVotesScreen
          game={game}
          onScores={() => dispatch({ type: 'scores' })}
          onNext={() => dispatch({ type: 'next', now: Date.now() })}
        />
      )
    case 'scores':
      return <ScoresScreen game={game} onNext={next} onEnd={() => dispatch({ type: 'final' })} />
    case 'final':
      return <FinalScreen game={game} onAgain={() => dispatch({ type: 'reset' })} />
    default:
      return null
  }
}

function sendTo(conn, g) {
  if (!conn.open || !conn.playerId) return
  const key = rosterKey(g)
  if (conn.rosterKey !== key) {
    conn.send({ type: 'roster', players: rosterFor(g) })
    conn.rosterKey = key
  }
  conn.send(viewFor(g, conn.playerId))
}

/** Avanzar con el teclado. Cada 5 preguntas sale la tabla de puntos sola. */
function advance(g, dispatch) {
  if (g.phase === 'question') dispatch({ type: 'revealPick' })
  else if (g.phase === 'revealPick') dispatch({ type: 'revealVotes' })
  else if (g.phase === 'revealVotes') {
    const last = g.qIndex + 1 >= g.questions.length
    if (last || (g.qIndex + 1) % 5 === 0) dispatch({ type: 'scores' })
    else dispatch({ type: 'next', now: Date.now() })
  } else if (g.phase === 'scores') dispatch({ type: 'next', now: Date.now() })
}
