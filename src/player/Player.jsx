import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Peer from 'peerjs'
import {
  AlarmClock, Camera, Check, CircleCheckBig, Dices, EyeOff, FileText, Hourglass, Medal, Moon, PartyPopper, Pencil, RotateCcw, Target,
  Trophy, Tv, UserX, X,
} from 'lucide-react'
import Avatar from '../Avatar.jsx'
import { HEARTBEAT_MS, PEER_PREFIX, SUGGESTIONS, isComplete, peerOptions, uid } from '../lib/game.js'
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
      <h1 className="title small-title">¿Quién es más propenso?</h1>

      <label className="photo-pick">
        {photo ? <img src={photo} alt="Tu foto" /> : <span>{busy ? '…' : <Camera size={40} />}</span>}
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
        Entrar {lockCode ? `a la sala ${code}` : ''}
      </button>

      {!lockCode && (
        <a className="btn ghost full host-link" href="?tv">
          <Tv size={18} /> Crear sala (en la compu del TV)
        </a>
      )}
    </div>
  )
}

function PlayerGame({ code, profile, pid, onEditProfile }) {
  const [status, setStatus] = useState('connecting') // connecting | connected | reconnecting | nohost | kicked
  const [view, setView] = useState(null)
  const [slow, setSlow] = useState(false) // lleva rato sin poder entrar
  const [roster, setRoster] = useState([])
  const [deadline, setDeadline] = useState(0)
  const [pick, setPick] = useState({ q: -1, option: null })
  const connRef = useRef(null)

  useEffect(() => {
    let dead = false
    let peer = null
    let conn = null
    let retryTimer = null
    let openTimer = null
    let peerTimer = null
    const slowTimer = setTimeout(() => setSlow(true), 15000)
    // Latido: el TV marca como desconectado al que deja de mandarlo (cerrar la pestaña no siempre avisa)
    const beat = setInterval(() => {
      if (conn && conn.open) conn.send({ type: 'ping' })
    }, HEARTBEAT_MS)

    const retry = () => {
      if (dead) return
      clearTimeout(retryTimer)
      clearTimeout(openTimer)
      clearTimeout(peerTimer)
      setStatus((s) => (s === 'connected' ? 'reconnecting' : s))
      retryTimer = setTimeout(connect, 2500)
    }

    const connect = () => {
      if (dead) return
      const old = peer
      // Los avisos de un peer o una conexión viejos se ignoran (si no, al destruirlos se pedía otro reintento)
      const p = (peer = new Peer(peerOptions()))
      const current = () => !dead && p === peer
      try { old && old.destroy() } catch { /* nada */ }
      // Si el servidor de PeerJS no contesta, no nos quedamos esperando para siempre
      peerTimer = setTimeout(() => { if (current() && !p.open) retry() }, 10000)
      p.on('open', () => {
        if (!current()) return
        clearTimeout(peerTimer)
        const c = (conn = p.connect(PEER_PREFIX + code, { serialization: 'binary', reliable: true }))
        connRef.current = c
        openTimer = setTimeout(() => { if (current() && !c.open) retry() }, 10000)
        c.on('open', () => {
          clearTimeout(openTimer)
          clearTimeout(slowTimer)
          setSlow(false)
          setStatus('connected')
          c.send({ type: 'join', id: pid, name: profile.name, photo: profile.photo })
        })
        c.on('data', (msg) => {
          if (msg?.type === 'kicked') {
            dead = true
            clearTimeout(retryTimer)
            setStatus('kicked')
            setTimeout(() => { try { p.destroy() } catch { /* nada */ } }, 200)
            return
          }
          if (msg?.type === 'roster') setRoster(msg.players || [])
          if (msg?.type !== 'state') return
          setView(msg)
          if (msg.phase === 'question' || msg.phase === 'writing') setDeadline(Date.now() + msg.remainingMs)
        })
        c.on('close', () => { if (current() && c === conn) retry() })
        c.on('error', (err) => {
          console.warn('[conn]', err)
          if (current() && c === conn && !c.open) retry()
        })
      })
      p.on('error', (err) => {
        if (!current()) return
        // Ya conectados con el TV, que se caiga el servidor de PeerJS no importa: los datos van directo
        if (conn && conn.open) return
        if (err.type === 'peer-unavailable') setStatus('nohost')
        retry()
      })
      p.on('disconnected', () => {
        if (current() && !(conn && conn.open)) retry()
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

    // Al cerrar la pestaña o salir de la página, avisar al TV para que salga desconectado enseguida
    const onLeave = () => {
      try { if (conn && conn.open) conn.send({ type: 'bye' }) } catch { /* nada */ }
    }
    window.addEventListener('pagehide', onLeave)

    return () => {
      dead = true
      clearTimeout(retryTimer)
      clearTimeout(openTimer)
      clearTimeout(peerTimer)
      clearTimeout(slowTimer)
      clearInterval(beat)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pagehide', onLeave)
      try { peer && peer.destroy() } catch { /* nada */ }
    }
  }, [code, pid, profile])

  const send = (msg) => {
    const conn = connRef.current
    if (conn && conn.open) conn.send(msg)
  }

  const answer = (id) => {
    if (!view) return
    send({ type: 'answer', option: id })
    setPick({ q: view.qIndex, option: id })
    if (navigator.vibrate) navigator.vibrate(40)
  }

  const me = view?.me || { name: profile.name, photo: profile.photo, score: 0 }
  const byId = Object.fromEntries(roster.map((p) => [p.id, p]))

  return (
    <div className="phone">
      <div className="phone-top">
        <Avatar player={me} size={40} />
        <span className="pname">{me.name}</span>
        <div className="spacer" />
        <span className="pill">{me.score || 0} pts</span>
      </div>

      {status === 'kicked' ? (
        <div className="phone-center">
          <div className="result-icon bad"><UserX /></div>
          <h2>Te sacaron de la sala</h2>
          <p className="muted">Si fue un error, puedes volver a entrar.</p>
          <button className="btn primary" onClick={onEditProfile}>Volver a entrar</button>
        </div>
      ) : status !== 'connected' || !view ? (
        <Connecting status={status} code={code} slow={slow} onEdit={onEditProfile} />
      ) : view.phase === 'writing' && view.writing ? (
        <PhoneWriting key={view.writing.round} view={view} roster={roster} deadline={deadline} send={send} code={code} />
      ) : (
        <PhoneScreen view={view} byId={byId} deadline={deadline} pick={pick} onAnswer={answer} onEdit={onEditProfile} onAgain={() => send({ type: 'again' })} />
      )}
    </div>
  )
}

function Connecting({ status, code, slow, onEdit }) {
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
      {slow && status !== 'nohost' && (
        <p className="muted">
          Está tardando. Asegúrate de estar en el mismo WiFi que el TV (no en datos) y de que no sea un WiFi de invitados.
          Sigo intentando…
        </p>
      )}
      <button className="link" onClick={onEdit}>Cambiar nombre, foto o código</button>
    </div>
  )
}

/* ---------------- Fase de escribir preguntas ---------------- */

function PhoneWriting({ view, roster, deadline, send, code }) {
  const now = useNow(500)
  const per = view.perPerson
  const storeKey = `corillo_draft_${code}_${view.writing.round}`
  const [items, setItems] = useState(() => {
    const base = load(storeKey, null) || view.writing.items || []
    return Array.from({ length: per }, (_, i) => ({ text: base[i]?.text || '', pick: base[i]?.pick || null }))
  })
  const [done, setDone] = useState(!!view.writing.done)
  const first = useRef(true)

  useEffect(() => {
    save(storeKey, items)
    const t = setTimeout(() => send({ type: 'draft', items, done }), first.current ? 0 : 350)
    first.current = false
    return () => clearTimeout(t)
  }, [items, done]) // eslint-disable-line react-hooks/exhaustive-deps

  const left = Math.max(0, Math.ceil((deadline - now) / 1000))
  const nDone = items.filter(isComplete).length
  const setItem = (i, patch) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const dice = (i) => {
    const used = new Set(items.map((x) => x.text))
    const pool = SUGGESTIONS.filter((s) => !used.has(s))
    setItem(i, { text: pool[Math.floor(Math.random() * pool.length)] || SUGGESTIONS[0] })
  }

  const timer = (
    <span className={`phone-clock wide ${left <= 30 ? 'urgent' : ''}`}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  )

  if (done) {
    return (
      <div className="phone-center">
        {timer}
        <div className="result-icon good pop"><CircleCheckBig /></div>
        <h2>¡Listo! Mandaste {nDone} preguntas</h2>
        <p className="muted">Esperando a los demás… mira el TV</p>
        <button className="btn ghost" onClick={() => setDone(false)}><Pencil size={18} /> Editar mis preguntas</button>
      </div>
    )
  }

  return (
    <div className="phone-write">
      <div className="phone-q-head">
        <span className="pill">{nDone}/{per} listas</span>
        {timer}
      </div>
      <p className="phone-q-text">¿Quién es más propenso a…?</p>
      <p className="muted small center">Escribe y escoge a quién le toca. Es secreto.</p>

      {items.map((it, i) => (
        <div className={`wcard ${isComplete(it) ? 'ok' : ''}`} key={i}>
          <div className="wcard-top">
            <span className="qnum">{i + 1}</span>
            <AutoTextarea
              className="winput"
              placeholder="…llegar tarde a una salida"
              maxLength={90}
              value={it.text}
              onChange={(text) => setItem(i, { text })}
            />
            <button className="icon" title="Dame una idea" aria-label="Dame una idea" onClick={() => dice(i)}>
              <Dices size={18} />
            </button>
          </div>
          <div className="wpicker">
            {roster.map((p) => (
              <button key={p.id} className={`wpick ${it.pick === p.id ? 'sel' : ''}`} onClick={() => setItem(i, { pick: p.id })}>
                <Avatar player={p} size={46} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      <button className="btn primary big full sticky-btn" disabled={nDone < per} onClick={() => setDone(true)}>
        {nDone < per ? `Te faltan ${per - nDone}` : <><Check size={20} /> ¡Listo!</>}
      </button>
    </div>
  )
}

/* ---------------- Resto del juego ---------------- */

function PhoneScreen({ view, byId, deadline, pick, onAnswer, onEdit, onAgain }) {
  const now = useNow(250)
  const { phase, question: q, me } = view
  const myAnswer = view.myAnswer ?? (pick.q === view.qIndex ? pick.option : null)
  const P = (id) => byId[id] || { name: '¿?', photo: null }

  if (phase === 'lobby') {
    return (
      <div className="phone-center">
        <Avatar player={me} size={140} className="pop" />
        <h2><PartyPopper className="inline-icon accent" /> ¡Estás dentro, {me?.name}!</h2>
        <p className="muted">Mira el TV. El juego empieza pronto.</p>
        <p className="muted small">{view.playerCount} en la sala</p>
        <button className="link" onClick={onEdit}>Cambiar nombre o foto</button>
      </div>
    )
  }

  if (phase === 'question' && q) {
    const left = Math.max(0, Math.ceil((deadline - now) / 1000))
    if (q.isMine) {
      return (
        <div className="phone-center">
          <div className="result-icon"><EyeOff /></div>
          <h2>Esta la escribiste tú</h2>
          <p className="muted">"Más propenso a {q.text}"</p>
          {q.pick && (
            <div className="mini-pick">
              <span className="muted">Escogiste a</span>
              <Avatar player={P(q.pick)} size={64} />
              <b>{P(q.pick).name}</b>
            </div>
          )}
          <p className="muted small">No puedes votar. Disimula.</p>
        </div>
      )
    }
    if (myAnswer != null) {
      return (
        <div className="phone-center">
          <Avatar player={P(myAnswer)} size={140} className="pop" />
          <h2>Votaste por {P(myAnswer).name}</h2>
          <p className="muted"><Hourglass className="inline-icon" size={16} /> Esperando a los demás…</p>
        </div>
      )
    }
    if (left === 0) {
      return (
        <div className="phone-center">
          <div className="result-icon bad"><AlarmClock /></div>
          <h2>Se acabó el tiempo</h2>
        </div>
      )
    }
    return (
      <div className="phone-q">
        <div className="phone-q-head">
          <span className="pill">{view.qIndex + 1}/{view.total}</span>
          <span className={`phone-clock ${left <= 5 ? 'urgent' : ''}`}>{left}</span>
        </div>
        <p className="muted center small" style={{ margin: 0 }}>¿Quién es más propenso a…</p>
        <p className="phone-q-text">{q.text}?</p>
        <div className="vote-grid">
          {q.options.map((id) => (
            <button key={id} className="vote-btn" onClick={() => onAnswer(id)}>
              <Avatar player={P(id)} size={72} />
              <span>{P(id).name}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (['revealPick', 'revealVotes', 'scores'].includes(phase) && q) {
    const right = myAnswer != null && myAnswer === q.pick
    return (
      <div className={`phone-center result ${q.isMine ? '' : right ? 'good' : myAnswer != null ? 'bad' : ''}`}>
        {q.isMine ? (
          <>
            <div className="result-icon pop"><FileText /></div>
            <h2>Era tu pregunta</h2>
          </>
        ) : (
          <>
            <div className={`result-icon pop ${right ? 'good' : myAnswer != null ? 'bad' : ''}`}>
              {right ? <Target /> : myAnswer != null ? <X /> : <Moon />}
            </div>
            <h2>{right ? '¡Le diste!' : myAnswer != null ? 'Nope' : 'No votaste'}</h2>
            {right && <div className="plus">+{me.lastPoints}</div>}
          </>
        )}
        <div className="mini-pick">
          <Avatar player={P(q.author)} size={44} />
          <span className="muted">escogió a</span>
          <Avatar player={P(q.pick)} size={44} />
          <b>{P(q.pick).name}</b>
        </div>
        {q.majority && q.majority.length > 0 && (
          <p className="muted">La mayoría dijo: <b>{q.majority.map((id) => P(id).name).join(' / ')}</b></p>
        )}
        <p className="rank-line">Vas en el lugar <b>#{me.rank}</b> de {view.playerCount}</p>
      </div>
    )
  }

  if (phase === 'final') {
    const medal = ['gold', 'silver', 'bronze'][me.rank - 1]
    return (
      <div className="phone-center">
        <div className={`result-icon pop ${medal || ''}`}>{medal ? <Medal /> : <Trophy />}</div>
        <h2>Quedaste #{me.rank} de {view.playerCount}</h2>
        <p className="plus">{me.score} pts</p>
        <p className="muted">{me.correct} buenas</p>
        <p className="muted small">Mira el TV para las tablas</p>
        <button className="btn primary big full" onClick={onAgain}><RotateCcw size={20} /> Jugar otra vez</button>
      </div>
    )
  }

  return (
    <div className="phone-center">
      <div className="spinner" />
    </div>
  )
}

/** Caja de texto que crece con lo que escribes, para ver la pregunta completa. Enter no hace salto de línea. */
function AutoTextarea({ value, onChange, className, ...rest }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 2 + 'px'
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      {...rest}
    />
  )
}
