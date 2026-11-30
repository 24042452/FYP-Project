// Feature: Partner API | GET /api/v1/settlements: payouts to the bank (read-only)
import { settlementsResponse, withMerchant } from '@/lib/api/v1'

export const runtime = 'nodejs'

/** @param {Request} request */
export function GET(request) {
  return withMerchant(request, settlementsResponse)
}
