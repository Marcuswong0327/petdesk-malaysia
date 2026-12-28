import { HttpError } from './errors.js'
import type { HitPayPaymentMethod } from './billingRules.js'

const HITPAY_LIVE_BASE = 'https://api.hit-pay.com'
const HITPAY_SANDBOX_BASE = 'https://api.sandbox.hit-pay.com'

export function isHitPayConfigured(): boolean {
  return Boolean(process.env.HITPAY_API_KEY?.trim())
}

export function isHitPaySandbox(): boolean {
  return process.env.HITPAY_SANDBOX === 'true'
}

export function getHitPayBaseUrl(): string {
  return isHitPaySandbox() ? HITPAY_SANDBOX_BASE : HITPAY_LIVE_BASE
}

export interface CreateHitPayPaymentRequestInput {
  amountDecimal: string
  currency: 'MYR'
  paymentMethods: readonly HitPayPaymentMethod[]
  referenceNumber: string
  purpose: string
  email?: string | null
  name?: string | null
  redirectUrl: string
  webhookUrl?: string | null
}

export interface HitPayPaymentRequestResult {
  id: string
  url: string
  status: string
  amount: string
  currency: string
  referenceNumber: string | null
}

export interface HitPayPaymentStatusResult {
  id: string
  status: string
  amount: string
  currency: string
  referenceNumber: string | null
  paymentMethod: string | null
  paymentId: string | null
}

export async function createHitPayPaymentRequest(
  input: CreateHitPayPaymentRequestInput,
): Promise<HitPayPaymentRequestResult> {
  const apiKey = process.env.HITPAY_API_KEY?.trim()
  if (!apiKey) {
    throw new HttpError(
      503,
      'HitPay checkout is not configured yet on this server.',
      'BILLING_NOT_CONFIGURED',
    )
  }

  const form = new URLSearchParams()
  form.set('amount', input.amountDecimal)
  form.set('currency', input.currency)
  form.set('reference_number', input.referenceNumber)
  form.set('purpose', input.purpose)
  form.set('redirect_url', input.redirectUrl)
  if (input.email) form.set('email', input.email)
  if (input.name) form.set('name', input.name)
  if (input.webhookUrl) form.set('webhook', input.webhookUrl)
  for (const method of input.paymentMethods) {
    form.append('payment_methods[]', method)
  }

  const res = await fetch(`${getHitPayBaseUrl()}/v1/payment-requests`, {
    method: 'POST',
    headers: {
      'X-BUSINESS-API-KEY': apiKey,
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  })

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok || typeof data.id !== 'string' || typeof data.url !== 'string') {
    const message =
      (typeof data.message === 'string' && data.message) ||
      (typeof data.error === 'string' && data.error) ||
      `HitPay payment request failed (${res.status})`
    throw new HttpError(502, message, 'HITPAY_UPSTREAM_ERROR')
  }

  return {
    id: data.id,
    url: data.url,
    status: typeof data.status === 'string' ? data.status : 'pending',
    amount: typeof data.amount === 'string' ? data.amount : input.amountDecimal,
    currency: typeof data.currency === 'string' ? data.currency : input.currency,
    referenceNumber: typeof data.reference_number === 'string' ? data.reference_number : null,
  }
}

export async function getHitPayPaymentRequest(
  hitpayRequestId: string,
): Promise<HitPayPaymentStatusResult> {
  const apiKey = process.env.HITPAY_API_KEY?.trim()
  if (!apiKey) {
    throw new HttpError(
      503,
      'HitPay checkout is not configured yet on this server.',
      'BILLING_NOT_CONFIGURED',
    )
  }

  const res = await fetch(
    `${getHitPayBaseUrl()}/v1/payment-requests/${encodeURIComponent(hitpayRequestId)}`,
    {
      method: 'GET',
      headers: {
        'X-BUSINESS-API-KEY': apiKey,
        'X-Requested-With': 'XMLHttpRequest',
      },
    },
  )

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok || typeof data.id !== 'string') {
    const message =
      (typeof data.message === 'string' && data.message) ||
      `HitPay status check failed (${res.status})`
    throw new HttpError(502, message, 'HITPAY_UPSTREAM_ERROR')
  }

  const payments = Array.isArray(data.payments)
    ? (data.payments as Array<Record<string, unknown>>)
    : []
  const completedPayment =
    payments.find((p) => String(p.status ?? '').toLowerCase() === 'succeeded') ?? payments[0]

  const paymentMethod =
    (typeof completedPayment?.payment_type === 'string' && completedPayment.payment_type) ||
    (typeof completedPayment?.payment_method === 'string' && completedPayment.payment_method) ||
    (typeof data.payment_method === 'string' ? data.payment_method : null)

  const paymentId =
    (typeof completedPayment?.id === 'string' && completedPayment.id) ||
    (typeof data.payment_id === 'string' ? data.payment_id : null)

  return {
    id: data.id,
    status: typeof data.status === 'string' ? data.status.toLowerCase() : 'pending',
    amount: typeof data.amount === 'string' ? data.amount : String(data.amount ?? ''),
    currency: typeof data.currency === 'string' ? data.currency : 'MYR',
    referenceNumber: typeof data.reference_number === 'string' ? data.reference_number : null,
    paymentMethod,
    paymentId,
  }
}
