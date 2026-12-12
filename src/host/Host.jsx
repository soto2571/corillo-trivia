import { useEffect, useReducer, useRef, useState } from 'react'
import Peer from 'peerjs'
import { DEFAULT_CONFIG, EMPTY_GAME, PEER_PREFIX, makeCode, peerOptions, reducer, viewFor } from '../lib/game.js'
import { load, save } from '../lib/utils.js'
import Editor from './Editor.jsx'
import Lobby from './Lobby.jsx'
import { QuestionScreen, RevealScreen, ScoresScreen, FinalScreen } from './GameScreens.jsx'

export default function Host() {
  const [config, setConfig] = useState(() => load('corillo_config', DEFAULT_CONFIG))
  const [game, dispatch] = useReducer(reducer, null, () => ({ ...EMPTY_GAME, ...load('corillo_game', {}) }))
  const [peerStatus, setPeerStatus] = useState('off') // off | connecting | ready
  const conns = useRef(new Map()) // playerId -> DataConnection
  const gameRef = useRef(game)
  gameRef.current = game

  useEffect(() => save('corillo_config', config), [config])
  useEffect(() => save('corillo_game', game), [game])

  // ---------- Servidor de la sala (PeerJS / WebRTC) ----------
  useEffect(() => {
    if (!game.code) return
    let dead = false
    let peer = null
    let retryTimer = null

    const handleConn = (conn) => {
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return
        if (msg.type === 'join' && typeof msg.id === 'string') {
          const old = conns.current.get(msg.id)
          if (old && old !== conn) old.close()
          conn.playerId = msg.id
          conns.current.set(msg.id, conn)
          const name = String(msg.name || 'Sin nombre').trim().slice(0, 20) || 'Sin nombre'
          const photo = typeof msg.photo === 'string' && msg.photo.length < 300000 ? msg.photo : null
          dispatch({ type: 'join', id: msg.id, name, photo })
          // Mandar el estado de inmediato (por si el estado no cambia)
          setTimeout(() => conn.open && conn.send(viewFor(gameRef.current, msg.id)), 50)
        } else if (msg.type === 'answer' && conn.playerId) {
          dispatch({ type: 'answer', id: conn.playerId, option: Number(msg.option), now: Date.now() })
        }
      })
      conn.on('close', () => {
        if (conn.playerId && conns.current.get(conn.playerId) === conn) {
          conns.current.delete(conn.playerId)
          dispatch({ type: 'disconnect', id: conn.playerId })
        }
      })
    }

    const start = () => {
      if (dead) return
      setPeerStatus('connecting')
      peer = new Peer(PEER_PREFIX + game.code, peerOptions())
      peer.on('open', () => setPeerStatus('ready'))
      peer.on('connection', handleConn)
      peer.on('disconnected', () => {
        if (dead || peer.destroyed) return
        setPeerStatus('connecting')
        try { peer.reconnect() } catch { /* se reintenta abajo */ }
      })
      peer.on('error', (err) => {
        if (dead) return
        const fatal = ['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible']
        if (fatal.includes(err.type)) {
          setPeerStatus('connecting')
          try { peer.destroy() } catch { /* nada */ }
          clearTimeout(retryTimer)
          retryTimer = setTimeout(start, 3000)
        } else {
          console.warn('[peer]', err.type, err)
        }
      })
    }
    start()

    return () => {
      dead = true
      clearTimeout(retryTimer)
      try { peer && peer.destroy() } catch { /* nada */ }
      conns.current.clear()
      setPeerStatus('off')
    }
  }, [game.code])

  // ---------- Mandar el estado a cada teléfono cuando cambia algo ----------
  useEffect(() => {
    for (const [id, conn] of conns.current) {
      if (conn.open) conn.send(viewFor(game, id))
    }
  }, [game])

  // ---------- Reloj: se acaba el tiempo → revelar ----------
  useEffect(() => {
    if (game.phase !== 'question') return
    const t = setTimeout(() => dispatch({ type: 'reveal' }), Math.max(0, game.endsAt - Date.now()))
    return () => clearTimeout(t)
  }, [game.phase, game.qIndex, game.endsAt])

  // ---------- Si todos los conectados contestaron → revelar ----------
  useEffect(() => {
    if (game.phase !== 'question') return
    const online = Object.values(game.players).filter((p) => p.connected)
    if (online.length && online.every((p) => game.answers[p.id])) {
      const t = setTimeout(() => dispatch({ type: 'reveal' }), 900)
      return () => clearTimeout(t)
    }
  }, [game])

  // ---------- Teclado: Enter / Espacio / → para avanzar ----------
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) return
      if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return
      const g = gameRef.current
      e.preventDefault()
      if (g.phase === 'question') dispatch({ type: 'reveal' })
      else if (g.phase === 'reveal') dispatch({ type: 'scores' })
      else if (g.phase === 'scores') dispatch({ type: 'next', now: Date.now() })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const playerCount = Object.keys(game.players).length

  switch (game.phase) {
    case 'setup':
      return (
        <Editor
          config={config}
          setConfig={setConfig}
          playerCount={playerCount}
          onCreate={() => dispatch({ type: 'openLobby', code: makeCode() })}
        />
      )
    case 'lobby':
      return (
        <Lobby
          game={game}
          config={config}
          peerStatus={peerStatus}
          onStart={() => dispatch({ type: 'start', questions: config.questions, timeLimit: Number(config.timeLimit) || 20, now: Date.now() })}
          onEdit={() => dispatch({ type: 'toSetup' })}
          onKick={(id) => {
            conns.current.get(id)?.close()
            dispatch({ type: 'kick', id })
          }}
        />
      )
    case 'question':
      return <QuestionScreen game={game} onReveal={() => dispatch({ type: 'reveal' })} />
    case 'reveal':
      return <RevealScreen game={game} onNext={() => dispatch({ type: 'scores' })} />
    case 'scores':
      return (
        <ScoresScreen
          game={game}
          onNext={() => dispatch({ type: 'next', now: Date.now() })}
          onEnd={() => dispatch({ type: 'final' })}
        />
      )
    case 'final':
      return (
        <FinalScreen
          game={game}
          onAgain={() => dispatch({ type: 'reset', phase: 'lobby' })}
          onEditor={() => dispatch({ type: 'reset', phase: 'setup' })}
        />
      )
    default:
      return null
  }
}
