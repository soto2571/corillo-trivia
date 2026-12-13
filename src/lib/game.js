// Lógica pura del juego (sin React) para que sea fácil de leer y de probar.
//
// Flujo:  lobby → writing (cada quien escribe sus "más propenso a…") → question → revealPick
//         (quién la creó y a quién escogió) → revealVotes (qué votó la mayoría) → … → final

export const PEER_PREFIX = 'corillotrivia-'

/** Cada cuánto el teléfono le dice al TV "sigo aquí", y cuánto espera el TV antes de marcarlo desconectado. */
export const HEARTBEAT_MS = 3000
export const OFFLINE_AFTER_MS = 12000
/** Si la conexión WebRTC dice que se cayó por más de esto, se marca desconectado. */
export const ICE_GRACE_MS = 4000
/** Si lleva este rato desconectado y sin dar señales, se cierra la conexión del todo. */
export const DROP_AFTER_MS = 60000

export const uid = () => Math.random().toString(36).slice(2, 10)

export function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

export const SUGGESTIONS = [
  'Matar a alguien',
  'Robar un pedazo de queso',
  'Decir que es el mejor en pickleball',
  'Llegar tarde a una salida',
  'Irse de un lugar sin pagar',
  'Quedarse dormido en una fiesta',
  'Gastarse todo el cheque en un día',
  'Llorar viendo una película de Disney',
  'Escribirle a su ex a las 3 de la mañana',
  'Perderse aun con el GPS puesto',
  'Pelear con un desconocido en el tráfico',
  'Hacerse viral en TikTok',
  'Casarse primero',
  'Comerse la comida de otro de la nevera',
  'Olvidar el cumpleaños de su mejor amigo',
  'Andar siempre con el celular en 2%',
  'Mudarse a otro país sin avisar',
  'Reírse en el momento menos indicado',
  'Ganarse la lotería y perderlo todo en un año',
  'Salirse del grupo de WhatsApp por drama',
  'Decir "ya voy" y todavía no se ha bañado',
  'Pedir prestado y nunca devolver',
  'Caer preso',
  'Hacerse millonario',
  'Quedarse calvo primero',
]

export const DEFAULT_SETTINGS = { perPerson: 5, writeSecs: 240, timeLimit: 20 }

const newStats = { score: 0, correct: 0, answered: 0, correctMs: 0, lastPoints: 0, votesReceived: 0 }

export const EMPTY_GAME = {
  phase: 'lobby', // lobby | writing | question | revealPick | revealVotes | scores | final
  code: null,
  settings: DEFAULT_SETTINGS,
  notice: '',
  players: {}, // id -> { id, name, photo, connected, ...stats }
  drafts: {}, // id -> { items: [{ text, pick }], done }
  writeEndsAt: 0,
  roster: [], // ids de los jugadores que se pueden escoger en la partida
  questions: [], // [{ id, text, author, pick }]
  qIndex: 0,
  startedAt: 0,
  endsAt: 0,
  answers: {}, // voterId -> { option: playerId, ms }
}

export const cleanText = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^¿+/, '')
    .replace(/\?+$/, '')
    .trim()
    .slice(0, 90)

export const isComplete = (it) => !!(it && cleanText(it.text) && it.pick)

/** Puntos estilo Kahoot: 500 por acertar + hasta 500 extra por rapidez. */
export function pointsFor(ms, limitMs) {
  return Math.round(500 + 500 * Math.max(0, 1 - ms / limitMs))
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

export function mostPointed(players) {
  return Object.values(players)
    .filter((p) => p.votesReceived > 0)
    .sort((a, b) => b.votesReceived - a.votesReceived)
}

/** Votos de la pregunta actual: [{ id, count, voters: [ids] }] ordenado de más a menos. */
export function tally(g) {
  const map = {}
  for (const [voter, a] of Object.entries(g.answers)) {
    map[a.option] = map[a.option] || { id: a.option, count: 0, voters: [] }
    map[a.option].count++
    map[a.option].voters.push(voter)
  }
  return Object.values(map).sort((a, b) => b.count - a.count)
}

export function majorityIds(g) {
  const t = tally(g)
  if (!t.length) return []
  return t.filter((x) => x.count === t[0].count).map((x) => x.id)
}

/** Baraja y trata de que el mismo autor no salga dos veces seguidas. */
function shuffleQuestions(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < a.length; i++) {
      if (a[i].author !== a[i - 1].author) continue
      const k = a.findIndex((x, idx) => idx > i && x.author !== a[i - 1].author && (!a[idx + 1] || a[idx + 1].author !== a[i].author))
      if (k > 0) [a[i], a[k]] = [a[k], a[i]]
    }
  }
  return a
}

