import Avatar from '../Avatar.jsx'
import { COLORS, SHAPES, fastest, matchPlayer, mostCorrect, ranking } from '../lib/game.js'
import { fmtSecs, useNow } from '../lib/utils.js'

function TopBar({ game, right }) {
  return (
    <div className="topbar">
      <span className="pill">Pregunta {game.qIndex + 1} / {game.questions.length}</span>
      <span className="pill">Sala {game.code}</span>
      <div className="spacer" />
      {right}
    </div>
  )
}

function OptionTile({ label, i, players, children, dim, win }) {
  const match = matchPlayer(label, players)
  return (
    <div className={`tile ${dim ? 'dim' : ''} ${win ? 'win' : ''}`} style={{ background: COLORS[i % COLORS.length] }}>
      <span className="shape">{SHAPES[i % SHAPES.length]}</span>
      {match && <Avatar player={match} size={72} className="tile-avatar" />}
      <span className="tile-label">{label}</span>
      {children}
      {win && <span className="crown">👑</span>}
    </div>
  )
}

export function QuestionScreen({ game, onReveal }) {
  const now = useNow(100)
  const q = game.questions[game.qIndex]
  const total = game.timeLimit * 1000
  const leftMs = Math.max(0, game.endsAt - now)
  const pct = (leftMs / total) * 100
  const players = Object.values(game.players)
  const answered = players.filter((p) => game.answers[p.id])

  return (
    <div className="game">
      <TopBar game={game} right={<button className="btn ghost" onClick={onReveal}>Revelar ya ⏭</button>} />
      <div className="timerbar"><div style={{ width: pct + '%' }} className={pct < 25 ? 'low' : ''} /></div>

      <div className="q-center">
        <div className={`clock ${leftMs < 5000 ? 'urgent' : ''}`}>{Math.ceil(leftMs / 1000)}</div>
        <h1 className="q-text">{q.text}</h1>
        <p className="hint">Vota por la opción que crees que <b>más gente</b> escogió 🤔</p>
      </div>

      <div className={`tiles n${Math.min(q.options.length, 8)}`}>
        {q.options.map((o, i) => (
          <OptionTile key={i} i={i} label={o.label} players={game.players} />
        ))}
      </div>

      <div className="answered-row">
        <span className="answered-count">{answered.length} / {players.length} contestaron</span>
        <div className="answered-avatars">
          {answered.map((p) => (
            <Avatar key={p.id} player={p} size={44} className="pop" />
          ))}
        </div>
      </div>
    </div>
  )
}

