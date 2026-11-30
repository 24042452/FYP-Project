// Feature: Partner API | GET /api/v1/summary: sales totals for a date range (read-only)
import { summaryResponse, withMerchant } from '@/lib/api/v1'

export const runtime = 'nodejs'

/** @param {Request} request */
export function GET(request) {
  return withMerchant(request, summaryResponse)
}
