import type {
  AuthorityMode, Insurance, LeadKind, LeadsDay, LookupResult, LookupType, RegistryResult, SaferSnapshot, ScanResult,
} from './types'

export class ApiError extends Error {
  readonly status: number
  /** Seconds to wait before retrying (SAFER rate limit), when the server says so. */
  readonly retryAfter: number | null

  constructor(message: string, status: number, retryAfter: number | null) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}

async function get<T>(path: string, signal?: AbortSignal, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, signal })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new ApiError('Backend is not reachable', 0, null)
  }
  const body = await res.json().catch(() => null)
  if (res.ok) return body as T
  const message = Array.isArray(body?.message) ? body.message.join('; ') : body?.message
  throw new ApiError(message || `HTTP ${res.status}`, res.status, typeof body?.retryAfter === 'number' ? body.retryAfter : null)
}

export const api = {
  health: () => get<{ ok: boolean }>('/health'),
  scan: (from: number, to: number, mode: AuthorityMode, kind: LeadKind, signal?: AbortSignal) =>
    get<ScanResult>(`/crm/leads/scan?from=${from}&to=${to}&mode=${mode}&kind=${kind}`, signal),
  safer: (mc: number, signal?: AbortSignal) => get<SaferSnapshot>(`/safer/${mc}`, signal),
  insurance: (mc: number) => get<Insurance>(`/carriers/${mc}/insurance`),
  newLeads: (date: string, kind: LeadKind, signal?: AbortSignal) => get<LeadsDay>(`/crm/leads/new?date=${date}&kind=${kind}`, signal),
  saferPageUrl: (dot: string) => `/api/safer/page/${encodeURIComponent(dot)}`,
  lookup: (q: string, type: LookupType, signal?: AbortSignal) =>
    get<LookupResult>(`/lookup?${new URLSearchParams({ q, type })}`, signal),
  /** Signed-in lookup that also allows searching by email (the public one above blocks email). */
  lookupMember: (q: string, type: LookupType, signal?: AbortSignal) =>
    get<LookupResult>(`/crm/lookup?${new URLSearchParams({ q, type })}`, signal),
  registry: (state: string, name: string, signal?: AbortSignal) =>
    get<RegistryResult>(`/registry?${new URLSearchParams({ state, name })}`, signal),
  telegramLinks: () => get<{ bot: string; group: string; support?: string }>('/telegram/links'),
  feedback: (body: { message: string; contact: string; page: string; visitorId: string; tgInitData: string }) =>
    get<null>('/feedback', undefined, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
}
