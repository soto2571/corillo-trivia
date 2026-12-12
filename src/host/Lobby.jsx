import { QRCodeSVG } from 'qrcode.react'
import Avatar from '../Avatar.jsx'
import { validQuestions } from '../lib/game.js'

export default function Lobby({ game, config, peerStatus, onStart, onEdit, onKick }) {
  const joinUrl = `${window.location.origin}${window.location.pathname}?sala=${game.code}`
  const players = Object.values(game.players)
  const nQuestions = validQuestions(config.questions).length
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)

  return (
    <div className="lobby">
      <section className="lobby-left">
        <h1 className="title">Trivia del Corillo</h1>
        <div className="qr-box">
          <QRCodeSVG value={joinUrl} size={300} level="M" marginSize={2} />
        </div>
        <p className="scan">📱 Escanea para entrar</p>
        <div className="code-line">
          Código de sala <span className="code">{game.code}</span>
        </div>
        <p className="muted small url">{joinUrl}</p>
        {isLocal && <p className="warn small">⚠️ Estás en localhost: los teléfonos no pueden entrar a esta dirección. Usa la URL de Vercel o la IP de tu Mac.</p>}
        <div className={`status ${peerStatus}`}>
          {peerStatus === 'ready' ? '🟢 Sala abierta' : '🟡 Abriendo sala…'}
        </div>
      </section>

      <section className="lobby-right">
        <div className="players-head">
          <h2>Jugadores</h2>
          <span className="count">{players.length}</span>
        </div>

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

        <div className="lobby-actions">
          <button className="btn ghost" onClick={onEdit}>✏️ Editar preguntas</button>
          <span className="muted">{nQuestions} preguntas · {config.timeLimit}s cada una</span>
          <button className="btn primary big" disabled={!players.length || !nQuestions} onClick={onStart}>
            ¡Empezar! 🚀
          </button>
        </div>
      </section>
    </div>
  )
}
