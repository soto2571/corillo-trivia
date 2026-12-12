import { useEffect, useMemo, useRef, useState } from 'react'
import Peer from 'peerjs'
import Avatar from '../Avatar.jsx'
import { COLORS, PEER_PREFIX, SHAPES, peerOptions, uid } from '../lib/game.js'
import { fileToAvatar, load, save, useNow } from '../lib/utils.js'

export default function Player({ initialCode }) {
  const [code, setCode] = useState(initialCode)
  const [profile, setProfile] = useState(() => load('corillo_profile', { name: '', photo: null }))
  const [joined, setJoined] = useState(false)

  const pid = useMemo(() => {
    let id = localStorage.getItem('corillo_pid')
    if (!id) {
      id = uid() + uid()
      localStorage.setItem('corillo_pid', id)
    }
    return id
  }, [])

  if (!joined) {
    return (
      <JoinForm
        code={code}
        setCode={setCode}
        lockCode={!!initialCode}
        profile={profile}
        onJoin={(p) => {
          setProfile(p)
          save('corillo_profile', p)
          setJoined(true)
        }}
      />
    )
  }
  return <PlayerGame code={code} profile={profile} pid={pid} onEditProfile={() => setJoined(false)} />
}

function JoinForm({ code, setCode, lockCode, profile, onJoin }) {
  const [name, setName] = useState(profile.name)
  const [photo, setPhoto] = useState(profile.photo)
  const [busy, setBusy] = useState(false)

  const pick = async (file) => {
    if (!file) return
    setBusy(true)
    try {
      setPhoto(await fileToAvatar(file))
    } catch {
      alert('No pude leer esa foto, intenta con otra.')
    }
    setBusy(false)
  }

  const canJoin = name.trim() && code.trim().length >= 4

  return (
    <div className="phone join">
      <h1 className="title small-title">Trivia del Corillo</h1>

      <label className="photo-pick">
        {photo ? <img src={photo} alt="Tu foto" /> : <span>{busy ? '…' : '📸'}</span>}
        <input type="file" accept="image/*" onChange={(e) => pick(e.target.files[0])} />
      </label>
      <p className="muted small center">{photo ? 'Toca para cambiar la foto' : 'Toca para ponerte foto'}</p>

      <input className="field" placeholder="Tu nombre" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
      {!lockCode && (
        <input
          className="field code-field"
          placeholder="Código de sala"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
      )}

      <button className="btn primary big full" disabled={!canJoin || busy} onClick={() => onJoin({ name: name.trim(), photo })}>
        Entrar {lockCode ? `a la sala ${code}` : ''} 🎉
      </button>
    </div>
  )
}

function PlayerGame({ code, profile, pid, onEditProfile }) {
  const [status, setStatus] = useState('connecting') // connecting | connected | reconnecting | nohost
  const [view, setView] = useState(null)
  const [deadline, setDeadline] = useState(0)
  const [pick, setPick] = useState({ q: -1, option: null })
  const connRef = useRef(null)

  useEffect(() => {
    let dead = false
    let peer = null
    let conn = null
    let retryTimer = null
    let openTimer = null

    const retry = () => {
      if (dead) return
      clearTimeout(retryTimer)
      clearTimeout(openTimer)
      setStatus((s) => (s === 'nohost' ? s : s === 'connected' ? 'reconnecting' : s))
      retryTimer = setTimeout(connect, 2500)
    }

    const connect = () => {
      if (dead) return
      try { peer && peer.destroy() } catch { /* nada */ }
      peer = new Peer(peerOptions())
      peer.on('open', () => {
        conn = peer.connect(PEER_PREFIX + code, { serialization: 'json', reliable: true })
        connRef.current = conn
        openTimer = setTimeout(() => { if (!conn.open) retry() }, 10000)
        conn.on('open', () => {
          clearTimeout(openTimer)
          setStatus('connected')
          conn.send({ type: 'join', id: pid, name: profile.name, photo: profile.photo })
        })
        conn.on('data', (msg) => {
          if (msg?.type !== 'state') return
          setView(msg)
          if (msg.phase === 'question') setDeadline(Date.now() + msg.remainingMs)
        })
        conn.on('close', retry)
        conn.on('error', retry)
      })
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') setStatus('nohost')
        retry()
      })
    }
    connect()

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !(conn && conn.open)) {
        clearTimeout(retryTimer)
        connect()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      dead = true
      clearTimeout(retryTimer)
      clearTimeout(openTimer)
      document.removeEventListener('visibilitychange', onVisible)
      try { peer && peer.destroy() } catch { /* nada */ }
    }
  }, [code, pid, profile])

  const answer = (i) => {
    const conn = connRef.current
    if (!conn || !conn.open || !view) return
    conn.send({ type: 'answer', option: i })
    setPick({ q: view.qIndex, option: i })
    if (navigator.vibrate) navigator.vibrate(40)
  }

  const me = view?.me || { name: profile.name, photo: profile.photo, score: 0 }

  return (
    <div className="phone">
      <div className="phone-top">
        <Avatar player={me} size={40} />
        <span className="pname">{me.name}</span>
        <div className="spacer" />
        <span className="pill">{me.score || 0} pts</span>
      </div>

      {status !== 'connected' || !view ? (
        <Connecting status={status} code={code} onEdit={onEditProfile} />
      ) : (
        <PhoneScreen view={view} deadline={deadline} pick={pick} onAnswer={answer} onEdit={onEditProfile} />
      )}
    </div>
  )
}

