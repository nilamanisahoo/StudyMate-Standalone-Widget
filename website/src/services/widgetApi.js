const DEFAULT_TIMEOUT_MS = 60000;
const MAX_QUESTION_LENGTH = 2000;

const HTTP_ERROR_MESSAGES = {
  400: 'Question could not be processed. Please rephrase your question and try again.',
  403: 'Widget access denied. This website is not authorized to use this assistant.',
  404: 'No documents are available for this assistant yet.',
  422: 'Invalid question. Please enter a question between 1 and 2000 characters.',
  429: 'Too many requests. Please wait a minute and try again.',
  500: 'Assistant temporarily unavailable. Please try again later.',
};

function createWidgetApiError(message, status = null, code = 'API_ERROR') {
  const error = new Error(message);
  error.name = 'WidgetApiError';
  error.code = code;
  if (status !== null) {
    error.status = status;
  }
  return error;
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanSourceFilename(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  const parts = trimmed.split(/[/\\]/);
  return parts[parts.length - 1].trim();
}

function normalizeSourcePage(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number' && Number.isInteger(value)) {
    return value;
  }
  const text = String(value)
    .trim()
    .replace(/^(?:pages?|p\.)\s*/i, '')
    .trim();
  if (!text || text.toLowerCase() === 'unknown') {
    return null;
  }
  if (/^\d+$/.test(text)) {
    return Number.parseInt(text, 10);
  }
  return text;
}

function normalizeSources(rawSources) {
  if (!Array.isArray(rawSources)) return [];

  const unique = [];
  const seen = new Set();

  for (const item of rawSources) {
    if (!item || typeof item !== 'object') continue;

    const source = cleanSourceFilename(item.source);
    if (!source) continue;

    const page = normalizeSourcePage(item.page);
    const key = `${source.toLowerCase()}::${page === null ? '' : String(page).toLowerCase()}`;

    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ source, page });
    }
  }

  return unique;
}

async function parseUtf8JsonSafely(response) {
  try {
    if (typeof response.arrayBuffer === 'function') {
      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength === 0) return null;
      const decoder = new TextDecoder('utf-8');
      return JSON.parse(decoder.decode(buffer));
    }
    return await response.json();
  } catch {
    return null;
  }
}

export async function askWidget({
  apiUrl,
  widgetKey,
  question,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const normalizedApiUrl =
    typeof apiUrl === 'string' ? apiUrl.trim().replace(/\/+$/, '') : '';
  const trimmedWidgetKey =
    typeof widgetKey === 'string' ? widgetKey.trim() : '';
  const trimmedQuestion =
    typeof question === 'string' ? question.trim() : '';

  if (!normalizedApiUrl || !isValidHttpUrl(normalizedApiUrl)) {
    throw createWidgetApiError(
      'Widget API URL is missing or invalid.',
      null,
      'CONFIG_ERROR'
    );
  }

  if (!trimmedWidgetKey) {
    throw createWidgetApiError(
      'Widget key is missing.',
      null,
      'CONFIG_ERROR'
    );
  }

  if (!trimmedQuestion || trimmedQuestion.length > MAX_QUESTION_LENGTH) {
    throw createWidgetApiError(
      HTTP_ERROR_MESSAGES[422],
      422,
      'VALIDATION_ERROR'
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${normalizedApiUrl}/widget/ask`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-Widget-Key': trimmedWidgetKey,
      },
      body: JSON.stringify({ question: trimmedQuestion }),
      signal: controller.signal,
    });

    const data = await parseUtf8JsonSafely(response);

    if (!response.ok) {
      const friendlyMessage =
        HTTP_ERROR_MESSAGES[response.status] ||
        'Assistant temporarily unavailable. Please try again later.';

      throw createWidgetApiError(friendlyMessage, response.status, 'HTTP_ERROR');
    }

    if (!data || typeof data.answer !== 'string') {
      throw createWidgetApiError(
        'Received an unexpected response from StudyMate. Please try again.',
        response.status,
        'INVALID_RESPONSE'
      );
    }

    return {
      ok: true,
      answer: data.answer,
      sources: normalizeSources(data.sources),
    };
  } catch (error) {
    if (error?.name === 'WidgetApiError') {
      throw error;
    }

    if (error?.name === 'AbortError') {
      throw createWidgetApiError(
        'Request took too long. Please try again in a moment.',
        null,
        'TIMEOUT'
      );
    }

    throw createWidgetApiError(
      'Unable to connect to StudyMate. Please check your connection and try again.',
      null,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
