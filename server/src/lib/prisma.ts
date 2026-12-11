import { Prisma, PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()

/** Транзакция с уровнем Serializable: защищает генерацию раундов и ввод результатов от гонок. */
export function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(fn, { isolationLevel: 'Serializable', timeout: 15000 })
}