function Connecting({ status, code, onEdit }) {
  return (
    <div className="phone-center">
      <div className="spinner" />
      {status === 'nohost' ? (
        <>
          <h2>No encuentro la sala {code}</h2>
          <p className="muted">¿El TV tiene la sala abierta? Sigo intentando…</p>
        </>
      ) : (
        <h2>{status === 'reconnecting' ? 'Reconectando…' : `Entrando a la sala ${code}…`}</h2>
      )}
      <button className="link" onClick={onEdit}>Cambiar nombre, foto o código</button>
    </div>
  )
}

function PhoneScreen({ view, deadline, pick, onAnswer, onEdit }) {
  const now = useNow(250)
  const { phase, question, me } = view
  const myAnswer = view.myAnswer ?? (pick.q === view.qIndex ? pick.option : null)

  if (phase === 'setup' || phase === 'lobby') {
    return (
      <div className="phone-center">
        <Avatar player={me} size={140} className="pop" />
        <h2>¡Estás dentro, {me?.name}! 🎉</h2>
        <p className="muted">Mira el TV. El juego empieza pronto.</p>
        <p className="muted small">{view.playerCount} en la sala</p>
        <button className="link" onClick={onEdit}>Cambiar nombre o foto</button>
      </div>
    )
  }

  if (phase === 'question' && question) {
    const left = Math.max(0, Math.ceil((deadline - now) / 1000))
    if (myAnswer != null) {
      return (
        <div className="phone-center">
          <div className="big-swatch pop" style={{ background: COLORS[myAnswer % COLORS.length] }}>{SHAPES[myAnswer % SHAPES.length]}</div>
          <h2>Votaste por {question.options[myAnswer]}</h2>
          <p className="muted">Esperando a los demás… ⏳</p>
        </div>
      )
    }
    if (left === 0) {
      return (
        <div className="phone-center">
          <h2>⏰ Se acabó el tiempo</h2>
        </div>
      )
    }
    return (
      <div className="phone-q">
        <div className="phone-q-head">
          <span className="pill">{view.qIndex + 1}/{view.total}</span>
          <span className={`phone-clock ${left <= 5 ? 'urgent' : ''}`}>{left}</span>
        </div>
        <p className="phone-q-text">{question.text}</p>
        <div className={`phone-opts n${question.options.length}`}>
          {question.options.map((label, i) => (
            <button key={i} className="phone-opt" style={{ background: COLORS[i % COLORS.length] }} onClick={() => onAnswer(i)}>
              <span className="shape">{SHAPES[i % SHAPES.length]}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  if ((phase === 'reveal' || phase === 'scores') && question) {
    const winners = view.correctOptions || []
    const right = myAnswer != null && winners.includes(myAnswer)
    return (
      <div className={`phone-center result ${right ? 'good' : myAnswer != null ? 'bad' : ''}`}>
        <div className="result-emoji pop">{right ? '🎯' : myAnswer != null ? '😬' : '😴'}</div>
        <h2>{right ? '¡Le diste!' : myAnswer != null ? 'Nope' : 'No contestaste'}</h2>
        {right && <div className="plus">+{me.lastPoints}</div>}
        {winners.length > 0 && (
          <p className="muted">La mayoría votó: <b>{winners.map((i) => question.options[i]).join(' / ')}</b></p>
        )}
        <p className="rank-line">Vas en el lugar <b>#{me.rank}</b> de {view.playerCount}</p>
      </div>
    )
  }

  if (phase === 'final') {
    const medal = ['🥇', '🥈', '🥉'][me.rank - 1] || '🎮'
    return (
      <div className="phone-center">
        <div className="result-emoji pop">{medal}</div>
        <h2>Quedaste #{me.rank} de {view.playerCount}</h2>
        <p className="plus">{me.score} pts</p>
        <p className="muted">{me.correct} de {view.total} buenas</p>
        <p className="muted small">Mira el TV para las tablas 🏆</p>
      </div>
    )
  }

  return (
    <div className="phone-center">
      <div className="spinner" />
    </div>
  )
}
