/**
 * v2 CLI execution: the code behind the Ideogram 4.x / auto / SVG / video
 * commands, split out of cli.ts so tests can import it. Importing this module
 * has no side effects (cli.ts owns `program.parse` and `process.exit` at load).
 */
import path from 'path';
import fs from 'fs/promises';
import { IdeogramAPI, IdeogramAPIError, isPriceQuote, BILLING_NOTE } from './api.js';
import { sanitizeServerText, serverText, discardFile, MAX_TIMER_MS } from './http.js';
import { getIdeogramApiKey, V2_LIMITS, validateV2Params, assertColorPalette, parseContextWindow, preciseEditBounds, } from './config.js';
import { saveImage, saveMetadata, generateFilename, ensureDirectory, createSpinner, claimPath, } from './cli-io.js';
import { setLogLevel, downloadBuffer, downloadToFile, getImageDimensions, validateImagePath, toError, } from './utils.js';
/**
 * Message for a failed command. Network errors can arrive with a bare
 * message ("fetch failed", "Error") and the real reason on `cause`, so append
 * the cause's message when the error's own text does not already carry it, and
 * the error code (its own, else the cause's) when there is one.
 */
export function describeError(err) {
    const cause = err.cause;
    let message = err.message || 'Unknown error';
    if (typeof cause?.message === 'string' && cause.message && !message.includes(cause.message)) {
        message = `${message}: ${cause.message}`;
    }
    const rawCode = err.code ?? cause?.code;
    const code = typeof rawCode === 'string' && rawCode && !message.includes(rawCode) ? ` [${rawCode}]` : '';
    // An API error can carry server text (ids, messages): flatten it, so a line break the server
    // chose cannot forge an output line. Client-side errors (missing key, validation) are ours and
    // some are deliberately multi-line, so they keep LF (62d0515 collapsed the missing-key help).
    return sanitizeServerText(`${message}${code}`, { keepNewlines: !(err instanceof IdeogramAPIError) });
}
/** What an id must look like before it is pasted into a shell command: URL-safe base64, which is what Ideogram returns. */
const SAFE_GENERATION_ID = /^[A-Za-z0-9_-]{1,128}$/;
const GENERATION_ID_PLACEHOLDER = 'ideogram get-generation <generation-id> --wait';
/**
 * The command that retrieves a generation. IDs are URL-safe base64, so about
 * 1 in 64 starts with '-', which commander would read as an option; such an
 * ID goes after `--` (found live 2026-11-22: -uaWvHfERk65rkfjaocs9w).
 *
 * The id comes from the server, and the command is meant to be pasted into a
 * shell (CWE-78). An id that is not 1-128 characters of A-Z a-z 0-9 _ - is never
 * interpolated: the placeholder command comes back instead, and the caller prints
 * the id on its own line (see generationIdLine).
 */
export function getGenerationCommand(generationId) {
    // Defensive: an id that is not a string (a malformed response) must not crash the report.
    if (typeof generationId !== 'string' || !SAFE_GENERATION_ID.test(generationId)) {
        return GENERATION_ID_PLACEHOLDER;
    }
    return generationId.startsWith('-')
        ? `ideogram get-generation --wait -- ${generationId}`
        : `ideogram get-generation ${generationId} --wait`;
}
/**
 * The line that names a generation id the placeholder command could not carry:
 * the id, sanitized, on its own line. Empty when the id went into the command itself.
 */
function generationIdLine(generationId) {
    return getGenerationCommand(generationId) === GENERATION_ID_PLACEHOLDER && typeof generationId === 'string' && generationId !== ''
        ? `  Generation id: ${sanitizeServerText(generationId)}\n`
        : '';
}
/** Print "Check on it with: <command>", plus the id's own line when the command holds a placeholder. */
function printCheckOnIt(generationId) {
    console.log(`Check on it with: ${getGenerationCommand(generationId)}`);
    const line = generationIdLine(generationId);
    if (line)
        console.log(line.trimEnd());
}
/**
 * Whether the CLI adds the billing line after an error. Only for an error that
 * may have been billed (`possiblyBilled`) and whose message does not already end
 * with BILLING_NOTE. Not for a non-resumable polling error (one carrying a
 * generationId) with status 400, 404, 410 or 422: the id was never seen to be
 * submitted by this call, so the line would claim a charge nothing shows.
 */
export function shouldAppendBillingNote(err, options = {}) {
    if (err.possiblyBilled !== true || (err.message ?? '').endsWith(BILLING_NOTE))
        return false;
    // A wait this invocation started was preceded by its own submit: the id was seen submitted.
    const neverSeenSubmitted = options.submittedHere !== true &&
        err.resumable !== true &&
        typeof err.generationId === 'string' &&
        (err.status === 400 || err.status === 404 || err.status === 410 || err.status === 422);
    return !neverSeenSubmitted;
}
/**
 * Print a failed command's error, and for a polling failure that carries a
 * generation id the hint to pick it up: with the key hint for a 401/403 (chosen
 * from the status, whatever `resumable` says), the plain resume command for a
 * resumable failure. Otherwise the billing note when shouldAppendBillingNote
 * says so. A generation the API reported as failed, or a 404, has nothing to resume.
 *
 * `submittedHere`: this invocation submitted the generation itself and the error
 * comes from the wait that followed (--async --wait). A 400/404/410/422 poll then
 * still gets the billing line, worded as "this command submitted it", because the
 * submit is what may have been billed. A direct get-generation never sets it.
 */
export function reportCommandError(err, options = {}) {
    const described = describeError(err);
    console.error(`\n✗ Error: ${described}\n`);
    const id = typeof err.generationId === 'string' && err.generationId !== '' ? err.generationId : undefined;
    if (id !== undefined && (err.status === 401 || err.status === 403)) {
        console.error(`  The generation may still complete. Fix the API key, then resume with: ${getGenerationCommand(id)}\n${generationIdLine(id)}`);
    }
    else if (id !== undefined && err.resumable === true) {
        console.error(`  The generation may still complete. Resume with: ${getGenerationCommand(id)}\n${generationIdLine(id)}`);
    }
    else if (shouldAppendBillingNote(err, options)) {
        console.error(options.submittedHere
            ? `  This command submitted the generation, so it may have been billed. Check your usage before retrying.\n`
            : `  ${BILLING_NOTE}\n`);
    }
}
/**
 * Fetch image bytes from a URL with SSRF protection on the URL and every
 * redirect. 200MB cap: 8k transparent PNGs can be large.
 */
export async function fetchImage(url) {
    return downloadBuffer(url, { maxBytes: 200 * 1024 * 1024, timeoutMs: 60000 });
}
// ==================== v2 EXECUTION ====================
/**
 * Parse an optional integer CLI value, rejecting non-integers rather than sending NaN.
 * `min` and `max`, when given, also reject integers outside them.
 */
