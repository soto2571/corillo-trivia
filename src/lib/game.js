// Lógica pura del juego (sin React) para que sea fácil de probar y de leer.

export const PEER_PREFIX = 'corillotrivia-'

export const COLORS = ['#e21b3c', '#1368ce', '#d89e00', '#26890c', '#864cbf', '#0aa3a3', '#e5508e', '#5b6b82']
export const SHAPES = ['▲', '◆', '●', '■', '★', '⬟', '✚', '⬢']

export const uid = () => Math.random().toString(36).slice(2, 10)

export function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

const PEOPLE = ['William', 'Gulliano', 'Wesley', 'Sebas']

export const DEFAULT_CONFIG = {
  timeLimit: 20,
  people: PEOPLE,
  questions: [
    {
      id: uid(),
      text: '¿Quién del grupo es más propenso a caer preso?',
      options: [
        { label: 'William', votes: 3 },
        { label: 'Gulliano', votes: 1 },
        { label: 'Wesley', votes: 2 },
        { label: 'Sebas', votes: 0 },
      ],
    },
  ],
}

export const EMPTY_GAME = {
  phase: 'setup', // setup | lobby | question | reveal | scores | final
  code: null,
  questions: [],
  timeLimit: 20,
  qIndex: 0,
  startedAt: 0,
  endsAt: 0,
  answers: {}, // playerId -> { option, ms }
  correctOptions: [],
  players: {}, // id -> { id, name, photo, connected, score, correct, answered, correctMs, lastPoints }
}

export const norm = (s) =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Las opciones ganadoras son las que más votos sacaron en la encuesta privada (empates cuentan todas). */
export function correctOptionsFor(q) {
  const votes = q.options.map((o) => Number(o.votes) || 0)
  const max = Math.max(0, ...votes)
  if (max === 0) return []
  return votes.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0)
}

/** Puntos estilo Kahoot: 500 por acertar + hasta 500 extra por rapidez. */
export function pointsFor(ms, limitMs) {
  const speed = Math.max(0, 1 - ms / limitMs)
  return Math.round(500 + 500 * speed)
}

export function ranking(players) {
  return Object.values(players).sort((a, b) => b.score - a.score || b.correct - a.correct)
}

export function mostCorrect(players) {
  return Object.values(players)
    .map((p) => ({ ...p, avgMs: p.correct ? p.correctMs / p.correct : Infinity }))
    .sort((a, b) => b.correct - a.correct || a.avgMs - b.avgMs)
}

export function fastest(players) {
  return Object.values(players)
    .filter((p) => p.correct > 0)
    .map((p) => ({ ...p, avgMs: p.correctMs / p.correct }))
    .sort((a, b) => a.avgMs - b.avgMs)
}

/** Si una opción se llama igual que un jugador, usamos su foto. */
export function matchPlayer(label, players) {
  const n = norm(label)
  if (!n) return null
  return (
    Object.values(players).find((p) => {
      const m = norm(p.name)
      return m === n || m.split(' ')[0] === n || n.split(' ')[0] === m
    }) || null
  )
}

export function validQuestions(questions) {
  return questions
    .map((q) => ({
      ...q,
      text: (q.text || '').trim(),
      options: q.options.filter((o) => (o.label || '').trim()).map((o) => ({ label: o.label.trim(), votes: Number(o.votes) || 0 })),
    }))
    .filter((q) => q.text && q.options.length >= 2)
}

function questionFields(now, timeLimit) {
  return { startedAt: now, endsAt: now + timeLimit * 1000, answers: {}, correctOptions: [] }
}

const newStats = { score: 0, correct: 0, answered: 0, correctMs: 0, lastPoints: 0 }

