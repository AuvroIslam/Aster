/** The generative model client. */
import { bareModelId, config } from '../config.js';
import { upstreamError, AppError } from '../errors.js';
import { logger } from '../logger.js';
import { parseModelJson } from '../lib/json.js';
import { sleep } from '../lib/pool.js';

/** Cached result of model resolution, so we list models at most once. */
let resolution = null;

/** Splits a candidate's parts into the model's private reasoning and its actual answer. */
export function extractAnswerText(candidate) {
  const parts = candidate?.content?.parts || [];
  const collect = (wantThought) =>
    parts
      .filter((part) => Boolean(part.thought) === wantThought)
      .map((part) => part.text || '')
      .join('')
      .trim();

  return { text: collect(false), thoughts: collect(true) };
}

/** Parses "gemma-3-27b-it" into sortable parts. */
function scoreModel(id) {
  const bare = bareModelId(id);
  const version = Number.parseFloat((bare.match(/gemma-(\d+(?:\.\d+)?)/i) || [])[1] || '0');
  const params = Number.parseFloat((bare.match(/-(\d+(?:\.\d+)?)b/i) || [])[1] || '0');
  const instructionTuned = /-it\b/i.test(bare) ? 1 : 0;
  return { version, params, instructionTuned };
}

/** Every Gemma 4 size is multimodal, as is every Gemma 3 size except the 1B checkpoint, which is text-only. */
function isVisionCapable(id) {
  const { params } = scoreModel(id);
  return params === 0 || params >= 2;
}

function betterThan(a, b) {
  const sa = scoreModel(a);
  const sb = scoreModel(b);
  if (sa.version !== sb.version) return sa.version > sb.version;
  if (sa.instructionTuned !== sb.instructionTuned) return sa.instructionTuned > sb.instructionTuned;
  return sa.params > sb.params;
}

