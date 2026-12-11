export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message)
  }
}

export const notFound = (what = 'Ресурс') => new AppError(404, 'NOT_FOUND', `${what}: не найдено`)
export const badRequest = (message: string) => new AppError(400, 'BAD_REQUEST', message)
export const conflict = (message: string) => new AppError(409, 'CONFLICT', message)