function questionFields(now, s) {
  return { startedAt: now, endsAt: now + s.timeLimit * 1000, answers: {} }
}

/** Quién tiene que votar en la pregunta actual (todos los conectados menos el autor). */
export function expectedVoters(g) {
  const q = g.questions[g.qIndex]
  return Object.values(g.players).filter((p) => p.connected && (!q || p.id !== q.author))
}

export function reducer(state, a) {
  switch (a.type) {
    case 'openLobby':
      return { ...state, code: state.code || a.code }

    case 'settings':
      return { ...state, settings: { ...state.settings, ...a.patch } }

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

    case 'online': {
      const p = state.players[a.id]
      if (!p || p.connected) return state
      return { ...state, players: { ...state.players, [a.id]: { ...p, connected: true } } }
    }

    case 'kick': {
      const players = { ...state.players }
      delete players[a.id]
      const drafts = { ...state.drafts }
      delete drafts[a.id]
      return { ...state, players, drafts }
    }

    case 'startWriting': {
      if (!Object.keys(state.players).length) return state
      const players = {}
      for (const p of Object.values(state.players)) players[p.id] = { ...p, ...newStats }
      return {
        ...state,
        phase: 'writing',
        notice: '',
        players,
        drafts: {},
        questions: [],
        qIndex: 0,
        writeEndsAt: a.now + state.settings.writeSecs * 1000,
      }
    }

    case 'draft': {
      if (state.phase !== 'writing' || !state.players[a.id] || !Array.isArray(a.items)) return state
      const items = a.items.slice(0, state.settings.perPerson).map((it) => ({
        text: cleanText(it?.text),
        pick: it?.pick && state.players[it.pick] ? it.pick : null,
      }))
      return { ...state, drafts: { ...state.drafts, [a.id]: { items, done: !!a.done } } }
    }

    case 'startGame': {
      if (state.phase !== 'writing') return state
      const list = []
      for (const [author, d] of Object.entries(state.drafts)) {
        if (!state.players[author]) continue
        for (const it of d.items) {
          if (isComplete(it) && state.players[it.pick]) list.push({ id: uid(), text: cleanText(it.text), author, pick: it.pick })
        }
      }
      if (!list.length) return { ...state, phase: 'lobby', notice: 'Nadie terminó una pregunta. Intenten otra vez.' }
      return {
        ...state,
        phase: 'question',
        questions: shuffleQuestions(list),
        roster: Object.keys(state.players),
        qIndex: 0,
        ...questionFields(a.now, state.settings),
      }
    }

    case 'answer': {
      if (state.phase !== 'question') return state
      const q = state.questions[state.qIndex]
      if (!q || !state.players[a.id] || a.id === q.author || state.answers[a.id]) return state
      if (!state.players[a.option] && !state.roster.includes(a.option)) return state
      if (a.now > state.endsAt + 750) return state
      const ms = Math.min(Math.max(0, a.now - state.startedAt), state.settings.timeLimit * 1000)
      return { ...state, answers: { ...state.answers, [a.id]: { option: a.option, ms } } }
    }

    case 'revealPick': {
      if (state.phase !== 'question') return state
      const q = state.questions[state.qIndex]
      const limitMs = state.settings.timeLimit * 1000
      const players = {}
      for (const p of Object.values(state.players)) {
        const np = { ...p, lastPoints: 0 }
        const ans = state.answers[p.id]
        if (ans) {
          np.answered += 1
          if (ans.option === q.pick) {
            const pts = pointsFor(ans.ms, limitMs)
            np.score += pts
            np.correct += 1
            np.correctMs += ans.ms
            np.lastPoints = pts
          }
        }
        players[p.id] = np
      }
      // Contar cuántas veces señalaron a cada quien (para la tabla de "Más señalado")
      for (const ans of Object.values(state.answers)) {
        if (players[ans.option]) players[ans.option] = { ...players[ans.option], votesReceived: players[ans.option].votesReceived + 1 }
      }
      return { ...state, phase: 'revealPick', players }
    }

    case 'revealVotes':
      if (state.phase !== 'revealPick') return state
      return { ...state, phase: 'revealVotes' }

    case 'scores':
      if (state.phase !== 'revealVotes') return state
      return { ...state, phase: 'scores' }

    case 'next': {
      if (!['revealVotes', 'scores'].includes(state.phase)) return state
      const nextIndex = state.qIndex + 1
      if (nextIndex >= state.questions.length) return { ...state, phase: 'final' }
      return { ...state, phase: 'question', qIndex: nextIndex, ...questionFields(a.now, state.settings) }
    }

    case 'final':
      return { ...state, phase: 'final' }

    case 'reset':
      // Nueva partida: mismos jugadores y misma sala, puntos en cero.
      return {
        ...EMPTY_GAME,
        code: state.code,
        settings: state.settings,
        players: Object.fromEntries(Object.values(state.players).map((p) => [p.id, { ...p, ...newStats }])),
      }

    default:
      return state
  }
}

