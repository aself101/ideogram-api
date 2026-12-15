/**
 * Ideogram API Type Definitions
 *
 * Comprehensive TypeScript types for the Ideogram API wrapper.
 */

/**
 * Valid rendering speed options.
 */
export type RenderingSpeed = 'FLASH' | 'TURBO' | 'DEFAULT' | 'QUALITY';

/**
 * Valid magic prompt options.
 */
export type MagicPromptOption = 'AUTO' | 'ON' | 'OFF';

/**
 * Valid style types.
 */
export type StyleType = 'AUTO' | 'GENERAL' | 'REALISTIC' | 'DESIGN' | 'FICTION';

/**
 * Valid describe model versions.
 */
export type DescribeModelVersion = 'V_2' | 'V_3';

/**
 * Color palette preset names.
 */
export type ColorPalettePreset =
  | 'EMBER'
  | 'FRESH'
  | 'JUNGLE'
  | 'MAGIC'
  | 'MELON'
  | 'MOSAIC'
  | 'PASTEL'
  | 'ULTRAMARINE';

/**
 * Custom color palette with hex colors.
 */
export interface CustomColorPalette {
  members: Array<{
    color_hex: string;
    color_weight?: number;
  }>;
}

/**
 * Color palette can be a preset name or custom palette.
 */
export type ColorPalette = ColorPalettePreset | CustomColorPalette;

// ==================== GENERATION PARAMETER TYPES ====================

/**
 * Base parameters common to most generation methods.
 */
export interface BaseGenerationParams {
  /** Random seed for reproducibility */
  seed?: number;
  /** Number of images to generate (1-8) */
  numImages?: number;
  /** Rendering speed (FLASH, TURBO, DEFAULT, QUALITY) */
  renderingSpeed?: RenderingSpeed;
  /** Style preset name */
  stylePreset?: string;
  /** Color palette (preset name or custom) */
  colorPalette?: ColorPalette | string;
  /** Style codes array */
  styleCodes?: string[];
}

/**
 * Parameters for generate operation.
 */
export interface GenerateParams extends BaseGenerationParams {
  /** Generation prompt (required, max 10,000 chars) */
  prompt: string;
  /** Image resolution (e.g., '1024x1024') */
  resolution?: string;
  /** Aspect ratio (e.g., '1x1', '16x9') */
  aspectRatio?: string;
  /** Magic prompt option (AUTO, ON, OFF) */
  magicPrompt?: MagicPromptOption;
  /** Negative prompt */
  negativePrompt?: string;
  /** Style type (AUTO, GENERAL, REALISTIC, DESIGN, FICTION) */
  styleType?: StyleType;
}

/**
 * Parameters for edit(), which since 3.0 calls POST /v2/image/inpaint/ideogram-3
 * (multipart). The v1 /v1/ideogram-v3/edit endpoint it called before was
 * deprecated by Ideogram on 2026-04-29.
 *
 * The 2.x uppercase values (magicPrompt 'AUTO', renderingSpeed 'DEFAULT',
 * styleType 'GENERAL', stylePreset 'BAUHAUS') are still accepted and sent
 * lowercase, which the v2 endpoint requires. Two 2.x inputs have no v2
 * equivalent and throw: colorPalette (the endpoint ignores it) and
 * renderingSpeed 'FLASH'.
 */
export interface EditParams extends V2RequestOptions {
  /** Editing prompt (required, max 10,000 chars) */
  prompt: string;
  /** Input image path or Buffer (required, max 25MB; JPEG, PNG or WEBP) */
  image: ImageInput;
  /** Mask, same size as the image: black marks the region to repaint (required) */
  mask: ImageInput;
  /** Magic prompt: 'auto', 'on', 'off' (2.x uppercase accepted) */
  magicPrompt?: MagicPromptOption | MagicPromptMode;
  /** Number of images (1-8) */
  numImages?: number;
  /** Random seed (0..2147483647) */
  seed?: number;
  /** 'turbo', 'default' (API default), 'quality' (2.x uppercase accepted; 'FLASH' throws) */
  renderingSpeed?: RenderingSpeed | RenderingSpeedV4;
  /** Style type (2.x uppercase accepted); v2 adds 'custom' and 'stylized'. API default 'general'. */
  styleType?: StyleType | StyleTypeV2;
  /** Style preset name (see V2_STYLE_PRESETS; 2.x uppercase accepted) */
  stylePreset?: string;
  /** 8-character hexadecimal style codes */
  styleCodes?: string[];
  /** Style reference images (max 10, 25MB each) */
  styleReferenceImages?: ImageInput[];
  /** Run copyright detection; flagged images return with is_image_safe: false */
  enableCopyrightDetection?: boolean;
  /** Return a generation_id at once; poll with getGeneration / waitForGeneration */
  async?: boolean;
  /** HTTPS URL Ideogram POSTs the finished result to */
  webhookUrl?: string;
  /**
   * No longer accepted: the v2 inpaint endpoint defines no color palette in
   * Ideogram's spec (2026-12-15). Passing one throws.
   * @deprecated
   */
  colorPalette?: ColorPalette | string;
}

/**
 * Parameters for remix operation.
 */
export interface RemixParams extends BaseGenerationParams {
  /** Remix prompt (required) */
  prompt: string;
  /** Input image path or Buffer (required) */
  image: string | Buffer;
  /** Image weight (0-100) */
  imageWeight?: number;
  /** Output resolution */
  resolution?: string;
  /** Output aspect ratio */
  aspectRatio?: string;
  /** Magic prompt option (AUTO, ON, OFF) */
  magicPrompt?: MagicPromptOption;
  /** Negative prompt */
  negativePrompt?: string;
  /** Style type (AUTO, GENERAL, REALISTIC, DESIGN, FICTION) */
  styleType?: StyleType;
}

/**
 * Parameters for reframe operation.
 */
export interface ReframeParams extends BaseGenerationParams {
  /** Input square image path or Buffer (required) */
  image: string | Buffer;
  /** Target resolution (required) */
  resolution: string;
}

/**
 * Parameters for replace background operation.
 */
export interface ReplaceBackgroundParams extends BaseGenerationParams {
  /** Background description prompt (required) */
  prompt: string;
  /** Input image path or Buffer (required) */
  image: string | Buffer;
  /** Magic prompt option (AUTO, ON, OFF) */
  magicPrompt?: MagicPromptOption;
}

