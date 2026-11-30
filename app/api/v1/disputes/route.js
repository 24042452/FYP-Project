// Feature: Partner API | GET /api/v1/disputes: the merchant's disputes (read-only)
import { disputesResponse, withMerchant } from '@/lib/api/v1'

export const runtime = 'nodejs'

/** @param {Request} request */
export function GET(request) {
  return withMerchant(request, disputesResponse)
}
