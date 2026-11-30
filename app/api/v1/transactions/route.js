// Feature: Partner API | GET /api/v1/transactions: payments, used by search and the payment list
import { transactionsResponse, withMerchant } from '@/lib/api/v1'

export const runtime = 'nodejs'

/** @param {Request} request */
export function GET(request) {
  return withMerchant(request, transactionsResponse)
}