/** How much upscale() enlarges an image. */
export type UpscaleFactor = 'x2' | 'x4' | 'x8' | (string & {});

/**
 * Parameters for upscale(), which since 2.0 calls POST /v2/image/upscale/auto
 * (multipart): Ideogram picks the upscaling model per request.
 *
 * The 1.x fields (prompt, resemblance, detail, magicPromptOption, numImages)
 * belonged to the v1 /upscale endpoint, which Ideogram retired: on 2026-11-22
 * it answered every request with 400 "The selected model version is no longer
 * supported". The v2 upscaler has no equivalent for them, and upscale() throws
 * if one is passed rather than dropping it silently.
 */
export interface UpscaleParams {
  /** Input image path or Buffer (required, max 50MB). */
  image: string | Buffer;
  /** 'x2' (default), 'x4' or 'x8'. Rejected when the output would exceed 8192px on either side. */
  upscaleFactor?: UpscaleFactor;
  /** Random seed (0..2147483647). */
  seed?: number;
  /** Return as soon as the request is accepted; poll with getGeneration / waitForGeneration. */
  async?: boolean;
  /** HTTPS URL Ideogram POSTs the finished result to. */
  webhookUrl?: string;
  /** Price the request instead of running it; resolves to a PriceQuote (EDRYRUNIGNORED if the API ran it instead). */
  dryRun?: boolean;
  /** Per-request timeout in ms (default 300000). */
  timeoutMs?: number;
}

/** One upscaled image. `url` is empty when it failed safety checks. */
export interface UpscaledImage {
  url?: string | null;
  resolution: string;
  is_image_safe: boolean;
  seed: number;
}

/** Response from upscale(). `data` is present only for synchronous requests. */
export interface UpscaleResponse {
  generation_id: string;
  seed: number;
  /** Output width in pixels. */
  width: number;
  /** Output height in pixels. */
  height: number;
  data?: UpscaledImage[];
}

/**
 * Parameters for describe operation.
 */
export interface DescribeParams {
  /** Input image path or Buffer (required) */
  image: string | Buffer;
  /** Model version (V_2, V_3) */
  describeModelVersion?: DescribeModelVersion;
}

// ==================== RESPONSE TYPES ====================

/**
 * Individual image data from API response.
 */
export interface ImageData {
  /** Image URL */
  url: string;
  /** Image resolution */
  resolution?: string;
  /** Seed used for generation */
  seed?: number;
  /** Whether image is safe */
  is_image_safe?: boolean;
  /** Prompt used */
  prompt?: string;
}

/**
 * API response for generation operations.
 */
export interface GenerationResponse {
  /** Array of generated image data */
  data: ImageData[];
  /** Creation timestamp */
  created?: string;
}

/**
 * Individual description from describe API.
 */
export interface Description {
  /** Description text */
  text: string;
}

/**
 * API response for describe operation.
 */
export interface DescribeResponse {
  /** Array of descriptions */
  descriptions: Description[];
}

// ==================== OPERATION CONSTRAINTS TYPES ====================

/**
 * Constraint for prompt validation.
 */
export interface PromptConstraint {
  required: boolean;
  maxLength: number;
}

/**
 * Constraint for image input.
 */
export interface ImageConstraint {
  required: boolean;
  formats: string[];
  mustBeSquare?: boolean;
}

/**
 * Constraint for numeric range.
 */
export interface RangeConstraint {
  min: number;
  max: number;
  default?: number;
}

/**
 * Constraint for options (enum values).
 */
export interface OptionsConstraint {
  options: readonly string[];
  default?: string;
  required?: boolean;
}

/**
 * Color palette constraint.
 */
export interface ColorPaletteConstraint {
  presets: readonly string[];
}

/**
 * Constraints for a specific operation.
 */
export interface OperationConstraint {
  prompt?: PromptConstraint;
  image?: ImageConstraint;
  mask?: ImageConstraint;
  resolution?: OptionsConstraint;
  aspectRatio?: OptionsConstraint;
  renderingSpeed?: OptionsConstraint;
  magicPrompt?: OptionsConstraint;
  numImages?: RangeConstraint;
  styleType?: OptionsConstraint;
  stylePreset?: OptionsConstraint;
  colorPalette?: ColorPaletteConstraint;
  imageWeight?: RangeConstraint;
  resemblance?: RangeConstraint;
  detail?: RangeConstraint;
  magicPromptOption?: OptionsConstraint;
  describeModelVersion?: OptionsConstraint;
}

/**
 * Operation constraint key.
 */
export type OperationKey =
  | 'generate-v3'
  | 'remix-v3'
  | 'reframe-v3'
  | 'replace-background-v3'
  | 'describe';

/**
 * All operation constraints mapped by operation key.
 */
export type OperationConstraints = {
  [K in OperationKey]: OperationConstraint;
};

// ==================== VALIDATION TYPES ====================

/**
 * Validation result from parameter validation.
 */
export interface ValidationResult {
  /** Whether validation passed */
  valid: boolean;
  /** Array of error messages */
  errors: string[];
}

/**
 * Parameters for operation validation.
 */
export interface ValidationParams {
  prompt?: string;
  resolution?: string;
  aspectRatio?: string;
  renderingSpeed?: string;
  magicPrompt?: string;
  numImages?: number;
  styleType?: string;
  stylePreset?: string;
  imageWeight?: number;
  resemblance?: number;
  detail?: number;
  magicPromptOption?: string;
  describeModelVersion?: string;
  image?: string | Buffer;
  [key: string]: unknown;
}

// ==================== UTILITY TYPES ====================

/**
 * Spinner object for long-running operations.
 */
export interface SpinnerObject {
  /** Start the spinner animation */
  start(): void;
  /** Stop the spinner and optionally show final message */
  stop(finalMessage?: string | null): void;
  /** Update the spinner message */
  update(newMessage: string): void;
}

/**
 * File format for read/write operations.
 */
export type FileFormat = 'json' | 'txt' | 'binary' | 'auto';

/**
 * Image dimensions result.
 */
export interface ImageDimensions {
  width: number;
  height: number;
}

// ==================== HTTP TYPES ====================

/**
 * Generic error status codes with messages.
 */
export interface GenericErrorMessages {
  [statusCode: number]: string;
}

