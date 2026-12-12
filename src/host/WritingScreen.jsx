import { QRCodeSVG } from 'qrcode.react'
import { CircleCheckBig, PenLine, Play } from 'lucide-react'
import { isComplete } from '../lib/game.js'
import { useNow } from '../lib/utils.js'
import { PlayerChip, joinUrlFor } from './Lobby.jsx'

export default function WritingScreen({ game, onStartNow, onKick }) {
  const now = useNow(250)
  const left = Math.max(0, Math.ceil((game.writeEndsAt - now) / 1000))
  const total = game.settings.writeSecs
  const players = Object.values(game.players)
  const per = game.settings.perPerson
  const totalDone = players.reduce((n, p) => n + (game.drafts[p.id]?.items.filter(isComplete).length || 0), 0)

  return (
    <div className="game writing">
      <div className="topbar">
        <span className="pill">Sala {game.code}</span>
        <div className="spacer" />
        <button className="btn primary" disabled={!totalDone} onClick={onStartNow}>Empezar ya <Play size={18} /></button>
      </div>

      <div className="q-center">
        <h1 className="q-text"><PenLine className="inline-icon accent" size="0.9em" /> ¡A escribir!</h1>
        <p className="hint">
          Cada quien escribe {per} cosas para <b>"¿Quién es más propenso a…?"</b> y escoge a quién le toca. Nadie más lo ve.
        </p>
        <div className={`big-clock ${left <= 30 ? 'urgent' : ''}`}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </div>
        <div className="timerbar wide"><div style={{ width: (left / total) * 100 + '%' }} className={left <= 30 ? 'low' : ''} /></div>
      </div>

      <div className="writing-grid">
        {players.map((p) => {
          const d = game.drafts[p.id]
          const n = d?.items.filter(isComplete).length || 0
          const done = d?.done && n > 0
          return (
            <PlayerChip key={p.id} player={p} size={88} className={`writer ${done ? 'done' : ''}`} onKick={p.connected ? null : onKick}>
              <div className="dots">
                {Array.from({ length: per }, (_, i) => (
                  <span key={i} className={i < n ? 'on' : ''} />
                ))}
              </div>
              {done && <span className="check pop"><CircleCheckBig size={30} /></span>}
            </PlayerChip>
          )
        })}
      </div>

      <div className="writing-foot">
        <span className="muted">¿Llegó alguien tarde? Que escanee y se una:</span>
        <div className="mini-qr"><QRCodeSVG value={joinUrlFor(game.code)} size={90} marginSize={1} /></div>
        <span className="muted">{totalDone} preguntas listas</span>
      </div>
    </div>
  )
}
