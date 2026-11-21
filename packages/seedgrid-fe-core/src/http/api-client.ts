// seedgrid:managed

import {
  captureException,
  runGuarded,
  suppressException,
  type ExceptionContext,
} from "./api-exception-handler";

type Primitive = boolean | number | string;

type QueryValue = Primitive | null | undefined;

type QueryParams = Record<string, QueryValue>;

type NextFetchOptions = {
  revalidate?: false | number;
  tags?: string[];
};

export type ApiParseMode = "json" | "response" | "text";

export type ApiRetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  retryOn?: number[];
};

export type ApiRequestOptions = Omit<RequestInit, "body" | "headers"> & {
  // `object` (nao `Record<string, unknown>`): uma `interface` nomeada de DTO
  // (ex.: ExportRequest) NAO e atribuivel a Record<string, unknown> (interfaces
  // nao ganham index signature implicita), mas E a `object`. normalizeBody()
  // faz JSON.stringify em qualquer objeto que nao seja BodyInit, entao aceitar
  // `object` e seguro e destrava passar DTOs tipados como body.
  body?: BodyInit | object | null;
  headers?: HeadersInit;
  next?: NextFetchOptions;
  parseAs?: ApiParseMode;
  query?: QueryParams;
  requireAuth?: boolean;
  retry?: boolean | ApiRetryOptions;
  captureExceptions?: boolean;
  /**
   * Tempo limite DESTA chamada, em ms (vale por tentativa, ate o corpo da resposta ser lido). Vence o `timeoutMs` do
   * config. `0` = sem limite. Estourou: lanca `ApiTimeoutError` (code `REQUEST_TIMEOUT`, status 504).
   */
  timeoutMs?: number;
};

export type ApiClientConfig = {
  baseUrl: string;
  defaultHeaders?: HeadersInit;
  defaultCache?: RequestCache;
  defaultNext?: NextFetchOptions;
  /** Tempo limite padrao das chamadas, em ms. Padrao `DEFAULT_API_TIMEOUT_MS` (60 s); `0` = sem limite. */
  timeoutMs?: number;
  getAccessToken?: () => Promise<string | null>;
  refreshAccessToken?: () => Promise<string | null>;
  onAuthFailure?: (context: ExceptionContext) => void | Promise<void>;
  onException?: (
    error: Error,
    context: ExceptionContext
  ) => void | Promise<void>;
};

export class ApiClientError extends Error {
  readonly responseBody: unknown;
  readonly status: number;

  constructor(message: string, status: number, responseBody?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.responseBody = responseBody;
  }
}

/** Tempo limite padrao de uma chamada (60 s). */
export const DEFAULT_API_TIMEOUT_MS = 60_000;

/** `code` estavel do erro de tempo limite (para telas e BFFs distinguirem de falha de conexao). */
export const REQUEST_TIMEOUT_CODE = "REQUEST_TIMEOUT";

/**
 * O tempo limite estourou antes da resposta. E' um `ApiClientError` (status 504) com `responseBody`
 * `{ code: "REQUEST_TIMEOUT", detail }`, entao `extractApiErrorMessage` ja mostra a mensagem fixa. A operacao PODE ter
 * sido concluida no servidor: a mensagem pede para conferir antes de repetir.
 */
