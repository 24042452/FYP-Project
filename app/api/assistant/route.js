// Feature: NETS Assistant | API the chat box calls to get an answer from the merchant's own data
import { z } from 'zod'
import { getCurrentMerchant, findMerchantForUser } from '@/lib/data/merchant'
import { canOpen } from '@/lib/access/rules'
import { getSessionUser } from '@/lib/auth/session'
import { makeTools } from '@/lib/assistant/tools'
import { answerWithRules, SUGGESTIONS } from '@/lib/assistant/rules'
import { streamAiAnswer } from '@/lib/assistant/ai'
import { sgtDate } from '@/lib/dates'

export const runtime = 'nodejs'

const noStore = { 'Cache-Control': 'private, no-store' }
const NOT_SET_UP = "The AI assistant isn't set up yet — try the suggestions below."

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1000) }))
    .min(1)
    .max(20),
})

const json = (/** @type {unknown} */ body, status = 200) =>
  Response.json(body, { status, headers: noStore })

/**
 * The assistant. The merchant comes ONLY from the session (getCurrentMerchant), never from the request, and the
 * tools are built for that one merchant. Rules mode (default) needs no AI key; AI mode streams plain text.
 * @param {Request} request
 */
export async function POST(request) {
  // Section: Who is asking | signed in, and allowed to use the assistant (not an outlet login)
  // An expired or unknown session gets a plain 401 (getCurrentMerchant would redirect to the login page).
  const user = await getSessionUser()
  if (!user || !(await findMerchantForUser(user.id))) return json({ error: 'signed_out' }, 401)
  const merchant = await getCurrentMerchant()
  if (!canOpen(merchant, '/assistant')) return json({ error: 'The assistant looks at the whole business, so it is not available for an outlet login.' }, 403)

  // Section: Read the question | 1 to 20 messages, ending with the merchant's question
  let parsed
  try {
    parsed = Body.safeParse(await request.json())
  } catch {
    return json({ error: 'Please send your question as JSON.' }, 400)
  }
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== 'user') {
    return json({ error: 'Please send between 1 and 20 messages (up to 1000 characters each), ending with your question.' }, 400)
  }
  const { messages } = parsed.data
  const question = /** @type {string} */ (messages.at(-1)?.content).trim()
  if (!question) return json({ error: 'Please type a question.' }, 400)

  // Section: Quick answers (rules mode) | answers from this merchant's own data, no AI key needed
  const today = sgtDate(new Date().toISOString())
  const tools = makeTools(merchant.id)
  const rules = () => answerWithRules(question, { merchantId: merchant.id, today, tools, tradingName: merchant.tradingName })

  const wantsAi = process.env.ASSISTANT_MODE === 'ai'
  const key = process.env.ANTHROPIC_API_KEY

  try {
    if (!wantsAi) return json(await rules())
    if (!key) {
      const a = await rules()
      return json({ ...a, text: `${NOT_SET_UP}\n\n${a.text}`, suggestions: a.suggestions.length ? a.suggestions : SUGGESTIONS })
    }

    // Section: AI mode | streams the answer as plain text when an AI key is set
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const client = new Anthropic({ apiKey: key })
    const gen = streamAiAnswer({ client, tradingName: merchant.tradingName, today, messages, tools })
    const enc = new TextEncoder()
    const body = new ReadableStream({
      async start(controller) {
        try {
          for await (const t of gen) controller.enqueue(enc.encode(t))
        } catch {
          controller.enqueue(enc.encode('\nSorry, something went wrong. Please try again.'))
        }
        controller.close()
      },
    })
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...noStore } })
  } catch {
    return json({ text: 'Sorry, I could not answer that just now. Please try again.', suggestions: SUGGESTIONS }, 200)
  }
}