export function parseIntOption(name, value, min, max) {
    if (value === undefined)
        return undefined;
    if (!/^-?\d+$/.test(value.trim())) {
        throw new Error(`${name} must be an integer (got '${value}')`);
    }
    const n = Number(value);
    if (min !== undefined && n < min) {
        throw new Error(`${name} must be at least ${min} (got '${value}')`);
    }
    if (max !== undefined && n > max) {
        throw new Error(`${name} must be at most ${max} (got '${value}')`);
    }
    return n;
}
/** Parse an optional decimal CLI value (fractions allowed), rejecting anything that is not a finite number. */
export function parseNumberOption(name, value) {
    if (value === undefined)
        return undefined;
    const trimmed = value.trim();
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(trimmed)) {
        throw new Error(`${name} must be a number (got '${value}')`);
    }
    return Number(trimmed);
}
/** Parse --color-palette: a preset name, or a JSON `{ name }` / `{ members }` object. */
export function parseColorPalette(value) {
    if (value === undefined)
        return undefined;
    if (!value.trim().startsWith('{'))
        return value;
    let parsed;
    try {
        parsed = JSON.parse(value);
    }
    catch (error) {
        throw new Error(`--color-palette is not valid JSON: ${toError(error).message}`, { cause: error });
    }
    assertColorPalette(parsed);
    return parsed;
}
/** Parse --asset values of the form TYPE:ID or TYPE:ID:COLLECTION. */
export function parseAssets(values) {
    if (!values || values.length === 0)
        return undefined;
    return values.map((spec) => {
        const parts = spec.split(':');
        if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) {
            throw new Error(`--asset '${spec}' must be TYPE:ID or TYPE:ID:COLLECTION`);
        }
        const [asset_type, asset_id, collection_id] = parts;
        return collection_id ? { asset_type, asset_id, collection_id } : { asset_type, asset_id };
    });
}
/** Per-file size limit for a v2 operation's image uploads. */
function maxImageBytesFor(operation) {
    const L = V2_LIMITS;
    if (operation.startsWith('precise-edit'))
        return L.preciseEdit.maxFileBytes;
    if (operation === 'generate-auto')
        return L.auto.maxFileBytes;
    if (operation === 'generate-v45' || operation === 'generate-v46')
        return L.v45.maxFileBytes;
    if (operation === 'generate-svg')
        return L.svgMaxFileBytes;
    if (operation === 'upscale-auto')
        return L.upscale.maxFileBytes;
    if (operation.startsWith('minimax-h3-'))
        return L.minimaxH3.maxFileBytes;
    if (operation === 'inpaint-v3')
        return L.inpaint.maxFileBytes;
    if (operation === 'describe-v4')
        return L.describeV4.maxFileBytes;
    if (operation === 'remove-background')
        return L.removeBackground.maxFileBytes;
    // Every other new operation documents 50MB per file (remix 4.5 / 4.6 document none; 50MB assumed).
    if (!operation.startsWith('seedance-2-5-'))
        return 50 * 1024 * 1024;
    return L.seedance25.maxFileBytes;
}
/** fs.stat for an input file, with the library's messages for a missing or unreadable file. */
async function statInput(file, kind) {
    try {
        return await fs.stat(file);
    }
    catch (error) {
        const code = error?.code;
        if (code === 'ENOENT')
            throw new Error(`${kind} file not found: ${file}`);
        if (code === 'EACCES')
            throw new Error(`Permission denied reading ${kind.toLowerCase()} file: ${file}`);
        throw error;
    }
}
/**
 * Dimensions of a local image, after the magic-byte check, so a file that is not
 * an image says so instead of failing inside the dimension reader.
 */
async function imageDimensionsOf(file) {
    await validateImagePath(file);
    return getImageDimensions(file);
}
/**
 * Check local files against the documented v2 limits before uploading:
 * per-file size, mask dimensions, pixel caps, source aspect ratio, and an
 * explicit context window lying inside the image.
 */
async function preflightV2Images(operation, options) {
    const L = V2_LIMITS;
    const maxBytes = maxImageBytesFor(operation);
    const files = [
        ...(options.image ? [options.image] : []),
        ...(options.endImage ? [options.endImage] : []),
        ...(options.images || []),
        ...(options.referenceImages || []),
        ...(options.mask ? [options.mask] : []),
        ...(options.backgroundReference ? [options.backgroundReference] : []),
        ...(options.frames || []),
        ...(options.styleReferenceImages || []),
    ];
    for (const file of files) {
        const { size } = await statInput(file, 'Image');
        if (size > maxBytes) {
            throw new Error(`${file} is ${(size / 1024 / 1024).toFixed(1)}MB; this endpoint accepts at most ${maxBytes / 1024 / 1024}MB per image`);
        }
    }
    const maxAudioBytes = operation.startsWith('minimax-h3-')
        ? L.minimaxH3.maxAudioBytes
        : operation.startsWith('seedance-2-5-')
            ? L.seedance25.maxAudioBytes
            : L.seedance2.maxAudioBytes;
    for (const file of options.referenceAudios || []) {
        const { size } = await statInput(file, 'Audio');
        if (size > maxAudioBytes) {
            throw new Error(`${file} is ${(size / 1024 / 1024).toFixed(1)}MB; reference audio is limited to 15MB per file`);
        }
    }
    if (operation === 'upscale-auto' && options.image) {
        const factor = Number((options.upscaleFactor ?? 'x2').replace(/^x/, ''));
        const { width, height } = await imageDimensionsOf(options.image);
        if (Number.isFinite(factor) && Math.max(width, height) * factor > L.upscale.maxOutputSide) {
            throw new Error(`${width}x${height} upscaled x${factor} is ${width * factor}x${height * factor}; the output may not exceed ${L.upscale.maxOutputSide}px per side`);
        }
        return;
    }
    const isPreciseEdit = operation === 'precise-edit-v45' || operation === 'precise-edit-v46';
    const isV4x = operation === 'generate-v45' || operation === 'generate-v46';
    if (!isPreciseEdit && !isV4x)
        return;
    const primary = options.image || options.images?.[0];
    if (!primary)
        return;
    const dims = await imageDimensionsOf(primary);
    if (options.mask) {
        const maskDims = await imageDimensionsOf(options.mask);
        if (maskDims.width !== dims.width || maskDims.height !== dims.height) {
            throw new Error(`Mask is ${maskDims.width}x${maskDims.height} but the image is ${dims.width}x${dims.height}; they must match`);
        }
    }
    if (isPreciseEdit) {
        if (dims.width * dims.height > L.preciseEdit.maxImagePixels) {
            throw new Error(`Image is ${dims.width}x${dims.height}; precise edit accepts at most ${L.preciseEdit.maxImagePixels} pixels (8192x8192)`);
        }
        const bounds = preciseEditBounds(operation === 'precise-edit-v46' ? '4.6' : '4.5', options.quality);
        if (options.contextWindow)
            parseContextWindow(options.contextWindow, dims, bounds);
        // 'auto' (the default) edits the whole image when there is no mask.
        const ctx = options.contextWindow ?? 'auto';
        const wholeImage = ctx === 'none' || (ctx === 'auto' && !options.mask);
        if (wholeImage && dims.width * dims.height > bounds.maxPixels) {
            const side = Math.sqrt(bounds.maxPixels);
            console.log(`⚠ ${dims.width}x${dims.height} exceeds ${side}x${side} pixels: editing the whole image returns it scaled down (set --context-window, or --mask with the default auto)`);
        }
    }
    if (isV4x) {
        for (const file of options.images || []) {
            const d = file === primary ? dims : await imageDimensionsOf(file);
            if (Math.max(d.width / d.height, d.height / d.width) > L.maxAspect) {
                throw new Error(`${file} is ${d.width}x${d.height}; source aspect ratios must be between 1:6 and 6:1`);
            }
        }
    }
}
/**
 * A response that has neither results nor a generation id (a dry run answered
 * with something that is not a price quote and not a generation): write it to
 * a metadata file so nothing that came back is lost, print where, and fail.
 * Never reached with a string generation_id or with data.
 */
