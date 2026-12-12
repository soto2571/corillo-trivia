import { useRef, useState } from 'react'
import { COLORS, SHAPES, correctOptionsFor, uid, validQuestions } from '../lib/game.js'

export default function Editor({ config, setConfig, onCreate, playerCount }) {
  const [peopleText, setPeopleText] = useState(config.people.join('\n'))
  const [hideVotes, setHideVotes] = useState(false)
  const [toast, setToast] = useState('')
  const fileRef = useRef(null)

  const flash = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  const setQ = (id, fn) => setConfig((c) => ({ ...c, questions: c.questions.map((q) => (q.id === id ? fn(q) : q)) }))
  const setOpt = (qid, i, patch) =>
    setQ(qid, (q) => ({ ...q, options: q.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) }))

  const onPeople = (text) => {
    setPeopleText(text)
    const people = text.split('\n').map((s) => s.trim()).filter(Boolean)
    setConfig((c) => ({ ...c, people }))
  }

  const fillWithPeople = (qid) =>
    setQ(qid, (q) => ({
      ...q,
      options: config.people.map((label) => ({
        label,
        votes: q.options.find((o) => o.label.trim().toLowerCase() === label.toLowerCase())?.votes || 0,
      })),
    }))

  const addQuestion = () =>
    setConfig((c) => ({
      ...c,
      questions: [...c.questions, { id: uid(), text: '', options: c.people.map((label) => ({ label, votes: 0 })) }],
    }))

  const move = (idx, dir) =>
    setConfig((c) => {
      const qs = [...c.questions]
      const j = idx + dir
      if (j < 0 || j >= qs.length) return c
      ;[qs[idx], qs[j]] = [qs[j], qs[idx]]
      return { ...c, questions: qs }
    })

  const copyForWhatsApp = async () => {
    const qs = validQuestions(config.questions)
    const letters = 'ABCDEFGHIJKLMNOP'
    const text =
      '🎮 *Trivia del corillo*\nContesta cada pregunta con la letra de tu opción (es secreto 🤫):\n\n' +
      qs
        .map((q, i) => `*${i + 1}. ${q.text}*\n` + q.options.map((o, j) => `   ${letters[j]}) ${o.label}`).join('\n'))
        .join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      flash('Copiado. Pégalo en WhatsApp 📋')
    } catch {
      window.prompt('Copia este texto:', text)
    }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'corillo_preguntas.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (file) => {
    try {
      const data = JSON.parse(await file.text())
      if (!Array.isArray(data.questions)) throw new Error('Falta "questions"')
      const next = {
        timeLimit: Number(data.timeLimit) || 20,
        people: Array.isArray(data.people) ? data.people.map(String) : config.people,
        questions: data.questions.map((q) => ({
          id: q.id || uid(),
          text: String(q.text || ''),
          options: (q.options || []).map((o) => (typeof o === 'string' ? { label: o, votes: 0 } : { label: String(o.label || ''), votes: Number(o.votes) || 0 })),
        })),
      }
      setConfig(next)
      setPeopleText(next.people.join('\n'))
      flash(`Importadas ${next.questions.length} preguntas ✅`)
    } catch (e) {
      alert('Ese archivo no es válido: ' + e.message)
    }
  }

  const ready = validQuestions(config.questions)
  const noVotes = ready.filter((q) => correctOptionsFor(q).length === 0).length

  return (
    <div className="editor">
      <header className="editor-head">
        <div>
          <h1>🎉 Trivia del Corillo</h1>
          <p className="muted">Arma las preguntas, pon los votos de la encuesta privada y crea la sala.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost" onClick={copyForWhatsApp}>📋 Copiar para WhatsApp</button>
          <button className="btn ghost" onClick={exportJson}>⬇️ Exportar</button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>⬆️ Importar</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files[0] && importJson(e.target.files[0])} />
          <button className="btn primary big" disabled={!ready.length} onClick={onCreate}>
            {playerCount ? `Volver a la sala (${playerCount}) ▶` : 'Crear sala ▶'}
          </button>
        </div>
      </header>

      <div className="editor-body">
        <aside className="panel side">
          <h3>👥 El corillo</h3>
          <p className="muted small">Un nombre por línea. Se usan para llenar las opciones rápido.</p>
          <textarea rows={8} value={peopleText} onChange={(e) => onPeople(e.target.value)} />

          <h3>⏱️ Tiempo por pregunta</h3>
          <div className="row">
            <input
              type="number"
              min={5}
              max={120}
              value={config.timeLimit}
              onChange={(e) => setConfig((c) => ({ ...c, timeLimit: Math.max(5, Math.min(120, Number(e.target.value) || 20)) }))}
            />
            <span className="muted">segundos</span>
          </div>

          <h3>🙈 Modo TV</h3>
          <label className="row check">
            <input type="checkbox" checked={hideVotes} onChange={(e) => setHideVotes(e.target.checked)} />
            <span>Ocultar votos (para que nadie vea las respuestas)</span>
          </label>

          <div className="stats">
            <div><b>{ready.length}</b> preguntas listas</div>
            {noVotes > 0 && <div className="warn">⚠️ {noVotes} sin votos (nadie podrá acertar)</div>}
          </div>
        </aside>

        <main className="questions">
          {config.questions.map((q, idx) => {
            const winners = correctOptionsFor(q)
            return (
              <div className="panel qcard" key={q.id}>
                <div className="qcard-head">
                  <span className="qnum">{idx + 1}</span>
                  <input
                    className="qtext"
                    placeholder="Escribe la pregunta… ej. ¿Quién es más propenso a…?"
                    value={q.text}
                    onChange={(e) => setQ(q.id, (x) => ({ ...x, text: e.target.value }))}
                  />
                  <div className="qtools">
                    <button className="icon" title="Subir" onClick={() => move(idx, -1)}>↑</button>
                    <button className="icon" title="Bajar" onClick={() => move(idx, 1)}>↓</button>
                    <button
                      className="icon danger"
                      title="Borrar pregunta"
                      onClick={() => confirm('¿Borrar esta pregunta?') && setConfig((c) => ({ ...c, questions: c.questions.filter((x) => x.id !== q.id) }))}
                    >
                      🗑
                    </button>
                  </div>
                </div>

                <div className="opts">
                  {q.options.map((o, i) => (
                    <div className={`opt-row ${!hideVotes && winners.includes(i) ? 'winner' : ''}`} key={i}>
                      <span className="swatch" style={{ background: COLORS[i % COLORS.length] }}>{SHAPES[i % SHAPES.length]}</span>
                      <input className="opt-label" value={o.label} placeholder={`Opción ${i + 1}`} onChange={(e) => setOpt(q.id, i, { label: e.target.value })} />
                      {hideVotes ? (
                        <span className="votes hidden-votes">••</span>
                      ) : (
                        <div className="votes">
                          <button className="icon" onClick={() => setOpt(q.id, i, { votes: Math.max(0, (Number(o.votes) || 0) - 1) })}>−</button>
                          <input type="number" min={0} value={o.votes} onChange={(e) => setOpt(q.id, i, { votes: Math.max(0, Number(e.target.value) || 0) })} />
                          <button className="icon" onClick={() => setOpt(q.id, i, { votes: (Number(o.votes) || 0) + 1 })}>+</button>
                          <span className="vlabel">votos</span>
                        </div>
                      )}
                      <button
                        className="icon danger"
                        title="Quitar opción"
                        onClick={() => setQ(q.id, (x) => ({ ...x, options: x.options.filter((_, j) => j !== i) }))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <div className="qcard-foot">
                  <button className="btn small ghost" disabled={q.options.length >= 8} onClick={() => setQ(q.id, (x) => ({ ...x, options: [...x.options, { label: '', votes: 0 }] }))}>
                    + Opción
                  </button>
                  <button className="btn small ghost" onClick={() => fillWithPeople(q.id)}>👥 Usar nombres del corillo</button>
                  {!hideVotes && winners.length === 0 && <span className="warn small">Pon los votos de la encuesta privada</span>}
                  {!hideVotes && winners.length > 1 && <span className="muted small">Empate: cualquiera de las ganadoras cuenta como buena</span>}
                </div>
              </div>
            )
          })}

          <button className="btn add-q" onClick={addQuestion}>+ Agregar pregunta</button>
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
