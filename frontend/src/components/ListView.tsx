import type { Area, Thought } from '../types'
import { areaLabel, THOUGHT_TYPE_LABELS } from '../types'

function areaName(key: string, areas: Area[]): string {
  const area = areas.find((a) => a.key === key)
  return `${area?.builtin === false ? '✦ ' : ''}${areaLabel(key, areas)}`
}

export function ListView({
  thoughts,
  areas,
  onSelect,
}: {
  thoughts: Thought[]
  areas: Area[]
  onSelect: (t: Thought) => void
}) {
  if (thoughts.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-[17px] font-light text-white/30">
        Nothing here yet — release a thought below.
      </div>
    )
  }
  return (
    <div className="mx-auto h-full max-w-2xl overflow-y-auto px-4 pb-44 pt-24">
      {thoughts.map((t, i) => (
        <button
          key={t.id}
          onClick={() => onSelect(t)}
          style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}
          className="fade-up group w-full border-b border-white/8 py-5 text-left transition-colors hover:bg-white/[0.03]"
        >
          <p className="mb-1.5 px-2 text-[17px] font-light leading-relaxed text-white/90 group-hover:text-white">
            {t.text}
          </p>
          {t.gloss && (
            <p className="mb-1.5 px-2 text-[13px] font-light italic text-white/35">{t.gloss}</p>
          )}
          <p className="microlabel px-2 !text-[10px] !text-white/30">
            {t.sort_status === 'pending'
              ? 'finding its place…'
              : `${areaName(t.life_area, areas)} · ${THOUGHT_TYPE_LABELS[t.thought_type]}`}
            {'  ·  '}
            {new Date(t.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </p>
        </button>
      ))}
    </div>
  )
}