/** Lists every model this API key can reach. */
export async function listModels() {
  if (!config.gemma.apiKey) {
    throw new AppError(
      'GEMMA_API_KEY is not set. Add it to .env — see .env.example.',
      500,
      'missing_api_key',
    );
  }
  const url = `${config.gemma.baseUrl}/models?pageSize=1000&key=${encodeURIComponent(config.gemma.apiKey)}`;
  // A metadata call: if Google is hung, fail fast rather than holding up boot.
  const response = await fetch(url, {
    signal: AbortSignal.timeout(Math.min(config.gemma.timeoutMs, 15_000)),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw upstreamError(`Could not list models (HTTP ${response.status})`, body.slice(0, 400));
  }
  const payload = await response.json();
  return (payload.models || []).map((m) => ({
    id: bareModelId(m.name),
    methods: m.supportedGenerationMethods || [],
    inputTokenLimit: m.inputTokenLimit,
  }));
}

/** Picks the model to use: the pinned id, else the preference list, else the newest. */
export async function resolveModel({ force = false } = {}) {
  if (resolution && !force) return resolution;

  const configured = config.gemma.model;

  let available;
  try {
    available = await listModels();
  } catch (err) {
    // Listing uses the primary Google key. If that key is dead or Google is
    // down, refusing to start would take the OpenAI and DeepSeek rungs down
    // with it. A pinned model can be used unverified instead: the Google rungs
    // fail fast and the ladder moves on.
    if (!configured || configured === 'auto') throw err;
    const model = bareModelId(configured);
    logger.warn(`Could not list models (${err.message}). Using the pinned ${model} unverified.`);
    resolution = {
      model,
      requested: configured,
      source: 'unverified',
      candidates: [],
      resolvedAt: new Date().toISOString(),
    };
    return resolution;
  }
  const generative = available.filter((m) => m.methods.includes('generateContent')).map((m) => m.id);

  // The pipeline sends frames on every call, so a text-only model is unusable
  // Frames go on every call, so a text-only model is unusable.
  const usable = generative.filter(isVisionCapable);

  let selected = null;
  let source = 'pinned';
  let requested = configured;

  if (configured && configured !== 'auto') {
    if (usable.includes(bareModelId(configured))) selected = bareModelId(configured);
  }

  if (!selected) {
    source = configured === 'auto' ? 'auto' : 'fallback';
    for (const preference of config.gemma.preferences) {
      if (usable.includes(bareModelId(preference))) {
        selected = bareModelId(preference);
        break;
      }
    }
  }

  if (!selected && usable.length) {
    source = 'auto';
    selected = usable.reduce((best, id) => (betterThan(id, best) ? id : best));
  }

  if (!selected) {
    throw new AppError(
      'No vision-capable model is available to this API key. ' +
        `Models visible to the key: ${generative.join(', ') || '(none)'}.`,
      503,
      'no_model',
    );
  }

  resolution = { model: selected, requested, source, candidates: usable, resolvedAt: new Date().toISOString() };
  logger.info(`Gemma model resolved: ${selected} (requested "${requested}", source: ${source})`);
  return resolution;
}

/** The resolved model, if resolution has already happened. */
export const currentResolution = () => resolution;

/** The model id this process will actually send requests to. */
export async function activeModel() {
  const { model } = await resolveModel();
  return model;
}

/** One Gemma generation via the primary provider — Google AI Studio's `generateContent`. */
async function generateViaGoogle(
  model,
  apiKey,
  {
    prompt,
    images = [],
    temperature = 0.1,
    maxOutputTokens = 512,
    maxRetries = config.gemma.maxRetries,
    timeoutMs = config.gemma.timeoutMs,
    thinkingLevel,
  },
) {
  const parts = [];
  for (const image of images) {
    parts.push({
      inline_data: { mime_type: image.mimeType || 'image/jpeg', data: image.data },
    });
  }
  parts.push({ text: prompt });

  const generationConfig = { temperature, maxOutputTokens, topP: 0.9 };
  // Gemma 4 always reasons first; "minimal" turns that off for interactive Q&A.
  if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig,
  };
  const url = `${config.gemma.baseUrl}/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 || response.status >= 500) {
        const detail = await response.text().catch(() => '');
        lastError = upstreamError(`Gemma returned HTTP ${response.status}`, detail.slice(0, 300));
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw upstreamError(`Gemma request failed (HTTP ${response.status})`, detail.slice(0, 400));
      }

      const payload = await response.json();
      const candidate = payload.candidates?.[0];
      const { text, thoughts } = extractAnswerText(candidate);

      // Thinking is billed against maxOutputTokens, so a tight budget truncates the answer.
      if (candidate?.finishReason === 'MAX_TOKENS') {
        logger.warn(
          `Gemma hit the output token limit before finishing` +
            ` (${payload.usageMetadata?.thoughtsTokenCount ?? '?'} tokens spent thinking).` +
            ' Raise maxOutputTokens — the answer was truncated.',
        );
      }

      return {
        text,
        thoughts,
        model,
        provider: 'google',
        usage: payload.usageMetadata || null,
        finishReason: candidate?.finishReason,
      };
    } catch (err) {
      lastError = err;
      if (err instanceof AppError && err.code !== 'upstream_error') throw err;
      if (attempt === maxRetries) break;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastError || upstreamError('Gemma request failed');
}

/**
 * The OpenAI-compatible hosts behind Google in the fallback ladder. Both speak
 * `/chat/completions`; they differ only in the details recorded here.
 */
const HOSTS = {
  // Current OpenAI models reject `max_tokens` in favour of this.
  openai: { name: 'OpenAI', settings: () => config.openai, tokenParam: 'max_completion_tokens' },
  deepseek: { name: 'DeepSeek', settings: () => config.deepseek, tokenParam: 'max_tokens' },
};

/** OpenAI's reasoning models (o-series, gpt-5) accept only the default sampling settings. */
const fixedSampling = (model) => /^(o\d|gpt-5)/i.test(model);

/** True when a host has the key and model it needs to serve as a rung. */
function hostConfigured(hostId) {
  const { apiKey, model } = HOSTS[hostId].settings();
  return Boolean(apiKey && model);
}

/** One generation via an OpenAI-compatible `/chat/completions` endpoint. */
async function generateViaChatCompletions(
  hostId,
  {
    prompt,
    images = [],
    temperature = 0.1,
    maxOutputTokens = 512,
    maxRetries = config.gemma.maxRetries,
    timeoutMs = config.gemma.timeoutMs,
  },
) {
  const host = HOSTS[hostId];
  const { apiKey, baseUrl, model } = host.settings();

  // A plain string when there is no image: DeepSeek takes no content arrays.
  let content = prompt;
  if (images.length) {
    content = [{ type: 'text', text: prompt }];
    for (const image of images) {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${image.mimeType || 'image/jpeg'};base64,${image.data}` },
      });
    }
  }

  const body = {
    model,
    messages: [{ role: 'user', content }],
    [host.tokenParam]: maxOutputTokens,
  };
  if (!fixedSampling(model)) {
    body.temperature = temperature;
    body.top_p = 0.9;
  }

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 || response.status >= 500) {
        const detail = await response.text().catch(() => '');
        lastError = upstreamError(`${host.name} returned HTTP ${response.status}`, detail.slice(0, 300));
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw upstreamError(
          `${host.name} request failed (HTTP ${response.status})`,
          detail.slice(0, 400),
        );
      }

      const payload = await response.json();
      const choice = payload.choices?.[0];
      const text = (choice?.message?.content || '').trim();

      if (choice?.finish_reason === 'length') {
        logger.warn(
          `${host.name} hit the output token limit before finishing — the answer was truncated. ` +
            'Raise maxOutputTokens.',
        );
      }

      return {
        text,
        // No separate reasoning channel here, unlike AI Studio's thought parts.
        thoughts: '',
        model: payload.model || model,
        provider: hostId,
        usage: payload.usage || null,
        finishReason: choice?.finish_reason,
      };
    } catch (err) {
      lastError = err;
      if (err instanceof AppError && err.code !== 'upstream_error') throw err;
      if (attempt === maxRetries) break;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastError || upstreamError(`${host.name} request failed`);
}

