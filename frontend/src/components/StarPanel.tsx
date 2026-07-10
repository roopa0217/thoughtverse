import { useState } from 'react'
import { api } from '../api'
import type { Area, LifeArea, Thought, ThoughtType } from '../types'
import { areaLabel, THOUGHT_TYPE_LABELS } from '../types'

export function StarPanel({
  thought,
  areas,
  onClose,
  onChanged,
}: {
  thought: Thought
  areas: Area[]
  onClose: () => void
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)

  async function apply(patch: { life_area?: LifeArea; thought_type?: ThoughtType }) {
    setBusy(true)
    try {
      await api.correct(thought.id, patch)
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await api.deleteThought(thought.id)
      onChanged()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pane fade-up pointer-events-auto fixed right-6 top-20 z-30 flex max-h-[calc(100vh-8rem)] w-[22rem] flex-col shadow-[0_40px_100px_-20px_rgba(0,0,0,0.95)]">
      <div className="flex items-start justify-between p-6 pb-4">
        <span className="microlabel">
          {thought.sort_status === 'pending'
            ? 'finding its place…'
            : `${areaLabel(thought.life_area, areas)} · ${THOUGHT_TYPE_LABELS[thought.thought_type]}`}
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 text-white/40 transition-colors hover:text-white"
        >
          ✕
        </button>
      </div>
      <div className="overflow-y-auto px-6 pb-6">
        <p className="mb-1 whitespace-pre-wrap text-[17px] font-light leading-relaxed text-white">
          {thought.text}
        </p>
        {thought.gloss && (
          <p className="mb-2 text-[14px] font-light italic leading-relaxed text-white/45">
            {thought.gloss}
          </p>
        )}
        <p className="mb-6 text-[13px] text-white/30">
          {new Date(thought.created_at).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
          {thought.source === 'voice' ? ' · spoken' : ''}
        </p>

        <p className="microlabel mb-3">Belongs in</p>
        <div className="mb-6 flex flex-wrap gap-1.5">
          {areas.map((area) => (
            <button
              key={area.key}
              disabled={busy}
              onClick={() => apply({ life_area: area.key })}
              className={`border px-3 py-1 text-sm transition-colors ${
                area.key === thought.life_area
                  ? area.builtin
                    ? 'border-white bg-white text-black'
                    : 'border-cyan-200/80 bg-cyan-100 text-black shadow-[0_0_22px_rgba(125,220,255,0.28)]'
                  : 'border-white/15 text-white/55 hover:border-white/45 hover:text-white'
              }`}
            >
              {area.builtin ? area.label : `✦ ${area.label}`}
            </button>
          ))}
        </div>

        <p className="microlabel mb-3">Kind of thought</p>
        <div className="mb-7 flex flex-wrap gap-1.5">
          {(Object.keys(THOUGHT_TYPE_LABELS) as ThoughtType[]).map((tt) => (
            <button
              key={tt}
              disabled={busy}
              onClick={() => apply({ thought_type: tt })}
              className={`border px-3 py-1 text-sm transition-colors ${
                tt === thought.thought_type
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 text-white/55 hover:border-white/45 hover:text-white'
              }`}
            >
              {THOUGHT_TYPE_LABELS[tt]}
            </button>
          ))}
        </div>

        {(thought.sort_status === 'failed' || thought.life_area === 'miscellaneous') && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await api.resort(thought.id)
                onChanged()
              } finally {
                setBusy(false)
              }
            }}
            className="mb-2 w-full border border-white/15 py-2.5 text-[15px] text-white/60 transition-colors hover:border-white/45 hover:text-white"
          >
            Sort this again
          </button>
        )}
        <button
          disabled={busy}
          onClick={remove}
          className="w-full border border-white/15 py-2.5 text-[15px] text-white/40 transition-colors hover:border-white/45 hover:text-white"
        >
          Let this one go
        </button>
      </div>
    </div>
  )
}