/**
 * Error response body.
 */
export interface ApiErrorResponse {
  message?: string;
  detail?: unknown;
  error?: string;
  /** RFC 7807 problem documents (v2 validation errors). */
  title?: string;
  status?: number;
  type?: string;
  /** v2 402/429 bodies. */
  reject_reason?: string;
  max_inflight_requests?: number;
  task_completion_speed?: string;
}

// ==================== V2 API (Ideogram 4.x / auto / SVG / video) ====================
//
// Shapes below are taken from Ideogram's v2 OpenAPI document
// (https://developer.ideogram.ai/openapi/ideogram-api-v2.json), first read
// 2026-11-08 and re-read 2026-11-22, and, where that document is silent, from
// live dry-run responses on those dates. `PriceQuote` is referenced by the spec
// but never defined there; its fields were observed, not documented. Every enum
// below is widened with `(string & {})` so a value Ideogram adds later still
// type-checks: the API validates enums server-side and answers a 400 that lists
// the allowed values.
//
// The 2026-11-22 re-read found the API had moved under the 2026-11-08 code:
// Ideogram 4.6 had shipped, `auto` had gained `style_type` / `color_palette`
// and dropped `private`, and precise edit's `context_window` default had
// become `auto`. A wrapper that mirrors a live API decays this way silently;
// re-diff against the spec before each release.

/** Widened string union: autocompletes the known values, accepts any string. */
export type OpenString<T extends string> = T | (string & {});

/** Magic prompt mode for the v2 endpoints (lowercase, unlike v3's AUTO/ON/OFF). */
export type MagicPromptMode = OpenString<'auto' | 'on' | 'off'>;

/** Rendering speed for the Ideogram 4.0 endpoints (lowercase, unlike v3). */
export type RenderingSpeedV4 = OpenString<'turbo' | 'default' | 'quality'>;

/** Rendering quality for Ideogram 4.5. `very_low` requires source images on generate. */
export type QualityV45 = OpenString<'very_low' | 'low' | 'medium' | 'high'>;

/** Output background for Ideogram 4.5. */
export type BackgroundV45 = OpenString<'auto' | 'transparent' | 'opaque'>;

/** Output resolution tier (pixel budget) for Ideogram 4.0 transparent. */
export type OutputResolutionTier = OpenString<'1k' | '2k' | '4k' | '8k'>;

/** Resolution tier for automatic model selection. */
export type AutoResolutionTier = OpenString<'1k' | '2k' | '4k'>;

/**
 * Output size for Ideogram 4.6 generate: 'auto' (default, currently 2K),
 * 'auto_2k', 'auto_4k' (not at very_low quality), 'source' (needs images),
 * or an exact 'WIDTHxHEIGHT'. Ideogram 4.5 accepts only 'auto', 'source' or
 * an exact size.
 */
export type ImageSizeV46 = OpenString<'auto' | 'auto_2k' | 'auto_4k' | 'source'>;

/** Style type for automatic model selection (lowercase, unlike v3's AUTO/GENERAL/...). */
export type AutoStyleType = OpenString<
  'auto' | 'general' | 'realistic' | 'design' | 'custom' | 'fiction' | 'stylized'
>;

/** v2 color palette preset names (lowercase, unlike v3's EMBER/FRESH/...). */
export type V2ColorPalettePreset = OpenString<
  'ember' | 'fresh' | 'jungle' | 'magic' | 'melon' | 'mosaic' | 'pastel' | 'ultramarine'
>;

/**
 * A v2 color palette: a preset `{ name }` or explicit `{ members }`, never both.
 * A bare preset name string is accepted as shorthand for `{ name }`.
 */
export type V2ColorPalette =
  | V2ColorPalettePreset
  | { name: V2ColorPalettePreset }
  | { members: Array<{ color_hex: string; color_weight?: number }> };

/** An image input: a local file path or the raw bytes. */
export type ImageInput = string | Buffer;

/** An audio input (MP3 or WAV): a local file path or the raw bytes. */
export type AudioInput = string | Buffer;

/** Kind of Ideogram asset an AssetIdentifier points at. */
export type AssetType = OpenString<'ASSET' | 'CANVAS_ASSET' | 'LAYERED_ASSET' | 'RESPONSE' | 'UPLOAD'>;

/** A reference to an existing uploaded or generated Ideogram asset. */
export interface AssetIdentifier {
  asset_type: AssetType;
  asset_id: string;
  /** Collection the asset was picked from (22-char URL-safe base64). Attribution only; grants no access. */
  collection_id?: string;
}

/**
 * Options every v2 request accepts, including the always-asynchronous SVG and
 * video endpoints.
 */
export interface V2RequestOptions {
  /**
   * Price the request instead of running it; the method resolves to a
   * PriceQuote. The library checks a quote came back: if the API ran the
   * request anyway, it throws EDRYRUNIGNORED (possiblyBilled true).
   */
  dryRun?: boolean;
  /** Per-request timeout in ms (default 300000 for v2 endpoints). */
  timeoutMs?: number;
}

/**
 * Options shared by every v2 image generation endpoint.
 */
export interface V2CommonParams extends V2RequestOptions {
  /** Prompt: natural language, or a structured Ideogram 4.0 JSON prompt (max 10,000 chars). */
  prompt: string;
  /** Random seed (0..2147483647). */
  seed?: number;
  /** Number of images (1-8). */
  numImages?: number;
  /** Return as soon as the request is accepted; poll with getGeneration / waitForGeneration. */
  async?: boolean;
}

/** Options for endpoints that accept a webhook and copyright detection. */
export interface V2DeliveryParams {
  /** HTTPS URL Ideogram POSTs the finished result to (signed with Ed25519). */
  webhookUrl?: string;
  /** Run copyright detection; flagged images return with is_image_safe: false. */
  enableCopyrightDetection?: boolean;
}

/** POST /v2/image/generate/ideogram-4 (JSON). */
export interface GenerateV4Params extends V2CommonParams, V2DeliveryParams {
  magicPrompt?: MagicPromptMode;
  /** One of the 38 Ideogram 4.0 resolutions (see V4_RESOLUTIONS). Omit to pick from the prompt. */
  resolution?: string;
  renderingSpeed?: RenderingSpeedV4;
}

