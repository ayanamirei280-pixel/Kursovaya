import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import { Pencil, Plus, Settings2, Trash2, X } from 'lucide-react'
import { api, errorText, useList } from '../api/client'
import type { TeamBrief } from '../api/types'
import { Crest, Empty, Load, Pager } from '../components/ui'
import { Choice, ImageDrop } from './controls'
import type { Card, Field, Resource } from './resources'

type Row = Record<string, any> & { id: number }
type Values = Record<string, string>

/** ISO → значение для <input type="datetime-local"> в местном времени. */
export const toLocalInput = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function TeamPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const query = useList<TeamBrief>('/teams', { limit: 100 })
  return (
    <div className="picker" role="group" aria-label="Команда">
      <button type="button" aria-pressed={!value} onClick={() => onChange('')}>
        <Crest size={32} /> Без команды
      </button>
      {query.data?.data.map((team) => (
        <button key={team.id} type="button" aria-pressed={value === String(team.id)} onClick={() => onChange(String(team.id))}>
          <Crest team={team} size={32} /> {team.name}
        </button>
      ))}
    </div>
  )
}

function TournamentSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const query = useList<{ id: number; name: string }>('/tournaments', { limit: 100 })
  return (
    <select aria-label="Турнир" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Не связана с турниром</option>
      {query.data?.data.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  )
}

