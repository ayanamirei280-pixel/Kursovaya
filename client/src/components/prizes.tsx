import { Link } from 'react-router-dom'
import type { PrizeSlot } from '../api/types'
import { money, placeName } from '../lib/format'
import { Crest, Section } from './ui'

/** Распределение призового фонда: пустые слоты заполняются по мере вылета команд. */
export function PrizeDistribution({ pool, slots }: { pool: number; slots: PrizeSlot[] }) {
  if (!pool) return null
  return (
    <Section title="Распределение призовых">
      <div className="muted small" style={{ marginBottom: 12 }}>
        Призовой фонд {money(pool)}. Команды занимают свои слоты по результатам матчей.
      </div>
      <ol className="prizes">
        {slots.map((slot) => {
          const content = (
            <>
              {slot.team && <span className="watermark" aria-hidden="true"><Crest team={slot.team} size={88} /></span>}
              {slot.team && (
                <span className="team"><Crest team={slot.team} size={20} /> <span className="name">{slot.team.name}</span></span>
              )}
              <b>{placeName(slot.from, slot.to)}</b>
              <span>{money(slot.prize)}</span>
            </>
          )
          return (
            <li key={slot.position} className={slot.position <= 2 ? `big place-${slot.position}` : `place-${slot.position}`}>
              {slot.team ? <Link to={`/teams/${slot.team.slug}`}>{content}</Link> : <div>{content}</div>}
            </li>
          )
        })}
      </ol>
    </Section>
  )
}