/** Lista de jugadores (con fotos) que se manda a los teléfonos solo cuando cambia. */
export function rosterFor(g) {
  return Object.values(g.players).map((p) => ({ id: p.id, name: p.name, photo: p.photo }))
}

export function rosterKey(g) {
  return Object.values(g.players)
    .map((p) => `${p.id}:${p.name}:${p.photo ? p.photo.length : 0}`)
    .join('|')
}

/** Lo que cada teléfono necesita saber (personalizado por jugador). */
export function viewFor(g, id) {
  const p = g.players[id]
  const q = g.questions[g.qIndex]
  const rank = ranking(g.players)
  const inQuestion = ['question', 'revealPick', 'revealVotes', 'scores'].includes(g.phase)
  const revealed = ['revealPick', 'revealVotes', 'scores'].includes(g.phase)
  const draft = g.drafts[id]
  return {
    type: 'state',
    phase: g.phase,
    perPerson: g.settings.perPerson,
    qIndex: g.qIndex,
    total: g.questions.length,
    remainingMs:
      g.phase === 'question' ? Math.max(0, g.endsAt - Date.now()) : g.phase === 'writing' ? Math.max(0, g.writeEndsAt - Date.now()) : 0,
    writing: g.phase === 'writing' ? { round: g.writeEndsAt, done: !!draft?.done, items: draft?.items || null } : null,
    question:
      inQuestion && q
        ? {
            text: q.text,
            isMine: q.author === id,
            options: g.roster,
            author: revealed ? q.author : null,
            pick: revealed || q.author === id ? q.pick : null,
            majority: g.phase === 'revealVotes' || g.phase === 'scores' ? majorityIds(g) : null,
          }
        : null,
    myAnswer: g.answers[id] ? g.answers[id].option : null,
    me: p
      ? {
          name: p.name,
          photo: p.photo,
          score: p.score,
          lastPoints: p.lastPoints,
          correct: p.correct,
          rank: rank.findIndex((x) => x.id === id) + 1,
        }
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
  const opts = { debug: 1, config: { iceServers: iceServers(env) } }
  if (!env.VITE_PEER_HOST) return opts
  return {
    ...opts,
    host: env.VITE_PEER_HOST,
    port: Number(env.VITE_PEER_PORT) || 443,
    path: env.VITE_PEER_PATH || '/',
    secure: env.VITE_PEER_SECURE ? env.VITE_PEER_SECURE === 'true' : true,
  }
}

/**
 * Servidores para que el teléfono y el TV se encuentren. Los TURN que trae PeerJS por defecto
 * (eu-0/us-0.turn.peerjs.com) ya no existen, así que si la conexión directa falla (teléfono en datos,
 * WiFi de invitados, router que aísla equipos) no había plan B y el teléfono se quedaba en "Entrando…".
 * Para tener ese plan B pon un TURN propio en Vercel: VITE_TURN_URL (se pueden poner varios separados
 * por coma), VITE_TURN_USERNAME y VITE_TURN_CREDENTIAL. Metered.ca o Cloudflare Calls tienen plan gratis.
 */
function iceServers(env) {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
  if (env.VITE_TURN_URL) {
    list.push({
      urls: env.VITE_TURN_URL.split(',').map((u) => u.trim()).filter(Boolean),
      username: env.VITE_TURN_USERNAME,
      credential: env.VITE_TURN_CREDENTIAL,
    })
  }
  return list
}
