import {
  ArrowRight, CircleCheckBig, Crown, EyeOff, Handshake, Play, Pointer, RotateCcw, SkipForward, Smartphone, Star, Target, Trophy,
  Zap,
} from 'lucide-react'
import Avatar from '../Avatar.jsx'
import { expectedVoters, fastest, majorityIds, mostCorrect, mostPointed, ranking, tally } from '../lib/game.js'
import { fmtSecs, useNow } from '../lib/utils.js'

const GONE = { name: '¿?', photo: null }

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

function QuestionTitle({ q, small }) {
  return (
    <div className={`q-center ${small ? 'compact' : ''}`}>
      <p className="q-lead">¿Quién es más propenso a…</p>
      <h1 className="q-text">{q.text}?</h1>
    </div>
  )
}

export function QuestionScreen({ game, onReveal }) {
  const now = useNow(100)
  const q = game.questions[game.qIndex]
  const total = game.settings.timeLimit * 1000
  const leftMs = Math.max(0, game.endsAt - now)
  const pct = (leftMs / total) * 100
  const voters = expectedVoters(game)
  const answered = Object.keys(game.answers).map((id) => game.players[id]).filter(Boolean)
  const options = game.roster.map((id) => game.players[id]).filter(Boolean)

  return (
    <div className="game">
      <TopBar game={game} right={<button className="btn ghost" onClick={onReveal}>Revelar ya <SkipForward size={18} /></button>} />
      <div className="timerbar"><div style={{ width: pct + '%' }} className={pct < 25 ? 'low' : ''} /></div>

      <div className="q-row">
        <div className={`clock ${leftMs < 5000 ? 'urgent' : ''}`}>{Math.ceil(leftMs / 1000)}</div>
        <QuestionTitle q={q} />
        <div className="clock ghost"><EyeOff size={40} /></div>
      </div>
      <p className="hint center">Alguien del corillo escribió esta. Vota desde tu teléfono <Smartphone className="inline-icon" size={22} /></p>

      <div className="people-grid">
        {options.map((p) => (
          <div className="person" key={p.id}>
            <Avatar player={p} size={120} />
            <span>{p.name}</span>
          </div>
        ))}
      </div>

      <div className="answered-row">
        <span className="answered-count">{answered.length} / {voters.length} votaron</span>
        <div className="answered-avatars">
          {answered.map((p) => (
            <Avatar key={p.id} player={p} size={44} className="pop" />
          ))}
        </div>
      </div>
    </div>
  )
}