export function reducer(state, a) {
  switch (a.type) {
    case 'openLobby':
      return { ...state, phase: 'lobby', code: state.code || a.code }

    case 'toSetup':
      return { ...state, phase: 'setup' }

    case 'join': {
      const prev = state.players[a.id]
      return {
        ...state,
        players: {
          ...state.players,
          [a.id]: { ...(prev || { id: a.id, ...newStats }), name: a.name, photo: a.photo, connected: true },
        },
      }
    }

    case 'disconnect': {
      const p = state.players[a.id]
      if (!p) return state
      return { ...state, players: { ...state.players, [a.id]: { ...p, connected: false } } }
    }

    case 'kick': {
      const players = { ...state.players }
      delete players[a.id]
      return { ...state, players }
    }

    case 'start': {
      const questions = validQuestions(a.questions)
      if (!questions.length) return state
      const players = {}
      for (const p of Object.values(state.players)) players[p.id] = { ...p, ...newStats }
      return {
        ...state,
        phase: 'question',
        questions,
        timeLimit: a.timeLimit,
        qIndex: 0,
        players,
        ...questionFields(a.now, a.timeLimit),
      }
    }

    case 'answer': {
      if (state.phase !== 'question') return state
      if (!state.players[a.id] || state.answers[a.id]) return state
      const q = state.questions[state.qIndex]
      if (!q || a.option < 0 || a.option >= q.options.length) return state
      if (a.now > state.endsAt + 750) return state
      const ms = Math.min(Math.max(0, a.now - state.startedAt), state.timeLimit * 1000)
      return { ...state, answers: { ...state.answers, [a.id]: { option: a.option, ms } } }
    }

    case 'reveal': {
      if (state.phase !== 'question') return state
      const q = state.questions[state.qIndex]
      const correct = correctOptionsFor(q)
      const limitMs = state.timeLimit * 1000
      const players = {}
      for (const p of Object.values(state.players)) {
        const ans = state.answers[p.id]
        const np = { ...p, lastPoints: 0 }
        if (ans) {
          np.answered += 1
          if (correct.includes(ans.option)) {
            const pts = pointsFor(ans.ms, limitMs)
            np.score += pts
            np.correct += 1
            np.correctMs += ans.ms
            np.lastPoints = pts
          }
        }
        players[p.id] = np
      }
      return { ...state, phase: 'reveal', correctOptions: correct, players }
    }

    case 'scores':
      if (state.phase !== 'reveal') return state
      return { ...state, phase: 'scores' }

    case 'next': {
      if (state.phase !== 'scores' && state.phase !== 'reveal') return state
      const nextIndex = state.qIndex + 1
      if (nextIndex >= state.questions.length) return { ...state, phase: 'final' }
      return { ...state, phase: 'question', qIndex: nextIndex, ...questionFields(a.now, state.timeLimit) }
    }

    case 'final':
      return { ...state, phase: 'final' }

    case 'reset':
      // Nueva partida: mismos jugadores y misma sala, puntos en cero.
      return {
        ...EMPTY_GAME,
        code: state.code,
        phase: a.phase || 'lobby',
        players: Object.fromEntries(Object.values(state.players).map((p) => [p.id, { ...p, ...newStats }])),
      }

    default:
      return state
  }
}

/** Lo que cada teléfono necesita saber (personalizado por jugador). */
export function viewFor(g, id) {
  const p = g.players[id]
  const q = g.questions[g.qIndex]
  const rank = ranking(g.players)
  const showQ = ['question', 'reveal', 'scores'].includes(g.phase)
  const showResult = g.phase === 'reveal' || g.phase === 'scores'
  return {
    type: 'state',
    phase: g.phase,
    qIndex: g.qIndex,
    total: g.questions.length,
    question: showQ && q ? { text: q.text, options: q.options.map((o) => o.label) } : null,
    remainingMs: g.phase === 'question' ? Math.max(0, g.endsAt - Date.now()) : 0,
    myAnswer: g.answers[id] ? g.answers[id].option : null,
    correctOptions: showResult ? g.correctOptions : null,
    me: p
      ? { name: p.name, photo: p.photo, score: p.score, lastPoints: p.lastPoints, correct: p.correct, rank: rank.findIndex((x) => x.id === id) + 1 }
      : null,
    playerCount: rank.length,
  }
}

/**
 * Por defecto usamos el servidor público y gratis de PeerJS (0.peerjs.com), solo para "presentar" los teléfonos
 * con el TV. Si algún día quieres tu propio servidor, pon VITE_PEER_HOST (y opcionalmente VITE_PEER_PORT,
 * VITE_PEER_PATH, VITE_PEER_SECURE) en las variables de entorno de Vercel.
 */
export function peerOptions() {
  const env = import.meta.env || {}
  if (!env.VITE_PEER_HOST) return { debug: 1 }
  return {
    debug: 1,
    host: env.VITE_PEER_HOST,
    port: Number(env.VITE_PEER_PORT) || 443,
    path: env.VITE_PEER_PATH || '/',
    secure: env.VITE_PEER_SECURE ? env.VITE_PEER_SECURE === 'true' : true,
  }
}