/**
 * The fallback ladder, in the order it is tried.
 *
 * Each rung exists for a different failure. The second Google key covers the
 * free tier's per-account rate limit, which is what actually runs out during a
 * long video. OpenAI covers Google being unreachable or both accounts spent —
 * a different company entirely, so it survives an outage that takes out both
 * keys at once. DeepSeek is the last resort and text-only: a request carrying a
 * frame skips it, since sending one would only fail.
 */
function ladder(model, genOptions = {}) {
  const rungs = [
    {
      label: 'primary Google key',
      provider: 'google',
      run: () => generateViaGoogle(model, config.gemma.apiKey, genOptions),
    },
  ];
  if (config.gemma.apiKeyFallback) {
    rungs.push({
      label: 'secondary Google key',
      provider: 'google-fallback',
      run: () => generateViaGoogle(model, config.gemma.apiKeyFallback, genOptions),
    });
  }
  if (hostConfigured('openai')) {
    rungs.push({
      label: `OpenAI (${config.openai.model})`,
      provider: 'openai-fallback',
      run: () => generateViaChatCompletions('openai', genOptions),
    });
  }
  const hasImages = (genOptions.images || []).length > 0;
  if (hostConfigured('deepseek') && (config.deepseek.vision || !hasImages)) {
    rungs.push({
      label: `DeepSeek (${config.deepseek.model}${config.deepseek.vision ? '' : ', text only'})`,
      provider: 'deepseek-fallback',
      run: () => generateViaChatCompletions('deepseek', genOptions),
    });
  }
  return rungs;
}

/** The configured rungs in order, for diagnostics. Never exposes a key. */
export function fallbackLadder() {
  return ladder(resolution?.model ?? config.gemma.model).map((rung) => rung.label);
}

/** Single generation call, tried down the fallback ladder. */
export async function generate(options = {}) {
  const { model: modelOverride, allowFallback = true, ...genOptions } = options;

  // An explicit `model` override skips resolution; otherwise use the
  // pinned/auto-resolved model.
  const model = modelOverride || (await resolveModel()).model;

  // Interactive callers can pass `allowFallback: false`: a learner waiting on
  // an answer may be better served by a quick failure than by several slow tries.
  const rungs = ladder(model, genOptions);
  const attempts = allowFallback ? rungs : rungs.slice(0, 1);

  let firstError = null;
  for (const [i, attempt] of attempts.entries()) {
    try {
      const result = await attempt.run();
      if (i > 0) logger.info(`Served by the ${attempt.label} after ${i} failure(s).`);
      return { ...result, provider: attempt.provider };
    } catch (err) {
      // The first failure is the most diagnostic; later ones are consequences.
      firstError ??= err;
      const next = attempts[i + 1];
      logger.warn(
        `${attempt.label} failed: ${err.message}${next ? `. Trying the ${next.label}.` : '.'}`,
      );
    }
  }

  throw firstError;
}

/** Generation that must produce a JSON object. */
export async function generateJson(options) {
  const result = await generate(options);
  const json = parseModelJson(result.text);
  if (!json) {
    logger.warn(`Gemma returned unparseable JSON: ${result.text.slice(0, 200)}`);
  }
  return { ...result, json };
}

/** Test hook: clears the memoised model resolution. */
export function __resetResolution() {
  resolution = null;
}