export function RevealPickScreen({ game, onNext }) {
  const q = game.questions[game.qIndex]
  const author = game.players[q.author] || GONE
  const pick = game.players[q.pick] || GONE
  const gotIt = Object.values(game.players)
    .filter((p) => game.answers[p.id]?.option === q.pick)
    .sort((a, b) => b.lastPoints - a.lastPoints)

  return (
    <div className="game">
      <TopBar game={game} right={<button className="btn primary" onClick={onNext}>¿Y qué dijo la mayoría? <Play size={18} /></button>} />
      <QuestionTitle q={q} small />

      <div className="pick-reveal">
        <div className="pick-side rise">
          <span className="muted big-label">La escribió</span>
          <Avatar player={author} size={170} />
          <span className="pick-name">{author.name}</span>
        </div>
        <div className="pick-arrow rise" style={{ animationDelay: '500ms' }}>
          <span>y escogió a</span>
          <span className="arrow"><ArrowRight size="1em" strokeWidth={3} /></span>
        </div>
        <div className="pick-side rise" style={{ animationDelay: '1100ms' }}>
          <span className="muted big-label"><Target className="accent" size={30} /></span>
          <Avatar player={pick} size={230} className="glow" />
          <span className="pick-name accent">{pick.name}</span>
        </div>
      </div>

      <div className="answered-row">
        <span className="answered-count"><CircleCheckBig className="inline-icon good" size={22} /> Le dieron: {gotIt.length ? '' : 'nadie'}</span>
        <div className="answered-avatars">
          {gotIt.map((p) => (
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

export function RevealVotesScreen({ game, onScores, onNext }) {
  const q = game.questions[game.qIndex]
  const rows = tally(game)
  const maj = majorityIds(game)
  const totalVotes = rows.reduce((n, r) => n + r.count, 0) || 1
  const author = game.players[q.author] || GONE
  const last = game.qIndex + 1 >= game.questions.length

  let headline = 'Nadie votó'
  if (rows.length) {
    if (maj.includes(q.pick)) headline = <><Handshake className="inline-icon accent" size="1.1em" /> ¡El corillo pensó igual que {author.name}!</>
    else headline = `El corillo NO estuvo de acuerdo con ${author.name}`
  }

  return (
    <div className="game">
      <TopBar
        game={game}
        right={
          <>
            <button className="btn ghost" onClick={onScores}>Ver tabla</button>
            <button className="btn primary" onClick={last ? onScores : onNext}>{last ? <>Resultados finales <Trophy size={18} /></> : <>Siguiente <Play size={18} /></>}</button>
          </>
        }
      />
      <QuestionTitle q={q} small />
      <h2 className="headline">{headline}</h2>

      <div className="reveal-list">
        {rows.map((r) => {
          const p = game.players[r.id] || GONE
          const pct = Math.round((r.count / totalVotes) * 100)
          const isMaj = maj.includes(r.id)
          return (
            <div className={`reveal-row ${isMaj ? 'win' : 'dim'}`} key={r.id}>
              <div className="reveal-label">
                <Avatar player={p} size={56} />
                <span>{p.name}</span>
                {isMaj && <Crown className="accent" size={26} />}
                {r.id === q.pick && <span className="tag"><Target size={16} /> {author.name}</span>}
              </div>
              <div className="bar-wrap">
                <div className="bar grow" style={{ width: Math.max(pct, 3) + '%' }} />
                <span className="bar-num">{r.count} {r.count === 1 ? 'voto' : 'votos'} · {pct}%</span>
              </div>
              <div className="pickers">
                {r.voters.map((id) => (
                  <Avatar key={id} player={game.players[id] || GONE} size={36} />
                ))}
              </div>
            </div>
          )
        })}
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
            <button className="btn primary" onClick={last ? onEnd : onNext}>{last ? <>Resultados finales <Trophy size={18} /></> : <>Siguiente pregunta <Play size={18} /></>}</button>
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

function Board({ title, icon: Icon, rows, value }) {
  return (
    <div className="panel board">
      <h3><Icon className="inline-icon accent" size={22} /> {title}</h3>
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

export function FinalScreen({ game, onAgain }) {
  const list = ranking(game.players)
  const podium = [list[1], list[0], list[2]]
  const heights = ['h2', 'h1', 'h3']
  const places = [2, 1, 3]
  const played = game.qIndex + 1

  return (
    <div className="game final">
      <h1 className="section-title"><Trophy className="inline-icon accent" size="0.9em" /> ¡Se acabó!</h1>

      <div className="podium">
        {podium.map((p, k) =>
          p ? (
            <div className="podium-col rise" key={p.id} style={{ animationDelay: [600, 1200, 0][k] + 'ms' }}>
              <Avatar player={p} size={k === 1 ? 140 : 104} />
              <div className="podium-name">{p.name}</div>
              <div className="podium-pts">{p.score} pts</div>
              <div className={`podium-block ${heights[k]}`}>{places[k]}</div>
            </div>
          ) : (
            <div className="podium-col" key={k} />
          ),
        )}
      </div>

      <div className="boards four">
        <Board title="Puntos" icon={Star} rows={list} value={(p) => p.score} />
        <Board title="Más buenas" icon={CircleCheckBig} rows={mostCorrect(game.players)} value={(p) => `${p.correct} / ${p.answered || 0}`} />
        <Board title="Más rápidos" icon={Zap} rows={fastest(game.players)} value={(p) => fmtSecs(p.avgMs)} />
        <Board title="Más señalado" icon={Pointer} rows={mostPointed(game.players)} value={(p) => `${p.votesReceived} votos`} />
      </div>
      <p className="muted center small">Se jugaron {played} preguntas. "Más rápidos" es el promedio de tiempo en las que acertaste.</p>

      <div className="final-actions">
        <button className="btn primary big" onClick={onAgain}><RotateCcw size={22} /> Jugar otra vez</button>
      </div>
    </div>
  )
}