function Markdown({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const [mode, setMode] = useState('edit')
  return (
    <div className="stack" style={{ gap: 6 }}>
      <Choice label="Режим" options={[['edit', 'Текст'], ['view', 'Предпросмотр']]} value={mode} onChange={setMode} />
      {mode === 'edit' ? (
        <textarea aria-label={field.label} rows={12} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div className="prose preview-text">{value ? <ReactMarkdown>{value}</ReactMarkdown> : <span className="muted">Текста пока нет</span>}</div>
      )}
    </div>
  )
}

function FieldControl({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const wide = ['textarea', 'markdown', 'select', 'team', 'image'].includes(field.type ?? '')
  const title = (
    <span className="field-title">
      {field.label}{field.required && <b title="Обязательное поле"> *</b>}
    </span>
  )
  const hint = field.hint && <small className="muted">{field.hint}</small>

  // группы кнопок нельзя класть внутрь <label>: клик по подписи нажимал бы первую кнопку
  const custom =
    field.type === 'select' ? <Choice label={field.label} options={field.options!} value={value} onChange={onChange} />
    : field.type === 'team' ? <TeamPicker value={value} onChange={onChange} />
    : field.type === 'image' ? <ImageDrop label={field.label} value={value} onChange={onChange} />
    : field.type === 'markdown' ? <Markdown field={field} value={value} onChange={onChange} />
    : null
  if (custom) {
    return (
      <div className="field wide">
        {title}
        {custom}
        {hint}
      </div>
    )
  }

  const common = {
    value,
    required: field.required,
    placeholder: field.placeholder,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  }
  const type = { number: 'number', date: 'date', datetime: 'datetime-local', url: 'url' }[field.type as string] ?? 'text'
  return (
    <label className={wide ? 'wide' : ''}>
      {title}
      {field.type === 'textarea' ? <textarea {...common} rows={3} />
        : field.type === 'tournament' ? <TournamentSelect value={value} onChange={onChange} />
        : <input {...common} type={type} min={type === 'number' ? 0 : undefined} />}
      {hint}
    </label>
  )
}

function toBody(fields: Field[], values: Values) {
  const body: Record<string, unknown> = {}
  for (const field of fields) {
    const value = values[field.name] ?? ''
    if (value === '') {
      const mode = field.empty ?? (field.type === 'datetime' ? 'omit' : 'null')
      if (mode !== 'omit') body[field.name] = mode === 'string' ? '' : null
    } else if (field.type === 'number' || field.type === 'team' || field.type === 'tournament') {
      body[field.name] = Number(value)
    } else if (field.type === 'datetime') {
      body[field.name] = new Date(value).toISOString()
    } else {
      body[field.name] = value
    }
  }
  return body
}

function Picture({ card }: { card: Card }) {
  return card.image
    ? <img className="entity-image" src={card.image} alt="" />
    : <span className="entity-image">{card.title.slice(0, 2).toUpperCase() || '?'}</span>
}

function EntityText({ card }: { card: Card }) {
  return (
    <div className="entity-text">
      <b>{card.title || 'Без названия'}</b>
      {card.subtitle && <span className="muted small">{card.subtitle}</span>}
      <span className="row" style={{ gap: 4 }}>
        {card.tags.filter(Boolean).map((tag) => <span className="chip" key={tag as string}>{tag}</span>)}
      </span>
    </div>
  )
}

/** Боковая панель создания и редактирования записи. */
function Editor({ resource, row, onClose }: { resource: Resource; row: Row | null; onClose: () => void }) {
  const queries = useQueryClient()
  const fields = resource.sections.flatMap((s) => s.fields)
  const [initial] = useState<Values>(() =>
    Object.fromEntries(
      fields.map((f) => {
        const raw = row?.[f.name]
        if (f.type === 'datetime') return [f.name, toLocalInput(raw)]
        if (f.type === 'date') return [f.name, raw?.slice(0, 10) ?? '']
        return [f.name, String(raw ?? (f.type === 'select' ? f.options![0][0] : ''))]
      }),
    ),
  )
  const [values, setValues] = useState(initial)
  const changed = fields.some((f) => values[f.name] !== initial[f.name])

  const save = useMutation({
    mutationFn: () => {
      const body = toBody(fields, values)
      return row ? api.patch(`/${resource.key}/${row.id}`, body) : api.post(`/${resource.key}`, body)
    },
    onSuccess: async () => {
      await queries.invalidateQueries()
      onClose()
    },
  })

  const close = () => {
    if (!changed || confirm('Закрыть без сохранения изменений?')) onClose()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => void (document.body.style.overflow = '')
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  // предпросмотр строится из того, что сейчас введено в форме
  const teams = useList<TeamBrief>('/teams', { limit: 100 }, resource.key === 'players')
  const preview = resource.card({
    ...row,
    ...values,
    team: teams.data?.data.find((t) => String(t.id) === values.teamId),
  })

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form className="drawer" onSubmit={submit} role="dialog" aria-modal="true" aria-label={`${row ? 'Редактировать' : 'Добавить'} ${resource.title}`}>
        <header className="row between">
          <h2>{row ? 'Редактировать' : 'Добавить'} {resource.title}</h2>
          <button type="button" className="btn mini" onClick={close} aria-label="Закрыть"><X size={16} /></button>
        </header>
        <div className="drawer-body">
          <div>
            <span className="muted small">Так будет выглядеть</span>
            <div className="entity preview">
              <Picture card={preview} />
              <EntityText card={preview} />
            </div>
          </div>
          {resource.sections.map((section) => (
            <fieldset key={section.title}>
              <legend>{section.title}</legend>
              {section.fields.map((field) => (
                <FieldControl
                  key={field.name}
                  field={field}
                  value={values[field.name]}
                  onChange={(v) => setValues((all) => ({ ...all, [field.name]: v }))}
                />
              ))}
            </fieldset>
          ))}
        </div>
        <footer>
          {save.error && <div className="error">{errorText(save.error)}</div>}
          <div className="row between">
            <span className="muted small">{changed ? 'Есть несохранённые изменения' : ''}</span>
            <span className="row">
              <button type="button" className="btn" onClick={close}>Отмена</button>
              <button className="btn primary" disabled={save.isPending}>{save.isPending ? 'Сохраняю…' : 'Сохранить'}</button>
            </span>
          </div>
        </footer>
      </form>
    </div>
  )
}

export function ResourceAdmin({ resource }: { resource: Resource }) {
  const queries = useQueryClient()
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<{ row: Row | null } | null>(null)
  const query = useList<Row>(`/${resource.key}`, { page, limit: 24, order: 'desc', q: q || undefined })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/${resource.key}/${id}`),
    onSuccess: () => queries.invalidateQueries(),
  })

  return (
    <>
      <div className="row between">
        <input className="admin-search" type="search" aria-label={resource.search} placeholder={resource.search} value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <button className="btn primary" onClick={() => setEditing({ row: null })}><Plus size={16} /> Добавить {resource.title}</button>
      </div>
      {remove.error && <div className="card error">{errorText(remove.error)}</div>}

      <Load query={query}>
        {({ data, meta }) => data.length ? (
          <>
            <div className="entity-grid">
              {data.map((row) => {
                const card = resource.card(row)
                return (
                  <article className="entity" key={row.id}>
                    <button type="button" className="entity-main" onClick={() => setEditing({ row })} title="Редактировать">
                      <Picture card={card} />
                      <EntityText card={card} />
                    </button>
                    <div className="entity-actions">
                      {resource.manage && (
                        <Link className="btn mini primary" to={resource.manage(row)}><Settings2 size={14} /> Команды и матчи</Link>
                      )}
                      <button className="btn mini" onClick={() => setEditing({ row })}><Pencil size={14} /> Изменить</button>
                      <button
                        className="btn mini danger"
                        aria-label={`Удалить ${card.title}`}
                        title="Удалить"
                        onClick={() => confirm(`Удалить «${card.title}» без возможности восстановления?`) && remove.mutate(row.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
            <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
          </>
        ) : <Empty>{q ? 'Ничего не найдено' : 'Здесь пока пусто'}</Empty>}
      </Load>

      {editing && <Editor key={editing.row?.id ?? 'new'} resource={resource} row={editing.row} onClose={() => setEditing(null)} />}
    </>
  )
}