export function RevealScreen({ game, onNext }) {
  const q = game.questions[game.qIndex]
  const totalVotes = q.options.reduce((s, o) => s + (o.votes || 0), 0) || 1
  const players = Object.values(game.players)
  const pickers = (i) => players.filter((p) => game.answers[p.id]?.option === i)
  const winners = game.correctOptions
  const gotIt = players.filter((p) => winners.includes(game.answers[p.id]?.option))

  return (
    <div className="game">
      <TopBar game={game} right={<button className="btn primary" onClick={onNext}>Ver tabla ▶</button>} />
      <div className="q-center compact">
        <h1 className="q-text">{q.text}</h1>
        <p className="hint">
          {winners.length === 0
            ? 'Esta no tenía votos 🤷'
            : winners.length > 1
              ? 'Empate en la encuesta: cualquiera de esas contaba 👀'
              : 'Esto fue lo que votó el corillo en secreto 🤫'}
        </p>
      </div>

      <div className="reveal-list">
        {q.options.map((o, i) => {
          const pct = Math.round(((o.votes || 0) / totalVotes) * 100)
          const win = winners.includes(i)
          const match = matchPlayer(o.label, game.players)
          return (
            <div className={`reveal-row ${win ? 'win' : 'dim'}`} key={i}>
              <div className="reveal-label">
                <span className="swatch" style={{ background: COLORS[i % COLORS.length] }}>{SHAPES[i % SHAPES.length]}</span>
                {match && <Avatar player={match} size={44} />}
                <span>{o.label}</span>
                {win && <span>👑</span>}
              </div>
              <div className="bar-wrap">
                <div className="bar grow" style={{ width: Math.max(pct, 2) + '%', background: COLORS[i % COLORS.length] }} />
                <span className="bar-num">{o.votes || 0} {o.votes === 1 ? 'voto' : 'votos'} · {pct}%</span>
              </div>
              <div className="pickers">
                {pickers(i).map((p) => (
                  <Avatar key={p.id} player={p} size={36} />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="answered-row">
        <span className="answered-count">✅ Acertaron: {gotIt.length ? '' : 'nadie 😂'}</span>
        <div className="answered-avatars">
          {gotIt
            .sort((a, b) => b.lastPoints - a.lastPoints)
            .map((p) => (
              <div className="got" key={p.id}>
                <Avatar player={p} size={44} />
                <span>+{p.lastPoints}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}

export function ScoresScreen({ game, onNext, onEnd }) {
  const list = ranking(game.players)
  const last = game.qIndex + 1 >= game.questions.length
  return (
    <div className="game">
      <TopBar
        game={game}
        right={
          <>
            {!last && <button className="btn ghost" onClick={onEnd}>Terminar aquí</button>}
            <button className="btn primary" onClick={onNext}>{last ? 'Resultados finales 🏆' : 'Siguiente pregunta ▶'}</button>
          </>
        }
      />
      <h1 className="section-title">Tabla de puntos</h1>
      <div className="score-list">
        {list.slice(0, 10).map((p, idx) => (
          <div className="score-row slide-in" key={p.id} style={{ animationDelay: idx * 60 + 'ms' }}>
            <span className="pos">{idx + 1}</span>
            <Avatar player={p} size={56} />
            <span className="sname">{p.name}</span>
            {p.lastPoints > 0 && <span className="delta">+{p.lastPoints}</span>}
            <span className="spts">{p.score}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Board({ title, emoji, rows, value }) {
  return (
    <div className="panel board">
      <h3>{emoji} {title}</h3>
      {rows.length === 0 && <p className="muted">Nadie todavía</p>}
      {rows.slice(0, 5).map((p, i) => (
        <div className="board-row" key={p.id}>
          <span className="pos small">{i + 1}</span>
          <Avatar player={p} size={36} />
          <span className="sname">{p.name}</span>
          <span className="bval">{value(p)}</span>
        </div>
      ))}
    </div>
  )
}

export function FinalScreen({ game, onAgain, onEditor }) {
  const list = ranking(game.players)
  const podium = [list[1], list[0], list[2]]
  const heights = ['h2', 'h1', 'h3']
  const places = [2, 1, 3]

  return (
    <div className="game final">
      <h1 className="section-title">🏆 ¡Se acabó! 🏆</h1>

      <div className="podium">
        {podium.map((p, k) =>
          p ? (
            <div className={`podium-col rise`} key={p.id} style={{ animationDelay: [600, 1200, 0][k] + 'ms' }}>
              <Avatar player={p} size={k === 1 ? 140 : 104} className="podium-avatar" />
              <div className="podium-name">{p.name}</div>
              <div className="podium-pts">{p.score} pts</div>
              <div className={`podium-block ${heights[k]}`}>{places[k]}</div>
            </div>
          ) : (
            <div className="podium-col" key={k} />
          ),
        )}
      </div>

      <div className="boards">
        <Board title="Puntos" emoji="⭐" rows={list} value={(p) => p.score} />
        <Board title="Más preguntas buenas" emoji="✅" rows={mostCorrect(game.players)} value={(p) => `${p.correct} / ${game.questions.length}`} />
        <Board title="Más rápidos (promedio al acertar)" emoji="⚡" rows={fastest(game.players)} value={(p) => fmtSecs(p.avgMs)} />
      </div>

      <div className="final-actions">
        <button className="btn ghost" onClick={onEditor}>✏️ Editar preguntas</button>
        <button className="btn primary big" onClick={onAgain}>🔁 Jugar otra vez</button>
      </div>
    </div>
  )
}
