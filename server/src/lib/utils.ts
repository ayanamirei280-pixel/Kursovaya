import { z } from 'zod'

const translit: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .split('')
      .map((c) => translit[c] ?? c)
      .join('')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'item'
  )
}

export async function uniqueSlug(text: string, exists: (slug: string) => Promise<boolean>) {
  const base = slugify(text)
  let slug = base
  for (let i = 2; await exists(slug); i++) slug = `${base}-${i}`
  return slug
}

export const id = z.coerce.number().int().positive()
export const parseId = (value: unknown) => id.parse(value)

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}

export const paginate = ({ page, limit }: { page: number; limit: number }) => ({
  skip: (page - 1) * limit,
  take: limit,
})

export const paged = <T>(data: T[], total: number, { page, limit }: { page: number; limit: number }) => ({
  data,
  meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
})

/** Строка или null; используется для необязательных полей форм. */
export const text = (max: number) => z.string().trim().max(max).nullish()

/** Только http(s), загруженные файлы и эмблемы из /logos — исключает javascript:-ссылки. */
export const url = z
  .string()
  .max(500)
  .regex(/^(https?:\/\/|\/uploads\/|\/logos\/)/, 'Ссылка должна начинаться с http://, https://, /uploads/ или /logos/')
  .nullish()