/** POST /v2/image/generate/ideogram-4-transparent (JSON). */
export interface GenerateV4TransparentParams extends V2CommonParams, V2DeliveryParams {
  magicPrompt?: MagicPromptMode;
  /** Aspect ratio (e.g. '1x1', '16x9') or 'auto' (default). */
  aspectRatio?: string;
  /** Pixel budget tier; tiers above 2k are produced by upscaling. Default '1k'. */
  outputResolution?: OutputResolutionTier;
  renderingSpeed?: RenderingSpeedV4;
}

/** POST /v2/image/generate/ideogram-4-custom-model (JSON). */
export interface GenerateV4CustomParams extends V2CommonParams, V2DeliveryParams {
  /** `model/<model_name>/version/<version_name>` */
  customModelUri: string;
  /** Remove the background and return transparent PNGs (no extra charge). */
  transparentBackground?: boolean;
  magicPrompt?: MagicPromptMode;
  resolution?: string;
  /** When omitted, a speed the custom model supports is used. */
  renderingSpeed?: RenderingSpeedV4;
}

/** POST /v2/image/generate/ideogram-4-5 (multipart). */
export interface GenerateV45Params extends V2CommonParams, V2DeliveryParams {
  magicPrompt?: MagicPromptMode;
  /** Source images to edit (max 5, 25MB each). The first is edited; others are references. */
  images?: ImageInput[];
  /**
   * Mask for the first source image: black = edit, white = keep. That is the intent; the API does not
   * reliably confine edits to the masked area. Same size as images[0].
   */
  mask?: ImageInput;
  /**
   * 4.5: 'auto', 'source' (needs images) or an exact 'WIDTHxHEIGHT'.
   * 4.6 adds 'auto_2k' and 'auto_4k' (see ImageSizeV46). Cannot be set with a mask.
   */
  size?: string;
  background?: BackgroundV45;
  /**
   * 4.5: defaults to 'medium' with source images, 'high' without; 'very_low' needs source images.
   * 4.6: defaults to 'medium'; 'very_low' works without source images and renders up to 2K.
   */
  quality?: QualityV45;
}

/**
 * POST /v2/image/generate/ideogram-4-6 (multipart). Same fields as 4.5; the
 * limits differ (4096x4096 total, 'auto_2k' / 'auto_4k' sizes), and
 * validateV2Params('generate-v46', ...) applies the 4.6 ones.
 */
export type GenerateV46Params = GenerateV45Params;

/** POST /v2/image/generate/auto (multipart). */
export interface GenerateAutoParams extends V2CommonParams {
  /** Source images to edit (max 10, 25MB each). */
  images?: ImageInput[];
  /** Cannot be combined with source images. */
  negativePrompt?: string;
  /** 'auto' (default) or 'WIDTHxHEIGHT'-style ratio. Mutually exclusive with resolution. */
  aspectRatio?: string;
  /** 'WIDTHxHEIGHT'; served at the closest size the selected model supports. */
  resolution?: string;
  resolutionTier?: AutoResolutionTier;
  magicPrompt?: MagicPromptMode;
  /**
   * A value other than 'auto' limits the request to a model that supports it.
   * Cannot be combined with source images.
   */
  styleType?: AutoStyleType;
  /** Limits the request to a model that supports palettes. Cannot be combined with source images. */
  colorPalette?: V2ColorPalette;
}

/** POST /v2/image/precise-edit/ideogram-4-5 (multipart). */
export interface PreciseEditV45Params extends V2CommonParams, V2DeliveryParams {
  /** The image to edit (max 50MB, 67,108,864 px). Output keeps its exact width and height. */
  image: ImageInput;
  /** Guide images, never edited (max 4; max 3 with a mask). */
  referenceImages?: ImageInput[];
  /**
   * Mask: black = edit, white = keep. That is the intent; the API does not reliably confine edits
   * to the masked area. Same size as image.
   */
  mask?: ImageInput;
  /**
   * 'auto' (the default: a region around the mask; without a mask it edits the
   * whole image, like 'none'), 'none', or 'y_min,x_min,y_max,x_max'.
   */
  contextWindow?: string;
  /** Default 'medium'. On 4.5 the only field that affects price; on 4.6 an image over 2048x2048 bills at the 4K price. */
  quality?: QualityV45;
}

/**
 * POST /v2/image/precise-edit/ideogram-4-6 (multipart). Same fields as 4.5;
 * the whole-image edit bound is 4096x4096 (2048x2048 at very_low) instead of 2048x2048.
 */
export type PreciseEditV46Params = PreciseEditV45Params;

/** SVG rendering quality. */
export type SvgQuality = OpenString<'low' | 'medium' | 'high'>;

/**
 * POST /v2/svg/generate/ideogram-vector-1 (multipart). Always asynchronous:
 * the response is a generation_id to poll.
 */
export interface GenerateSvgParams extends V2RequestOptions {
  /** Max 9,500 characters. */
  prompt: string;
  /** Source images to transform. The first is the primary source; others are references. */
  images?: ImageInput[];
  /** Existing Ideogram assets to use as sources. Take priority over `images` when both are set. */
  imageAssetIdentifiers?: AssetIdentifier[];
  /** One of the Ideogram 4.0 aspect ratios (see V4_ASPECT_RATIOS). Default 'auto'. */
  aspectRatio?: string;
  /** Default 'medium'. */
  quality?: SvgQuality;
  /** Number of SVGs (1-8). */
  numImages?: number;
  /** Random seed (0..2147483647). */
  seed?: number;
  /** When false, every shape is one flat color. Default true. */
  useGradient?: boolean;
  /** Outputs are private by default; enterprise outputs are always private. */
  private?: boolean;
  /** URL-safe base64 ID of a writable destination collection. */
  targetCollectionId?: string;
  /** HTTPS URL Ideogram POSTs the finished result to. */
  webhookUrl?: string;
}

// ---- Video (always asynchronous: every response is a generation_id to poll) ----

/** MiniMax H3 aspect ratios. */
export type MinimaxH3AspectRatio = OpenString<'21x9' | '16x9' | '4x3' | '1x1' | '3x4' | '9x16'>;

/** MiniMax H3 resolution tiers (uppercase, as MiniMax spells them). 2K and 4K are upscaled from 768P. */
export type MinimaxH3Resolution = OpenString<'480P' | '768P' | '2K' | '4K'>;