async function saveRawResult(result, operation, name, baseOutputDir, parameters) {
    const outputDir = path.join(baseOutputDir, operation);
    let claimed;
    try {
        await ensureDirectory(outputDir);
        claimed = await claimPath(path.join(outputDir, generateFilename(name, 'json')));
        await saveMetadata(claimed, {
            operation,
            timestamp: new Date().toISOString(),
            parameters,
            response: result,
        });
    }
    catch (error) {
        if (claimed)
            await discardFile(claimed, 'the unfinished metadata file');
        console.error(`✗ The raw response could not be written under ${outputDir}: ${toError(error).message}`);
        throw new Error(`The API answered with neither results nor a generation id, for a request that may have been billed. ${BILLING_NOTE}`, { cause: error });
    }
    console.log(`✓ Saved the raw response: ${claimed}`);
    throw new Error(`The API answered with neither results nor a generation id, for a request that may have been billed. ${BILLING_NOTE} ` +
        `The raw response is in ${claimed}`);
}
/** Final error of a --dry-run that was answered with a real result. */
const DRY_RUN_BILLED_ERROR = 'The --dry-run request returned a real result instead of a price quote: it was NOT a dry run and may have been billed. ' +
    'The result was kept (saved or listed above); check your usage.';
/**
 * Loud warning, printed before the unexpected result is saved or listed.
 * `where`: 'saved' when results will be saved below, 'listed' when only the
 * generation id will be printed (async without --wait), 'raw' when the
 * response has neither, so the raw response itself is saved.
 */
function warnDryRunBilled(where) {
    const next = where === 'saved'
        ? 'The result is saved below'
        : where === 'listed'
            ? 'The generation id is listed below'
            : 'The raw response is saved below';
    console.error('\n⚠ WARNING: --dry-run was requested but the API returned a real result, not a price quote.\n' +
        `  The request may have run and been billed. ${next}; check your usage.\n`);
}
/** The real result a library dry run was answered with (EDRYRUNIGNORED), or undefined for any other error. */
function dryRunResultFrom(error) {
    if (error instanceof IdeogramAPIError && error.code === 'EDRYRUNIGNORED' && typeof error.result === 'object' && error.result !== null) {
        return error.result;
    }
    return undefined;
}
/** Print a dry-run price quote. */
function printQuote(quote) {
    console.log('\nPrice quote (dry run: nothing generated or billed)');
    console.log(`  Billing:  ${serverText(quote.quantity)} x ${serverText(quote.billing_identifier)}`);
    console.log(`  Price:    $${(quote.usd_micros / 1e6).toFixed(4)} (${quote.credit_millis / 1000} credits)`);
    console.log(`  Qualifier: ${serverText(quote.qualifier)}`);
    if (quote.upper_bound_usd_micros !== undefined) {
        console.log(`  Upper bound: $${(quote.upper_bound_usd_micros / 1e6).toFixed(4)}`);
    }
}
/** Operations whose single `image` input is required. */
const NEEDS_IMAGE = [
    'upscale-auto',
    'inpaint-v3',
    'remix-v4',
    'remix-auto',
    'describe-v4',
    'remove-background',
    'remove-object',
    'replace-background-v45',
    'replace-background-gpt-image-2',
    'reframe-nano-banana-2',
];
/** Parse every numeric and structured option a v2 command may carry. */
function parseV2Options(options) {
    return {
        numImages: parseIntOption('--num-images', options.numImages),
        seed: parseIntOption('--seed', options.seed),
        duration: parseIntOption('--duration', options.duration),
        colorPalette: parseColorPalette(options.colorPalette),
        assets: parseAssets(options.asset),
        imageAsset: parseAssets(options.imageAsset ? [options.imageAsset] : undefined)?.[0],
        referenceAssets: parseAssets(options.referenceAsset),
        imageWeight: parseIntOption('--image-weight', options.imageWeight),
        cfgScale: parseNumberOption('--cfg-scale', options.cfgScale),
        shapeDensity: parseNumberOption('--shape-density', options.shapeDensity),
        colorVariety: parseNumberOption('--color-variety', options.colorVariety),
        creativity: parseIntOption('--creativity', options.creativity),
        texture: parseIntOption('--texture', options.texture),
        detailStrength: parseNumberOption('--detail-strength', options.detailStrength),
        strength: parseNumberOption('--strength', options.strength),
        sharpen: parseNumberOption('--sharpen', options.sharpen),
        denoise: parseNumberOption('--denoise', options.denoise),
        fixCompression: parseNumberOption('--fix-compression', options.fixCompression),
        faceEnhancementStrength: parseNumberOption('--face-enhancement-strength', options.faceEnhancementStrength),
        faceEnhancementCreativity: parseNumberOption('--face-enhancement-creativity', options.faceEnhancementCreativity),
    };
}
/** The validation view of a v2 command's options. */
function toValidationParams(operation, options, parsed) {
    const needsImage = operation.startsWith('precise-edit') ||
        operation.endsWith('-image-to-video') ||
        operation.startsWith('upscale-') ||
        NEEDS_IMAGE.includes(operation) ||
        ((operation === 'remix-v46' || operation === 'remix-v45' || operation === 'vectorize') && !parsed.imageAsset);
    // edit's 2.x uppercase values are lowercased by validateV2Params('inpaint-v3') itself.
    const low = (v) => v;
    return {
        prompt: options.prompt,
        numImages: parsed.numImages,
        seed: parsed.seed,
        magicPrompt: low(options.magicPrompt),
        resolution: options.resolution,
        renderingSpeed: low(options.renderingSpeed),
        aspectRatio: options.aspectRatio,
        outputResolution: options.outputResolution,
        customModelUri: options.model,
        size: options.size,
        background: options.background,
        quality: options.quality,
        imageCount: options.images?.length,
        hasMask: options.mask !== undefined,
        referenceImageCount: options.referenceImages?.length,
        referenceAudioCount: options.referenceAudios?.length,
        contextWindow: options.contextWindow,
        negativePrompt: options.negativePrompt,
        resolutionTier: options.resolutionTier,
        styleType: low(options.styleType),
        colorPalette: parsed.colorPalette,
        imageAssetIdentifiers: parsed.assets,
        duration: parsed.duration,
        promptExpansionMode: options.promptExpansionMode,
        upscaleFactor: options.upscaleFactor,
        webhookUrl: options.webhookUrl,
        hasImage: needsImage ? options.image !== undefined : options.image !== undefined ? true : undefined,
        imageWeight: parsed.imageWeight,
        imageAssetIdentifier: parsed.imageAsset,
        referenceImageAssetIdentifiers: parsed.referenceAssets,
        styleReferenceImageCount: options.styleReferenceImages?.length,
        stylePreset: low(options.stylePreset),
        styleCodes: options.styleCodes,
        hasBackgroundReference: operation === 'replace-background-v45' ? options.backgroundReference !== undefined : undefined,
        frameCount: options.frames?.length,
        shotType: options.shotType,
        cfgScale: parsed.cfgScale,
        mode: options.mode,
        shapeDensity: parsed.shapeDensity,
        colorVariety: parsed.colorVariety,
        thinkingLevel: options.thinkingLevel,
        creativity: parsed.creativity,
        texture: parsed.texture,
        detailStrength: parsed.detailStrength,
        strength: parsed.strength,
        sharpen: parsed.sharpen,
        denoise: parsed.denoise,
        fixCompression: parsed.fixCompression,
        faceEnhancement: options.faceEnhancement,
        faceEnhancementStrength: parsed.faceEnhancementStrength,
        faceEnhancementCreativity: parsed.faceEnhancementCreativity,
        subjectDetection: options.subjectDetection,
        enhancementStrength: options.enhancementStrength,
    };
}
/**
 * Execute a v2 image command: validate, pre-flight local images, call the
 * API, then print a quote, save the images, or report / await an async generation.
 */