export class ApiTimeoutError extends ApiClientError {
  readonly code = REQUEST_TIMEOUT_CODE;
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    const message = timeoutMessage(timeoutMs);
    super(message, 504, { code: REQUEST_TIMEOUT_CODE, title: "Tempo limite excedido", status: 504, detail: message });
    this.name = "ApiTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

function timeoutMessage(timeoutMs: number) {
  const seconds = Math.round(timeoutMs / 1000);
  const span =
    seconds >= 60 && seconds % 60 === 0
      ? `${seconds / 60} ${seconds === 60 ? "minuto" : "minutos"}`
      : `${seconds} ${seconds === 1 ? "segundo" : "segundos"}`;
  return `A operação demorou mais de ${span} e foi interrompida. Confira se ela foi concluída antes de repetir.`;
}

type TimeoutGuard = {
  signal: AbortSignal;
  timedOut: () => boolean;
  clear: () => void;
};

// Controller proprio + setTimeout (e nao AbortSignal.timeout): funciona em qualquer runtime e com timers falsos nos
// testes. Combina com o `signal` do chamador: se ele abortar, a requisicao aborta (e nao conta como tempo limite).
function startTimeout(ms: number, callerSignal: AbortSignal | null | undefined): TimeoutGuard {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, ms);
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    timedOut: () => expired,
    clear: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

function resolveTimeoutMs(config: ApiClientConfig, options: ApiRequestOptions) {
  const value = options.timeoutMs ?? config.timeoutMs ?? DEFAULT_API_TIMEOUT_MS;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

const DEFAULT_RETRY_STATUSES = [429, 502, 503, 504];

export function createApiClient(config: ApiClientConfig) {
  function shouldCapture(options: ApiRequestOptions) {
    return options.captureExceptions !== false;
  }

  async function request<T = unknown>(
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<T> {
    return runGuarded(
      async () => {
        const retry = resolveRetryOptions(options.retry);
        let refreshedToken = false;
        let latestAccessToken: string | null | undefined;
        const requiresAuth = options.requireAuth ?? true;
        const timeoutMs = resolveTimeoutMs(config, options);

        for (let attempt = 0; attempt <= retry.attempts; attempt += 1) {
          let guard: TimeoutGuard | undefined;
          try {
            latestAccessToken ??= await readAccessToken(
              config.getAccessToken,
              requiresAuth
            );

            const url = buildUrl(config.baseUrl, path, options.query);
            const requestInit = buildRequestInit(config, options, latestAccessToken);

            if (timeoutMs > 0) {
              guard = startTimeout(timeoutMs, options.signal);
            }
            const response = await fetch(url, guard ? { ...requestInit, signal: guard.signal } : requestInit);
            if (
              response.status === 401 &&
              !refreshedToken &&
              typeof config.refreshAccessToken === "function" &&
              requiresAuth
            ) {
              refreshedToken = true;
              latestAccessToken = await config.refreshAccessToken();

              if (!latestAccessToken) {
                const responseBody = await readResponseBody(response);
                const error = new ApiClientError(
                  `API request failed with status ${response.status}`,
                  response.status,
                  responseBody
                );
                const context = {
                  area: "api" as const,
                  source: path,
                  retryable: false,
                  status: response.status,
                };

                await config.onAuthFailure?.(context);
                if (shouldCapture(options)) {
                  await config.onException?.(error, context);
                  await captureException(error, context);
                } else {
                  suppressException(error);
                }
                throw error;
              }

              attempt -= 1;
              continue;
            }

            if (response.ok) {
              return parseResponse<T>(response, options.parseAs ?? "json");
            }

            const responseBody = await readResponseBody(response);
            const error = new ApiClientError(
              `API request failed with status ${response.status}`,
              response.status,
              responseBody
            );

            if (shouldRetryStatus(response.status, retry, attempt)) {
              await sleep(backoffDelay(retry.baseDelayMs, attempt));
              continue;
            }

            const context = {
              area: "api" as const,
              source: path,
              retryable: false,
              status: response.status,
            };

            if (response.status === 401 && requiresAuth) {
              await config.onAuthFailure?.(context);
            }

            if (shouldCapture(options)) {
              await config.onException?.(error, context);
              await captureException(error, context);
            } else {
              suppressException(error);
            }
            throw error;
          } catch (thrown) {
            // Estourou o tempo limite: o fetch/leitura aborta com AbortError; vira o erro de tempo limite (sem retry).
            const error = guard?.timedOut() ? new ApiTimeoutError(timeoutMs) : thrown;
            if (shouldRetryNetworkFailure(error, retry, attempt)) {
              await sleep(backoffDelay(retry.baseDelayMs, attempt));
              continue;
            }

            const normalized = error instanceof Error ? error : new Error(String(error));
            const context = {
              area: "api" as const,
              source: path,
              retryable: isNetworkError(error),
            };
            if (shouldCapture(options)) {
              await config.onException?.(normalized, context);
              await captureException(normalized, context);
            } else {
              suppressException(normalized);
            }
            throw normalized;
          } finally {
            guard?.clear();
          }
        }

        throw new Error("API request exhausted retry attempts");
      },
      {
        area: "api",
        source: path,
      }
    );
  }

  return {
    request,
    get: <T = unknown>(path: string, options: ApiRequestOptions = {}) =>
      request<T>(path, {
        ...options,
        method: "GET",
      }),
    post: <T = unknown>(path: string, options: ApiRequestOptions = {}) =>
      request<T>(path, {
        ...options,
        method: "POST",
      }),
    put: <T = unknown>(path: string, options: ApiRequestOptions = {}) =>
      request<T>(path, {
        ...options,
        method: "PUT",
      }),
    patch: <T = unknown>(path: string, options: ApiRequestOptions = {}) =>
      request<T>(path, {
        ...options,
        method: "PATCH",
      }),
    delete: <T = unknown>(path: string, options: ApiRequestOptions = {}) =>
      request<T>(path, {
        ...options,
        method: "DELETE",
      }),
  };
}

// Cabecalhos que carregam credencial: nunca saem em texto no curl.
const SENSITIVE_HEADERS = new Set(["authorization", "proxy-authorization", "cookie", "set-cookie", "x-api-key"]);

/**
 * Monta um comando curl equivalente a uma requisicao (apoio a depuracao manual). Os cabecalhos com credencial
 * (Authorization, Cookie, x-api-key) saem como `[REDACTED]`. O CORPO vai como veio (pode ter senha): o cliente
 * HTTP NUNCA imprime isto no console por conta propria, e quem chamar nao deve logar em producao.
 */
export function formatCurlCommand(url: string, init: RequestInit) {
  const method = (init.method ?? "GET").toUpperCase();
  const sanitizedUrl = escapeSingleQuotes(url);
  const headers = new Headers(init.headers ?? {});
  const headerArgs = Array.from(headers.entries())
    .map(([key, value]) => `-H "${key}: ${SENSITIVE_HEADERS.has(key.toLowerCase()) ? "[REDACTED]" : value}"`)
    .join(" ");
  const bodyArg = buildBodyArg(init.body);
  const parts = [`curl -X ${method} '${sanitizedUrl}'`];

  if (headerArgs) {
    parts.push(headerArgs);
  }

  if (bodyArg) {
    parts.push(bodyArg);
  }

  return parts.join(" ");
}

function buildBodyArg(body: BodyInit | null | undefined) {
  if (typeof body === "string") {
    return `--data-raw '${escapeSingleQuotes(body)}'`;
  }

  if (body instanceof URLSearchParams) {
    return `--data-raw '${escapeSingleQuotes(body.toString())}'`;
  }

  return "";
}

function escapeSingleQuotes(value: string) {
  return value.replace(/'/g, "'\\''");
}

async function parseResponse<T>(
  response: Response,
  parseAs: ApiParseMode
): Promise<T> {
  if (parseAs === "response") {
    return response as T;
  }

  if (parseAs === "text") {
    return (await response.text()) as T;
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

function buildRequestInit(
  config: ApiClientConfig,
  options: ApiRequestOptions,
  accessToken?: string | null
) {
  const headers = new Headers(config.defaultHeaders ?? {});
  mergeHeaders(headers, options.headers);

  const body = normalizeBody(options.body, headers);
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  return {
    ...options,
    body,
    cache: options.cache ?? config.defaultCache,
    headers,
    next: options.next ?? config.defaultNext,
  } as RequestInit & { next?: NextFetchOptions };
}

function normalizeBody(
  body: ApiRequestOptions["body"],
  headers: Headers
): BodyInit | null | undefined {
  if (body == null) {
    return body;
  }

  if (
    typeof body === "string" ||
    body instanceof Blob ||
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  ) {
    return body;
  }

  headers.set("Content-Type", "application/json");
  return JSON.stringify(body);
}

function mergeHeaders(target: Headers, source?: HeadersInit) {
  if (!source) {
    return;
  }

  new Headers(source).forEach((value, key) => {
    target.set(key, value);
  });
}

function resolveAbsoluteBase(baseUrl: string): string {
  if (baseUrl.startsWith("http://") || baseUrl.startsWith("https://")) {
    return baseUrl;
  }
  const origin =
    globalThis.window === undefined
      ? "http://localhost:3000"
      : globalThis.window.location.origin;
  return `${origin}${baseUrl}`;
}

function buildUrl(baseUrl: string, path: string, query?: QueryParams) {
  const resolved = resolveAbsoluteBase(baseUrl);
  const base = resolved.endsWith("/") ? resolved : `${resolved}/`;
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(normalizedPath, base);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value == null) {
      continue;
    }
    url.searchParams.set(key, String(value));
  }

  return url.toString();
}

function resolveRetryOptions(retry: boolean | ApiRetryOptions | undefined) {
  if (retry === false || retry == null) {
    return {
      attempts: 0,
      baseDelayMs: 250,
      retryOn: DEFAULT_RETRY_STATUSES,
    };
  }

  if (retry === true) {
    return {
      attempts: 2,
      baseDelayMs: 250,
      retryOn: DEFAULT_RETRY_STATUSES,
    };
  }

  return {
    attempts: retry.attempts ?? 2,
    baseDelayMs: retry.baseDelayMs ?? 250,
    retryOn: retry.retryOn ?? DEFAULT_RETRY_STATUSES,
  };
}

function shouldRetryStatus(
  status: number,
  retry: ReturnType<typeof resolveRetryOptions>,
  attempt: number
) {
  return attempt < retry.attempts && retry.retryOn.includes(status);
}

function shouldRetryNetworkFailure(
  error: unknown,
  retry: ReturnType<typeof resolveRetryOptions>,
  attempt: number
) {
  return attempt < retry.attempts && isNetworkError(error);
}

function isNetworkError(error: unknown) {
  return error instanceof TypeError;
}

function backoffDelay(baseDelayMs: number, attempt: number) {
  return baseDelayMs * (attempt + 1);
}

async function sleep(ms: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function readAccessToken(
  getAccessToken: ApiClientConfig["getAccessToken"],
  requireAuth: boolean
) {
  if (!requireAuth || typeof getAccessToken !== "function") {
    return null;
  }

  return getAccessToken();
}

async function readResponseBody(response: Response) {
  const contentType = response.headers.get("Content-Type") ?? "";

  if (isJsonContentType(contentType)) {
    return response.json();
  }

  return response.text();
}

function isJsonContentType(contentType: string) {
  const normalized = contentType.trim().toLowerCase();

  return normalized.includes("/json") || normalized.includes("+json");
}