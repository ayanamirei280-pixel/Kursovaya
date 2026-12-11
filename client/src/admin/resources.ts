import { money, roleName, statusName, tierName } from '../lib/format'

export type Field = {
  name: string
  label: string
  type?: 'text' | 'number' | 'textarea' | 'markdown' | 'select' | 'date' | 'datetime' | 'image' | 'url' | 'team' | 'tournament'
  required?: boolean
  options?: [string, string][]
  /** что отправить, если поле пустое: null (по умолчанию), пустую строку или ничего */
  empty?: 'null' | 'string' | 'omit'
  placeholder?: string
  hint?: string
}

/** Как запись выглядит в списке и в предпросмотре формы. */
export type Card = {
  title: string
  subtitle?: string
  image?: string | null
  tags: (string | null | false | undefined)[]
}

export type Resource = {
  key: 'tournaments' | 'teams' | 'players' | 'news'
  title: string
  search: string
  sections: { title: string; fields: Field[] }[]
  card: (row: any) => Card
  manage?: (row: any) => string
}

const date = (value?: string) => (value ? new Date(value).toLocaleDateString('ru-RU') : '')

export const resources: Resource[] = [
  {
    key: 'tournaments',
    title: 'турнир',
    search: 'Найти турнир по названию',
    manage: (row) => `/admin/tournaments/${row.slug}`,
    card: (r) => ({
      title: r.name,
      subtitle: [date(r.startDate), date(r.endDate)].filter(Boolean).join(' – '),
      image: r.logoUrl,
      tags: [
        statusName[r.status as keyof typeof statusName],
        tierName[r.tier as keyof typeof tierName],
        Number(r.prizePool) > 0 && money(Number(r.prizePool)),
        r._count && `Команд: ${r._count.teams}`,
      ],
    }),
    sections: [
      {
        title: 'Основное',
        fields: [
          { name: 'name', label: 'Название', required: true, placeholder: 'Например, Fragline Spring 2027' },
          { name: 'status', label: 'Статус', type: 'select', options: [['UPCOMING', 'Предстоящий'], ['LIVE', 'Идёт'], ['FINISHED', 'Завершён']] },
          { name: 'tier', label: 'Тип', type: 'select', options: [['MAJOR', 'Major'], ['PREMIER', 'Premier'], ['ONLINE', 'Online']] },
        ],
      },
      {
        title: 'Когда и где',
        fields: [
          { name: 'startDate', label: 'Начало', type: 'datetime', required: true },
          { name: 'endDate', label: 'Окончание', type: 'datetime', required: true },
          { name: 'location', label: 'Место проведения', placeholder: 'Город или «Онлайн»' },
          { name: 'organizer', label: 'Организатор' },
          { name: 'prizePool', label: 'Призовой фонд, $', type: 'number', empty: 'omit' },
          { name: 'streamUrl', label: 'Ссылка на трансляцию', type: 'url', placeholder: 'https://' },
        ],
      },
      {
        title: 'Оформление',
        fields: [
          { name: 'logoUrl', label: 'Логотип', type: 'image' },
          { name: 'description', label: 'Описание', type: 'textarea', empty: 'string' },
        ],
      },
    ],
  },
  {
    key: 'teams',
    title: 'команду',
    search: 'Найти команду по названию',
    card: (r) => ({
      title: r.name,
      subtitle: [r.tag, r.country].filter(Boolean).join(' · '),
      image: r.logoUrl,
      tags: [r.ranking && `#${r.ranking} в рейтинге`, r.players && `Игроков: ${r.players.length}`],
    }),
    sections: [
      { title: 'Логотип', fields: [{ name: 'logoUrl', label: 'Логотип', type: 'image' }] },
      {
        title: 'О команде',
        fields: [
          { name: 'name', label: 'Название', required: true },
          { name: 'tag', label: 'Тег', required: true, placeholder: '2–4 буквы', hint: 'Короткое имя для таблиц и сетки' },
          { name: 'country', label: 'Страна' },
          { name: 'ranking', label: 'Место в рейтинге', type: 'number' },
        ],
      },
    ],
  },
  {
    key: 'players',
    title: 'игрока',
    search: 'Найти игрока по нику',
    card: (r) => ({
      title: r.nickname,
      subtitle: [r.realName, r.country].filter(Boolean).join(' · '),
      image: r.photoUrl,
      tags: [roleName[r.role as keyof typeof roleName], r.team?.name ?? 'Без команды'],
    }),
    sections: [
      { title: 'Фото', fields: [{ name: 'photoUrl', label: 'Фото', type: 'image' }] },
      {
        title: 'Об игроке',
        fields: [
          { name: 'nickname', label: 'Ник', required: true },
          { name: 'realName', label: 'Настоящее имя' },
          { name: 'country', label: 'Страна' },
          { name: 'birthDate', label: 'Дата рождения', type: 'date', hint: 'По ней в профиле считается возраст' },
          { name: 'role', label: 'Роль', type: 'select', options: [['RIFLER', 'Рифлер'], ['AWPER', 'Снайпер'], ['IGL', 'Капитан'], ['COACH', 'Тренер']] },
        ],
      },
      { title: 'Команда', fields: [{ name: 'teamId', label: 'Команда', type: 'team' }] },
      {
        title: 'Соцсети',
        fields: [
          { name: 'twitterUrl', label: 'X / Twitter', type: 'url', placeholder: 'https://x.com/…' },
          { name: 'twitchUrl', label: 'Twitch', type: 'url', placeholder: 'https://twitch.tv/…' },
        ],
      },
    ],
  },
  {
    key: 'news',
    title: 'новость',
    search: 'Найти новость по заголовку',
    card: (r) => ({
      title: r.title,
      subtitle: date(r.publishedAt),
      image: r.coverUrl,
      tags: [r.category || 'Новости', r.tournament?.name],
    }),
    sections: [
      { title: 'Обложка', fields: [{ name: 'coverUrl', label: 'Обложка', type: 'image' }] },
      {
        title: 'Заголовок и рубрика',
        fields: [
          { name: 'title', label: 'Заголовок', required: true },
          { name: 'category', label: 'Рубрика', empty: 'omit', placeholder: 'Новости' },
          { name: 'tournamentId', label: 'Турнир', type: 'tournament' },
          { name: 'publishedAt', label: 'Дата публикации', type: 'datetime', hint: 'Пусто — сразу' },
        ],
      },
      {
        title: 'Текст',
        fields: [
          { name: 'excerpt', label: 'Анонс', type: 'textarea', empty: 'string', hint: 'Одно-два предложения для карточки' },
          { name: 'content', label: 'Текст (Markdown)', type: 'markdown', required: true },
        ],
      },
    ],
  },
]
