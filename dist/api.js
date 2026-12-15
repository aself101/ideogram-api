/**
 * Ideogram API Wrapper
 *
 * Provides a unified interface for Ideogram image generation API:
 * - Generate (v3): Text-to-image generation
 * - Edit (Ideogram 3.0 inpaint): Image editing with masks. On the v2 API since
 *   package 3.0; takes dryRun and async like the other v2 methods.
 * - Remix (v3): Image remixing with prompts
 * - Reframe (v3): Reframe square images to different resolutions
 * - Replace Background (v3): Replace image backgrounds
 * - Upscale: 2x / 4x / 8x (v2 upscaler since package 2.0; the v1 endpoint was retired)
 * - Describe: Get descriptions of images
 *
 * v2 image endpoints (Ideogram 4.0 / 4.5 / 4.6 / automatic model selection):
 * - generateV4, generateV4Transparent, generateV4Custom (JSON bodies)
 * - generateV45, generateV46, generateAuto, preciseEditV45, preciseEditV46 (multipart)
 * Added in package 3.0: remixV46 / V45 / V4 / Auto, describeV4, removeBackground,
 * removeObject, replaceBackgroundV45 / GptImage2, reframeNanoBanana2, the model
 * upscalers (upscaleNanoBananaPro, upscaleTopaz*), vectorize, the GPT Image 2.6
 * SVG methods, Kling and Seedance 2.0 video.
 *
 * v2 always-asynchronous methods (resolve to a generation_id, a V2Acknowledgement,
 * to poll):
 * - generateSvg, vectorize, generateSvgGptImage26Flare / Sunburst (SVG)
 * - removeObject, replaceBackgroundV45, replaceBackgroundGptImage2,
 *   reframeNanoBanana2 (the last also reports seed, width and height)
 * - minimaxH3, seedance25, seedance2, kling4 and kling3 video methods
 * getGeneration / waitForGeneration retrieve every async result.
 *
 * The other v2 methods are synchronous by default: they resolve to a response
 * with `data`. With `async: true` they resolve to the same response type without
 * `data` (generation_id, and where the type has them seed, width and height), to
 * poll with waitForGeneration. This covers edit, upscale and the model upscalers,
 * removeBackground, the remixes and every v2 image-generation method above.
 *
 * Every v2 method except describeV4 accepts `dryRun: true`, which asks Ideogram
 * to price the request instead of running it and resolves to a PriceQuote. The
 * library checks that a price quote came back; if the API ran the request
 * instead, it throws EDRYRUNIGNORED (possiblyBilled true) with the result on
 * `error.result`. describeV4 has no dry run: the endpoint ignores `dry_run` and
 * bills, so passing `dryRun: true` throws before anything is sent.
 *
 * The v3 methods generate, remix, reframe, replaceBackground and describe are
 * synchronous and take no dryRun or async.
 */
import winston from 'winston';
import { formDataSize, readBodyWithLimit, describeNetworkError, describeValue, assertTimerMs, sanitizeServerText, serverText, ResponseTooLargeError, } from './http.js';
import { BASE_URL, ENDPOINTS, redactApiKey, V2_LIMITS } from './config.js';
import { logger as moduleLogger, ALL_LOG_LEVELS, normalizeLogLevel } from './logger.js';
import { buildFormData, loadImageAsBuffer, loadAudioAsBuffer, assertSquareImage, toError } from './utils.js';
/** Default request timeout for v1 (Ideogram 3.0) endpoints, unchanged since 1.0. */
const V1_TIMEOUT_MS = 120000;
/**
 * Default request timeout for v2 endpoints. Synchronous 4.5 / 8k / copyright-
 * detected requests can outlast two minutes, and a client-side timeout does not
 * cancel a billed generation. For long jobs prefer `async: true` + waitForGeneration.
 */
const V2_TIMEOUT_MS = 300000;
/** Request-body ceilings: the documented per-file maxima times the file count, plus 1MB for fields. */
const MB = 1024 * 1024;
const BODY_LIMITS = {
    v1: 50 * MB,
    json: 1 * MB,
    v4x: 6 * 25 * MB + MB, // 4.5 / 4.6: 5 images + mask
    auto: 10 * 25 * MB + MB,
    preciseEdit: 5 * 50 * MB + MB, // image + 4 references, or image + mask + 3
    upscale: 50 * MB + MB,
    // SVG documents no file count or size; this mirrors auto's ten sources at
    // the client's own 50MB-per-file loader cap. An assumption, not a spec value.
    svg: 10 * 50 * MB + MB,
    videoFrames: 2 * 50 * MB + MB, // first frame + end frame
    // MiniMax H3 allows 12 references across images and audio. Seedance 2.5
    // documents no count; the same ceiling is assumed.
    videoReferences: 12 * 50 * MB + MB,
    // Added 2026-12-15 (3.0).
    inpaint: 12 * 25 * MB + MB, // image + mask + 10 style references
    remix: 5 * 50 * MB + MB, // source + 4 references
    describeV4: 10 * MB + MB,
    twoImages: 2 * 50 * MB + MB, // remove-object (image + mask), replace-background v4.5 (image + reference)
    kling4: 20 * 50 * MB + MB, // 10 frames + 10 references
};
/**
 * Said once for a failed request that may have run and been charged. Messages
 * that carry it end with it exactly, so the CLI can tell it was already said.
 *
 * A stable exported constant: the exact trailing sentence of every
 * possibly-billed message, so a caller can test `error.message.endsWith(BILLING_NOTE)`.
 * Changing the wording is a breaking change.
 */
export const BILLING_NOTE = 'The request may have run and been billed. Check your usage before retrying.';
/** HTTP statuses a poll will keep getting: the id or request is wrong, or the key was rejected. */
const PERMANENT_POLL_STATUSES = [400, 401, 403, 404, 410, 422];
/**
 * Whether polling the same generation again can still succeed after a failure.
 * An allowlist of permanent failures: HTTP 400, 404, 410, 422; 401 and 403 (the
 * same client cannot recover with a rejected key; fix the key and start a new
 * call); a response too large (code ERESPONSETOOLARGE); a generation that
 * finished as failed. Everything else is resumable: no response, timeout, 5xx,
 * 408, 425, 429, 402, any other 4xx, the wait deadline, an onPoll throw.
 */
export function classifyPollFailure(failure) {
    if (failure.generationStatus === 'failed')
        return { resumable: false };
    if (failure.code === 'ERESPONSETOOLARGE')
        return { resumable: false };
    if (failure.status !== undefined && PERMANENT_POLL_STATUSES.includes(failure.status)) {
        return { resumable: false };
    }
    return { resumable: true };
}
/**
 * The v1 `numImages` to send: 1 when unset (undefined or null), otherwise the
 * value, which must be an integer from 1 to 8 (a string "1".."8" is accepted). An explicit 0 used to become a
 * billed 1-image request through `|| 1`; now it is refused before anything is sent.
 */
function v1NumImages(value) {
    // 1.x forwarded numeric strings (the multipart methods sent them as-is): keep accepting "1".."8".
    const n = typeof value === 'string' && /^[1-8]$/.test(value) ? Number(value) : (value ?? 1);
    const { min, max } = V2_LIMITS.numImages;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
        throw new Error(`numImages must be an integer between ${min} and ${max} (got ${describeValue(n)})`);
    }
    return n;
}
/** Consecutive failed polls waitForGeneration tolerates: the 5th in a row is thrown (a good poll resets the count). */
const MAX_POLL_FAILURES = 5;
/**
 * Whether waitForGeneration retries a failed poll: it can be resumable AND a
 * retry can plausibly clear it (no response, a timeout, 5xx, 408, 425). Other
 * resumable failures (402, other 4xx) are the caller's to act on, so they throw.
 */
function isRetryablePollFailure(error) {
    if (!classifyPollFailure(error).resumable)
        return false;
    const { status } = error;
    return status === undefined || status >= 500 || status === 408 || status === 425;
}
/** Bytes of an unparseable response body kept on the error. */
const BODY_EXCERPT_BYTES = 500;
/** Lowercase a string option (2.x uppercase enum values on v2 endpoints); other values pass through. */
function lowerOf(value) {
    return typeof value === 'string' ? value.toLowerCase() : value;
}
/** Normalize a v2 color palette: a bare preset name becomes `{ name }`. */
function toPaletteObject(palette) {
    if (palette === undefined)
        return undefined;
    return typeof palette === 'string' ? { name: palette } : palette;
}
/**
 * Error thrown for a failed Ideogram API request.
 * Extends Error, so existing `catch (e) { e.message }` code keeps working.
 */