export async function executeV2(operation, options, globalOptions) {
    // Set once this invocation holds a generation id from its own submit and goes on to wait for it.
    let submittedHere = false;
    try {
        setLogLevel(globalOptions.logLevel);
        const parsed = parseV2Options(options);
        const { numImages, seed, colorPalette } = parsed;
        const timeoutMs = parseIntOption('--timeout', options.timeout, 1, MAX_TIMER_MS);
        const pollInterval = parseIntOption('--poll-interval', options.pollInterval, 1, MAX_TIMER_MS) ?? 2000;
        if (options.wait && !options.async) {
            throw new Error('--wait requires --async (synchronous requests already wait)');
        }
        validateV2Params(operation, toValidationParams(operation, options, parsed));
        await preflightV2Images(operation, options);
        const apiKey = getIdeogramApiKey(globalOptions.apiKey || null);
        const api = new IdeogramAPI(apiKey, undefined, globalOptions.logLevel);
        const common = {
            prompt: options.prompt,
            numImages,
            seed,
            magicPrompt: options.magicPrompt,
            dryRun: options.dryRun,
            async: options.async,
            timeoutMs,
        };
        const delivery = {
            webhookUrl: options.webhookUrl,
            enableCopyrightDetection: options.copyrightDetection,
        };
        const spinner = createSpinner(options.dryRun ? 'Pricing request...' : 'Generating...');
        spinner.start();
        let result;
        let dryRunIgnored = false;
        try {
            switch (operation) {
                case 'upscale-auto':
                    result = await api.upscale({
                        image: options.image,
                        upscaleFactor: options.upscaleFactor,
                        seed,
                        async: options.async,
                        webhookUrl: options.webhookUrl,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'generate-v4':
                    result = await api.generateV4({
                        ...common,
                        ...delivery,
                        resolution: options.resolution,
                        renderingSpeed: options.renderingSpeed,
                    });
                    break;
                case 'generate-v4-transparent':
                    result = await api.generateV4Transparent({
                        ...common,
                        ...delivery,
                        aspectRatio: options.aspectRatio,
                        outputResolution: options.outputResolution,
                        renderingSpeed: options.renderingSpeed,
                    });
                    break;
                case 'generate-v4-custom':
                    result = await api.generateV4Custom({
                        ...common,
                        ...delivery,
                        customModelUri: options.model,
                        transparentBackground: options.transparentBackground,
                        resolution: options.resolution,
                        renderingSpeed: options.renderingSpeed,
                    });
                    break;
                case 'generate-v45':
                case 'generate-v46': {
                    const params = {
                        ...common,
                        ...delivery,
                        images: options.images,
                        mask: options.mask,
                        size: options.size,
                        background: options.background,
                        quality: options.quality,
                    };
                    result =
                        operation === 'generate-v46' ? await api.generateV46(params) : await api.generateV45(params);
                    break;
                }
                case 'generate-auto':
                    result = await api.generateAuto({
                        ...common,
                        images: options.images,
                        negativePrompt: options.negativePrompt,
                        aspectRatio: options.aspectRatio,
                        resolution: options.resolution,
                        resolutionTier: options.resolutionTier,
                        styleType: options.styleType,
                        colorPalette,
                    });
                    break;
                case 'precise-edit-v45':
                case 'precise-edit-v46': {
                    const params = {
                        ...common,
                        ...delivery,
                        image: options.image,
                        referenceImages: options.referenceImages,
                        mask: options.mask,
                        contextWindow: options.contextWindow,
                        quality: options.quality,
                    };
                    result =
                        operation === 'precise-edit-v46'
                            ? await api.preciseEditV46(params)
                            : await api.preciseEditV45(params);
                    break;
                }
                case 'inpaint-v3':
                    result = await api.edit({
                        ...common,
                        ...delivery,
                        image: options.image,
                        mask: options.mask,
                        renderingSpeed: options.renderingSpeed,
                        styleType: options.styleType,
                        stylePreset: options.stylePreset,
                        styleCodes: options.styleCodes,
                        styleReferenceImages: options.styleReferenceImages,
                    });
                    break;
                case 'remix-v46':
                case 'remix-v45': {
                    const params = {
                        ...common,
                        ...delivery,
                        magicPrompt: undefined,
                        image: options.image,
                        imageAssetIdentifier: parsed.imageAsset,
                        referenceImages: options.referenceImages,
                        referenceImageAssetIdentifiers: parsed.referenceAssets,
                        imageWeight: parsed.imageWeight,
                        size: options.size,
                        quality: options.quality,
                    };
                    result = operation === 'remix-v46' ? await api.remixV46(params) : await api.remixV45(params);
                    break;
                }
                case 'remix-v4':
                    result = await api.remixV4({
                        ...common,
                        ...delivery,
                        image: options.image,
                        imageWeight: parsed.imageWeight,
                        resolution: options.resolution,
                        renderingSpeed: options.renderingSpeed,
                    });
                    break;
                case 'remix-auto':
                    result = await api.remixAuto({
                        ...common,
                        ...delivery,
                        seed,
                        image: options.image,
                        imageWeight: parsed.imageWeight,
                        negativePrompt: options.negativePrompt,
                        resolution: options.resolution,
                        aspectRatio: options.aspectRatio,
                        resolutionTier: options.resolutionTier,
                        stylePreset: options.stylePreset,
                        colorPalette,
                        styleCodes: options.styleCodes,
                        styleType: options.styleType,
                    });
                    break;
                case 'remove-background':
                    result = await api.removeBackground({
                        image: options.image,
                        private: options.private,
                        async: options.async,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'upscale-nano-banana-pro':
                case 'upscale-topaz-bloom-2':
                case 'upscale-topaz-redefine':
                case 'upscale-topaz-standard-2':
                case 'upscale-topaz-text-refine':
                case 'upscale-topaz-wonder-3-5':
                case 'upscale-topaz-wonder-4':
                    result = await runModelUpscale(api, operation, options, parsed, timeoutMs);
                    break;
                default:
                    throw new Error(`${operation} is not a synchronous image operation`);
            }
            spinner.stop(options.dryRun && isPriceQuote(result) ? '✓ Priced\n' : '✓ Request complete\n');
        }
        catch (error) {
            // A dry run the API answered with a real result: keep what came back so it is saved or listed.
            const real = dryRunResultFrom(error);
            if (!real) {
                spinner.stop('✗ Request failed\n');
                throw error;
            }
            spinner.stop('⚠ Request ran for real\n');
            result = real;
            dryRunIgnored = true;
        }
        if (isPriceQuote(result)) {
            printQuote(result);
            console.log('\n✓ Done!\n');
            return;
        }
        const rawOnly = !result.data && typeof result.generation_id !== 'string';
        if (dryRunIgnored) {
            warnDryRunBilled(rawOnly ? 'raw' : result.data || options.wait ? 'saved' : 'listed');
        }
        const parameters = { ...options };
        const name = options.prompt ?? (operation === 'upscale-auto' ? 'upscale' : operation);
        if (rawOnly) {
            await saveRawResult(result, operation, name, globalOptions.outputDir, parameters);
        }
        const generationKind = 'generation_kind' in result ? result.generation_kind : undefined;
        if ('width' in result) {
            console.log(`Output: ${serverText(result.width)}x${serverText(result.height)}`);
        }
        if (result.data) {
            await saveV2Results(result.data, operation, name, globalOptions.outputDir, {
                rawResponse: result,
                generationId: result.generation_id,
                seed: 'seed' in result ? result.seed : undefined,
                generationKind,
                parameters,
            });
        }
        else {
            console.log(`Generation accepted: ${serverText(result.generation_id)}`);
            if (options.webhookUrl) {
                console.log(`Ideogram will POST the result to ${options.webhookUrl}`);
            }
            // Printed before the wait too: an interrupted wait leaves the command on screen.
            printCheckOnIt(result.generation_id);
            if (options.wait) {
                submittedHere = true;
                const done = await waitWithSpinner(api, result.generation_id, pollInterval);
                await saveV2Results(done.data || [], operation, name, globalOptions.outputDir, {
                    rawResponse: done,
                    generationId: result.generation_id,
                    seed: 'seed' in result ? result.seed : undefined,
                    generationKind,
                    usageCostUsdMicros: done.usage_cost_usd_micros,
                    parameters,
                });
            }
        }
        if (dryRunIgnored)
            throw new Error(DRY_RUN_BILLED_ERROR);
        console.log('\n✓ Done!\n');
    }
    catch (error) {
        reportCommandError(toError(error), { submittedHere });
        process.exit(1);
    }
}
/**
 * Execute an always-asynchronous v2 command (SVG, video): validate, submit,
 * then print the quote or the generation_id, and with --wait poll and download.
 */
export async function executeAsyncV2(operation, options, globalOptions) {
    // Set once this invocation holds a generation id from its own submit and goes on to wait for it.
    let submittedHere = false;
    try {
        setLogLevel(globalOptions.logLevel);
        const parsed = parseV2Options(options);
        const { numImages, seed, duration, assets } = parsed;
        const timeoutMs = parseIntOption('--timeout', options.timeout, 1, MAX_TIMER_MS);
        const pollInterval = parseIntOption('--poll-interval', options.pollInterval, 1, MAX_TIMER_MS) ?? 5000;
        const waitTimeout = parseIntOption('--wait-timeout', options.waitTimeout, 1, MAX_TIMER_MS) ?? 1800000;
        validateV2Params(operation, toValidationParams(operation, options, parsed));
        await preflightV2Images(operation, options);
        const apiKey = getIdeogramApiKey(globalOptions.apiKey || null);
        const api = new IdeogramAPI(apiKey, undefined, globalOptions.logLevel);
        const base = {
            prompt: options.prompt,
            dryRun: options.dryRun,
            timeoutMs,
            webhookUrl: options.webhookUrl,
        };
        const video = { ...base, duration, resolution: options.resolution };
        const spinner = createSpinner(options.dryRun ? 'Pricing request...' : 'Submitting...');
        spinner.start();
        let result;
        let dryRunIgnored = false;
        try {
            switch (operation) {
                case 'generate-svg':
                    result = await api.generateSvg({
                        ...base,
                        images: options.images,
                        imageAssetIdentifiers: assets,
                        aspectRatio: options.aspectRatio,
                        quality: options.quality,
                        numImages,
                        seed,
                        // commander sets gradient=true unless --no-gradient; send only the
                        // explicit opt-out so the API default applies otherwise.
                        useGradient: options.gradient === false ? false : undefined,
                        private: options.private,
                        targetCollectionId: options.targetCollection,
                    });
                    break;
                case 'minimax-h3-text-to-video':
                    result = await api.minimaxH3TextToVideo({ ...video, aspectRatio: options.aspectRatio });
                    break;
                case 'minimax-h3-image-to-video':
                    result = await api.minimaxH3ImageToVideo({
                        ...video,
                        image: options.image,
                        endImage: options.endImage,
                    });
                    break;
                case 'minimax-h3-reference-to-video':
                    result = await api.minimaxH3ReferenceToVideo({
                        ...video,
                        aspectRatio: options.aspectRatio,
                        referenceImages: options.referenceImages,
                        referenceAudios: options.referenceAudios,
                        promptExpansionMode: options.promptExpansionMode,
                    });
                    break;
                case 'seedance-2-5-text-to-video':
                    result = await api.seedance25TextToVideo({
                        ...video,
                        aspectRatio: options.aspectRatio,
                        generateAudio: options.generateAudio,
                    });
                    break;
                case 'seedance-2-5-image-to-video':
                    result = await api.seedance25ImageToVideo({
                        ...video,
                        image: options.image,
                        endImage: options.endImage,
                        generateAudio: options.generateAudio,
                    });
                    break;
                case 'seedance-2-5-reference-to-video':
                    result = await api.seedance25ReferenceToVideo({
                        ...video,
                        aspectRatio: options.aspectRatio,
                        referenceImages: options.referenceImages,
                        referenceAudios: options.referenceAudios,
                        generateAudio: options.generateAudio,
                    });
                    break;
                case 'remove-object':
                    result = await api.removeObject({
                        image: options.image,
                        mask: options.mask,
                        seed,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'replace-background-v45':
                    result = await api.replaceBackgroundV45({
                        image: options.image,
                        backgroundReference: options.backgroundReference,
                        numImages,
                        private: options.private === false ? false : undefined,
                        webhookUrl: options.webhookUrl,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'replace-background-gpt-image-2':
                    result = await api.replaceBackgroundGptImage2({
                        ...base,
                        image: options.image,
                        quality: options.quality,
                        numImages,
                        private: options.private,
                    });
                    break;
                case 'reframe-nano-banana-2':
                    result = await api.reframeNanoBanana2({
                        image: options.image,
                        aspectRatio: options.aspectRatio,
                        numImages,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'vectorize':
                    result = await api.vectorize({
                        image: options.image,
                        imageAssetIdentifier: parsed.imageAsset,
                        mode: options.mode,
                        shapeDensity: parsed.shapeDensity,
                        colorVariety: parsed.colorVariety,
                        useGradient: options.gradient === false ? false : undefined,
                        // --no-private sets private=false; private is the API default, so only the opt-out is sent.
                        private: options.private === false ? false : undefined,
                        targetCollectionId: options.targetCollection,
                        webhookUrl: options.webhookUrl,
                        dryRun: options.dryRun,
                        timeoutMs,
                    });
                    break;
                case 'generate-svg-gpt-image-2-6-flare':
                case 'generate-svg-gpt-image-2-6-sunburst': {
                    const params = {
                        ...base,
                        aspectRatio: options.aspectRatio,
                        quality: options.quality,
                        thinkingLevel: options.thinkingLevel,
                        numImages,
                        seed,
                        private: options.private === false ? false : undefined,
                        targetCollectionId: options.targetCollection,
                    };
                    result =
                        operation === 'generate-svg-gpt-image-2-6-flare'
                            ? await api.generateSvgGptImage26Flare(params)
                            : await api.generateSvgGptImage26Sunburst(params);
                    break;
                }
                case 'kling-4':
                    result = await api.kling4({
                        ...video,
                        frames: options.frames,
                        referenceImages: options.referenceImages,
                        aspectRatio: options.aspectRatio,
                    });
                    break;
                case 'kling-3-text-to-video':
                case 'kling-3-image-to-video': {
                    const kling = {
                        ...base,
                        duration,
                        negativePrompt: options.negativePrompt,
                        generateAudio: options.generateAudio,
                        shotType: options.shotType,
                        cfgScale: parsed.cfgScale,
                    };
                    result =
                        operation === 'kling-3-text-to-video'
                            ? await api.kling3TextToVideo({ ...kling, aspectRatio: options.aspectRatio })
                            : await api.kling3ImageToVideo({ ...kling, image: options.image, endImage: options.endImage });
                    break;
                }
                case 'seedance-2-text-to-video':
                    result = await api.seedance2TextToVideo({
                        ...video,
                        aspectRatio: options.aspectRatio,
                        generateAudio: options.generateAudio,
                    });
                    break;
                case 'seedance-2-image-to-video':
                    result = await api.seedance2ImageToVideo({
                        ...video,
                        image: options.image,
                        endImage: options.endImage,
                        aspectRatio: options.aspectRatio,
                        generateAudio: options.generateAudio,
                    });
                    break;
                case 'seedance-2-reference-to-video':
                    result = await api.seedance2ReferenceToVideo({
                        ...video,
                        aspectRatio: options.aspectRatio,
                        referenceImages: options.referenceImages,
                        referenceAudios: options.referenceAudios,
                        generateAudio: options.generateAudio,
                    });
                    break;
                default:
                    throw new Error(`${operation} is not an asynchronous operation`);
            }
            spinner.stop(options.dryRun && isPriceQuote(result) ? '✓ Priced\n' : '✓ Submitted\n');
        }
        catch (error) {
            const real = dryRunResultFrom(error);
            if (!real) {
                spinner.stop('✗ Request failed\n');
                throw error;
            }
            spinner.stop('⚠ Request ran for real\n');
            result = real;
            dryRunIgnored = true;
        }
        if (isPriceQuote(result)) {
            printQuote(result);
            console.log('\n✓ Done!\n');
            return;
        }
        const rawOnly = typeof result.generation_id !== 'string';
        if (dryRunIgnored)
            warnDryRunBilled(rawOnly ? 'raw' : options.wait ? 'saved' : 'listed');
        if (rawOnly) {
            await saveRawResult(result, operation, options.prompt ?? operation, globalOptions.outputDir, { ...options });
        }
        console.log(`Generation accepted: ${serverText(result.generation_id)}`);
        if (options.webhookUrl) {
            console.log(`Ideogram will POST the result to ${options.webhookUrl}`);
        }
        // Printed before the wait too: an interrupted wait leaves the command on screen.
        printCheckOnIt(result.generation_id);
        if (options.wait) {
            submittedHere = true;
            const done = await waitWithSpinner(api, result.generation_id, pollInterval, waitTimeout);
            await saveV2Results(done.data || [], operation, options.prompt ?? operation, globalOptions.outputDir, {
                rawResponse: done,
                generationId: result.generation_id,
                usageCostUsdMicros: done.usage_cost_usd_micros,
                parameters: { ...options },
            });
        }
        if (dryRunIgnored)
            throw new Error(DRY_RUN_BILLED_ERROR);
        console.log('\n✓ Done!\n');
    }
    catch (error) {
        reportCommandError(toError(error), { submittedHere });
        process.exit(1);
    }
}
/** Call the model upscaler a command names. */
async function runModelUpscale(api, operation, options, parsed, timeoutMs) {
    const base = {
        image: options.image,
        async: options.async,
        webhookUrl: options.webhookUrl,
        dryRun: options.dryRun,
        timeoutMs,
    };
    const face = {
        sharpen: parsed.sharpen,
        denoise: parsed.denoise,
        faceEnhancement: options.faceEnhancement,
        faceEnhancementStrength: parsed.faceEnhancementStrength,
        faceEnhancementCreativity: parsed.faceEnhancementCreativity,
        subjectDetection: options.subjectDetection,
    };
    switch (operation) {
        case 'upscale-nano-banana-pro':
            return api.upscaleNanoBananaPro({ ...base, prompt: options.prompt, resolutionTier: options.resolutionTier });
        case 'upscale-topaz-bloom-2':
            return api.upscaleTopazBloom2({
                ...base,
                upscaleFactor: options.upscaleFactor,
                prompt: options.prompt,
                creativity: parsed.creativity,
                // commander sets colorPreservation=true unless --no-color-preservation; send only the opt-out.
                colorPreservation: options.colorPreservation === false ? false : undefined,
                seed: parsed.seed,
            });
        case 'upscale-topaz-redefine':
            return api.upscaleTopazRedefine({
                ...base,
                ...face,
                upscaleFactor: options.upscaleFactor,
                prompt: options.prompt,
                creativity: parsed.creativity,
                autoprompt: options.autoprompt,
                texture: parsed.texture,
                detail: options.detail,
                detailStrength: parsed.detailStrength,
                seed: parsed.seed,
            });
        case 'upscale-topaz-standard-2':
        case 'upscale-topaz-text-refine': {
            const params = {
                ...base,
                ...face,
                upscaleFactor: options.upscaleFactor,
                strength: parsed.strength,
                fixCompression: parsed.fixCompression,
            };
            return operation === 'upscale-topaz-standard-2'
                ? api.upscaleTopazStandard2(params)
                : api.upscaleTopazTextRefine(params);
        }
        case 'upscale-topaz-wonder-3-5':
            return api.upscaleTopazWonder35({
                ...base,
                upscaleFactor: options.upscaleFactor,
                enhancementStrength: options.enhancementStrength,
                seed: parsed.seed,
            });
        case 'upscale-topaz-wonder-4':
            return api.upscaleTopazWonder4({ ...base, upscaleFactor: options.upscaleFactor });
        default:
            throw new Error(`${operation} is not a model upscaler`);
    }
}
/**
 * Execute describe-v4: describe an image as a structured Ideogram 4.0 prompt,
 * print it, and save it as JSON. Billed per call; there is no dry run.
 */
export async function executeDescribeV4(options, globalOptions) {
    try {
        setLogLevel(globalOptions.logLevel);
        // No --dry-run option is registered on describe-v4 (commander refuses one): the endpoint ignores dry_run and bills.
        const timeoutMs = parseIntOption('--timeout', options.timeout, 1, MAX_TIMER_MS);
        validateV2Params('describe-v4', { hasImage: options.image !== undefined });
        await preflightV2Images('describe-v4', options);
        const api = new IdeogramAPI(getIdeogramApiKey(globalOptions.apiKey || null), undefined, globalOptions.logLevel);
        const spinner = createSpinner('Describing image...');
        spinner.start();
        let result;
        try {
            result = await api.describeV4({
                image: options.image,
                // commander sets bbox=true unless --no-bbox; send only the opt-out.
                includeBbox: options.bbox === false ? false : undefined,
                includeStyleDescriptions: options.styleDescriptions,
                includeTags: options.tags,
                timeoutMs,
            });
            spinner.stop('✓ Described\n');
        }
        catch (error) {
            spinner.stop('✗ Describe failed\n');
            throw error;
        }
        // Saved before anything is printed: the call was billed, so the response must not be lost to a print failure.
        const outputDir = path.join(globalOptions.outputDir, 'describe-v4');
        await ensureDirectory(outputDir);
        const target = await claimPath(path.join(outputDir, generateFilename(path.basename(options.image), 'json')));
        await saveMetadata(target, {
            operation: 'describe-v4',
            timestamp: new Date().toISOString(),
            parameters: { ...options },
            response: result,
        });
        console.log(sanitizeServerText(JSON.stringify(result.json_prompt, null, 2) ?? '', { keepNewlines: true }));
        console.log(`\n✓ Saved: ${target}\n`);
    }
    catch (error) {
        reportCommandError(toError(error));
        process.exit(1);
    }
}
/** Poll a generation with a spinner showing its status. */
async function waitWithSpinner(api, generationId, intervalMs, timeoutMs) {
    const shownId = serverText(generationId);
    const spinner = createSpinner(`Waiting for generation ${shownId}...`);
    spinner.start();
    try {
        const done = await api.waitForGeneration(generationId, {
            intervalMs,
            timeoutMs,
            onPoll: (s) => spinner.update(`Generation ${shownId}: ${serverText(s.status)}`),
        });
        spinner.stop('✓ Generation complete\n');
        return done;
    }
    catch (error) {
        spinner.stop('✗ Generation did not complete\n');
        throw error;
    }
}
/**
 * Execute get-generation: print status; download results when completed.
 */
export async function executeGetGeneration(generationId, options, globalOptions) {
    let generationFailed = false;
    try {
        setLogLevel(globalOptions.logLevel);
        const apiKey = getIdeogramApiKey(globalOptions.apiKey || null);
        const api = new IdeogramAPI(apiKey, undefined, globalOptions.logLevel);
        const pollInterval = parseIntOption('--poll-interval', options.pollInterval, 1, MAX_TIMER_MS) ?? 2000;
        const waitTimeout = parseIntOption('--wait-timeout', options.waitTimeout, 1, MAX_TIMER_MS) ?? 1800000;
        const status = options.wait
            ? await waitWithSpinner(api, generationId, pollInterval, waitTimeout)
            : await api.getGeneration(generationId);
        console.log(`\nGeneration ${serverText(status.generation_id)}: ${serverText(status.status)} (created ${serverText(status.created)})`);
        if (status.failure_reason)
            console.log(`Failure reason: ${sanitizeServerText(String(status.failure_reason))}`);
        generationFailed = status.status === 'failed';
        if (status.usage_cost_usd_micros !== undefined) {
            console.log(`Usage cost: $${(status.usage_cost_usd_micros / 1e6).toFixed(4)}`);
        }
        if (status.status === 'completed') {
            await saveV2Results(status.data || [], 'generations', generationId, globalOptions.outputDir, {
                rawResponse: status,
                generationId,
                usageCostUsdMicros: status.usage_cost_usd_micros,
                parameters: { generationId },
                fromGetGeneration: true,
            });
        }
        else if (status.status === 'pending') {
            console.log(`Still running. Re-run with --wait to poll until it finishes.`);
        }
        console.log('');
    }
    catch (error) {
        reportCommandError(toError(error));
        process.exit(1);
    }
    // A failed generation is a failed command, with or without --wait (a pending one is just a status query).
    if (generationFailed)
        process.exit(1);
}
/** File extension for downloaded bytes (v2 outputs may be PNG, JPEG or WebP). */
function extensionFor(buffer) {
    if (buffer[0] === 0x89 && buffer[1] === 0x50)
        return 'png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8)
        return 'jpg';
    if (buffer.slice(8, 12).toString() === 'WEBP')
        return 'webp';
    return 'png';
}
/** Extension for a video or SVG result: from the URL path when it has one, else by kind. */
function mediaExtension(item) {
    const fallback = item.object_type === 'svg.generation' ? 'svg' : 'mp4';
    try {
        const ext = path.extname(new URL(item.url).pathname).slice(1).toLowerCase();
        return /^[a-z0-9]{2,5}$/.test(ext) ? ext : fallback;
    }
    catch {
        // best effort: pure URL parsing, no I/O; an unparseable URL just takes the by-kind extension
        return fallback;
    }
}
/**
 * Remove the placeholder claimPath created when the write that should have
 * filled it failed. The file may already be gone (streamToFile removes its own
 * partial output): ENOENT is fine. Any other failure is logged by discardFile
 * with the path; the caller still rethrows the original write error.
 */
async function discardClaimed(filePath) {
    await discardFile(filePath, 'the unfinished output file');
}
/**
 * Download v2 results and write a metadata file. Images that failed safety
 * checks (empty url) are reported and skipped. Videos and SVGs are streamed
 * to disk; other result kinds are recorded in the metadata only.
 */
async function saveV2Results(items, operation, promptOrName, baseOutputDir, meta) {
    // The generation is already billed. Before anything touches the disk, print
    // its id and every result URL (console.log: --log-level does not silence it),
    // so no disk failure below can lose them.
    if (meta.generationId)
        console.log(`Generation id: ${serverText(meta.generationId)}`);
    items.forEach((raw, i) => {
        const url = raw.url;
        if (url)
            console.log(`Result URL ${i + 1}/${items.length}: ${serverText(url)}`);
    });
    const outputDir = path.join(baseOutputDir, operation);
    const timestamp = new Date().toISOString();
    const pending = (from) => items.slice(from).map((raw, k) => {
        const item = raw;
        return { index: from + k + 1, objectType: item.object_type, url: item.url, assetId: item.asset_id, saved: false };
    });
    // Write the metadata first, with every item's URL, so a failed download
    // cannot lose the generation id or the URLs of the items not yet fetched.
    // It is rewritten with the saved paths once the downloads finish.
    const raw = (meta.rawResponse ?? {});
    const emptyResponse = items.length === 0
        ? {
            status: typeof raw.status === 'string' ? raw.status : undefined,
            responseKeys: typeof meta.rawResponse === 'object' && meta.rawResponse !== null ? Object.keys(meta.rawResponse) : [],
        }
        : {};
    const writeMetadata = (target, records) => saveMetadata(target, {
        operation,
        timestamp,
        generationId: meta.generationId,
        seed: meta.seed,
        generationKind: meta.generationKind,
        usageCostUsdMicros: meta.usageCostUsdMicros,
        parameters: meta.parameters,
        response: { itemCount: items.length, ...emptyResponse, items: records },
    });
    let claimed;
    try {
        await ensureDirectory(outputDir);
        claimed = await claimPath(path.join(outputDir, generateFilename(promptOrName, 'json')));
        await writeMetadata(claimed, pending(0));
    }
    catch (error) {
        // The empty placeholder claimPath made would otherwise be left behind.
        if (claimed)
            await discardFile(claimed, 'the unfinished metadata file');
        console.error(`✗ The result was generated (and billed); its generation id and URLs are printed above. ` +
            `Nothing could be written under ${outputDir}: ${toError(error).message}`);
        throw error;
    }
    const metadataPath = claimed;
    if (items.length === 0) {
        console.log(`✓ Saved metadata: ${metadataPath}`);
        throw new Error(`The API returned no results${meta.generationId ? ` for generation ${serverText(meta.generationId)}` : ''}, ` +
            `for a request that may have been billed. Check your usage before retrying. Details are in ${metadataPath}`);
    }
    // One record per item handled so far: saved ones carry a `path`, skipped ones (no URL, unsafe, not an image) do not.
    const records = [];
    try {
        for (let i = 0; i < items.length; i++) {
            // GeneratedImage (sync responses) is a subset of GenerationDataItem's fields.
            const item = items[i];
            const label = `${i + 1}/${items.length}`;
            const index = items.length > 1 ? i + 1 : undefined;
            const kind = item.object_type;
            if (kind === 'video.generation' || kind === 'svg.generation') {
                const noun = kind === 'video.generation' ? 'video' : 'SVG';
                if (!item.url) {
                    console.log(`⚠ ${noun} ${label} has no URL (it may have failed safety checks)`);
                    records.push({ index: i + 1, objectType: kind, assetId: item.asset_id });
                    continue;
                }
                const filePath = await claimPath(path.join(outputDir, generateFilename(promptOrName, mediaExtension(item), 50, index)));
                try {
                    await downloadToFile(item.url, filePath);
                }
                catch (error) {
                    await discardClaimed(filePath);
                    throw error;
                }
                console.log(`✓ Saved ${noun} ${label}: ${filePath}`);
                records.push({
                    index: i + 1,
                    objectType: kind,
                    path: filePath,
                    url: item.url,
                    assetId: item.asset_id,
                    resolution: item.resolution,
                    aspectRatio: item.aspect_ratio,
                    duration: item.duration,
                    width: item.width,
                    height: item.height,
                    finalPrompt: item.prompt,
                });
                continue;
            }
            if (kind && !kind.startsWith('image')) {
                console.log(`⚠ Item ${label} is a ${serverText(kind)}; not downloaded (see metadata)`);
                records.push({ index: i + 1, objectType: kind, url: item.url });
                continue;
            }
            if (item.is_image_safe === false || !item.url) {
                console.log(`⚠ Image ${label} failed safety checks; no URL returned`);
                records.push({ index: i + 1, isImageSafe: false, resolution: item.resolution, seed: item.seed });
                continue;
            }
            const buffer = await fetchImage(item.url);
            const imagePath = await claimPath(path.join(outputDir, generateFilename(promptOrName, extensionFor(buffer), 50, index)));
            try {
                await saveImage(buffer, imagePath);
            }
            catch (error) {
                await discardClaimed(imagePath);
                throw error;
            }
            console.log(`✓ Saved image ${label}: ${imagePath}`);
            records.push({
                index: i + 1,
                path: imagePath,
                url: item.url,
                resolution: item.resolution,
                seed: item.seed,
                isImageSafe: item.is_image_safe,
                finalPrompt: item.prompt,
            });
        }
    }
    catch (error) {
        const savedCount = records.filter((r) => typeof r.path === 'string').length;
        const id = typeof meta.generationId === 'string' && meta.generationId !== '' ? meta.generationId : undefined;
        console.error(`✗ Download failed after ${savedCount}/${items.length} item(s) saved. ` +
            (meta.fromGetGeneration
                ? 'Fetching a result again is not billed: run the command again.\n'
                : 'The generation completed and was billed: do not run the command again.\n') +
            (id !== undefined
                ? `  Fetch the result again with: ${getGenerationCommand(id)}\n${generationIdLine(id)}` +
                    `  The result URLs are also in ${metadataPath}`
                : `  The result URLs are in ${metadataPath} and may expire; open them directly to fetch the files.`));
        // Make the metadata true for what is on disk: the items saved so far with
        // their paths, then the rest (the failed item and any after it) with their URLs.
        try {
            await writeMetadata(metadataPath, [...records, ...pending(records.length)]);
        }
        catch (metadataError) {
            console.error(`✗ Could not update ${metadataPath} with the saved files: ${toError(metadataError).message}. ` +
                'Its entries still read as unsaved; the files that were saved are listed above.');
        }
        throw error;
    }
    try {
        await writeMetadata(metadataPath, records);
    }
    catch (error) {
        // Every file is on disk; only the final rewrite failed. Say so, so the caller does not pay again.
        const files = records.map((entry) => entry.path).filter((p) => typeof p === 'string');
        throw new Error(`The result was generated and every file was saved${files.length ? ` (${files.join(', ')})` : ''}, ` +
            `but the final update of ${metadataPath} failed: ${toError(error).message}. ` +
            `${metadataPath} still holds the earlier record (generation id and result URLs, entries not marked saved). ` +
            'Do not retry: nothing was lost.', { cause: error });
    }
    console.log(`✓ Saved metadata: ${metadataPath}`);
}
//# sourceMappingURL=cli-v2.js.map