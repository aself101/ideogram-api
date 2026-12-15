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
import type { GenerateV4Params, GenerateV4TransparentParams, GenerateV4CustomParams, GenerateV45Params, GenerateV46Params, GenerateAutoParams, PreciseEditV45Params, PreciseEditV46Params, GenerateSvgParams, MinimaxH3TextToVideoParams, MinimaxH3ImageToVideoParams, MinimaxH3ReferenceToVideoParams, Seedance25TextToVideoParams, Seedance25ImageToVideoParams, Seedance25ReferenceToVideoParams, RemixV45Params, RemixV46Params, RemixV4Params, RemixAutoParams, DescribeV4Params, DescribeV4Response, RemoveBackgroundParams, RemoveObjectParams, ReplaceBackgroundV45Params, ReplaceBackgroundGptImage2Params, ReframeNanoBanana2Params, ReframeNanoBanana2Response, EditResponse, RemoveBackgroundResponse, UpscaleNanoBananaProParams, UpscaleTopazBloom2Params, UpscaleTopazRedefineParams, UpscaleTopazStandard2Params, UpscaleTopazTextRefineParams, UpscaleTopazWonder35Params, UpscaleTopazWonder4Params, VectorizeParams, GenerateSvgGptParams, Kling4Params, Kling3TextToVideoParams, Kling3ImageToVideoParams, Seedance2TextToVideoParams, Seedance2ImageToVideoParams, Seedance2ReferenceToVideoParams, V2Acknowledgement, UpscaledImage, V2GenerationResponse, PriceQuote, GenerationStatus, GenerationDataItem, WaitForGenerationOptions, GeneratedImage, GenerateParams, EditParams, RemixParams, ReframeParams, ReplaceBackgroundParams, UpscaleParams, UpscaleResponse, DescribeParams, GenerationResponse, DescribeResponse, ImageData } from './types/index.js';
/**
 * Said once for a failed request that may have run and been charged. Messages
 * that carry it end with it exactly, so the CLI can tell it was already said.
 *
 * A stable exported constant: the exact trailing sentence of every
 * possibly-billed message, so a caller can test `error.message.endsWith(BILLING_NOTE)`.
 * Changing the wording is a breaking change.
 */
export declare const BILLING_NOTE = "The request may have run and been billed. Check your usage before retrying.";
/**
 * Whether polling the same generation again can still succeed after a failure.
 * An allowlist of permanent failures: HTTP 400, 404, 410, 422; 401 and 403 (the
 * same client cannot recover with a rejected key; fix the key and start a new
 * call); a response too large (code ERESPONSETOOLARGE); a generation that
 * finished as failed. Everything else is resumable: no response, timeout, 5xx,
 * 408, 425, 429, 402, any other 4xx, the wait deadline, an onPoll throw.
 */
export declare function classifyPollFailure(failure: {
    status?: number;
    code?: string;
    generationStatus?: string;
}): {
    resumable: boolean;
};
/**
 * Error thrown for a failed Ideogram API request.
 * Extends Error, so existing `catch (e) { e.message }` code keeps working.
 */
export declare class IdeogramAPIError extends Error {
    /** HTTP status, when the API answered. */
    readonly status?: number;
    /** v2 402/429: the account or usage limit that rejected the request. */
    readonly rejectReason?: string;
    /** v2 402/429 with reject_reason 'inflight_limit'. */
    readonly maxInflightRequests?: number;
    /** Polling: why an async generation failed (e.g. 'content_policy_violation'). */
    readonly failureReason?: string;
    /** Parsed response body, when there was one. */
    readonly body?: unknown;
    /**
     * A client-side classification of the failure: a network error code when no
     * response arrived ('ECONNRESET', 'ETIMEDOUT', ...), or 'ERESPONSETOOLARGE' /
     * 'EDRYRUNIGNORED' / 'EINVALIDARGUMENT' (waitForGeneration argument checks; and a network code from a failed body read) when a
     * response did arrive. Not an HTTP status; see `status` for that.
     */
    readonly code?: string;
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
    readonly possiblyBilled: boolean;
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
    readonly resumable: boolean;
    /** The generation this error concerns (polling, or a dry run that was really run). */
    readonly generationId?: string;
    /**
     * Polling: the status string of a generation that finished unsuccessfully
     * ('failed'). Set only when the API reported it, so a failed generation is
     * told apart from a poll that failed (which can be resumed) even when the
     * API sent no failure_reason.
     */
    readonly generationStatus?: string;
    /**
     * Code 'EDRYRUNIGNORED': the parsed response the API returned instead of a
     * price quote, so a caller can still save or list what was billed.
     */
    readonly result?: unknown;
    constructor(message: string, details?: {
        status?: number;
        rejectReason?: string;
        maxInflightRequests?: number;
        failureReason?: string;
        body?: unknown;
        code?: string;
        possiblyBilled?: boolean;
        resumable?: boolean;
        generationId?: string;
        generationStatus?: string;
        result?: unknown;
        cause?: unknown;
    });
}
/**
 * Ideogram API wrapper class.
 * Supports all Ideogram generation and manipulation operations.
 */
