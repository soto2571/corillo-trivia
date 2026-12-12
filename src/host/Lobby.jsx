import { QRCodeSVG } from 'qrcode.react'
import Avatar from '../Avatar.jsx'

export function joinUrlFor(code) {
  return `${window.location.origin}${window.location.pathname}?sala=${code}`
}

function Stepper({ label, value, min, max, step, format, onChange }) {
  return (
    <div className="stepper">
      <span className="muted">{label}</span>
      <div className="stepper-ctl">
        <button className="icon" onClick={() => onChange(Math.max(min, value - step))}>−</button>
        <b>{format ? format(value) : value}</b>
        <button className="icon" onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </div>
    </div>
  )
}

export default function Lobby({ game, peerStatus, onSettings, onStart, onKick }) {
  if (!game.code) return null
  const joinUrl = joinUrlFor(game.code)
  const players = Object.values(game.players)
  const online = players.filter((p) => p.connected)
  const s = game.settings
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)

  return (
    <div className="lobby">
      <section className="lobby-left">
        <h1 className="title">¿Quién es más propenso?</h1>
        <div className="qr-box">
          <QRCodeSVG value={joinUrl} size={300} level="M" marginSize={2} />
        </div>
        <p className="scan">📱 Escanea para entrar</p>
        <div className="code-line">
          Código de sala <span className="code">{game.code}</span>
        </div>
        <p className="muted small url">{joinUrl}</p>
        {isLocal && <p className="warn small">⚠️ Estás en localhost: los teléfonos no pueden entrar a esta dirección. Usa la URL de Vercel o la IP de tu Mac.</p>}
        <div className="status">{peerStatus === 'ready' ? '🟢 Sala abierta' : '🟡 Abriendo sala…'}</div>
      </section>

      <section className="lobby-right">
        <div className="players-head">
          <h2>Jugadores</h2>
          <span className="count">{players.length}</span>
        </div>

        {game.notice && <div className="notice">{game.notice}</div>}

        {players.length === 0 ? (
          <div className="empty">Esperando al corillo… 👀</div>
        ) : (
          <div className="player-grid">
            {players.map((p) => (
              <div className={`player-chip pop ${p.connected ? '' : 'offline'}`} key={p.id}>
                <Avatar player={p} size={96} />
                <span className="pname">{p.name}</span>
                <button className="kick" title="Sacar" onClick={() => onKick(p.id)}>×</button>
              </div>
            ))}
          </div>
        )}

        <div className="settings">
          <Stepper label="Preguntas por persona" value={s.perPerson} min={1} max={10} step={1} onChange={(v) => onSettings({ perPerson: v })} />
          <Stepper
            label="Tiempo para escribirlas"
            value={s.writeSecs}
            min={60}
            max={600}
            step={30}
            format={(v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')} min`}
            onChange={(v) => onSettings({ writeSecs: v })}
          />
          <Stepper label="Tiempo para votar" value={s.timeLimit} min={5} max={60} step={5} format={(v) => `${v} s`} onChange={(v) => onSettings({ timeLimit: v })} />
        </div>

        <div className="lobby-actions">
          <span className="muted">
            {online.length < 2 ? 'Se necesitan por lo menos 2 jugadores' : `Cada quien escribe ${s.perPerson} preguntas desde su teléfono`}
          </span>
          <button className="btn primary big" disabled={online.length < 2} onClick={onStart}>
            ¡Empezar! ✍️
          </button>
        </div>
      </section>
    </div>
  )
}
