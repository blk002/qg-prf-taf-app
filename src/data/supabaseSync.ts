import type { RemoteTafAppData, TafSimulado, TafTrainingStatus } from '../domain/types';

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  email: string;
}

export interface RemoteTafPayload {
  tafHistory: TafSimulado[];
  tafTrainingStatus: TafTrainingStatus;
  tafAppData: RemoteTafAppData;
  updatedAt: string | null;
}

export class SupabaseSyncError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 0) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/\/+(?:rest|auth|storage|realtime)\/v1\/?.*$/i, '')
    .replace(/\/+$/, '');
}

/** Limite de espera por resposta: sem ele, uma rede ruim trava a sincronização. */
const TIMEOUT_MS = 20000;

function request(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function parseJson<T>(raw: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new SupabaseSyncError('O servidor respondeu em um formato inesperado. Tente de novo.');
  }
}

function mapSupabaseError(code: number, rawBody: string, kind: 'login' | 'refresh' | 'data'): SupabaseSyncError {
  if (
    code === 404 ||
    /PGRST202/i.test(rawBody) ||
    /Could not find the function/i.test(rawBody)
  ) {
    return new SupabaseSyncError(
      'Função SQL de sincronização não encontrada no Supabase. Execute supabase/taf_sync_rpc.sql no SQL Editor.',
      code
    );
  }
  if (kind === 'refresh' && (code === 400 || code === 401 || code === 403)) {
    return new SupabaseSyncError(
      'Sua sessão expirou. Entre de novo na conta; os dados continuam neste aparelho.',
      401
    );
  }
  if (kind === 'login' && /email_not_confirmed/i.test(rawBody)) {
    return new SupabaseSyncError('Confirme seu e-mail antes de entrar.', code);
  }
  if (code === 429) {
    return new SupabaseSyncError('Muitas tentativas. Espere um minuto e tente de novo.', code);
  }
  if (code === 401) {
    return new SupabaseSyncError('Sessão expirada (401). Entre novamente na conta.', code);
  }
  if (code === 400 && kind === 'login') {
    return new SupabaseSyncError('E-mail ou senha incorretos.', code);
  }
  return new SupabaseSyncError(`Erro Supabase (${code}): ${rawBody.slice(0, 180)}`, code);
}

export async function signInSupabase(
  rawUrl: string,
  anonKey: string,
  email: string,
  password: string
): Promise<SupabaseSession> {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  if (!baseUrl.startsWith('https://') && !baseUrl.startsWith('http://')) {
    throw new SupabaseSyncError('Informe uma URL do Supabase válida (ex.: https://xxxx.supabase.co).');
  }

  let resp: Response;
  try {
    resp = await request(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
  } catch {
    throw new SupabaseSyncError(
      'Sem conexão com o servidor. Confira a internet e tente de novo.'
    );
  }

  const raw = await resp.text();
  if (!resp.ok) throw mapSupabaseError(resp.status, raw, 'login');

  const parsed = parseJson<{
    access_token?: string;
    refresh_token?: string;
    user?: { email?: string };
  }>(raw);
  if (!parsed.access_token) {
    throw new SupabaseSyncError('Resposta de login inválida do Supabase.');
  }

  return {
    accessToken: parsed.access_token,
    refreshToken: parsed.refresh_token ?? '',
    email: parsed.user?.email || email.trim(),
  };
}

export async function refreshSupabaseSession(
  rawUrl: string,
  anonKey: string,
  refreshToken: string,
  fallbackEmail: string
): Promise<SupabaseSession> {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  let resp: Response;
  try {
    resp = await request(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: anonKey.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch {
    throw new SupabaseSyncError(
      'Sem conexão com o servidor. Confira a internet e tente de novo.'
    );
  }

  const raw = await resp.text();
  if (!resp.ok) throw mapSupabaseError(resp.status, raw, 'refresh');

  const parsed = parseJson<{
    access_token?: string;
    refresh_token?: string;
    user?: { email?: string };
  }>(raw);
  if (!parsed.access_token) {
    throw new SupabaseSyncError('Sessão expirada. Entre novamente na conta.');
  }
  return {
    accessToken: parsed.access_token,
    refreshToken: parsed.refresh_token ?? refreshToken,
    email: parsed.user?.email || fallbackEmail,
  };
}

export async function pullTafPayload(
  rawUrl: string,
  anonKey: string,
  accessToken: string
): Promise<RemoteTafPayload> {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  let resp: Response;
  try {
    resp = await request(`${baseUrl}/rest/v1/rpc/get_taf_sync_payload`, {
      method: 'POST',
      headers: {
        apikey: anonKey.trim(),
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  } catch {
    throw new SupabaseSyncError(
      'Sem conexão com o servidor. Seus treinos continuam salvos neste aparelho.'
    );
  }

  const raw = await resp.text();
  if (!resp.ok) throw mapSupabaseError(resp.status, raw, 'data');

  const parsed = parseJson<Partial<RemoteTafPayload>>(raw);
  return {
    tafHistory: Array.isArray(parsed.tafHistory) ? parsed.tafHistory : [],
    tafTrainingStatus: parsed.tafTrainingStatus ?? { lastDoneDate: null },
    tafAppData: parsed.tafAppData ?? {},
    updatedAt: parsed.updatedAt ?? null,
  };
}

export async function pushTafPayload(
  rawUrl: string,
  anonKey: string,
  accessToken: string,
  tafHistory: TafSimulado[],
  tafTrainingStatus: TafTrainingStatus,
  tafAppData: RemoteTafAppData
): Promise<string | null> {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  let resp: Response;
  try {
    resp = await request(`${baseUrl}/rest/v1/rpc/sync_taf_payload`, {
      method: 'POST',
      headers: {
        apikey: anonKey.trim(),
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_taf_history: tafHistory,
        p_taf_training_status: tafTrainingStatus,
        p_taf_app_data: tafAppData,
      }),
    });
  } catch {
    throw new SupabaseSyncError(
      'Sem conexão com o servidor. Seus treinos continuam salvos neste aparelho.'
    );
  }

  const raw = await resp.text();
  if (!resp.ok) throw mapSupabaseError(resp.status, raw, 'data');
  try {
    const parsed = JSON.parse(raw) as { updatedAt?: string };
    return parsed.updatedAt ?? null;
  } catch {
    return null;
  }
}

/** Encerra a sessão no servidor. Falha de rede não impede a saída local. */
export async function signOutSupabaseSession(
  rawUrl: string,
  anonKey: string,
  accessToken: string
): Promise<void> {
  try {
    await request(`${normalizeSupabaseUrl(rawUrl)}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: anonKey.trim(), Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // O token expira sozinho.
  }
}