export class IdeogramAPIError extends Error {
    /** HTTP status, when the API answered. */
    status;
    /** v2 402/429: the account or usage limit that rejected the request. */
    rejectReason;
    /** v2 402/429 with reject_reason 'inflight_limit'. */
    maxInflightRequests;
    /** Polling: why an async generation failed (e.g. 'content_policy_violation'). */
    failureReason;
    /** Parsed response body, when there was one. */
    body;
    /**
     * A client-side classification of the failure: a network error code when no
     * response arrived ('ECONNRESET', 'ETIMEDOUT', ...), or 'ERESPONSETOOLARGE' /
     * 'EDRYRUNIGNORED' / 'EINVALIDARGUMENT' (waitForGeneration argument checks; and a network code from a failed body read) when a
     * response did arrive. Not an HTTP status; see `status` for that.
     */
    code;
    /**
     * True when the request, or the generation this error concerns, may have been
     * charged: the request was sent and its outcome is unknown (no response, an
     * unreadable or over-size body, a 5xx), or the error comes from
     * waitForGeneration (the generation was already submitted). False for 4xx
     * validation, auth and rate-limit answers, for anything thrown before the
     * request was sent, and for a failed status poll outside waitForGeneration
     * (a GET is never billed). Check usage before submitting again; never resubmit
     * to recover a generation.
     */
    possiblyBilled;
    /**
     * Set by waitForGeneration and getGeneration (the two polling methods); false
     * on every error from any other method.
     *
     * True when calling getGeneration or waitForGeneration again with
     * `generationId` can still succeed. Everything that fails while polling is
     * resumable (no response or timeout, 5xx, 408, 425, 429, 402, any other 4xx,
     * the wait deadline, an onPoll callback that threw) except a permanent
     * failure: HTTP 400, 404, 410, 422, a response too large (code
     * ERESPONSETOOLARGE), a generation that finished as failed, and 401/403 (the
     * same client cannot recover with a rejected key: fix the key and start a
     * new call; the CLI prints that hint from the status). False (the default)
     * outside polling. See `classifyPollFailure`.
     */
    resumable;
    /** The generation this error concerns (polling, or a dry run that was really run). */
    generationId;
    /**
     * Polling: the status string of a generation that finished unsuccessfully
     * ('failed'). Set only when the API reported it, so a failed generation is
     * told apart from a poll that failed (which can be resumed) even when the
     * API sent no failure_reason.
     */
    generationStatus;
    /**
     * Code 'EDRYRUNIGNORED': the parsed response the API returned instead of a
     * price quote, so a caller can still save or list what was billed.
     */
    result;
    constructor(message, details = {}) {
        super(message, details.cause !== undefined ? { cause: details.cause } : undefined);
        this.code = details.code;
        this.possiblyBilled = details.possiblyBilled ?? false;
        this.resumable = details.resumable ?? false;
        this.generationId = details.generationId;
        this.generationStatus = details.generationStatus;
        this.result = details.result;
        this.name = 'IdeogramAPIError';
        this.status = details.status;
        this.rejectReason = details.rejectReason;
        this.maxInflightRequests = details.maxInflightRequests;
        this.failureReason = details.failureReason;
        this.body = details.body;
    }
}
/**
 * Pull a human-readable message out of an error body.
 * Ideogram answers in three shapes: `{error}` (v2 rule violations, 402/429, 404),
 * RFC 7807 `{title, detail, status}` (v2 schema validation), and `{message}`
 * (401, and v1). 1.x read only `message`, so v2 400s lost their reason.
 */
function errorMessageFrom(data, fallback) {
    return sanitizeServerText(rawErrorMessageFrom(data, fallback));
}
function rawErrorMessageFrom(data, fallback) {
    if (!data || typeof data !== 'object')
        return fallback;
    if (typeof data.error === 'string' && data.error)
        return data.error;
    if (data.detail !== undefined && data.detail !== null) {
        return typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    }
    if (typeof data.message === 'string' && data.message)
        return data.message;
    if (typeof data.title === 'string' && data.title)
        return data.title;
    return fallback;
}
/** Copy only the defined entries of an object (v2 bodies omit unset fields so API defaults apply). */
function definedOnly(obj) {
    return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null));
}
/**
 * Ideogram API wrapper class.
 * Supports all Ideogram generation and manipulation operations.
 */
