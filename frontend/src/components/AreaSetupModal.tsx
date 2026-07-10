import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import type { Area, LifeArea } from '../types'

export function AreaSetupModal({
  areas,
  onDone,
  onAreasChanged,
  setFocusedArea,
}: {
  areas: Area[]
  onDone: () => void
  onAreasChanged: () => Promise<void>
  setFocusedArea: (area: LifeArea | null) => void
}) {
  const initialSelected = useMemo(
    () => new Set(areas.filter((area) => area.active).map((area) => area.key)),
    [areas],
  )
  const [selected, setSelected] = useState<Set<string>>(initialSelected)
  const [newArea, setNewArea] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelected(initialSelected)
  }, [initialSelected])

  function toggle(key: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function addArea() {
    const label = newArea.trim()
    if (!label) return
    setBusy(true)
    setError(null)
    try {
      const area = await api.createArea(label)
      setNewArea('')
      setSelected((current) => new Set(current).add(area.key))
      await onAreasChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add that area')
    } finally {
      setBusy(false)
    }
  }

  async function save(keys: Set<string>) {
    setBusy(true)
    setError(null)
    try {
      await Promise.all(
        areas.map((area) => api.updateArea(area.key, { active: keys.has(area.key) })),
      )
      setFocusedArea(null)
      await onAreasChanged()
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your areas')
    } finally {
      setBusy(false)
    }
  }

  async function skip() {
    await save(new Set(areas.map((area) => area.key)))
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 px-5 backdrop-blur-md">
      <div className="pane fade-up w-full max-w-2xl rounded-lg p-6 shadow-[0_40px_120px_rgba(0,0,0,0.9)]">
        <p className="microlabel mb-4 !text-white/50">Set up your thought cloud</p>
        <h1 className="mb-3 text-[clamp(28px,4vw,46px)] font-light leading-tight text-white">
          Choose the areas you want in your sky.
        </h1>
        <p className="mb-6 max-w-xl text-[15px] font-light leading-relaxed text-white/45">
          These become your main constellations. You can turn any area off later;
          its thoughts stay saved in memory for the companion.
        </p>

        <div className="mb-6 flex flex-wrap gap-2">
          {areas.map((area) => (
            <button
              key={area.key}
              disabled={busy}
              onClick={() => toggle(area.key)}
              className={`rounded-full border px-4 py-2 text-[15px] transition-all ${
                selected.has(area.key)
                  ? area.builtin
                    ? 'border-white bg-white text-black'
                    : 'border-cyan-100/80 bg-cyan-100 text-black shadow-[0_0_26px_rgba(125,220,255,0.25)]'
                  : 'border-white/12 bg-white/[0.02] text-white/38 hover:border-white/30 hover:text-white/70'
              }`}
            >
              {area.builtin ? area.label : `✦ ${area.label}`}
            </button>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void addArea()
          }}
          className="mb-5 flex gap-2"
        >
          <input
            value={newArea}
            onChange={(event) => setNewArea(event.target.value)}
            maxLength={40}
            placeholder="Add your own area, like Interview Prep"
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-white/[0.03] px-4 py-3 text-[15px] text-white outline-none placeholder-white/25 transition-colors focus:border-white/35"
          />
          <button
            disabled={busy || !newArea.trim()}
            className="rounded-lg border border-white/15 px-4 py-3 text-[15px] text-white/70 transition-colors hover:border-white/40 hover:text-white disabled:opacity-30"
          >
            Add
          </button>
        </form>

        {error && <p className="mb-4 text-[13px] text-white/50">{error}</p>}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            disabled={busy}
            onClick={() => void skip()}
            className="px-3 py-2 text-[15px] text-white/45 transition-colors hover:text-white/75 disabled:opacity-30"
          >
            Skip and use defaults
          </button>
          <button
            disabled={busy || selected.size === 0}
            onClick={() => void save(selected)}
            className="rounded-lg bg-white px-5 py-2.5 text-[15px] font-medium text-black transition-opacity hover:opacity-85 disabled:opacity-30"
          >
            Save areas
          </button>
        </div>
      </div>
    </div>
  )
}
