import { useState, type DragEvent, type ReactNode } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { api, errorText } from '../api/client'

export type Option = [value: string, label: ReactNode]

/** Выбор одного варианта кнопками вместо выпадающего списка. */
export function Choice({ label, options, value, onChange }: {
  label: string
  options: Option[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([key, content]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{content}</button>
      ))}
    </div>
  )
}

/** Загрузка картинки: нажать или перетащить файл; сразу видно результат. */
export function ImageDrop({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  const upload = async (file?: File) => {
    if (!file) return
    const body = new FormData()
    body.append('image', file)
    try {
      setError('')
      setBusy(true)
      onChange((await api.post('/uploads', body)).data.data.url)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    upload(e.dataTransfer.files[0])
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <label
        className={`dropzone${over ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        {busy ? <Loader2 className="spin" /> : value ? <img src={value} alt="" /> : <ImagePlus size={28} />}
        <span>{value ? 'Заменить файл' : 'Перетащите картинку или нажмите'}</span>
        <small>PNG, JPG, WebP или GIF</small>
        <input
          className="visually-hidden"
          type="file"
          aria-label={label}
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </label>
      {value && (
        <button type="button" className="btn mini" onClick={() => onChange('')}><X size={13} /> Убрать картинку</button>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  )
}