/** How much MiniMax H3 may rewrite the prompt. 'disabled' uses it as written. */
export type MinimaxH3PromptExpansionMode = OpenString<'disabled' | 'fast' | 'balanced' | 'quality'>;

/** Seedance 2.5 aspect ratios; 'auto' lets the model choose from the prompt. */
export type Seedance25AspectRatio = OpenString<'auto' | '21x9' | '16x9' | '4x3' | '1x1' | '3x4' | '9x16'>;

/** Seedance 2.5 resolution tiers (lowercase; '4k' added by Ideogram after 2026-11-22). */
export type Seedance25Resolution = OpenString<'480p' | '720p' | '1080p' | '4k'>;

/** Fields every video endpoint accepts. */
export interface VideoBaseParams extends V2RequestOptions {
  prompt: string;
  /** Length in seconds. MiniMax H3: 5-15 (default 5). Seedance 2.5: 4-30 (omit to let the model pick). */
  duration?: number;
  /** HTTPS URL Ideogram POSTs the finished result to. */
  webhookUrl?: string;
}

/** POST /v2/video/generate/minimax-h3-text-to-video (JSON). Prompt max 2,000 chars. */
export interface MinimaxH3TextToVideoParams extends VideoBaseParams {
  /** Default '16x9'. */
  aspectRatio?: MinimaxH3AspectRatio;
  /** Default '2K'. */
  resolution?: MinimaxH3Resolution;
}

/** POST /v2/video/generate/minimax-h3-image-to-video (multipart). */
export interface MinimaxH3ImageToVideoParams extends VideoBaseParams {
  /** First frame (max 50MB). */
  image: ImageInput;
  /** Optional last frame (max 50MB); the video transitions from `image` to it. */
  endImage?: ImageInput;
  /** Default '2K'. */
  resolution?: MinimaxH3Resolution;
}

/** POST /v2/video/generate/minimax-h3-reference-to-video (multipart). */
export interface MinimaxH3ReferenceToVideoParams extends VideoBaseParams {
  /** Reference images (max 50MB each), addressed in the prompt as Image 1, Image 2, ... */
  referenceImages?: ImageInput[];
  /**
   * MP3 or WAV references (max 3, 15MB and 2-15s each, 15s in total), addressed
   * as Audio 1..3. Require at least one reference image.
   */
  referenceAudios?: AudioInput[];
  /** Default '16x9'. */
  aspectRatio?: MinimaxH3AspectRatio;
  /** Default '2K'. */
  resolution?: MinimaxH3Resolution;
  /** Default 'balanced'. */
  promptExpansionMode?: MinimaxH3PromptExpansionMode;
}

/** POST /v2/video/generate/seedance-2-5-text-to-video (JSON). Prompt max 30,000 chars. */
export interface Seedance25TextToVideoParams extends VideoBaseParams {
  /** Default 'auto'. */
  aspectRatio?: Seedance25AspectRatio;
  /** Default '720p'. */
  resolution?: Seedance25Resolution;
  /** Generate an audio track. Documented to roughly double the cost (a 480p / 4s request on 2026-11-22 billed the same); stricter output moderation. Default false. */
  generateAudio?: boolean;
}

/** POST /v2/video/generate/seedance-2-5-image-to-video (multipart). */
export interface Seedance25ImageToVideoParams extends VideoBaseParams {
  /** First frame (max 50MB). */
  image: ImageInput;
  /** Optional last frame (max 50MB). */
  endImage?: ImageInput;
  /** Default '720p'. */
  resolution?: Seedance25Resolution;
  /** Default false. */
  generateAudio?: boolean;
}

/** POST /v2/video/generate/seedance-2-5-reference-to-video (multipart). */
export interface Seedance25ReferenceToVideoParams extends VideoBaseParams {
  /**
   * Reference images (max 50MB each), addressed as [Image1], [Image2], ...
   * The API requires at least one, although the schema marks the field optional.
   */
  referenceImages?: ImageInput[];
  /** MP3 or WAV references (15MB and 2-30s each, 30s in total). Require a reference image. */
  referenceAudios?: AudioInput[];
  /** Default 'auto'. */
  aspectRatio?: Seedance25AspectRatio;
  /** Default '720p'. */
  resolution?: Seedance25Resolution;
  /** Default false. */
  generateAudio?: boolean;
}

// ==================== Added 2026-12-15 (3.0) ====================
// Fields from the v2 OpenAPI document of 2026-12-15. Where a rule came from a
// live dry run instead, the comment says so.

/** Style types on the v2 Ideogram 3.0 endpoints (lowercase; adds custom and stylized). */
export type StyleTypeV2 = OpenString<'auto' | 'general' | 'realistic' | 'design' | 'custom' | 'fiction' | 'stylized'>;

/**
 * Fields shared by the remix endpoints. No `seed`: the 4.6, 4.5 and 4.0 remix
 * endpoints define none in Ideogram's spec (2026-12-15); a dry run also priced a
 * negative seed, which only shows the price ignores it. remixAuto adds it back.
 */
interface RemixBaseParams extends Omit<V2CommonParams, 'seed'>, V2DeliveryParams {
  /** How closely the result follows the source (1-100). Omit to let the server choose from the prompt. */
  imageWeight?: number;
}

/**
 * POST /v2/image/remix/ideogram-4-6 or /ideogram-4-5 (multipart). Pass the
 * source as `image` or as `imageAssetIdentifier`, never both.
 */
export interface RemixV45Params extends RemixBaseParams {
  /** The image to transform. Saved to your account as the remix's source. */
  image?: ImageInput;
  /** An existing Ideogram asset as the source, in place of `image`. */
  imageAssetIdentifier?: AssetIdentifier;
  /** Up to 4 images brought into the result (a product, a logo, a style). Not with referenceImageAssetIdentifiers. */
  referenceImages?: ImageInput[];
  /** Up to 4 existing assets as references. Not with referenceImages. */
  referenceImageAssetIdentifiers?: AssetIdentifier[];
  /**
   * 4.6: 'source' (default, 2K), 'source_4k', or an exact 'WIDTHxHEIGHT' (multiples of 32, >= 256px,
   * <= 4096x4096 pixels, <= 6:1). 4.5: 'source' or a supported 4.5 size. A size whose aspect ratio
   * differs from the source cannot be combined with imageWeight.
   */
  size?: string;
  /** Default 'high'. */
  quality?: OpenString<'low' | 'medium' | 'high'>;
}

