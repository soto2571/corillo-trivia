// Jugadores falsos para probar o grabar el juego solo. Se activan abriendo el TV con  /?tv&bots
// Para quitarlos del todo: borra este archivo y la línea useBots(...) en Host.jsx.
import { useEffect } from 'react'
import { SUGGESTIONS } from '../lib/game.js'

const NAMES = [
  ['William', '#ef476f'],
  ['Shaylee', '#ffd166'],
  ['Justine', '#06d6a0'],
  ['Paola', '#118ab2'],
  ['Trili', '#9b5de5'],
]

export const BOTS = NAMES.map(([name, color]) => ({ id: 'bot-' + name.toLowerCase(), name, photo: avatarFor(name, color) }))
const isBot = (id) => id.startsWith('bot-')
const ON = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('bots')
const rand = (min, max) => min + Math.random() * (max - min)
const pickOne = (list) => list[Math.floor(Math.random() * list.length)]

function avatarFor(name, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="${color}"/><text x="80" y="104" font-family="Arial,sans-serif" font-size="76" font-weight="700" fill="#fff" text-anchor="middle">${name[0]}</text></svg>`
  return 'data:image/svg+xml;base64,' + btoa(svg)
}

export function useBots(game, gameRef, dispatch) {
  // Entran a la sala uno por uno, como si estuvieran escaneando el QR.
  // Sin ?bots en la URL, se sacan los que hayan quedado guardados de antes.
  useEffect(() => {
    if (!game.code) return
    const g = gameRef.current
    if (!ON) {
      for (const id of Object.keys(g.players)) if (isBot(id)) dispatch({ type: 'kick', id })
      return
    }
    const timers = BOTS.filter((b) => !g.players[b.id]).map((b, i) =>
      setTimeout(() => dispatch({ type: 'join', id: b.id, name: b.name, photo: b.photo }), 700 + i * 900),
    )
    return () => timers.forEach(clearTimeout)
  }, [game.code])

  // Fase de escribir: cada bot va completando sus preguntas poco a poco y termina antes que se acabe el tiempo.
  useEffect(() => {
    if (!ON || game.phase !== 'writing') return
    const timers = []
    const per = game.settings.perPerson
    const span = Math.max(5000, game.writeEndsAt - Date.now())

    for (const bot of BOTS) {
      const step = (span * rand(0.3, 0.7)) / per
      const writeOne = () => {
        const g = gameRef.current
        if (g.phase !== 'writing' || !g.players[bot.id]) return
        const items = g.drafts[bot.id]?.items || []
        if (items.length >= per) return
        const others = Object.keys(g.players).filter((id) => id !== bot.id)
        if (!others.length) return
        const used = new Set(Object.values(g.drafts).flatMap((d) => d.items.map((it) => it.text)))
        const text = pickOne(SUGGESTIONS.filter((s) => !used.has(s))) || pickOne(SUGGESTIONS)
        const next = [...items, { text, pick: pickOne(others) }]
        dispatch({ type: 'draft', id: bot.id, items: next, done: next.length >= per })
        if (next.length < per) timers.push(setTimeout(writeOne, step * rand(0.6, 1.4)))
      }
      timers.push(setTimeout(writeOne, step * rand(0.5, 1.5)))
    }
    return () => timers.forEach(clearTimeout)
  }, [game.phase, game.writeEndsAt])

  // Preguntas: cada bot (menos el que la escribió) vota a los pocos segundos.
  useEffect(() => {
    if (!ON || game.phase !== 'question') return
    const q = game.questions[game.qIndex]
    if (!q) return
    const limit = game.settings.timeLimit * 1000
    const timers = BOTS.filter((b) => game.players[b.id] && b.id !== q.author).map((b) =>
      setTimeout(() => {
        const options = game.roster.filter((id) => id !== b.id)
        const option = Math.random() < 0.4 ? q.pick : pickOne(options)
        dispatch({ type: 'answer', id: b.id, option, now: Date.now() })
      }, rand(1500, Math.min(limit * 0.7, 10000))),
    )
    return () => timers.forEach(clearTimeout)
  }, [game.phase, game.qIndex, game.startedAt])
}