export class IdeogramAPI {
    apiKey;
    baseUrl;
    logger;
    /**
     * Create a new Ideogram API client.
     *
     * @param apiKey - Ideogram API key
     * @param baseUrl - Base API URL (default: https://api.ideogram.ai)
     * @param logLevel - Logging level (debug, info, warn, error; case-insensitive,
     *   anything else throws). Defaults to the
     *   module logger's level: 'warn', or whatever `setLogLevel` from
     *   `ideogram-api/utils` last set. Logs go to stderr.
     * @throws Error if API key is not provided, base URL is not HTTPS or the log level is unknown
     *
     * @example
     * const api = new IdeogramAPI('your_api_key');
     * const api = new IdeogramAPI('your_api_key', 'https://api.ideogram.ai', 'debug');
     */
    constructor(apiKey, baseUrl = BASE_URL, logLevel = moduleLogger.level) {
        if (!apiKey) {
            throw new Error('API key is required: pass it as the first argument, new IdeogramAPI(apiKey), e.g. new IdeogramAPI(process.env.IDEOGRAM_API_KEY)');
        }
        // HTTPS enforcement for security
        if (!baseUrl.startsWith('https://')) {
            throw new Error('Base URL must use HTTPS protocol for security');
        }
        logLevel = normalizeLogLevel(logLevel);
        this.apiKey = apiKey;
        this.baseUrl = baseUrl;
        // Configure logger
        this.logger = winston.createLogger({
            level: logLevel,
            format: winston.format.combine(winston.format.timestamp(), winston.format.printf(({ timestamp, level, message }) => {
                return `${timestamp} - ${level.toUpperCase()} - ${message}`;
            })),
            transports: [new winston.transports.Console({ stderrLevels: ALL_LOG_LEVELS })],
        });
        // Only log API key in debug mode to minimize exposure
        if (logLevel === 'debug') {
            this.logger.debug(`Ideogram API initialized (API key: ${redactApiKey(apiKey)})`);
        }
        else {
            this.logger.info('Ideogram API initialized');
        }
    }
    /**
     * Verify API key is set.
     * @throws Error if API key is missing
     */
    _verifyApiKey() {
        if (!this.apiKey) {
            throw new Error('API key not set. Initialize IdeogramAPI with your API key: new IdeogramAPI(process.env.IDEOGRAM_API_KEY).');
        }
    }
    /**
     * Make a multipart POST to a v1 endpoint. Kept for the v3 methods.
     *
     * @param endpoint - API endpoint path
     * @param formData - FormData object with request parameters
     * @returns API response
     * @throws IdeogramAPIError if request fails
     */
    async _makeRequest(endpoint, formData) {
        return this._request({
            method: 'POST',
            endpoint,
            form: formData,
            timeoutMs: V1_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.v1,
        });
    }
    /**
     * Make an HTTP request to the Ideogram API (JSON, multipart, or GET).
     * Handles size limits, response Content-Type validation and error mapping.
     */
    async _request(opts) {
        this._verifyApiKey();
        // Before anything is sent: a bad timeout must not look like a request that may have been billed.
        assertTimerMs('timeoutMs', opts.timeoutMs);
        let url = `${this.baseUrl}${opts.endpoint}`;
        if (opts.query && Object.keys(opts.query).length > 0) {
            url += `?${new URLSearchParams(opts.query).toString()}`;
        }
        this.logger.debug(`Making ${opts.method} request to: ${url}`);
        // The body size is known before sending (Buffers have lengths), so the
        // ceiling is checked here, before anything is sent.
        const headers = { 'Api-Key': this.apiKey };
        let body;
        let bodyBytes = 0;
        if (opts.form) {
            body = opts.form; // fetch sets the multipart Content-Type and boundary
            bodyBytes = formDataSize(opts.form);
        }
        else if (opts.json) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(opts.json);
            bodyBytes = Buffer.byteLength(body);
        }
        if (bodyBytes > opts.maxBodyBytes) {
            throw new Error(`Request payload too large: ${(bodyBytes / MB).toFixed(2)}MB exceeds maximum of ${(opts.maxBodyBytes / MB).toFixed(0)}MB`);
        }
        // A failed status poll (GET) costs nothing; anything else that was sent may have been billed.
        const billable = opts.method !== 'GET';
        const billedNote = billable ? ' A generation may still have run and been billed. Check before retrying.' : '';
        let response;
        try {
            response = await fetch(url, {
                method: opts.method,
                headers,
                body,
                signal: AbortSignal.timeout(opts.timeoutMs),
                // The API does not redirect; refusing keeps the Api-Key header from
                // following a redirect to another host.
                redirect: 'error',
            });
        }
        catch (error) {
            // No HTTP response. Node reports most of these as "fetch failed" with
            // the reason on `cause` (two live runs on 2026-11-22 surfaced only a bare
            // "Error"), so name the code and the billing uncertainty.
            const { message, code } = describeNetworkError(error, opts.timeoutMs);
            this.logger.error(`Request failed${code ? ` (${code})` : ''}: ${message}. No HTTP response was received.${billedNote}`);
            if (process.env.NODE_ENV === 'production') {
                throw new IdeogramAPIError(billable
                    ? `Request failed. ${BILLING_NOTE}`
                    : 'Request failed. Please check your connection and try again.', { code, possiblyBilled: billable, cause: error });
            }
            throw new IdeogramAPIError(`Request failed${code ? ` (${code})` : ''}: ${message}`, {
                code,
                possiblyBilled: billable,
                cause: error,
            });
        }
        let raw;
        try {
            raw = await readBodyWithLimit(response, 100 * MB);
        }
        catch (error) {
            if (error instanceof ResponseTooLargeError) {
                // The size cap fired after the response headers arrived: keep the HTTP
                // status, and say the request may have been billed like the other post-send paths.
                this.logger.error(`${error.message} (HTTP ${response.status}).${billedNote}`);
                throw new IdeogramAPIError(`${error.message} (HTTP ${response.status})`, {
                    status: response.status,
                    code: 'ERESPONSETOOLARGE',
                    possiblyBilled: billable,
                    cause: error,
                });
            }
            // Headers arrived but the body did not (timeout or reset mid-read). The
            // HTTP status is known, so keep it on the error.
            const { message, code } = describeNetworkError(error, opts.timeoutMs);
            this.logger.error(`Reading the response body failed (HTTP ${response.status})${code ? ` (${code})` : ''}: ${message}.${billedNote}`);
            throw new IdeogramAPIError(`Request failed while reading the response (HTTP ${response.status})${code ? ` (${code})` : ''}: ${message}`, { status: response.status, code, possiblyBilled: billable, cause: error });
        }
        const contentType = response.headers.get('content-type') ?? '';
        if (!response.ok) {
            const status = response.status;
            let data;
            try {
                data = JSON.parse(raw.toString('utf8'));
            }
            catch {
                // best effort: an error body that is not JSON; `raw` is kept as the body below
                data = undefined;
            }
            // Fallback text is "HTTP <status>". 1.x printed axios's "Request failed with status code <status>" here.
            const message = errorMessageFrom(data, `HTTP ${status}`);
            const rejectReason = typeof data?.reject_reason === 'string' ? data.reject_reason : undefined;
            // error.rejectReason and error.body stay raw; messages and log lines use the safe text.
            const shownReason = rejectReason === undefined ? undefined : sanitizeServerText(rejectReason);
            const details = {
                status,
                rejectReason,
                maxInflightRequests: data?.max_inflight_requests,
                body: data ?? raw.toString('utf8'),
                // A 5xx may be a failure after the work started; a 4xx answer was decided before any work.
                possiblyBilled: billable && status >= 500,
            };
            const serverBilledNote = details.possiblyBilled ? ` ${BILLING_NOTE}` : '';
            this.logger.error(`API request failed (${status}): ${message}${serverBilledNote}`);
            // Map HTTP status codes to user-friendly errors
            if (status === 400) {
                throw new IdeogramAPIError(`Invalid input: ${message}`, details);
            }
            else if (status === 401) {
                throw new IdeogramAPIError('Authentication failed. Check API key.', details);
            }
            else if (status === 402) {
                throw new IdeogramAPIError(`Payment required${shownReason ? ` (${shownReason})` : ''}: ${message}`, details);
            }
            else if (status === 403) {
                // Append the API's reason only when the body gave one (as 1.x did).
                const reason = errorMessageFrom(data, '');
                const suffix = reason ? ` ${reason}` : '';
                throw new IdeogramAPIError(`Not authorized to perform this operation.${suffix}`, details);
            }
            else if (status === 404) {
                throw new IdeogramAPIError(`Not found: ${message}`, details);
            }
            else if (status === 422) {
                throw new IdeogramAPIError(`Validation failed: ${message}`, details);
            }
            else if (status === 429) {
                const reason = shownReason ? ` (${shownReason})` : '';
                throw new IdeogramAPIError(`Rate limit exceeded. Too many requests.${reason}`, details);
            }
            // Sanitize error in production
            if (process.env.NODE_ENV === 'production') {
                throw new IdeogramAPIError(details.possiblyBilled
                    ? `Operation failed (HTTP ${status}). ${BILLING_NOTE}`
                    : `Operation failed (HTTP ${status}). Please try again.`, details);
            }
            // No body message: `message` is the bare "HTTP <status>", so do not say the status twice.
            const text = message !== `HTTP ${status}`
                ? `API error (${status}): ${message}${serverBilledNote}`
                : `API error (HTTP ${status})${serverBilledNote ? `.${serverBilledNote}` : ''}`;
            throw new IdeogramAPIError(text, details);
        }
        // Validate Content-Type of response
        if (!contentType.includes('application/json')) {
            const shownType = sanitizeServerText(contentType) || '(none)';
            this.logger.warn(`Unexpected Content-Type in response: ${shownType}`);
            this.logger.error(`Invalid response format (HTTP ${response.status}).${billedNote}`);
            throw new IdeogramAPIError(`Invalid response format from API (HTTP ${response.status}, Content-Type: ${shownType})`, { status: response.status, body: raw.toString('utf8', 0, BODY_EXCERPT_BYTES), possiblyBilled: billable });
        }
        let parsed;
        try {
            parsed = JSON.parse(raw.toString('utf8'));
        }
        catch (error) {
            this.logger.error(`Invalid response format (HTTP ${response.status}): body is not valid JSON.${billedNote}`);
            throw new IdeogramAPIError(`Invalid response format from API: body is not valid JSON (HTTP ${response.status})`, {
                status: response.status,
                body: raw.toString('utf8', 0, BODY_EXCERPT_BYTES),
                possiblyBilled: billable,
                cause: error,
            });
        }
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            const got = parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed;
            this.logger.error(`Invalid response format (HTTP ${response.status}): expected a JSON object, got ${got}.${billedNote}`);
            throw new IdeogramAPIError(`Invalid response format from API: expected a JSON object, got ${got} (HTTP ${response.status})`, { status: response.status, body: parsed, possiblyBilled: billable });
        }
        // A dry run must answer with a price quote. If the API ran the request for
        // real, it was (probably) billed: fail loudly, keep the result on the error.
        if (opts.query?.dry_run === 'true' && !isPriceQuote(parsed)) {
            const generationId = parsed.generation_id;
            this.logger.error(`dry_run was requested but the API returned a real result (HTTP ${response.status}); it may have been billed.`);
            throw new IdeogramAPIError('dry_run was requested but the API returned a real result; it may have been billed. The result is attached as error.result.', {
                status: response.status,
                code: 'EDRYRUNIGNORED',
                possiblyBilled: true,
                generationId: typeof generationId === 'string' ? generationId : undefined,
                result: parsed,
            });
        }
        // Field-level shapes are trusted, not validated: the API's documented
        // response types are assumed, and only the top-level object check is made.
        return parsed;
    }
    /** Load a path-or-Buffer image input. */
    async _loadImage(input) {
        return Buffer.isBuffer(input) ? input : loadImageAsBuffer(input);
    }
    /** Load a list of path-or-Buffer image inputs; an empty list loads as undefined. */
    async _loadImages(inputs) {
        if (!inputs || inputs.length === 0)
            return undefined;
        return Promise.all(inputs.map((img) => this._loadImage(img)));
    }
    /** Load a list of path-or-Buffer MP3/WAV inputs; an empty list loads as undefined. */
    async _loadAudios(inputs) {
        if (!inputs || inputs.length === 0)
            return undefined;
        return Promise.all(inputs.map((a) => (Buffer.isBuffer(a) ? a : loadAudioAsBuffer(a))));
    }
    /** Query string for a v2 call. */
    _v2Query(dryRun) {
        return dryRun ? { dry_run: 'true' } : undefined;
    }
    /** Log the outcome of a v2 call without assuming its shape. */
    _logV2Result(label, result) {
        if (isPriceQuote(result)) {
            this.logger.info(`${label} dry run: ${serverText(result.quantity)} x ${serverText(result.billing_identifier)} = $${(result.usd_micros / 1e6).toFixed(4)} (${result.credit_millis / 1000} credits, ${serverText(result.qualifier)})`);
        }
        else if ('data' in result && result.data) {
            this.logger.info(`${label}: ${result.data.length} image(s) (generation ${serverText(result.generation_id)})`);
        }
        else {
            this.logger.info(`${label}: accepted as generation ${serverText(result.generation_id)}; poll to retrieve`);
        }
    }
    /**
     * Generate images with Ideogram 3.0.
     * Text-to-image generation with extensive customization options.
     *
     * @param params - Generation parameters
     * @returns Response with generated images
     * @throws Error if generation fails
     *
     * @example
     * const response = await api.generate({
     *   prompt: 'A serene mountain landscape at sunset',
     *   aspectRatio: '16x9',
     *   renderingSpeed: 'QUALITY'
     * });
     */
    async generate(params) {
        this.logger.info('Generating images with Ideogram 3.0');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const formData = buildFormData({
            prompt: params.prompt,
            seed: params.seed,
            resolution: params.resolution,
            aspect_ratio: params.aspectRatio,
            rendering_speed: params.renderingSpeed || 'DEFAULT',
            magic_prompt: params.magicPrompt || 'AUTO',
            negative_prompt: params.negativePrompt,
            num_images: v1NumImages(params.numImages),
            color_palette: params.colorPalette,
            style_codes: params.styleCodes,
            style_type: params.styleType,
            style_preset: params.stylePreset,
        });
        const response = await this._makeRequest(ENDPOINTS.GENERATE_V3, formData);
        this.logger.info(`Generated ${response.data?.length || 0} image(s) successfully`);
        return response;
    }
    async edit(params) {
        if (params.colorPalette !== undefined) {
            throw new Error("edit() uses Ideogram's v2 inpaint endpoint since 3.0 (the v1 edit endpoint was deprecated), which takes no color palette. " +
                'Remove colorPalette, or use styleCodes, stylePreset or styleReferenceImages.');
        }
        const speed = lowerOf(params.renderingSpeed);
        if (speed === 'flash') {
            throw new Error("renderingSpeed 'FLASH' is not available on the v2 inpaint endpoint: use 'turbo', 'default' or 'quality'");
        }
        if (params.image === undefined || params.image === null) {
            throw new Error(`image is required: pass a file path or a Buffer as \`image\` (got ${describeValue(params.image)})`);
        }
        if (params.mask === undefined || params.mask === null) {
            throw new Error(`mask is required: pass a file path or a Buffer as \`mask\` (got ${describeValue(params.mask)})`);
        }
        this.logger.info('Editing image with Ideogram 3.0 (inpaint)');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const formData = buildFormData({
            prompt: params.prompt,
            image: await this._loadImage(params.image),
            mask: await this._loadImage(params.mask),
            magic_prompt: lowerOf(params.magicPrompt),
            num_images: params.numImages === undefined ? undefined : v1NumImages(params.numImages),
            seed: params.seed,
            rendering_speed: speed,
            style_type: lowerOf(params.styleType),
            style_preset: lowerOf(params.stylePreset),
            style_codes: params.styleCodes,
            style_reference_images: await this._loadImages(params.styleReferenceImages),
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        });
        return this._postImageForm('Ideogram 3.0 inpaint', ENDPOINTS.INPAINT_V3, formData, {
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.inpaint,
        });
    }
    /**
     * Remix image with Ideogram 3.0.
     * Transform images based on prompts while preserving certain characteristics.
     *
     * @param params - Remix parameters
     * @returns Response with remixed images
     * @throws Error if remix fails
     *
     * @example
     * const response = await api.remix({
     *   prompt: 'Transform into watercolor painting',
     *   image: './photo.jpg',
     *   imageWeight: 75
     * });
     */
    async remix(params) {
        this.logger.info('Remixing image with Ideogram 3.0');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        // Load image
        const imageBuffer = Buffer.isBuffer(params.image)
            ? params.image
            : await loadImageAsBuffer(params.image);
        const formData = buildFormData({
            prompt: params.prompt,
            image: imageBuffer,
            image_weight: params.imageWeight,
            seed: params.seed,
            resolution: params.resolution,
            aspect_ratio: params.aspectRatio,
            rendering_speed: params.renderingSpeed || 'DEFAULT',
            magic_prompt: params.magicPrompt || 'AUTO',
            negative_prompt: params.negativePrompt,
            num_images: v1NumImages(params.numImages),
            color_palette: params.colorPalette,
            style_codes: params.styleCodes,
            style_type: params.styleType,
            style_preset: params.stylePreset,
        });
        const response = await this._makeRequest(ENDPOINTS.REMIX_V3, formData);
        this.logger.info(`Remixed image successfully (${response.data?.length || 0} results)`);
        return response;
    }
    /**
     * Reframe image with Ideogram 3.0.
     * Reframe square images to different resolutions.
     *
     * @param params - Reframe parameters
     * @returns Response with reframed images
     * @throws Error if reframe fails
     *
     * @example
     * const response = await api.reframe({
     *   image: './square_photo.jpg',
     *   resolution: '1536x640'
     * });
     */
    async reframe(params) {
        this.logger.info('Reframing image with Ideogram 3.0');
        await assertSquareImage(params.image);
        // Load image
        const imageBuffer = Buffer.isBuffer(params.image)
            ? params.image
            : await loadImageAsBuffer(params.image);
        const formData = buildFormData({
            image: imageBuffer,
            resolution: params.resolution,
            num_images: v1NumImages(params.numImages),
            seed: params.seed,
            rendering_speed: params.renderingSpeed || 'DEFAULT',
            style_preset: params.stylePreset,
            color_palette: params.colorPalette,
            style_codes: params.styleCodes,
        });
        const response = await this._makeRequest(ENDPOINTS.REFRAME_V3, formData);
        this.logger.info(`Reframed image successfully (${response.data?.length || 0} results)`);
        return response;
    }
    /**
     * Replace background with Ideogram 3.0.
     * Replace image backgrounds while keeping foreground subjects.
     *
     * @param params - Replace background parameters
     * @returns Response with background-replaced images
     * @throws Error if operation fails
     *
     * @example
     * const response = await api.replaceBackground({
     *   prompt: 'A tropical beach at sunset',
     *   image: './portrait.jpg'
     * });
     */
    async replaceBackground(params) {
        this.logger.info('Replacing background with Ideogram 3.0');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        // Load image
        const imageBuffer = Buffer.isBuffer(params.image)
            ? params.image
            : await loadImageAsBuffer(params.image);
        const formData = buildFormData({
            prompt: params.prompt,
            image: imageBuffer,
            magic_prompt: params.magicPrompt || 'AUTO',
            num_images: v1NumImages(params.numImages),
            seed: params.seed,
            rendering_speed: params.renderingSpeed || 'DEFAULT',
            style_preset: params.stylePreset,
            color_palette: params.colorPalette,
            style_codes: params.styleCodes,
        });
        const response = await this._makeRequest(ENDPOINTS.REPLACE_BACKGROUND_V3, formData);
        this.logger.info(`Replaced background successfully (${response.data?.length || 0} results)`);
        return response;
    }
    async upscale(params) {
        const retired = ['prompt', 'resemblance', 'detail', 'magicPromptOption', 'numImages'].filter((key) => key in params && Reflect.get(params, key) !== undefined);
        if (retired.length > 0) {
            throw new Error(`upscale() uses Ideogram's v2 upscaler since 2.0 (the v1 upscale model was retired) and does not accept ${retired.join(', ')}. ` +
                "Use upscaleFactor ('x2', 'x4' or 'x8') and seed.");
        }
        if (params.image === undefined || params.image === null) {
            throw new Error(`image is required: pass a file path or a Buffer as \`image\` (got ${describeValue(params.image)})`);
        }
        this.logger.info(`Upscaling image ${params.upscaleFactor ?? 'x2'}`);
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            upscale_factor: params.upscaleFactor,
            seed: params.seed,
            async: params.async,
            webhook_url: params.webhookUrl,
        });
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.UPSCALE_AUTO,
            query: this._v2Query(params.dryRun),
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
        if (!isPriceQuote(result) && result.data) {
            this.logger.info(`Upscaled to ${serverText(result.width)}x${serverText(result.height)}`);
        }
        else {
            this._logV2Result('Upscale', result);
        }
        return result;
    }
    /**
     * Describe image.
     * Get text descriptions of image content.
     *
     * @param params - Describe parameters
     * @returns Response with descriptions
     * @throws Error if describe fails
     *
     * @example
     * const response = await api.describe({
     *   image: './photo.jpg',
     *   describeModelVersion: 'V_3'
     * });
     */
    async describe(params) {
        this.logger.info('Describing image');
        // Load image
        const imageBuffer = Buffer.isBuffer(params.image)
            ? params.image
            : await loadImageAsBuffer(params.image);
        const formData = buildFormData({
            image_file: imageBuffer,
            describe_model_version: params.describeModelVersion,
        });
        const response = await this._makeRequest(ENDPOINTS.DESCRIBE, formData);
        this.logger.info(`Described image successfully (${response.descriptions?.length || 0} descriptions)`);
        return response;
    }
    async generateV4(params) {
        this.logger.info('Generating images with Ideogram 4.0');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.GENERATE_V4,
            query: this._v2Query(params.dryRun),
            json: definedOnly({
                prompt: params.prompt,
                magic_prompt: params.magicPrompt,
                seed: params.seed,
                num_images: params.numImages,
                resolution: params.resolution,
                rendering_speed: params.renderingSpeed,
                enable_copyright_detection: params.enableCopyrightDetection,
                async: params.async,
                webhook_url: params.webhookUrl,
            }),
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.json,
        });
        this._logV2Result('Ideogram 4.0', result);
        return result;
    }
    async generateV4Transparent(params) {
        this.logger.info('Generating transparent images with Ideogram 4.0');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.GENERATE_V4_TRANSPARENT,
            query: this._v2Query(params.dryRun),
            json: definedOnly({
                prompt: params.prompt,
                magic_prompt: params.magicPrompt,
                seed: params.seed,
                num_images: params.numImages,
                aspect_ratio: params.aspectRatio,
                output_resolution: params.outputResolution,
                rendering_speed: params.renderingSpeed,
                enable_copyright_detection: params.enableCopyrightDetection,
                async: params.async,
                webhook_url: params.webhookUrl,
            }),
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.json,
        });
        this._logV2Result('Ideogram 4.0 transparent', result);
        return result;
    }
    async generateV4Custom(params) {
        if (!params.customModelUri) {
            throw new Error("customModelUri is required: pass the model as `customModelUri`, in the form 'model/<model_name>/version/<version_name>'");
        }
        this.logger.info(`Generating images with custom model ${params.customModelUri}`);
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.GENERATE_V4_CUSTOM,
            query: this._v2Query(params.dryRun),
            json: definedOnly({
                prompt: params.prompt,
                custom_model_uri: params.customModelUri,
                transparent_background: params.transparentBackground,
                magic_prompt: params.magicPrompt,
                seed: params.seed,
                num_images: params.numImages,
                resolution: params.resolution,
                rendering_speed: params.renderingSpeed,
                enable_copyright_detection: params.enableCopyrightDetection,
                async: params.async,
                webhook_url: params.webhookUrl,
            }),
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.json,
        });
        this._logV2Result('Ideogram 4.0 custom model', result);
        return result;
    }
    /** Shared body of the 4.5 and 4.6 generate methods (identical fields, different endpoints). */
    async _generateV4x(label, endpoint, params) {
        this.logger.info(`Generating images with ${label}`);
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const images = await this._loadImages(params.images);
        const mask = params.mask !== undefined ? await this._loadImage(params.mask) : undefined;
        const formData = buildFormData({
            prompt: params.prompt,
            magic_prompt: params.magicPrompt,
            images,
            mask,
            size: params.size,
            background: params.background,
            quality: params.quality,
            seed: params.seed,
            num_images: params.numImages,
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        });
        const result = await this._request({
            method: 'POST',
            endpoint,
            query: this._v2Query(params.dryRun),
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.v4x,
        });
        this._logV2Result(label, result);
        return result;
    }
    async generateV45(params) {
        return this._generateV4x('Ideogram 4.5', ENDPOINTS.GENERATE_V45, params);
    }
    async generateV46(params) {
        return this._generateV4x('Ideogram 4.6', ENDPOINTS.GENERATE_V46, params);
    }
    async generateAuto(params) {
        this.logger.info('Generating images with automatic model selection');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const formData = buildFormData({
            prompt: params.prompt,
            images: await this._loadImages(params.images),
            negative_prompt: params.negativePrompt,
            style_type: params.styleType,
            // An object field goes as one JSON part, which the API parses (2026-11-22 dry run).
            color_palette: toPaletteObject(params.colorPalette),
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            resolution_tier: params.resolutionTier,
            magic_prompt: params.magicPrompt,
            num_images: params.numImages,
            seed: params.seed,
            async: params.async,
        });
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.GENERATE_AUTO,
            query: this._v2Query(params.dryRun),
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.auto,
        });
        this._logV2Result('Auto model selection', result);
        return result;
    }
    /** Shared body of the 4.5 and 4.6 precise-edit methods (identical fields, different endpoints). */
    async _preciseEditV4x(label, endpoint, params) {
        if (params.image === undefined || params.image === null) {
            throw new Error(`image is required: pass a file path or a Buffer as \`image\` (got ${describeValue(params.image)})`);
        }
        this.logger.info(`Precise editing image with ${label}`);
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const image = await this._loadImage(params.image);
        const refs = await this._loadImages(params.referenceImages);
        const mask = params.mask !== undefined ? await this._loadImage(params.mask) : undefined;
        const formData = buildFormData({
            prompt: params.prompt,
            image,
            reference_images: refs,
            mask,
            context_window: params.contextWindow,
            quality: params.quality,
            seed: params.seed,
            num_images: params.numImages,
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        });
        const result = await this._request({
            method: 'POST',
            endpoint,
            query: this._v2Query(params.dryRun),
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.preciseEdit,
        });
        this._logV2Result(`${label} precise edit`, result);
        return result;
    }
    async preciseEditV45(params) {
        return this._preciseEditV4x('Ideogram 4.5', ENDPOINTS.PRECISE_EDIT_V45, params);
    }
    async preciseEditV46(params) {
        return this._preciseEditV4x('Ideogram 4.6', ENDPOINTS.PRECISE_EDIT_V46, params);
    }
    // ==================== v2: always-asynchronous (SVG, video) ====================
    /** POST to an always-async endpoint and log the acknowledgement or quote. */
    async _submitAsync(label, opts) {
        const result = await this._request({
            method: 'POST',
            endpoint: opts.endpoint,
            query: this._v2Query(opts.dryRun),
            form: opts.form,
            json: opts.json,
            timeoutMs: opts.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: opts.maxBodyBytes,
        });
        this._logV2Result(label, result);
        return result;
    }
    async generateSvg(params) {
        this.logger.info('Generating SVG with Ideogram Vector 1');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const ids = params.imageAssetIdentifiers;
        const formData = buildFormData({
            prompt: params.prompt,
            // The API reads this field as ONE part holding a JSON array; one object
            // per part is rejected ('asset_type' is not of type 'object'). Observed
            // by dry run 2026-11-22; the spec gives no multipart encoding for it.
            image_asset_identifiers: ids && ids.length > 0 ? JSON.stringify(ids) : undefined,
            images: await this._loadImages(params.images),
            aspect_ratio: params.aspectRatio,
            quality: params.quality,
            num_images: params.numImages,
            seed: params.seed,
            use_gradient: params.useGradient,
            private: params.private,
            target_collection_id: params.targetCollectionId,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Ideogram Vector 1 SVG', {
            endpoint: ENDPOINTS.GENERATE_SVG,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.svg,
        });
    }
    async minimaxH3TextToVideo(params) {
        this.logger.info('Text to video with MiniMax H3');
        return this._submitAsync('MiniMax H3 text to video', {
            endpoint: ENDPOINTS.VIDEO_MINIMAX_H3_TEXT,
            json: definedOnly({
                prompt: params.prompt,
                aspect_ratio: params.aspectRatio,
                resolution: params.resolution,
                duration: params.duration,
                webhook_url: params.webhookUrl,
            }),
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.json,
        });
    }
    async minimaxH3ImageToVideo(params) {
        if (params.image === undefined || params.image === null) {
            throw new Error(`image (the first frame) is required: pass a file path or a Buffer as \`image\` (got ${describeValue(params.image)})`);
        }
        this.logger.info('Image to video with MiniMax H3');
        const formData = buildFormData({
            prompt: params.prompt,
            image: await this._loadImage(params.image),
            end_image: params.endImage !== undefined ? await this._loadImage(params.endImage) : undefined,
            resolution: params.resolution,
            duration: params.duration,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('MiniMax H3 image to video', {
            endpoint: ENDPOINTS.VIDEO_MINIMAX_H3_IMAGE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoFrames,
        });
    }
    async minimaxH3ReferenceToVideo(params) {
        this.logger.info('Reference to video with MiniMax H3');
        const formData = buildFormData({
            prompt: params.prompt,
            reference_images: await this._loadImages(params.referenceImages),
            reference_audios: await this._loadAudios(params.referenceAudios),
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            duration: params.duration,
            prompt_expansion_mode: params.promptExpansionMode,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('MiniMax H3 reference to video', {
            endpoint: ENDPOINTS.VIDEO_MINIMAX_H3_REFERENCE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoReferences,
        });
    }
    async seedance25TextToVideo(params) {
        this.logger.info('Text to video with Seedance 2.5');
        return this._submitAsync('Seedance 2.5 text to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_25_TEXT,
            json: definedOnly({
                prompt: params.prompt,
                aspect_ratio: params.aspectRatio,
                resolution: params.resolution,
                duration: params.duration,
                generate_audio: params.generateAudio,
                webhook_url: params.webhookUrl,
            }),
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.json,
        });
    }
    async seedance25ImageToVideo(params) {
        if (params.image === undefined || params.image === null) {
            throw new Error(`image (the first frame) is required: pass a file path or a Buffer as \`image\` (got ${describeValue(params.image)})`);
        }
        this.logger.info('Image to video with Seedance 2.5');
        const formData = buildFormData({
            prompt: params.prompt,
            image: await this._loadImage(params.image),
            end_image: params.endImage !== undefined ? await this._loadImage(params.endImage) : undefined,
            resolution: params.resolution,
            duration: params.duration,
            generate_audio: params.generateAudio,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Seedance 2.5 image to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_25_IMAGE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoFrames,
        });
    }
    async seedance25ReferenceToVideo(params) {
        this.logger.info('Reference to video with Seedance 2.5');
        const formData = buildFormData({
            prompt: params.prompt,
            reference_images: await this._loadImages(params.referenceImages),
            reference_audios: await this._loadAudios(params.referenceAudios),
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            duration: params.duration,
            generate_audio: params.generateAudio,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Seedance 2.5 reference to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_25_REFERENCE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoReferences,
        });
    }
    // ==================== v2: added 2026-12-15 (3.0) ====================
    /** Throw unless exactly one of an uploaded image and an asset identifier is given. */
    _oneSource(image, asset, what, assetAllowed = true) {
        const hasImage = image !== undefined && image !== null;
        const hasAsset = asset !== undefined && asset !== null;
        if (hasAsset && !assetAllowed) {
            throw new Error(`This endpoint takes the ${what} as an uploaded \`image\` only, not an imageAssetIdentifier`);
        }
        if (hasImage && hasAsset) {
            throw new Error(`Pass the ${what} as image or imageAssetIdentifier, not both`);
        }
        if (!hasImage && !hasAsset) {
            throw new Error(assetAllowed
                ? `image is required: pass a file path or a Buffer as \`image\`, or an existing asset as \`imageAssetIdentifier\` (got ${describeValue(image)})`
                : `image is required: pass a file path or a Buffer as \`image\` (got ${describeValue(image)})`);
        }
    }
    /**
     * A synchronous v2 request that fails after Ideogram started streaming the
     * answer comes back as HTTP 200 with `{ error, status_code }` and no
     * generation_id (documented for remove-background; checked on every
     * synchronous image endpoint, since such a body is never a success).
     * Throws a possibly-billed IdeogramAPIError for it.
     */
    _assertNotStreamFailure(label, result) {
        if (typeof result !== 'object' || result === null || isPriceQuote(result))
            return;
        const body = result;
        if (typeof body.generation_id === 'string' || Array.isArray(body.data))
            return;
        if (typeof body.error !== 'string' && typeof body.status_code !== 'number')
            return;
        const code = typeof body.status_code === 'number' ? ` (status_code ${body.status_code})` : '';
        const reason = typeof body.error === 'string' ? sanitizeServerText(body.error) : 'no result in the response';
        this.logger.error(`${label} failed after the response started${code}: ${reason}. ${BILLING_NOTE}`);
        // status stays the HTTP status (200); the body's status_code is in the message and on error.body.
        throw new IdeogramAPIError(`${label} failed after the response started${code}: ${reason}. ${BILLING_NOTE}`, {
            status: 200,
            code: 'ESTREAMFAILED',
            body: result,
            possiblyBilled: true,
        });
    }
    /** Throw when a required image input is missing. */
    _requireImage(value, name, what = 'a file path or a Buffer') {
        if (value === undefined || value === null) {
            throw new Error(`${name} is required: pass ${what} as \`${name}\` (got ${describeValue(value)})`);
        }
    }
    /** POST a multipart form to a sync-capable v2 image endpoint and log the outcome. */
    async _postImageForm(label, endpoint, form, opts) {
        const result = await this._request({
            method: 'POST',
            endpoint,
            query: this._v2Query(opts.dryRun),
            form,
            timeoutMs: opts.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: opts.maxBodyBytes,
        });
        this._assertNotStreamFailure(label, result);
        this._logV2Result(label, result);
        return result;
    }
    /**
     * Shared body of the four remix methods: checks and loads the source (an
     * upload or, on 4.5 / 4.6, an asset identifier), then posts the
     * model-specific fields.
     */
    async _remixV2(label, endpoint, params, fields, assetAllowed = true) {
        this._oneSource(params.image, params.imageAssetIdentifier, 'remix source', assetAllowed);
        this.logger.info(`Remixing image with ${label}`);
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const formData = buildFormData({
            prompt: params.prompt,
            image: params.image !== undefined && params.image !== null ? await this._loadImage(params.image) : undefined,
            // One part holding the object as JSON, like the other object fields.
            image_asset_identifier: params.imageAssetIdentifier ?? undefined,
            ...fields,
        });
        return this._postImageForm(`${label} remix`, endpoint, formData, {
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.remix,
        });
    }
    /** Fields remix 4.5 and 4.6 share. */
    async _remixV4xFields(params) {
        const ids = params.referenceImageAssetIdentifiers;
        if (ids && ids.length > 0 && params.referenceImages && params.referenceImages.length > 0) {
            throw new Error('Pass referenceImages or referenceImageAssetIdentifiers, not both');
        }
        return {
            // An array of objects goes as ONE part holding a JSON array, as generateSvg sends
            // image_asset_identifiers (one object per part was rejected there, 2026-11-22).
            reference_image_asset_identifiers: ids && ids.length > 0 ? JSON.stringify(ids) : undefined,
            reference_images: await this._loadImages(params.referenceImages),
            // No seed: the 4.5 / 4.6 remix endpoints have none (a negative seed priced fine, dry run 2026-12-15).
            image_weight: params.imageWeight,
            num_images: params.numImages,
            size: params.size,
            quality: params.quality,
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        };
    }
    async remixV46(params) {
        return this._remixV2('Ideogram 4.6', ENDPOINTS.REMIX_V46, params, await this._remixV4xFields(params));
    }
    async remixV45(params) {
        return this._remixV2('Ideogram 4.5', ENDPOINTS.REMIX_V45, params, await this._remixV4xFields(params));
    }
    async remixV4(params) {
        return this._remixV2('Ideogram 4.0', ENDPOINTS.REMIX_V4, params, {
            // No seed: the endpoint has none (a negative seed priced fine, dry run 2026-12-15).
            image_weight: params.imageWeight,
            num_images: params.numImages,
            resolution: params.resolution,
            rendering_speed: params.renderingSpeed,
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        }, false);
    }
    async remixAuto(params) {
        return this._remixV2('automatic model selection', ENDPOINTS.REMIX_AUTO, params, {
            image_weight: params.imageWeight,
            negative_prompt: params.negativePrompt,
            resolution: params.resolution,
            aspect_ratio: params.aspectRatio,
            resolution_tier: params.resolutionTier,
            magic_prompt: params.magicPrompt,
            seed: params.seed,
            style_preset: params.stylePreset,
            color_palette: toPaletteObject(params.colorPalette),
            style_codes: params.styleCodes,
            style_type: params.styleType,
            num_images: params.numImages,
            enable_copyright_detection: params.enableCopyrightDetection,
            async: params.async,
            webhook_url: params.webhookUrl,
        }, false);
    }
    /**
     * Describe an image as a structured Ideogram 4.0 prompt (multipart). The
     * `json_prompt` can be passed back to generateV4 as the prompt (JSON.stringify it).
     *
     * There is no dryRun: the endpoint ignores `?dry_run=true` and describes the
     * image for real, billed ($0.01 on 2026-12-15).
     *
     * @param params - DescribeV4Params
     * @returns A DescribeV4Response holding `json_prompt` and the description id
     * @throws Error if `dryRun: true` is passed or image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const { json_prompt } = await api.describeV4({ image: './photo.jpg', includeTags: true });
     */
    async describeV4(params) {
        if (Reflect.get(params, 'dryRun') === true) {
            throw new Error('describeV4() has no dry run: the endpoint ignores dry_run and bills the request');
        }
        this._requireImage(params.image, 'image');
        this.logger.info('Describing image with Ideogram 4.0');
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            include_bbox: params.includeBbox,
            include_style_descriptions: params.includeStyleDescriptions,
            include_tags: params.includeTags,
        });
        const result = await this._request({
            method: 'POST',
            endpoint: ENDPOINTS.DESCRIBE_V4,
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.describeV4,
        });
        const prompt = result.json_prompt;
        if (typeof prompt !== 'object' || prompt === null || Array.isArray(prompt)) {
            // Every describe is billed; a body without json_prompt (a mid-stream failure, or a changed shape) is a billed failure.
            const failure = result;
            const reason = typeof failure.error === 'string' ? sanitizeServerText(failure.error) : 'no json_prompt in the response';
            this.logger.error(`Describe failed: ${reason}. ${BILLING_NOTE}`);
            throw new IdeogramAPIError(`Describe failed: ${reason}. ${BILLING_NOTE}`, {
                status: 200,
                code: 'ESTREAMFAILED',
                body: result,
                possiblyBilled: true,
            });
        }
        this.logger.info(`Described image (description ${serverText(result.description_id)})`);
        return result;
    }
    async removeBackground(params) {
        this._requireImage(params.image, 'image');
        this.logger.info('Removing background');
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            private: params.private,
            async: params.async,
        });
        return this._postImageForm('Remove background', ENDPOINTS.REMOVE_BACKGROUND, formData, {
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
    }
    async removeObject(params) {
        this._requireImage(params.image, 'image');
        this._requireImage(params.mask, 'mask');
        this.logger.info('Removing object');
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            mask: await this._loadImage(params.mask),
            seed: params.seed,
        });
        return this._submitAsync('Remove object', {
            endpoint: ENDPOINTS.REMOVE_OBJECT,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.twoImages,
        });
    }
    async replaceBackgroundV45(params) {
        this._requireImage(params.image, 'image');
        this._requireImage(params.backgroundReference, 'backgroundReference');
        this.logger.info('Replacing background with Ideogram 4.5');
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            background_reference: await this._loadImage(params.backgroundReference),
            num_images: params.numImages,
            private: params.private,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Ideogram 4.5 replace background', {
            endpoint: ENDPOINTS.REPLACE_BACKGROUND_V45,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.twoImages,
        });
    }
    async replaceBackgroundGptImage2(params) {
        this._requireImage(params.image, 'image');
        this.logger.info('Replacing background with GPT Image 2');
        this.logger.debug(`Prompt: "${params.prompt}"`);
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            prompt: params.prompt,
            quality: params.quality,
            num_images: params.numImages,
            private: params.private,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('GPT Image 2 replace background', {
            endpoint: ENDPOINTS.REPLACE_BACKGROUND_GPT_IMAGE_2,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
    }
    async reframeNanoBanana2(params) {
        this._requireImage(params.image, 'image');
        if (!params.aspectRatio) {
            throw new Error("aspectRatio is required: pass a 'W:H' ratio such as '16:9'");
        }
        this.logger.info(`Reframing image to ${params.aspectRatio} with Nano Banana 2`);
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            aspect_ratio: params.aspectRatio,
            num_images: params.numImages,
        });
        return this._submitAsync('Nano Banana 2 reframe', {
            endpoint: ENDPOINTS.REFRAME_NANO_BANANA_2,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
    }
    /** Shared body of the model upscalers: image check, the model's fields, the request. */
    async _upscaleModel(label, endpoint, params, fields) {
        this._requireImage(params.image, 'image');
        this.logger.info(`Upscaling image with ${label}`);
        const formData = buildFormData({
            image: await this._loadImage(params.image),
            ...fields,
            async: params.async,
            webhook_url: params.webhookUrl,
        });
        const result = await this._request({
            method: 'POST',
            endpoint,
            query: this._v2Query(params.dryRun),
            form: formData,
            timeoutMs: params.timeoutMs ?? V2_TIMEOUT_MS,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
        this._assertNotStreamFailure(`${label} upscale`, result);
        if (!isPriceQuote(result) && result.data) {
            this.logger.info(`Upscaled to ${serverText(result.width)}x${serverText(result.height)}`);
        }
        else {
            this._logV2Result(`${label} upscale`, result);
        }
        return result;
    }
    async upscaleNanoBananaPro(params) {
        return this._upscaleModel('Nano Banana Pro', ENDPOINTS.UPSCALE_NANO_BANANA_PRO, params, {
            prompt: params.prompt,
            resolution_tier: params.resolutionTier,
        });
    }
    async upscaleTopazBloom2(params) {
        return this._upscaleModel('Topaz Bloom 2', ENDPOINTS.UPSCALE_TOPAZ_BLOOM_2, params, {
            upscale_factor: params.upscaleFactor,
            prompt: params.prompt,
            creativity: params.creativity,
            color_preservation: params.colorPreservation,
            seed: params.seed,
        });
    }
    /** Topaz face-recovery, sharpen and denoise fields (Redefine, Standard V2, Text Refine). */
    _topazFaceFields(params) {
        return {
            sharpen: params.sharpen,
            denoise: params.denoise,
            face_enhancement: params.faceEnhancement,
            face_enhancement_strength: params.faceEnhancementStrength,
            face_enhancement_creativity: params.faceEnhancementCreativity,
            subject_detection: params.subjectDetection,
        };
    }
    async upscaleTopazRedefine(params) {
        return this._upscaleModel('Topaz Redefine', ENDPOINTS.UPSCALE_TOPAZ_REDEFINE, params, {
            upscale_factor: params.upscaleFactor,
            prompt: params.prompt,
            creativity: params.creativity,
            autoprompt: params.autoprompt,
            texture: params.texture,
            detail: params.detail,
            detail_strength: params.detailStrength,
            ...this._topazFaceFields(params),
            seed: params.seed,
        });
    }
    async upscaleTopazStandard2(params) {
        return this._upscaleModel('Topaz Standard V2', ENDPOINTS.UPSCALE_TOPAZ_STANDARD_2, params, this._topazStandardFields(params));
    }
    async upscaleTopazTextRefine(params) {
        return this._upscaleModel('Topaz Text Refine', ENDPOINTS.UPSCALE_TOPAZ_TEXT_REFINE, params, this._topazStandardFields(params));
    }
    /** Fields Topaz Standard V2 and Text Refine share. */
    _topazStandardFields(params) {
        return {
            upscale_factor: params.upscaleFactor,
            strength: params.strength,
            fix_compression: params.fixCompression,
            ...this._topazFaceFields(params),
        };
    }
    async upscaleTopazWonder35(params) {
        return this._upscaleModel('Topaz Wonder 3.5', ENDPOINTS.UPSCALE_TOPAZ_WONDER_3_5, params, {
            upscale_factor: params.upscaleFactor,
            enhancement_strength: params.enhancementStrength,
            seed: params.seed,
        });
    }
    async upscaleTopazWonder4(params) {
        return this._upscaleModel('Topaz Wonder 4', ENDPOINTS.UPSCALE_TOPAZ_WONDER_4, params, {
            upscale_factor: params.upscaleFactor,
        });
    }
    async vectorize(params) {
        this._oneSource(params.image, params.imageAssetIdentifier, 'source');
        this.logger.info('Vectorizing image with Ideogram Vector 1');
        const formData = buildFormData({
            image: params.image !== undefined && params.image !== null ? await this._loadImage(params.image) : undefined,
            image_asset_identifier: params.imageAssetIdentifier ?? undefined,
            mode: params.mode,
            shape_density: params.shapeDensity,
            color_variety: params.colorVariety,
            use_gradient: params.useGradient,
            private: params.private,
            target_collection_id: params.targetCollectionId,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Ideogram Vector 1 vectorize', {
            endpoint: ENDPOINTS.VECTORIZE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.upscale,
        });
    }
    /** Shared body of the GPT Image 2.6 SVG methods (JSON, identical fields). */
    async _generateSvgGpt(label, endpoint, params) {
        this.logger.info(`Generating SVG with ${label}`);
        this.logger.debug(`Prompt: "${params.prompt}"`);
        return this._submitAsync(`${label} SVG`, {
            endpoint,
            json: definedOnly({
                prompt: params.prompt,
                aspect_ratio: params.aspectRatio,
                quality: params.quality,
                thinking_level: params.thinkingLevel,
                num_images: params.numImages,
                seed: params.seed,
                private: params.private,
                target_collection_id: params.targetCollectionId,
                webhook_url: params.webhookUrl,
            }),
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.json,
        });
    }
    async generateSvgGptImage26Flare(params) {
        return this._generateSvgGpt('GPT Image 2.6 Flare', ENDPOINTS.GENERATE_SVG_GPT_IMAGE_2_6_FLARE, params);
    }
    async generateSvgGptImage26Sunburst(params) {
        return this._generateSvgGpt('GPT Image 2.6 Sunburst', ENDPOINTS.GENERATE_SVG_GPT_IMAGE_2_6_SUNBURST, params);
    }
    async kling4(params) {
        this.logger.info('Video with Kling 4.0');
        const formData = buildFormData({
            prompt: params.prompt,
            frames: await this._loadImages(params.frames),
            reference_images: await this._loadImages(params.referenceImages),
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            duration: params.duration,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Kling 4.0 video', {
            endpoint: ENDPOINTS.VIDEO_KLING_4,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.kling4,
        });
    }
    async kling3TextToVideo(params) {
        this.logger.info('Text to video with Kling v3 Standard');
        return this._submitAsync('Kling v3 Standard text to video', {
            endpoint: ENDPOINTS.VIDEO_KLING_3_TEXT,
            json: definedOnly({
                prompt: params.prompt,
                negative_prompt: params.negativePrompt,
                aspect_ratio: params.aspectRatio,
                duration: params.duration,
                generate_audio: params.generateAudio,
                shot_type: params.shotType,
                // A JSON number on this JSON endpoint: it rejects the string "0.4" ("is not of type 'number'",
                // dry run 2026-12-15). The multipart image-to-video endpoint takes it as text ("0.3" priced the same day).
                cfg_scale: params.cfgScale,
                webhook_url: params.webhookUrl,
            }),
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.json,
        });
    }
    async kling3ImageToVideo(params) {
        this._requireImage(params.image, 'image', 'the first frame (a file path or a Buffer)');
        this.logger.info('Image to video with Kling v3 Standard');
        const formData = buildFormData({
            prompt: params.prompt,
            image: await this._loadImage(params.image),
            end_image: params.endImage != null ? await this._loadImage(params.endImage) : undefined,
            negative_prompt: params.negativePrompt,
            duration: params.duration,
            generate_audio: params.generateAudio,
            shot_type: params.shotType,
            cfg_scale: params.cfgScale,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Kling v3 Standard image to video', {
            endpoint: ENDPOINTS.VIDEO_KLING_3_IMAGE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoFrames,
        });
    }
    async seedance2TextToVideo(params) {
        this.logger.info('Text to video with Seedance 2.0');
        return this._submitAsync('Seedance 2.0 text to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_2_TEXT,
            json: definedOnly({
                prompt: params.prompt,
                aspect_ratio: params.aspectRatio,
                resolution: params.resolution,
                duration: params.duration,
                generate_audio: params.generateAudio,
                webhook_url: params.webhookUrl,
            }),
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.json,
        });
    }
    async seedance2ImageToVideo(params) {
        this._requireImage(params.image, 'image', 'the first frame (a file path or a Buffer)');
        this.logger.info('Image to video with Seedance 2.0');
        const formData = buildFormData({
            prompt: params.prompt,
            image: await this._loadImage(params.image),
            end_image: params.endImage != null ? await this._loadImage(params.endImage) : undefined,
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            duration: params.duration,
            generate_audio: params.generateAudio,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Seedance 2.0 image to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_2_IMAGE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoFrames,
        });
    }
    async seedance2ReferenceToVideo(params) {
        this.logger.info('Reference to video with Seedance 2.0');
        const formData = buildFormData({
            prompt: params.prompt,
            reference_images: await this._loadImages(params.referenceImages),
            reference_audios: await this._loadAudios(params.referenceAudios),
            aspect_ratio: params.aspectRatio,
            resolution: params.resolution,
            duration: params.duration,
            generate_audio: params.generateAudio,
            webhook_url: params.webhookUrl,
        });
        return this._submitAsync('Seedance 2.0 reference to video', {
            endpoint: ENDPOINTS.VIDEO_SEEDANCE_2_REFERENCE,
            form: formData,
            dryRun: params.dryRun,
            timeoutMs: params.timeoutMs,
            maxBodyBytes: BODY_LIMITS.videoReferences,
        });
    }
    /**
     * Get the status (and, when complete, the results) of an async generation.
     *
     * @param generationId - The generation_id returned by a v2 request
     * @param options - `timeoutMs`: request timeout (default 120000)
     * @returns The GenerationStatus: `status`, plus `data` once completed
     * @throws Error if generationId is empty or not a string
     * @throws IdeogramAPIError for an API or network failure (a GET is never billed: `possiblyBilled` stays false)
     *
     * @example
     * const status = await api.getGeneration(res.generation_id);
     * if (status.status === 'completed') console.log(status.data);
     */
    async getGeneration(generationId, options = {}) {
        if (!generationId || typeof generationId !== 'string') {
            throw new Error(`generationId is required: pass the generation_id string from a v2 response (got ${describeValue(generationId)})`);
        }
        // A null options argument (a JS caller's `getGeneration(id, null)`) means no options.
        const timeoutMs = options?.timeoutMs ?? V1_TIMEOUT_MS;
        assertTimerMs('timeoutMs', timeoutMs);
        try {
            return await this._request({
                method: 'GET',
                endpoint: `${ENDPOINTS.GENERATIONS}/${encodeURIComponent(generationId)}`,
                timeoutMs,
                maxBodyBytes: BODY_LIMITS.json,
            });
        }
        catch (error) {
            if (error instanceof IdeogramAPIError) {
                // Name the generation and say whether asking again can work (a GET is never billed: possiblyBilled stays false).
                // The fields are readonly, so build the error again with them rather than assigning over them.
                throw new IdeogramAPIError(error.message, {
                    status: error.status,
                    rejectReason: error.rejectReason,
                    maxInflightRequests: error.maxInflightRequests,
                    failureReason: error.failureReason,
                    body: error.body,
                    code: error.code,
                    possiblyBilled: error.possiblyBilled,
                    generationId,
                    generationStatus: error.generationStatus,
                    result: error.result,
                    resumable: classifyPollFailure(error).resumable,
                    cause: error.cause,
                });
            }
            throw error;
        }
    }
    /**
     * Poll a generation until it completes or fails.
     * A 429 while polling backs off (doubling the interval, at least 1s and up to 30s, and never
     * shorter than the interval in use) and keeps polling. So does any other resumable poll
     * failure that a retry can plausibly clear (no response, a timeout, 5xx, 408, 425), with
     * the same backoff, while time remains before the deadline; the 5th failure in a row is thrown
     * (the count resets after a successful poll); each retry is logged at warn. A permanent failure
     * (see `classifyPollFailure`: 400, 401, 403, 404, 410, 422, an over-size body, a failed
     * generation) throws at once, and so does an `onPoll` callback that throws. When the
     * retries run out or the deadline passes, the error is thrown with `resumable: true`.
     *
     * @param generationId - The generation_id returned by a v2 request
     * @param options - Poll interval, overall timeout, per-poll callback
     * @returns The completed GenerationStatus (with `data`)
     * @throws IdeogramAPIError with code 'EINVALIDARGUMENT' (not resumable, not
     *   billed) if `generationId` is empty or `intervalMs` / `timeoutMs` is not an
     *   integer from 1 to 2147483647
     * @throws IdeogramAPIError with `failureReason` if the generation failed,
     *   or on timeout (the generation keeps running server-side)
     *
     * @example
     * const ack = await api.generateV45({ prompt: '...', async: true });
     * const done = await api.waitForGeneration(ack.generation_id);
     */
    async waitForGeneration(generationId, options = {}) {
        // A null options argument means no options, so the argument checks below still map to EINVALIDARGUMENT.
        const opts = options ?? {};
        const baseInterval = opts.intervalMs ?? 2000;
        const timeoutMs = opts.timeoutMs ?? 600000;
        try {
            if (!generationId || typeof generationId !== 'string') {
                throw new Error(`generationId is required: pass the generation_id string from a v2 response (got ${describeValue(generationId)})`);
            }
            assertTimerMs('intervalMs', baseInterval);
            assertTimerMs('timeoutMs', timeoutMs);
        }
        catch (error) {
            throw new IdeogramAPIError(toError(error).message, { code: 'EINVALIDARGUMENT', cause: error });
        }
        const deadline = Date.now() + timeoutMs;
        let interval = baseInterval;
        let consecutiveFailures = 0;
        // The id is caller- or server-supplied: show it sanitized, so a line break in it cannot forge output lines.
        const shownId = serverText(generationId);
        // The last retried poll failure, kept so a deadline reached while retrying says why.
        let lastPollError;
        for (;;) {
            let status;
            try {
                // Never let one poll outlive the overall deadline.
                const pollTimeout = Math.max(1, Math.min(V1_TIMEOUT_MS, deadline - Date.now()));
                status = await this.getGeneration(generationId, { timeoutMs: pollTimeout });
                interval = baseInterval;
                consecutiveFailures = 0;
                lastPollError = undefined;
            }
            catch (error) {
                if (error instanceof IdeogramAPIError && error.status === 429) {
                    // Double (at least 1s, at most 30s), but never poll sooner than the
                    // current interval: a base interval above 30s must not be shortened.
                    lastPollError = error;
                    interval = Math.max(interval, Math.min(Math.max(interval * 2, 1000), 30000));
                    this.logger.warn(`Rate limited while polling ${serverText(generationId)}; retrying in ${interval}ms`);
                }
                else if (error instanceof IdeogramAPIError && error.code === 'ETIMEDOUT' && Date.now() >= deadline) {
                    // The capped last poll ran into the overall deadline: that is the wait timing out.
                    throw new IdeogramAPIError(`Timed out after ${timeoutMs}ms waiting for generation ${shownId} (it may still complete; poll getGeneration later)`, { generationId, possiblyBilled: true, resumable: true, cause: error });
                }
                else if (error instanceof IdeogramAPIError &&
                    isRetryablePollFailure(error) &&
                    consecutiveFailures + 1 < MAX_POLL_FAILURES) {
                    consecutiveFailures++;
                    lastPollError = error;
                    interval = Math.max(interval, Math.min(Math.max(interval * 2, 1000), 30000));
                    this.logger.warn(`Poll of ${serverText(generationId)} failed (${error.status ?? error.code ?? 'no response'}): retrying in ${interval}ms (failure ${consecutiveFailures}/${MAX_POLL_FAILURES})`);
                }
                else if (error instanceof IdeogramAPIError) {
                    // Polling again can succeed unless the failure is permanent (see classifyPollFailure).
                    const httpStatus = error.status;
                    const { resumable } = classifyPollFailure(error);
                    let message;
                    if (httpStatus === 404) {
                        message = `Generation ${shownId} not found: check the id (if you submitted it, it may still have been billed)`;
                    }
                    else if (httpStatus === 401 || httpStatus === 403) {
                        message = `${error.message} (while polling generation ${shownId}; fix the key, then resume with get-generation)`;
                    }
                    else if (!resumable) {
                        message = `${error.message} (while polling generation ${shownId}; polling again will not succeed; if you submitted it, it may still have been billed)`;
                    }
                    else {
                        message = `${error.message} (while polling generation ${shownId}; it may still complete, poll getGeneration later)`;
                    }
                    // The id names something that may have been submitted (and billed): never resubmit.
                    throw new IdeogramAPIError(message, {
                        status: error.status,
                        rejectReason: error.rejectReason,
                        maxInflightRequests: error.maxInflightRequests,
                        failureReason: error.failureReason,
                        body: error.body,
                        code: error.code,
                        possiblyBilled: true,
                        resumable,
                        generationId,
                        cause: error,
                    });
                }
                else {
                    throw error;
                }
            }
            if (status) {
                try {
                    opts.onPoll?.(status);
                }
                catch (error) {
                    // The generation was already submitted and billed: a throwing callback must not hide its id.
                    throw new IdeogramAPIError(`onPoll callback threw while waiting for generation ${shownId} (it may still complete; poll getGeneration later): ${toError(error).message}`, { generationId, possiblyBilled: true, resumable: true, cause: error });
                }
                if (status.status === 'completed') {
                    return status;
                }
                if (status.status === 'failed') {
                    throw new IdeogramAPIError(`Generation ${shownId} failed${status.failure_reason ? `: ${sanitizeServerText(String(status.failure_reason))}` : ''}`, {
                        failureReason: status.failure_reason,
                        body: status,
                        generationId,
                        generationStatus: status.status,
                        possiblyBilled: true,
                    });
                }
            }
            if (Date.now() + interval > deadline) {
                throw new IdeogramAPIError(`Timed out after ${timeoutMs}ms waiting for generation ${shownId}${lastPollError ? ` (the last poll failed: ${lastPollError.status ?? lastPollError.code ?? 'no response'})` : ''} (it may still complete; poll getGeneration later)`, { generationId, possiblyBilled: true, resumable: true, cause: lastPollError });
            }
            await new Promise((resolve) => setTimeout(resolve, interval));
        }
    }
    /**
     * Set the log level of THIS client instance only (the logger that reports
     * request failures and polling). It does not touch the module logger that
     * `setLogLevel` from `ideogram-api/utils` controls (file loading, DNS and
     * download checks); that one only sets the default for instances created later.
     *
     * @param level - Log level (debug, info, warn, error; case-insensitive)
     * @throws Error if the level is unknown
     *
     * @example
     * api.setLogLevel('debug');
     */
    setLogLevel(level) {
        this.logger.level = normalizeLogLevel(level);
    }
}
export function extractImages(response) {
    return (response && response.data) || [];
}
/**
 * Collect the downloadable URLs from any generation response.
 * Skips images that failed safety checks (their `url` is empty) and
 * non-image items from a polled generation.
 *
 * @example
 * const urls = extractImageUrls(await api.generateV4({ prompt: 'a cat' }));
 */
export function extractImageUrls(response) {
    const items = (response && response.data) || [];
    return items
        .filter((item) => item.is_image_safe !== false)
        .filter((item) => !item.object_type || item.object_type.startsWith('image'))
        .map((item) => item.url)
        .filter((url) => typeof url === 'string' && url.length > 0);
}
/** URLs of the polled result items with the given object_type. */
function urlsOfType(response, objectType) {
    return ((response && response.data) || [])
        .filter((item) => item.object_type === objectType)
        .map((item) => item.url)
        .filter((url) => typeof url === 'string' && url.length > 0);
}
/**
 * Collect the video URLs from a completed generation (object_type
 * 'video.generation'). Video endpoints are always asynchronous, so this takes
 * the GenerationStatus from getGeneration / waitForGeneration.
 *
 * @example
 * const ack = await api.seedance25TextToVideo({ prompt: 'a fox in snow' });
 * const urls = extractVideoUrls(await api.waitForGeneration(ack.generation_id));
 */
export function extractVideoUrls(response) {
    return urlsOfType(response, 'video.generation');
}
/**
 * Collect the SVG URLs from a completed generation (object_type 'svg.generation').
 *
 * @example
 * const ack = await api.generateSvg({ prompt: 'a fox logo' });
 * const urls = extractSvgUrls(await api.waitForGeneration(ack.generation_id));
 */
export function extractSvgUrls(response) {
    return urlsOfType(response, 'svg.generation');
}
/**
 * Type guard: true when a v2 call returned a dry-run PriceQuote.
 *
 * @example
 * const res = await api.generateV45({ prompt, dryRun });
 * if (isPriceQuote(res)) console.log(res.usd_micros / 1e6);
 */
export function isPriceQuote(value) {
    return (typeof value === 'object' &&
        value !== null &&
        value.object === 'price_quote');
}
/**
 * Extract descriptions from describe endpoint response.
 *
 * @param response - Describe API response
 * @returns Array of description texts
 *
 * @example
 * const descriptions = extractDescriptions(response);
 * // ['A mountain landscape...', 'The image shows...']
 */
export function extractDescriptions(response) {
    return (response.descriptions || []).map((d) => d.text);
}
export default IdeogramAPI;
//# sourceMappingURL=api.js.map