/** POST /v2/image/remix/ideogram-4-6 (multipart). Same fields as 4.5; 4.6 adds 'source_4k' and free exact sizes. */
export type RemixV46Params = RemixV45Params;

/** POST /v2/image/remix/ideogram-4 (multipart). */
export interface RemixV4Params extends RemixBaseParams {
  /** The image to transform (max 50MB). */
  image: ImageInput;
  /** One of the 38 Ideogram 4.0 resolutions. Omit to keep the source's shape. */
  resolution?: string;
  renderingSpeed?: RenderingSpeedV4;
}

/** POST /v2/image/remix/auto (multipart): Ideogram picks the model. */
export interface RemixAutoParams extends RemixBaseParams {
  /** The image to remix (max 50MB). Used for this request only; not saved. */
  image: ImageInput;
  /** Honored only when the chosen model supports reproducible remixes. */
  seed?: number;
  negativePrompt?: string;
  /** 'WIDTHxHEIGHT'; served at the closest supported size. Not with aspectRatio. */
  resolution?: string;
  /** 'auto' (default) or a ratio such as '16x9'. */
  aspectRatio?: string;
  /** '1k' or '2k'. Palettes, style codes, presets and non-auto style types work at 1k only. */
  resolutionTier?: OpenString<'1k' | '2k'>;
  magicPrompt?: MagicPromptMode;
  /** Lowercase style preset (see V2_STYLE_PRESETS). */
  stylePreset?: string;
  colorPalette?: V2ColorPalette;
  /** 8-character hexadecimal style codes. */
  styleCodes?: string[];
  styleType?: AutoStyleType;
}

/** POST /v2/image/describe/ideogram-4 (multipart). Synchronous; there is no dry run (see describeV4). */
export interface DescribeV4Params {
  /** The image to describe (max 10MB). */
  image: ImageInput;
  /** Include bounding boxes for subjects and text (API default true). */
  includeBbox?: boolean;
  /** Include a free-form style description (API default false). */
  includeStyleDescriptions?: boolean;
  /** Include free-form tags (API default false). */
  includeTags?: boolean;
  /** Per-request timeout in ms (default 300000). */
  timeoutMs?: number;
}