export declare class IdeogramAPI {
    private apiKey;
    private baseUrl;
    private logger;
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
    constructor(apiKey: string, baseUrl?: string, logLevel?: string);
    /**
     * Verify API key is set.
     * @throws Error if API key is missing
     */
    private _verifyApiKey;
    /**
     * Make a multipart POST to a v1 endpoint. Kept for the v3 methods.
     *
     * @param endpoint - API endpoint path
     * @param formData - FormData object with request parameters
     * @returns API response
     * @throws IdeogramAPIError if request fails
     */
    private _makeRequest;
    /**
     * Make an HTTP request to the Ideogram API (JSON, multipart, or GET).
     * Handles size limits, response Content-Type validation and error mapping.
     */
    private _request;
    /** Load a path-or-Buffer image input. */
    private _loadImage;
    /** Load a list of path-or-Buffer image inputs; an empty list loads as undefined. */
    private _loadImages;
    /** Load a list of path-or-Buffer MP3/WAV inputs; an empty list loads as undefined. */
    private _loadAudios;
    /** Query string for a v2 call. */
    private _v2Query;
    /** Log the outcome of a v2 call without assuming its shape. */
    private _logV2Result;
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
    generate(params: GenerateParams): Promise<GenerationResponse>;
    /**
     * Edit (inpaint) an image with Ideogram 3.0: repaint the masked region from a prompt.
     *
     * Changed in 3.0: posts to POST /v2/image/inpaint/ideogram-3 (multipart). 2.x
     * called /v1/ideogram-v3/edit, which Ideogram deprecated on 2026-04-29. The
     * response is now a V2GenerationResponse (generation_id, seed, data; no
     * `created`), and dryRun, async, webhookUrl, enableCopyrightDetection and
     * styleReferenceImages are accepted. The 2.x uppercase values ('AUTO',
     * 'DEFAULT', 'GENERAL', preset names) are sent lowercase, which v2 requires.
     * colorPalette and renderingSpeed 'FLASH' have no v2 equivalent and throw.
     *
     * @param params - Edit parameters; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise an EditResponse: `data` holds the edited images
     *   when synchronous; with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image or mask is missing, or a 2.x-only value (colorPalette, renderingSpeed 'FLASH') is passed
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const response = await api.edit({
     *   prompt: 'Change the sky to golden hour',
     *   image: './photo.jpg',
     *   mask: './mask.png' // black = repaint
     * });
     */
    edit(params: EditParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    edit(params: EditParams & {
        dryRun?: false;
    }): Promise<EditResponse>;
    edit(params: EditParams): Promise<EditResponse | PriceQuote>;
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
    remix(params: RemixParams): Promise<GenerationResponse>;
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
    reframe(params: ReframeParams): Promise<GenerationResponse>;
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
    replaceBackground(params: ReplaceBackgroundParams): Promise<GenerationResponse>;
    /**
     * Upscale an image 2x, 4x or 8x with Ideogram's v2 upscaler
     * (POST /v2/image/upscale/auto; Ideogram picks the model per request).
     *
     * Changed in 2.0: 1.x called the v1 /upscale endpoint, which Ideogram has
     * retired (every request answered 400 "The selected model version is no
     * longer supported", 2026-11-22). The v2 upscaler takes no prompt,
     * resemblance, detail, magic prompt or image count; passing one of those
     * throws, since the API would otherwise ignore it without a word.
     *
     * @param params - Image and options; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise an UpscaleResponse: `data` holds the upscaled image
     *   when synchronous; with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if a 1.x-only field (prompt, resemblance, detail, magicPromptOption, numImages) is passed or the image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.upscale({ image: './low_res.jpg', upscaleFactor: 'x4' });
     * console.log(res.width, res.height, extractImageUrls(res));
     */
    upscale(params: UpscaleParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscale(params: UpscaleParams & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscale(params: UpscaleParams): Promise<UpscaleResponse | PriceQuote>;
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
    describe(params: DescribeParams): Promise<DescribeResponse>;
    /**
     * Generate images with Ideogram 4.0 (JSON body).
     *
     * @param params - Generation parameters; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the images
     *   when synchronous; with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateV4({ prompt: 'A lighthouse at dawn', resolution: '2048x2048' });
     * const quote = await api.generateV4({ prompt: 'A lighthouse at dawn', dryRun: true });
     */
    generateV4(params: GenerateV4Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateV4(params: GenerateV4Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateV4(params: GenerateV4Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Generate images on a transparent background with Ideogram 4.0 (PNG with alpha).
     *
     * @param params - GenerateV4TransparentParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateV4Transparent({ prompt: 'A cartoon fox mascot', outputResolution: '2k' });
     */
    generateV4Transparent(params: GenerateV4TransparentParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateV4Transparent(params: GenerateV4TransparentParams & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateV4Transparent(params: GenerateV4TransparentParams): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Generate images with a custom Ideogram 4.0 model.
     *
     * @param params - GenerateV4CustomParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if customModelUri is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateV4Custom({
     *   prompt: 'Product shot',
     *   customModelUri: 'model/my-model/version/1',
     * });
     */
    generateV4Custom(params: GenerateV4CustomParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateV4Custom(params: GenerateV4CustomParams & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateV4Custom(params: GenerateV4CustomParams): Promise<V2GenerationResponse | PriceQuote>;
    /** Shared body of the 4.5 and 4.6 generate methods (identical fields, different endpoints). */
    private _generateV4x;
    /**
     * Generate with Ideogram 4.5, or edit source images with a prompt (multipart).
     * With `images`, the first image is edited and the rest are references;
     * `mask` marks the area to edit (black = edit, white = keep); the API does not reliably
     * confine the edit to that area, so check the result.
     *
     * @param params - GenerateV45Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateV45({ prompt: 'A poster that says OPEN LATE', quality: 'high' });
     * const edit = await api.generateV45({ prompt: 'Make it night', images: ['./street.jpg'] });
     */
    generateV45(params: GenerateV45Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateV45(params: GenerateV45Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateV45(params: GenerateV45Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Generate with Ideogram 4.6, or edit source images with a prompt (multipart).
     * Same fields as generateV45. 4.6 renders up to 4096x4096, adds the
     * 'auto_2k' / 'auto_4k' sizes, and runs 'very_low' quality without source images.
     *
     * @param params - GenerateV46Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateV46({ prompt: 'A poster that says OPEN LATE', size: 'auto_4k' });
     */
    generateV46(params: GenerateV46Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateV46(params: GenerateV46Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateV46(params: GenerateV46Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Generate with the model Ideogram picks for the request (multipart).
     * Accepts optional source images to edit. Does not support webhooks.
     * `styleType` and `colorPalette` narrow the choice to models that support
     * them, and cannot be combined with source images.
     *
     * @param params - GenerateAutoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.generateAuto({ prompt: 'A watercolor map of Lisbon', aspectRatio: '16x9' });
     * const styled = await api.generateAuto({ prompt: 'A logo', styleType: 'design', colorPalette: 'ember' });
     */
    generateAuto(params: GenerateAutoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateAuto(params: GenerateAutoParams & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    generateAuto(params: GenerateAutoParams): Promise<V2GenerationResponse | PriceQuote>;
    /** Shared body of the 4.5 and 4.6 precise-edit methods (identical fields, different endpoints). */
    private _preciseEditV4x;
    /**
     * Precise edit with Ideogram 4.5: the result keeps the input image's exact
     * width and height, and unchanged pixels are copied from it. Editing the
     * whole image is bounded by 2048x2048 pixels; a larger image comes back
     * scaled down unless `contextWindow` confines the edit to a region.
     * `contextWindow` defaults to 'auto' (a region around the mask; without a
     * mask the whole image is edited).
     *
     * @param params - PreciseEditV45Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.preciseEditV45({
     *   prompt: 'Add round black sunglasses.',
     *   image: './photo_8k.png',
     *   mask: './mask_8k.png',
     * });
     */
    preciseEditV45(params: PreciseEditV45Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    preciseEditV45(params: PreciseEditV45Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    preciseEditV45(params: PreciseEditV45Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Precise edit with Ideogram 4.6. Same fields as preciseEditV45; the whole-
     * image bound is 4096x4096 pixels (2048x2048 at 'very_low'), and an image
     * over 2048x2048 bills at the 4K price except at 'very_low'.
     *
     * @param params - PreciseEditV46Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const res = await api.preciseEditV46({ prompt: 'Add a red scarf.', image: './photo_4k.png' });
     */
    preciseEditV46(params: PreciseEditV46Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    preciseEditV46(params: PreciseEditV46Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    preciseEditV46(params: PreciseEditV46Params): Promise<V2GenerationResponse | PriceQuote>;
    /** POST to an always-async endpoint and log the acknowledgement or quote. */
    private _submitAsync;
    /**
     * Generate SVG artwork with Ideogram Vector 1 (multipart). Always
     * asynchronous: resolves to a `generation_id`; retrieve the SVGs with
     * waitForGeneration, then extractSvgUrls.
     *
     * @param params - GenerateSvgParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.generateSvg({ prompt: 'A flat fox logo', useGradient: false });
     * const done = await api.waitForGeneration(ack.generation_id);
     * const urls = extractSvgUrls(done);
     */
    generateSvg(params: GenerateSvgParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateSvg(params: GenerateSvgParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    generateSvg(params: GenerateSvgParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Text to video with MiniMax H3 (JSON). Resolves to a `generation_id`;
     * retrieve the video with waitForGeneration, then extractVideoUrls.
     *
     * @param params - MinimaxH3TextToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.minimaxH3TextToVideo({ prompt: 'A red fox in snow', duration: 5, resolution: '768P' });
     */
    minimaxH3TextToVideo(params: MinimaxH3TextToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    minimaxH3TextToVideo(params: MinimaxH3TextToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    minimaxH3TextToVideo(params: MinimaxH3TextToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Image to video with MiniMax H3 (multipart): animate `image` as the first
     * frame, optionally ending on `endImage`.
     *
     * @param params - MinimaxH3ImageToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image (the first frame) is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.minimaxH3ImageToVideo({ prompt: 'The camera pans right', image: './beach.png' });
     */
    minimaxH3ImageToVideo(params: MinimaxH3ImageToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    minimaxH3ImageToVideo(params: MinimaxH3ImageToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    minimaxH3ImageToVideo(params: MinimaxH3ImageToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Reference to video with MiniMax H3 (multipart). Address references in the
     * prompt by position: "Image 1", "Audio 1". Audio needs a reference image.
     *
     * @param params - MinimaxH3ReferenceToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.minimaxH3ReferenceToVideo({
     *   prompt: 'Image 1 walks through a snowy forest',
     *   referenceImages: ['./character.png'],
     * });
     */
    minimaxH3ReferenceToVideo(params: MinimaxH3ReferenceToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    minimaxH3ReferenceToVideo(params: MinimaxH3ReferenceToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    minimaxH3ReferenceToVideo(params: MinimaxH3ReferenceToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Text to video with Seedance 2.5 (JSON), up to 1080p and 30 seconds.
     * `generateAudio`: Ideogram's docs say audio roughly doubles the cost; at 480p / 4 s it did not
     * change the quote or the bill (2026-11-22). Run `dryRun` to see the price.
     *
     * @param params - Seedance25TextToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const quote = await api.seedance25TextToVideo({ prompt: 'A red fox in snow', resolution: '1080p', dryRun: true });
     */
    seedance25TextToVideo(params: Seedance25TextToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance25TextToVideo(params: Seedance25TextToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance25TextToVideo(params: Seedance25TextToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Image to video with Seedance 2.5 (multipart): animate `image` as the first
     * frame, optionally ending on `endImage`.
     *
     * @param params - Seedance25ImageToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image (the first frame) is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.seedance25ImageToVideo({ prompt: 'Waves roll in', image: './beach.png' });
     */
    seedance25ImageToVideo(params: Seedance25ImageToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance25ImageToVideo(params: Seedance25ImageToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance25ImageToVideo(params: Seedance25ImageToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Reference to video with Seedance 2.5 (multipart). Needs at least one
     * reference image; address references as "[Image1]".
     *
     * @param params - Seedance25ReferenceToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.seedance25ReferenceToVideo({
     *   prompt: '[Image1] walks toward the camera',
     *   referenceImages: ['./character.png'],
     * });
     */
    seedance25ReferenceToVideo(params: Seedance25ReferenceToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance25ReferenceToVideo(params: Seedance25ReferenceToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance25ReferenceToVideo(params: Seedance25ReferenceToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /** Throw unless exactly one of an uploaded image and an asset identifier is given. */
    private _oneSource;
    /**
     * A synchronous v2 request that fails after Ideogram started streaming the
     * answer comes back as HTTP 200 with `{ error, status_code }` and no
     * generation_id (documented for remove-background; checked on every
     * synchronous image endpoint, since such a body is never a success).
     * Throws a possibly-billed IdeogramAPIError for it.
     */
    private _assertNotStreamFailure;
    /** Throw when a required image input is missing. */
    private _requireImage;
    /** POST a multipart form to a sync-capable v2 image endpoint and log the outcome. */
    private _postImageForm;
    /**
     * Shared body of the four remix methods: checks and loads the source (an
     * upload or, on 4.5 / 4.6, an asset identifier), then posts the
     * model-specific fields.
     */
    private _remixV2;
    /** Fields remix 4.5 and 4.6 share. */
    private _remixV4xFields;
    /**
     * Remix an image with Ideogram 4.6 (multipart): transform `image` (or an
     * existing asset) guided by the prompt, optionally bringing in up to four
     * reference images. `size` 'source' (default) keeps the source shape at 2K,
     * 'source_4k' at 4K, or give an exact 'WIDTHxHEIGHT'. There is no magic prompt.
     *
     * @param params - RemixV46Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error unless exactly one of image and imageAssetIdentifier is given, or if both referenceImages and
     *   referenceImageAssetIdentifiers are given
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.remixV46({ prompt: 'As a watercolor', image: './photo.jpg', imageWeight: 60 });
     */
    remixV46(params: RemixV46Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    remixV46(params: RemixV46Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    remixV46(params: RemixV46Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Remix an image with Ideogram 4.5 (multipart). Same fields as remixV46;
     * `size` is 'source' or a supported Ideogram 4.5 size.
     *
     * @param params - RemixV45Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error unless exactly one of image and imageAssetIdentifier is given, or if both referenceImages and
     *   referenceImageAssetIdentifiers are given
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.remixV45({ prompt: 'Make it night', image: './street.jpg', quality: 'medium' });
     */
    remixV45(params: RemixV45Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    remixV45(params: RemixV45Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    remixV45(params: RemixV45Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Remix an image with Ideogram 4.0 (multipart). Omit `resolution` to keep the source's shape.
     *
     * @param params - RemixV4Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing, or if imageAssetIdentifier is passed (this endpoint takes an uploaded image only)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.remixV4({ prompt: 'Neon style', image: './photo.jpg', renderingSpeed: 'turbo' });
     */
    remixV4(params: RemixV4Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    remixV4(params: RemixV4Params & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    remixV4(params: RemixV4Params): Promise<V2GenerationResponse | PriceQuote>;
    /**
     * Remix an image with the model Ideogram picks (multipart). The image is
     * used for this request only. Palettes, style codes, presets and non-auto
     * style types work at resolution tier 1k only.
     *
     * @param params - RemixAutoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2GenerationResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing, or if imageAssetIdentifier is passed (this endpoint takes an uploaded image only)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.remixAuto({ prompt: 'As a travel poster', image: './photo.jpg', stylePreset: 'travel_poster' });
     */
    remixAuto(params: RemixAutoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    remixAuto(params: RemixAutoParams & {
        dryRun?: false;
    }): Promise<V2GenerationResponse>;
    remixAuto(params: RemixAutoParams): Promise<V2GenerationResponse | PriceQuote>;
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
    describeV4(params: DescribeV4Params): Promise<DescribeV4Response>;
    /**
     * Remove the background and return the foreground as a transparent PNG (multipart).
     * Synchronous by default; `async: true` returns a generation_id to poll. No webhook.
     *
     * A synchronous request that fails after the response started streaming
     * answers HTTP 200 with `{ error, status_code }`; this throws an
     * IdeogramAPIError for it (possiblyBilled true, code 'ESTREAMFAILED'; `status` stays 200,
     * the body's status_code is in the message and on `error.body`). Every synchronous
     * image method added in 3.0, and edit(), applies the same check.
     *
     * @param params - RemoveBackgroundParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a RemoveBackgroundResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.removeBackground({ image: './product.jpg' });
     */
    removeBackground(params: RemoveBackgroundParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    removeBackground(params: RemoveBackgroundParams & {
        dryRun?: false;
    }): Promise<RemoveBackgroundResponse>;
    removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResponse | PriceQuote>;
    /**
     * Remove a masked object (multipart). Always asynchronous. The mask is
     * WHITE where to remove (>= 128): the opposite of edit()'s black-to-repaint mask.
     *
     * @param params - RemoveObjectParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image or mask is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.removeObject({ image: './street.jpg', mask: './car_mask.png' });
     * const done = await api.waitForGeneration(ack.generation_id);
     */
    removeObject(params: RemoveObjectParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    removeObject(params: RemoveObjectParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    removeObject(params: RemoveObjectParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Rebuild the background as the setting in `backgroundReference`, with
     * Ideogram 4.5 (multipart). People in the source are kept; people in the
     * reference are left out. Always asynchronous.
     *
     * @param params - ReplaceBackgroundV45Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image or backgroundReference is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.replaceBackgroundV45({ image: './portrait.jpg', backgroundReference: './cafe.jpg' });
     */
    replaceBackgroundV45(params: ReplaceBackgroundV45Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    replaceBackgroundV45(params: ReplaceBackgroundV45Params & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    replaceBackgroundV45(params: ReplaceBackgroundV45Params): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Replace the background from a prompt with GPT Image 2 (multipart), keeping
     * the detected foreground; no mask. Always asynchronous.
     *
     * @param params - ReplaceBackgroundGptImage2Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.replaceBackgroundGptImage2({ image: './product.png', prompt: 'A marble countertop' });
     */
    replaceBackgroundGptImage2(params: ReplaceBackgroundGptImage2Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    replaceBackgroundGptImage2(params: ReplaceBackgroundGptImage2Params & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    replaceBackgroundGptImage2(params: ReplaceBackgroundGptImage2Params): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Expand an image to a new aspect ratio with Nano Banana 2 (multipart).
     * Always asynchronous; the acknowledgement also carries the seed and output size.
     * `aspectRatio` is written 'W:H' ('16:9'), not '16x9'.
     *
     * @param params - ReframeNanoBanana2Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a ReframeNanoBanana2Response: the generation_id plus the seed and output size
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image or aspectRatio is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.reframeNanoBanana2({ image: './square.png', aspectRatio: '16:9' });
     */
    reframeNanoBanana2(params: ReframeNanoBanana2Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    reframeNanoBanana2(params: ReframeNanoBanana2Params & {
        dryRun?: false;
    }): Promise<ReframeNanoBanana2Response>;
    reframeNanoBanana2(params: ReframeNanoBanana2Params): Promise<ReframeNanoBanana2Response | PriceQuote>;
    /** Shared body of the model upscalers: image check, the model's fields, the request. */
    private _upscaleModel;
    /**
     * Upscale by regenerating at a higher tier with Nano Banana Pro ('1K', '2K' default, '4K').
     *
     * @param params - UpscaleNanoBananaProParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleNanoBananaPro({ image: './photo.jpg', resolutionTier: '4K' });
     */
    upscaleNanoBananaPro(params: UpscaleNanoBananaProParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleNanoBananaPro(params: UpscaleNanoBananaProParams & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleNanoBananaPro(params: UpscaleNanoBananaProParams): Promise<UpscaleResponse | PriceQuote>;
    /**
     * Creative upscale (x2, x4, x8) with Topaz Bloom 2, optionally prompt-guided.
     *
     * @param params - UpscaleTopazBloom2Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazBloom2({ image: './sketch.png', upscaleFactor: 'x4', creativity: 5 });
     */
    upscaleTopazBloom2(params: UpscaleTopazBloom2Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazBloom2(params: UpscaleTopazBloom2Params & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazBloom2(params: UpscaleTopazBloom2Params): Promise<UpscaleResponse | PriceQuote>;
    /** Topaz face-recovery, sharpen and denoise fields (Redefine, Standard V2, Text Refine). */
    private _topazFaceFields;
    /**
     * Creative upscale (x2, x4, x8) with Topaz Redefine, guided by a prompt or `autoprompt`.
     *
     * @param params - UpscaleTopazRedefineParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazRedefine({ image: './old.jpg', autoprompt: true, texture: 2 });
     */
    upscaleTopazRedefine(params: UpscaleTopazRedefineParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazRedefine(params: UpscaleTopazRedefineParams & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazRedefine(params: UpscaleTopazRedefineParams): Promise<UpscaleResponse | PriceQuote>;
    /**
     * Upscale (x2, x4, x8) with Topaz Standard V2; no prompt.
     *
     * @param params - UpscaleTopazStandard2Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazStandard2({ image: './photo.jpg', upscaleFactor: 'x2', denoise: 0.3 });
     */
    upscaleTopazStandard2(params: UpscaleTopazStandard2Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazStandard2(params: UpscaleTopazStandard2Params & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazStandard2(params: UpscaleTopazStandard2Params): Promise<UpscaleResponse | PriceQuote>;
    /**
     * Upscale (x2, x4, x8) with Topaz Text Refine; same fields as Standard V2.
     *
     * @param params - UpscaleTopazTextRefineParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazTextRefine({ image: './sign.jpg', upscaleFactor: 'x4' });
     */
    upscaleTopazTextRefine(params: UpscaleTopazTextRefineParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazTextRefine(params: UpscaleTopazTextRefineParams & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazTextRefine(params: UpscaleTopazTextRefineParams): Promise<UpscaleResponse | PriceQuote>;
    /** Fields Topaz Standard V2 and Text Refine share. */
    private _topazStandardFields;
    /**
     * Upscale (x2, x4, x8) with Topaz Wonder 3.5; `enhancementStrength` sets how much detail is rebuilt.
     *
     * @param params - UpscaleTopazWonder35Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazWonder35({ image: './photo.jpg', enhancementStrength: 'low' });
     */
    upscaleTopazWonder35(params: UpscaleTopazWonder35Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazWonder35(params: UpscaleTopazWonder35Params & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazWonder35(params: UpscaleTopazWonder35Params): Promise<UpscaleResponse | PriceQuote>;
    /**
     * Upscale x2 or x4 with Topaz Wonder 4: denoise, deblur, fix compression
     * and recover faces in one pass. No x8; output at most 100 megapixels.
     *
     * @param params - UpscaleTopazWonder4Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a UpscaleResponse: `data` holds the result when synchronous;
     *   with `async: true` the same type without `data` (poll with waitForGeneration)
     * @throws Error if image is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved; code 'ESTREAMFAILED' for a failure the API reports as HTTP 200)
     *
     * @example
     * const res = await api.upscaleTopazWonder4({ image: './old.jpg', upscaleFactor: 'x4' });
     */
    upscaleTopazWonder4(params: UpscaleTopazWonder4Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    upscaleTopazWonder4(params: UpscaleTopazWonder4Params & {
        dryRun?: false;
    }): Promise<UpscaleResponse>;
    upscaleTopazWonder4(params: UpscaleTopazWonder4Params): Promise<UpscaleResponse | PriceQuote>;
    /**
     * Convert an image to SVG with Ideogram Vector 1 (multipart). Always
     * asynchronous: retrieve the SVG with waitForGeneration, then extractSvgUrls.
     * Pass exactly one of `image` and `imageAssetIdentifier`.
     *
     * @param params - VectorizeParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error unless exactly one of image and imageAssetIdentifier is given
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.vectorize({ image: './logo.png', mode: 'simple', useGradient: false });
     */
    vectorize(params: VectorizeParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    vectorize(params: VectorizeParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    vectorize(params: VectorizeParams): Promise<V2Acknowledgement | PriceQuote>;
    /** Shared body of the GPT Image 2.6 SVG methods (JSON, identical fields). */
    private _generateSvgGpt;
    /**
     * Generate SVG artwork from a prompt with GPT Image 2.6 Flare (JSON; text
     * only). Always asynchronous. `aspectRatio` is 'W:H' ('16:9'), at most 3:1.
     *
     * @param params - GenerateSvgGptParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.generateSvgGptImage26Flare({ prompt: 'A fox logo', quality: 'low' });
     */
    generateSvgGptImage26Flare(params: GenerateSvgGptParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateSvgGptImage26Flare(params: GenerateSvgGptParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    generateSvgGptImage26Flare(params: GenerateSvgGptParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Generate SVG artwork from a prompt with GPT Image 2.6 Sunburst. Same fields as the Flare method.
     *
     * @param params - GenerateSvgGptParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.generateSvgGptImage26Sunburst({ prompt: 'A sun icon', aspectRatio: '1:1' });
     */
    generateSvgGptImage26Sunburst(params: GenerateSvgGptParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    generateSvgGptImage26Sunburst(params: GenerateSvgGptParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    generateSvgGptImage26Sunburst(params: GenerateSvgGptParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Generate a video with Kling 4.0 (multipart), up to 1080p and 30 seconds.
     * `frames` (up to 10) set the timeline: the first opens, the last of two or
     * more closes. `referenceImages` (up to 10) are addressed as [Image1], ...
     *
     * Not mapped: the endpoint's description also mentions reference videos
     * ([Video1]) and stored assets by identifier, but its request schema (2026-12-15)
     * defines no field for either, so there is nothing to send them in.
     *
     * @param params - Kling4Params; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.kling4({ prompt: '[Image1] walks to the camera', referenceImages: ['./hero.png'], duration: 5 });
     */
    kling4(params: Kling4Params & {
        dryRun: true;
    }): Promise<PriceQuote>;
    kling4(params: Kling4Params & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    kling4(params: Kling4Params): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Text to video with Kling v3 Standard (JSON), 3-15 seconds.
     *
     * @param params - Kling3TextToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.kling3TextToVideo({ prompt: 'A red fox in snow', duration: 5, cfgScale: 0.6 });
     */
    kling3TextToVideo(params: Kling3TextToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    kling3TextToVideo(params: Kling3TextToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    kling3TextToVideo(params: Kling3TextToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Image to video with Kling v3 Standard (multipart): animate `image`,
     * optionally ending on `endImage`.
     *
     * @param params - Kling3ImageToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image (the first frame) is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.kling3ImageToVideo({ prompt: 'The camera pans right', image: './beach.png' });
     */
    kling3ImageToVideo(params: Kling3ImageToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    kling3ImageToVideo(params: Kling3ImageToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    kling3ImageToVideo(params: Kling3ImageToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Text to video with Seedance 2.0 (JSON), 480p or 720p, 4-15 seconds.
     *
     * @param params - Seedance2TextToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const quote = await api.seedance2TextToVideo({ prompt: 'A red fox in snow', dryRun: true });
     */
    seedance2TextToVideo(params: Seedance2TextToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance2TextToVideo(params: Seedance2TextToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance2TextToVideo(params: Seedance2TextToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Image to video with Seedance 2.0 (multipart). Unlike 2.5, takes an aspect ratio.
     *
     * @param params - Seedance2ImageToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws Error if image (the first frame) is missing
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.seedance2ImageToVideo({ prompt: 'Waves roll in', image: './beach.png' });
     */
    seedance2ImageToVideo(params: Seedance2ImageToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance2ImageToVideo(params: Seedance2ImageToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance2ImageToVideo(params: Seedance2ImageToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
    /**
     * Reference to video with Seedance 2.0 (multipart). Needs at least one
     * reference image; address references as "@Image1".
     *
     * @param params - Seedance2ReferenceToVideoParams; `dryRun: true` returns a PriceQuote
     * @returns With `dryRun: true`, a PriceQuote; otherwise a V2Acknowledgement holding the generation_id
     *   (always asynchronous: poll with waitForGeneration)
     * @throws IdeogramAPIError for an API or network failure (`possiblyBilled` says whether money may have moved)
     *
     * @example
     * const ack = await api.seedance2ReferenceToVideo({ prompt: '@Image1 waves', referenceImages: ['./hero.png'] });
     */
    seedance2ReferenceToVideo(params: Seedance2ReferenceToVideoParams & {
        dryRun: true;
    }): Promise<PriceQuote>;
    seedance2ReferenceToVideo(params: Seedance2ReferenceToVideoParams & {
        dryRun?: false;
    }): Promise<V2Acknowledgement>;
    seedance2ReferenceToVideo(params: Seedance2ReferenceToVideoParams): Promise<V2Acknowledgement | PriceQuote>;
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
    getGeneration(generationId: string, options?: {
        timeoutMs?: number;
    } | null): Promise<GenerationStatus>;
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
    waitForGeneration(generationId: string, options?: WaitForGenerationOptions | null): Promise<GenerationStatus>;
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
    setLogLevel(level: string): void;
}
/**
 * Extract image URLs from Ideogram API response.
 * Works with all endpoint responses that return image data.
 *
 * @param response - Ideogram API response
 * @returns Array of image objects with URLs and metadata
 *
 * @example
 * const images = extractImages(response);
 * // [{ url: 'https://...', prompt: '...', resolution: '1024x1024', ... }]
 */
export declare function extractImages(response: GenerationResponse): ImageData[];
export declare function extractImages(response: V2GenerationResponse): GeneratedImage[];
export declare function extractImages(response: GenerationStatus): GenerationDataItem[];
export declare function extractImages(response: UpscaleResponse): UpscaledImage[];
export declare function extractImages(response: GenerationResponse | V2GenerationResponse | GenerationStatus | UpscaleResponse): unknown[];
/**
 * Collect the downloadable URLs from any generation response.
 * Skips images that failed safety checks (their `url` is empty) and
 * non-image items from a polled generation.
 *
 * @example
 * const urls = extractImageUrls(await api.generateV4({ prompt: 'a cat' }));
 */
export declare function extractImageUrls(response: GenerationResponse | V2GenerationResponse | GenerationStatus | UpscaleResponse): string[];
/**
 * Collect the video URLs from a completed generation (object_type
 * 'video.generation'). Video endpoints are always asynchronous, so this takes
 * the GenerationStatus from getGeneration / waitForGeneration.
 *
 * @example
 * const ack = await api.seedance25TextToVideo({ prompt: 'a fox in snow' });
 * const urls = extractVideoUrls(await api.waitForGeneration(ack.generation_id));
 */
export declare function extractVideoUrls(response: GenerationStatus): string[];
/**
 * Collect the SVG URLs from a completed generation (object_type 'svg.generation').
 *
 * @example
 * const ack = await api.generateSvg({ prompt: 'a fox logo' });
 * const urls = extractSvgUrls(await api.waitForGeneration(ack.generation_id));
 */
export declare function extractSvgUrls(response: GenerationStatus): string[];
/**
 * Type guard: true when a v2 call returned a dry-run PriceQuote.
 *
 * @example
 * const res = await api.generateV45({ prompt, dryRun });
 * if (isPriceQuote(res)) console.log(res.usd_micros / 1e6);
 */
export declare function isPriceQuote(value: unknown): value is PriceQuote;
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
export declare function extractDescriptions(response: DescribeResponse): string[];
export default IdeogramAPI;
export type { GenerateParams, EditParams, RemixParams, ReframeParams, ReplaceBackgroundParams, UpscaleParams, UpscaleFactor, UpscaleResponse, UpscaledImage, DescribeParams, BaseGenerationParams, GenerationResponse, DescribeResponse, ImageData, Description, RenderingSpeed, MagicPromptOption, StyleType, DescribeModelVersion, ColorPalette, ColorPalettePreset, CustomColorPalette, OpenString, MagicPromptMode, RenderingSpeedV4, QualityV45, BackgroundV45, OutputResolutionTier, AutoResolutionTier, ImageSizeV46, AutoStyleType, V2ColorPalettePreset, V2ColorPalette, ImageInput, AudioInput, AssetType, AssetIdentifier, V2RequestOptions, V2CommonParams, V2DeliveryParams, GenerateV4Params, GenerateV4TransparentParams, GenerateV4CustomParams, GenerateV45Params, GenerateV46Params, GenerateAutoParams, PreciseEditV45Params, PreciseEditV46Params, SvgQuality, GenerateSvgParams, MinimaxH3AspectRatio, MinimaxH3Resolution, MinimaxH3PromptExpansionMode, Seedance25AspectRatio, Seedance25Resolution, VideoBaseParams, MinimaxH3TextToVideoParams, MinimaxH3ImageToVideoParams, MinimaxH3ReferenceToVideoParams, Seedance25TextToVideoParams, Seedance25ImageToVideoParams, Seedance25ReferenceToVideoParams, StyleTypeV2, RemixV45Params, RemixV46Params, RemixV4Params, RemixAutoParams, DescribeV4Params, DescribeV4Response, V4JsonPrompt, RemoveBackgroundParams, RemoveObjectParams, ReplaceBackgroundV45Params, ReplaceBackgroundGptImage2Params, NanoBanana2AspectRatio, ReframeNanoBanana2Params, ReframeNanoBanana2Response, EditResponse, RemoveBackgroundResponse, RemovedBackgroundImage, UpscaleNanoBananaProParams, UpscaleTopazBloom2Params, UpscaleTopazRedefineParams, UpscaleTopazStandard2Params, UpscaleTopazTextRefineParams, UpscaleTopazWonder35Params, UpscaleTopazWonder4Params, VectorizeParams, GenerateSvgGptParams, Kling4Params, Kling3TextToVideoParams, Kling3ImageToVideoParams, Seedance2Resolution, Seedance2TextToVideoParams, Seedance2ImageToVideoParams, Seedance2ReferenceToVideoParams, V2Acknowledgement, GenerationKind, GeneratedImage, V2GenerationResponse, PriceQuote, GenerationStatusValue, GenerationDataItem, VideoGenerationItem, SvgGenerationItem, GenerationStatus, WaitForGenerationOptions, GenerationRejectReason, V2OperationKey, ValidationResult, ValidationParams, OperationConstraint, OperationConstraints, OperationKey, } from './types/index.js';
//# sourceMappingURL=api.d.ts.map