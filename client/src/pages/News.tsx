import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { useData, useList } from '../api/client'
import type { News } from '../api/types'
import { NewsCard } from '../components/cards'
import { Empty, Load, Pager } from '../components/ui'
import { fullDate } from '../lib/format'

export function NewsList() {
  const [page, setPage] = useState(1)
  const query = useList<News>('/news', { page, limit: 12 })
  return (
    <>
      <h1>Новости</h1>
      <Load query={query}>
        {({ data, meta }) => data.length ? (
          <>
            <div className="grid-2">{data.map((n) => <NewsCard key={n.id} item={n} />)}</div>
            <Pager page={meta.page} pages={meta.pages} onChange={setPage} />
          </>
        ) : <Empty>Новостей пока нет</Empty>}
      </Load>
    </>
  )
}

export function NewsArticle() {
  const { slug } = useParams()
  const query = useData<News>(`/news/${slug}`)
  return (
    <Load query={query}>
      {(n) => (
        <article className="card prose" style={{ justifySelf: 'center', width: '100%' }}>
          <div className="muted small">{n.category} · {fullDate(n.publishedAt)}{n.author ? ` · ${n.author.username}` : ''}</div>
          <h1 style={{ margin: '8px 0 16px' }}>{n.title}</h1>
          {n.coverUrl && <img src={n.coverUrl} alt="" />}
          <ReactMarkdown>{n.content}</ReactMarkdown>
          {n.tournament && <Link className="link" to={`/tournaments/${n.tournament.slug}`}>{n.tournament.name} →</Link>}
        </article>
      )}
    </Load>
  )
}