/** A structured Ideogram 4.0 prompt (V4JsonPrompt). Only the documented top-level fields are typed. */
export interface V4JsonPrompt {
  high_level_description: string;
  compositional_deconstruction: Record<string, unknown>;
  style_description?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Response from POST /v2/image/describe/ideogram-4. */
export interface DescribeV4Response {
  description_id: string;
  created: string;
  json_prompt: V4JsonPrompt;
}

/** POST /v2/image/remove-background/ideogram-1 (multipart). Returns a transparent PNG. */
export interface RemoveBackgroundParams extends V2RequestOptions {
  /** The source image (max 25MB). */
  image: ImageInput;
  /** Keep the result out of the public gallery. Omitted: your plan's setting, else public. */
  private?: boolean;
  /** Return a generation_id at once instead of waiting. */
  async?: boolean;
}

/** POST /v2/image/remove-object/ideogram-1 (multipart). Always asynchronous. */
export interface RemoveObjectParams extends V2RequestOptions {
  /** The source image (max 50MB). */
  image: ImageInput;
  /** Same size as image; WHITE (>= 128) marks what to remove (the opposite of edit()'s mask). */
  mask: ImageInput;
  seed?: number;
}

/** POST /v2/image/replace-background/ideogram-4-5 (multipart). Always asynchronous. */
export interface ReplaceBackgroundV45Params extends V2RequestOptions {
  /** The source image (max 50MB); its people are kept. */
  image: ImageInput;
  /** A photo of the setting to match; its people are not copied. */
  backgroundReference: ImageInput;
  /** 1-4. */
  numImages?: number;
  /** Omitted: private. */
  private?: boolean;
  webhookUrl?: string;
}

/** POST /v2/image/replace-background/gpt-image-2 (multipart). Always asynchronous. */
export interface ReplaceBackgroundGptImage2Params extends V2RequestOptions {
  /**
   * The source image (max 50MB). The API requires sides that are multiples of 16, a long edge
   * <= 3840, a ratio <= 3:1 and 655,360 to 8,294,400 pixels (400 message, dry run 2026-12-15).
   */
  image: ImageInput;
  /** The new background (max 4,000 characters). */
  prompt: string;
  quality?: OpenString<'low' | 'medium' | 'high'>;
  numImages?: number;
  /** Omitted: your plan's setting. Enterprise generations are always private. */
  private?: boolean;
  webhookUrl?: string;
}

/** Nano Banana 2 reframe ratios, written 'W:H' (unlike the other v2 'WxH' ratios). */
export type NanoBanana2AspectRatio = OpenString<
  '1:1' | '3:2' | '2:3' | '4:3' | '3:4' | '5:4' | '4:5' | '16:9' | '9:16' | '21:9' | '4:1' | '1:4' | '8:1' | '1:8'
>;

/** POST /v2/image/reframe/nano-banana-2 (multipart). Always asynchronous. */
export interface ReframeNanoBanana2Params extends V2RequestOptions {
  /** The image to expand (max 50MB). */
  image: ImageInput;
  /** Required, 'W:H' (e.g. '16:9'). */
  aspectRatio: NanoBanana2AspectRatio;
  /** 1-4. */
  numImages?: number;
}

/** Response from edit() (v2 inpaint): the images (sync) plus the seed and output size the request resolved to. */
export interface EditResponse extends V2GenerationResponse {
  seed: number;
  width: number;
  height: number;
}

/** One foreground image from removeBackground: only `url` and `is_image_safe` (spec, 2026-12-15). */
export interface RemovedBackgroundImage {
  url?: string | null;
  is_image_safe: boolean;
}

/** Response from removeBackground: one foreground image in `data` when synchronous. */
export interface RemoveBackgroundResponse {
  generation_id: string;
  data?: RemovedBackgroundImage[];
}

/** Acknowledgement from Nano Banana 2 reframe: the id plus the seed and output size it resolved to. */
export interface ReframeNanoBanana2Response extends V2Acknowledgement {
  seed: number;
  width: number;
  height: number;
}

/** Fields every model upscaler accepts. */
interface UpscaleModelBaseParams extends V2RequestOptions {
  /** The source image (max 50MB). Used for this request only. */
  image: ImageInput;
  async?: boolean;
  webhookUrl?: string;
}

/** POST /v2/image/upscale/nano-banana-pro: regenerate at a higher tier. */
export interface UpscaleNanoBananaProParams extends UpscaleModelBaseParams {
  /** Optional guidance (max 2,000 characters). */
  prompt?: string;
  /** '1K', '2K' (default) or '4K'; rejected when the source is already at or above it. */
  resolutionTier?: OpenString<'1K' | '2K' | '4K'>;
}

/** Topaz face recovery: when faceEnhancement is true the docs require both numbers. */
interface TopazFaceParams {
  faceEnhancement?: boolean;
  /** 0-1. */
  faceEnhancementStrength?: number;
  /** 0 (faithful) to 1 (creative). */
  faceEnhancementCreativity?: number;
  /** Where enhancements apply. Omit to let the model choose. */
  subjectDetection?: OpenString<'all' | 'foreground' | 'background'>;
  /** 0-1. Omit to let the model choose. */
  sharpen?: number;
  /** 0-1. Omit to let the model choose. */
  denoise?: number;
}

/** POST /v2/image/upscale/topaz-bloom-2: creative upscale. */
export interface UpscaleTopazBloom2Params extends UpscaleModelBaseParams {
  upscaleFactor?: UpscaleFactor;
  /** Optional guidance (max 1,024 characters). */
  prompt?: string;
  /** 1 (faithful) to 9 (creative); default 3. */
  creativity?: number;
  /** Keep the source colors (default true). */
  colorPreservation?: boolean;
  seed?: number;
}

/** POST /v2/image/upscale/topaz-redefine: creative upscale with prompt or autoprompt. */
export interface UpscaleTopazRedefineParams extends UpscaleModelBaseParams, TopazFaceParams {
  upscaleFactor?: UpscaleFactor;
  /** Optional guidance (max 1,024 characters); ignored with autoprompt. */
  prompt?: string;
  /** 1-9; default 3. */
  creativity?: number;
  /** The model describes the image itself. */
  autoprompt?: boolean;
  /** 1-5; default 1. */
  texture?: number;
  /** Apply a detail adjustment after rendering. */
  detail?: boolean;
  /** 0-10. */
  detailStrength?: number;
  seed?: number;
}

/** POST /v2/image/upscale/topaz-standard-2 and /topaz-text-refine. */
export interface UpscaleTopazStandard2Params extends UpscaleModelBaseParams, TopazFaceParams {
  upscaleFactor?: UpscaleFactor;
  /** Overall intensity, 0.01-1. */
  strength?: number;
  /** Compression artifact removal, 0-1. */
  fixCompression?: number;
}

/** POST /v2/image/upscale/topaz-text-refine. Same fields as Standard V2. */
export type UpscaleTopazTextRefineParams = UpscaleTopazStandard2Params;

/** POST /v2/image/upscale/topaz-wonder-3-5. */
export interface UpscaleTopazWonder35Params extends UpscaleModelBaseParams {
  upscaleFactor?: UpscaleFactor;
  /** Default 'high'. */
  enhancementStrength?: OpenString<'low' | 'medium' | 'high'>;
  seed?: number;
}

/** POST /v2/image/upscale/topaz-wonder-4: one-pass restore; x2 or x4 only, output <= 100 megapixels. */
export interface UpscaleTopazWonder4Params extends UpscaleModelBaseParams {
  upscaleFactor?: OpenString<'x2' | 'x4'>;
}

/** POST /v2/svg/vectorize/ideogram-vector-1 (multipart). Always asynchronous. */
export interface VectorizeParams extends V2RequestOptions {
  /** The image to convert (max 50MB). Exactly one of image and imageAssetIdentifier. */
  image?: ImageInput;
  imageAssetIdentifier?: AssetIdentifier;
  /** 'simple', 'detailed' or 'auto' (default). */
  mode?: OpenString<'simple' | 'detailed' | 'auto'>;
  /** 1-16, fractions allowed; default 14. */
  shapeDensity?: number;
  /** 1-8, fractions allowed; default 7. */
  colorVariety?: number;
  /** When false, every shape is one flat color. Default true. */
  useGradient?: boolean;
  private?: boolean;
  targetCollectionId?: string;
  webhookUrl?: string;
}

/** POST /v2/svg/generate/gpt-image-2-6-flare or -sunburst (JSON). Text prompts only. Always asynchronous. */
export interface GenerateSvgGptParams extends V2RequestOptions {
  /** Max 9,500 characters. */
  prompt: string;
  /** 'auto' (default) or 'W:H' with a colon (e.g. '16:9'); long:short at most 3:1. '16x9' is rejected. */
  aspectRatio?: string;
  quality?: OpenString<'auto' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'>;
  thinkingLevel?: OpenString<'low' | 'medium' | 'high'>;
  numImages?: number;
  seed?: number;
  private?: boolean;
  targetCollectionId?: string;
  webhookUrl?: string;
}

/** POST /v2/video/generate/kling-4 (multipart). Prompt max 11,000 chars. */
export interface Kling4Params extends VideoBaseParams {
  /** Up to 10 images in timeline order: the first opens the video, the last of two or more closes it. */
  frames?: ImageInput[];
  /** Up to 10 references, addressed in the prompt as [Image1], [Image2], ... */
  referenceImages?: ImageInput[];
  /** Default: nearest the first frame's shape, else '16x9'. */
  aspectRatio?: OpenString<'16x9' | '9x16' | '1x1' | '21x9'>;
  /** Default '1080p'. */
  resolution?: OpenString<'720p' | '1080p'>;
}

/** Fields shared by Kling v3 Standard text and image to video. Prompt max 2,000 chars; duration 3-15 (default 5). */
interface Kling3BaseParams extends VideoBaseParams {
  negativePrompt?: string;
  /** Documented to roughly double the cost. Default false. */
  generateAudio?: boolean;
  /** 'customize' (default) follows the prompt; 'intelligent' lets the model plan shots. */
  shotType?: OpenString<'customize' | 'intelligent'>;
  /**
   * Prompt adherence 0-1 (default 0.5). Text to video (JSON) sends it as a number: that endpoint
   * rejects a string (dry run 2026-12-15). Image to video (multipart) sends it as text, which it accepts.
   */
  cfgScale?: number;
}

/** POST /v2/video/generate/kling-3-standard-text-to-video (JSON). */
export interface Kling3TextToVideoParams extends Kling3BaseParams {
  /** Default '16x9'. */
  aspectRatio?: OpenString<'16x9' | '9x16' | '1x1'>;
}

/** POST /v2/video/generate/kling-3-standard-image-to-video (multipart). */
export interface Kling3ImageToVideoParams extends Kling3BaseParams {
  /** First frame (max 50MB). */
  image: ImageInput;
  /** Optional last frame. */
  endImage?: ImageInput;
}

/** Seedance 2.0 resolution tiers (no 1080p). */
export type Seedance2Resolution = OpenString<'480p' | '720p'>;

/** POST /v2/video/generate/seedance-2-text-to-video (JSON). Prompt max 2,000; duration 4-15 (omit: the model picks). */
export interface Seedance2TextToVideoParams extends VideoBaseParams {
  aspectRatio?: Seedance25AspectRatio;
  /** Default '720p'. */
  resolution?: Seedance2Resolution;
  generateAudio?: boolean;
}

/** POST /v2/video/generate/seedance-2-image-to-video (multipart). Unlike 2.5, takes an aspect ratio. */
export interface Seedance2ImageToVideoParams extends Seedance2TextToVideoParams {
  image: ImageInput;
  endImage?: ImageInput;
}

/** POST /v2/video/generate/seedance-2-reference-to-video (multipart). Address references as "@Image1". */
export interface Seedance2ReferenceToVideoParams extends Seedance2TextToVideoParams {
  /** At least one is required. */
  referenceImages?: ImageInput[];
  /** MP3 or WAV (15MB and 2-15s each, 15s in total). Require a reference image. */
  referenceAudios?: AudioInput[];
}

/**
 * Acknowledgement from an always-asynchronous endpoint (SVG, video): poll
 * getGeneration / waitForGeneration with `generation_id`. Video responses also
 * carry `created`; the SVG response carries only `generation_id`.
 */
export interface V2Acknowledgement {
  generation_id: string;
  created?: string;
}

/** Kind of generation a generation_id identifies. */
export type GenerationKind = OpenString<'sampling' | 'workflow'>;

/** One generated image from a v2 endpoint. `url` is empty/null when the image failed safety checks. */
export interface GeneratedImage {
  prompt: string;
  resolution: string;
  is_image_safe: boolean;
  seed: number;
  url?: string | null;
}

/** Response from the v2 generation endpoints. `data` is present only for synchronous requests. */
export interface V2GenerationResponse {
  generation_id: string;
  seed?: number;
  /** Present on Ideogram 4.5 generate and precise edit. */
  generation_kind?: GenerationKind;
  data?: GeneratedImage[];
}

/**
 * Price quote returned when `dryRun` is set. Observed, not documented:
 * the spec names PriceQuote without defining it.
 */
export interface PriceQuote {
  object: 'price_quote';
  billing_identifier: string;
  quantity: number;
  /** Price in millionths of a US dollar. */
  usd_micros: number;
  /** Price in thousandths of a credit. */
  credit_millis: number;
  /** Observed value: 'exact'. */
  qualifier: string;
  /** Observed on the auto endpoint only. */
  upper_bound_usd_micros?: number;
  [key: string]: unknown;
}

/** Status of an asynchronous generation. */
export type GenerationStatusValue = OpenString<'pending' | 'completed' | 'failed'>;

/**
 * A result item from GET /v2/generations/{id}. Items without object_type are
 * images; otherwise object_type names the kind ('image.generation',
 * 'video.generation', 'svg.generation', ...). Fields beyond url apply to some
 * kinds only.
 */
export interface GenerationDataItem {
  object_type?: string;
  url?: string | null;
  prompt?: string;
  resolution?: string;
  seed?: number;
  is_image_safe?: boolean;
  /** Video and SVG results: the asset ID (distinct from the generation ID). */
  asset_id?: string;
  /** Video: the produced aspect ratio, formatted 'W:H'. */
  aspect_ratio?: string;
  /** Video: the measured length in seconds. */
  duration?: number;
  /** SVG: output MIME type. */
  mime_type?: string;
  /** SVG: canvas width in pixels. */
  width?: number;
  /** SVG: canvas height in pixels. */
  height?: number;
  [key: string]: unknown;
}

/** A generated video, as GET /v2/generations/{id} returns it. */
export interface VideoGenerationItem extends GenerationDataItem {
  object_type: 'video.generation';
  prompt: string;
  resolution: string;
  aspect_ratio: string;
  duration: number;
}

/** A generated SVG, as GET /v2/generations/{id} returns it. */
export interface SvgGenerationItem extends GenerationDataItem {
  object_type: 'svg.generation';
  asset_id: string;
  url: string;
  mime_type: string;
  width: number;
  height: number;
}

/** GET /v2/generations/{generation_id} */
export interface GenerationStatus {
  generation_id: string;
  status: GenerationStatusValue;
  created: string;
  /** Present when completed; always 'url'. */
  response_type?: string;
  usage_cost_usd_micros?: number;
  /** Present when failed, e.g. 'content_policy_violation'. */
  failure_reason?: string;
  data?: GenerationDataItem[];
}

/** Options for waitForGeneration. */
export interface WaitForGenerationOptions {
  /** Delay between polls in ms (default 2000). */
  intervalMs?: number;
  /** Give up after this many ms (default 600000). The generation keeps running server-side. */
  timeoutMs?: number;
  /** Called after every poll. */
  onPoll?: (status: GenerationStatus) => void;
}

/** Account or usage limit that rejected a generation (HTTP 402/429 on v2). */
export type GenerationRejectReason = OpenString<
  | 'insufficient_funds'
  | 'subscription_required'
  | 'daily_limit'
  | 'priority_credit_required'
  | 'inflight_limit'
  | 'feature_limit'
  | 'app_user_limit'
>;

/** v2 operation keys accepted by validateV2Params. Derived from the `V2_OPERATION_KEYS` list in config.ts, so the two cannot drift. */
export type { V2OperationKey } from '../config.js';
