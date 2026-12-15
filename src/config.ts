/**
 * Ideogram API Configuration
 *
 * Handles authentication and API configuration settings.
 *
 * The library reads no .env file: pass the key to `new IdeogramAPI(key)`, or
 * set IDEOGRAM_API_KEY in the environment. Importing this module has no
 * side effects (until 2.0 it loaded the cwd .env and ~/.ideogram/.env into
 * process.env at import).
 *
 * The CLI resolves its key in this order (see loadDotenvApiKey in cli-io.ts):
 * 1. Command line flag: --api-key
 * 2. Environment variable: IDEOGRAM_API_KEY
 * 3. IDEOGRAM_API_KEY in a .env file in the current directory
 * 4. IDEOGRAM_API_KEY in ~/.ideogram/.env (for global npm installs)
 *
 * To obtain an API key:
 * 1. Visit https://ideogram.ai/api
 * 2. Sign up or log in to your account
 * 3. Generate a new API key from the API dashboard
 */

import { describeValue } from './http.js';
import type {
  OperationConstraints,
  OperationKey,
  ValidationParams,
  V2ColorPalette,
} from './types/index.js';

/** Base URL of the Ideogram API. */
export const BASE_URL = 'https://api.ideogram.ai';

/** Version segment of the v1 endpoint paths (v2 endpoints spell their own /v2/ prefix). */
export const API_VERSION = 'v1';

/** Ideogram API endpoint paths, relative to BASE_URL. */
export const ENDPOINTS = {
  GENERATE_V3: `/${API_VERSION}/ideogram-v3/generate`,
  /**
   * Deprecated by Ideogram on 2026-04-29 and no longer called: since 3.0,
   * edit() posts to INPAINT_V3. Kept so code that reads it still resolves.
   */
  EDIT_V3: `/${API_VERSION}/ideogram-v3/edit`,
  REMIX_V3: `/${API_VERSION}/ideogram-v3/remix`,
  REFRAME_V3: `/${API_VERSION}/ideogram-v3/reframe`,
  REPLACE_BACKGROUND_V3: `/${API_VERSION}/ideogram-v3/replace-background`,
  DESCRIBE: '/describe',
  // v2 endpoints (Ideogram 4.0 / 4.5 / automatic model selection)
  GENERATE_V4: '/v2/image/generate/ideogram-4',
  GENERATE_V4_TRANSPARENT: '/v2/image/generate/ideogram-4-transparent',
  GENERATE_V4_CUSTOM: '/v2/image/generate/ideogram-4-custom-model',
  GENERATE_V45: '/v2/image/generate/ideogram-4-5',
  GENERATE_V46: '/v2/image/generate/ideogram-4-6',
  GENERATE_AUTO: '/v2/image/generate/auto',
  PRECISE_EDIT_V45: '/v2/image/precise-edit/ideogram-4-5',
  PRECISE_EDIT_V46: '/v2/image/precise-edit/ideogram-4-6',
  // Replaced the retired v1 '/upscale' in 2.0.
  UPSCALE_AUTO: '/v2/image/upscale/auto',
  GENERATE_SVG: '/v2/svg/generate/ideogram-vector-1',
  VIDEO_MINIMAX_H3_TEXT: '/v2/video/generate/minimax-h3-text-to-video',
  VIDEO_MINIMAX_H3_IMAGE: '/v2/video/generate/minimax-h3-image-to-video',
  VIDEO_MINIMAX_H3_REFERENCE: '/v2/video/generate/minimax-h3-reference-to-video',
  VIDEO_SEEDANCE_25_TEXT: '/v2/video/generate/seedance-2-5-text-to-video',
  VIDEO_SEEDANCE_25_IMAGE: '/v2/video/generate/seedance-2-5-image-to-video',
  VIDEO_SEEDANCE_25_REFERENCE: '/v2/video/generate/seedance-2-5-reference-to-video',
  // Added 2026-12-15 (3.0), from the v2 OpenAPI document as published that day.
  INPAINT_V3: '/v2/image/inpaint/ideogram-3',
  REMIX_V46: '/v2/image/remix/ideogram-4-6',
  REMIX_V45: '/v2/image/remix/ideogram-4-5',
  REMIX_V4: '/v2/image/remix/ideogram-4',
  REMIX_AUTO: '/v2/image/remix/auto',
  DESCRIBE_V4: '/v2/image/describe/ideogram-4',
  REMOVE_BACKGROUND: '/v2/image/remove-background/ideogram-1',
  REMOVE_OBJECT: '/v2/image/remove-object/ideogram-1',
  REPLACE_BACKGROUND_V45: '/v2/image/replace-background/ideogram-4-5',
  REPLACE_BACKGROUND_GPT_IMAGE_2: '/v2/image/replace-background/gpt-image-2',
  REFRAME_NANO_BANANA_2: '/v2/image/reframe/nano-banana-2',
  UPSCALE_NANO_BANANA_PRO: '/v2/image/upscale/nano-banana-pro',
  UPSCALE_TOPAZ_BLOOM_2: '/v2/image/upscale/topaz-bloom-2',
  UPSCALE_TOPAZ_REDEFINE: '/v2/image/upscale/topaz-redefine',
  UPSCALE_TOPAZ_STANDARD_2: '/v2/image/upscale/topaz-standard-2',
  UPSCALE_TOPAZ_TEXT_REFINE: '/v2/image/upscale/topaz-text-refine',
  UPSCALE_TOPAZ_WONDER_3_5: '/v2/image/upscale/topaz-wonder-3-5',
  UPSCALE_TOPAZ_WONDER_4: '/v2/image/upscale/topaz-wonder-4',
  VECTORIZE: '/v2/svg/vectorize/ideogram-vector-1',
  GENERATE_SVG_GPT_IMAGE_2_6_FLARE: '/v2/svg/generate/gpt-image-2-6-flare',
  GENERATE_SVG_GPT_IMAGE_2_6_SUNBURST: '/v2/svg/generate/gpt-image-2-6-sunburst',
  VIDEO_KLING_4: '/v2/video/generate/kling-4',
  VIDEO_KLING_3_TEXT: '/v2/video/generate/kling-3-standard-text-to-video',
  VIDEO_KLING_3_IMAGE: '/v2/video/generate/kling-3-standard-image-to-video',
  VIDEO_SEEDANCE_2_TEXT: '/v2/video/generate/seedance-2-text-to-video',
  VIDEO_SEEDANCE_2_IMAGE: '/v2/video/generate/seedance-2-image-to-video',
  VIDEO_SEEDANCE_2_REFERENCE: '/v2/video/generate/seedance-2-reference-to-video',
  GENERATIONS: '/v2/generations',
} as const;

/** Valid resolutions for Ideogram 3.0. */
export const RESOLUTIONS = [
  '512x1536', '576x1408', '576x1472', '576x1536',
  '640x1344', '640x1408', '640x1472', '640x1536',
  '704x1152', '704x1216', '704x1280', '704x1344', '704x1408', '704x1472',
  '736x1312', '768x1088', '768x1216', '768x1280', '768x1344',
  '800x1280', '832x960', '832x1024', '832x1088', '832x1152', '832x1216', '832x1248',
  '864x1152', '896x960', '896x1024', '896x1088', '896x1120', '896x1152',
  '960x832', '960x896', '960x1024', '960x1088',
  '1024x832', '1024x896', '1024x960', '1024x1024',
  '1088x768', '1088x832', '1088x896', '1088x960',
  '1120x896', '1152x704', '1152x832', '1152x864', '1152x896',
  '1216x704', '1216x768', '1216x832',
  '1248x832', '1280x704', '1280x768', '1280x800',
  '1312x736', '1344x640', '1344x704', '1344x768',
  '1408x576', '1408x640', '1408x704',
  '1472x576', '1472x640', '1472x704',
  '1536x512', '1536x576', '1536x640',
] as const;

/** Valid aspect ratios for Ideogram 3.0. */
export const ASPECT_RATIOS = [
  '1x3', '3x1', '1x2', '2x1', '9x16', '16x9', '10x16', '16x10',
  '2x3', '3x2', '3x4', '4x3', '4x5', '5x4', '1x1',
] as const;

/** Rendering speeds (v1; the v2 API uses the lowercase V4_RENDERING_SPEEDS). */
export const RENDERING_SPEEDS = ['FLASH', 'TURBO', 'DEFAULT', 'QUALITY'] as const;

/** Magic prompt options (v1; the v2 API uses the lowercase V2_MAGIC_PROMPT_MODES). */
export const MAGIC_PROMPT_OPTIONS = ['AUTO', 'ON', 'OFF'] as const;

/** Style types (v1). */
export const STYLE_TYPES = ['AUTO', 'GENERAL', 'REALISTIC', 'DESIGN', 'FICTION'] as const;

/** Style presets (62 total). */
export const STYLE_PRESETS = [
  '80S_ILLUSTRATION', '90S_NOSTALGIA', 'ABSTRACT_ORGANIC', 'ANALOG_NOSTALGIA',
  'ART_BRUT', 'ART_DECO', 'ART_POSTER', 'AURA', 'AVANT_GARDE', 'BAUHAUS',
  'BLUEPRINT', 'BLURRY_MOTION', 'BRIGHT_ART', 'C4D_CARTOON', 'CHILDRENS_BOOK',
  'COLLAGE', 'COLORING_BOOK_I', 'COLORING_BOOK_II', 'CUBISM', 'DARK_AURA',
  'DOODLE', 'DOUBLE_EXPOSURE', 'DRAMATIC_CINEMA', 'EDITORIAL', 'EMOTIONAL_MINIMAL',
  'ETHEREAL_PARTY', 'EXPIRED_FILM', 'FLAT_ART', 'FLAT_VECTOR', 'FOREST_REVERIE',
  'GEO_MINIMALIST', 'GLASS_PRISM', 'GOLDEN_HOUR', 'GRAFFITI_I', 'GRAFFITI_II',
  'HALFTONE_PRINT', 'HIGH_CONTRAST', 'HIPPIE_ERA', 'ICONIC', 'JAPANDI_FUSION',
  'JAZZY', 'LONG_EXPOSURE', 'MAGAZINE_EDITORIAL', 'MINIMAL_ILLUSTRATION',
  'MIXED_MEDIA', 'MONOCHROME', 'NIGHTLIFE', 'OIL_PAINTING', 'OLD_CARTOONS',
  'PAINT_GESTURE', 'POP_ART', 'RETRO_ETCHING', 'RIVIERA_POP', 'SPOTLIGHT_80S',
  'STYLIZED_RED', 'SURREAL_COLLAGE', 'TRAVEL_POSTER', 'VINTAGE_GEO',
  'VINTAGE_POSTER', 'WATERCOLOR', 'WEIRD', 'WOODBLOCK_PRINT',
] as const;

/** Color palette preset names (v1, uppercase; v2 uses V2_COLOR_PALETTE_PRESETS). */
export const COLOR_PALETTE_PRESETS = [
  'EMBER', 'FRESH', 'JUNGLE', 'MAGIC', 'MELON', 'MOSAIC', 'PASTEL', 'ULTRAMARINE',
] as const;

/** Model versions the describe endpoint accepts. */
export const DESCRIBE_MODEL_VERSIONS = ['V_2', 'V_3'] as const;

// ==================== V2 (Ideogram 4.x / auto / SVG / video) ====================
// Values from the v2 OpenAPI document (2026-11-08; re-read 2026-11-22 for 4.6,
// SVG, video and the auto / precise-edit changes). The API client does NOT
// reject values outside these lists (Ideogram validates server-side and may
// add values); validateV2Params, which the CLI runs, does.

/** Ideogram 4.0 resolutions (ResolutionV4, 38 values); also the 4.5 presets. */
export const V4_RESOLUTIONS = [
  '2048x2048', '1440x2880', '2880x1440', '1664x2496', '2496x1664', '1792x2240',
  '2240x1792', '1440x2560', '2560x1440', '1600x2560', '2560x1600', '1728x2304',
  '2304x1728', '1296x3168', '3168x1296', '1152x2944', '2944x1152', '1248x3328',
  '3328x1248', '1280x3072', '3072x1280', '1024x3072', '3072x1024', '1024x1024',
  '896x1120', '1120x896', '864x1152', '1152x864', '832x1248', '1248x832',
  '800x1280', '1280x800', '720x1280', '1280x720', '720x1440', '1440x720',
  '512x1536', '1536x512',
] as const;

/** Ideogram 4.0 aspect ratios (IdeogramV4AspectRatio). */
export const V4_ASPECT_RATIOS = [
  'auto', '1x4', '1x3', '1x2', '9x16', '10x16', '2x3', '3x4', '4x5', '1x1',
  '5x4', '4x3', '3x2', '16x10', '16x9', '2x1', '3x1', '4x1',
] as const;

/** Ideogram 4.0 rendering speeds (v2, lowercase). */
export const V4_RENDERING_SPEEDS = ['turbo', 'default', 'quality'] as const;
/** Magic prompt modes on the v2 API (lowercase). */
export const V2_MAGIC_PROMPT_MODES = ['auto', 'on', 'off'] as const;
/** Pixel-budget tiers for Ideogram 4.0 transparent generation; above 2k is upscaled. */
export const V4_OUTPUT_RESOLUTIONS = ['1k', '2k', '4k', '8k'] as const;
/** Quality levels for Ideogram 4.5 / 4.6 generate and precise-edit. */
export const V45_QUALITIES = ['very_low', 'low', 'medium', 'high'] as const;
/** Background modes for Ideogram 4.5 / 4.6 generate. */
export const V45_BACKGROUNDS = ['auto', 'transparent', 'opaque'] as const;
/** Resolution tiers for automatic model selection (generate-auto). */
export const AUTO_RESOLUTION_TIERS = ['1k', '2k', '4k'] as const;

/** Ideogram 4.6 named sizes (besides an exact 'WIDTHxHEIGHT'). 4.5 has only 'auto' and 'source'. */
export const V46_SIZES = ['auto', 'auto_2k', 'auto_4k', 'source'] as const;

/** Style types for automatic model selection (IdeogramV3StyleType, lowercase on v2). */
export const AUTO_STYLE_TYPES = [
  'auto', 'general', 'realistic', 'design', 'custom', 'fiction', 'stylized',
] as const;

/** v2 color palette preset names (lowercase; v3's are uppercase). */
export const V2_COLOR_PALETTE_PRESETS = [
  'ember', 'fresh', 'jungle', 'magic', 'melon', 'mosaic', 'pastel', 'ultramarine',
] as const;

/** Quality levels for SVG generation (Ideogram Vector 1). */
export const SVG_QUALITIES = ['low', 'medium', 'high'] as const;
/** Enlargement factors the v2 upscaler accepts. */
export const UPSCALE_FACTORS = ['x2', 'x4', 'x8'] as const;
/** Types of an existing Ideogram asset used as a source (TYPE:ID[:COLLECTION]). */
export const ASSET_TYPES = ['ASSET', 'CANVAS_ASSET', 'LAYERED_ASSET', 'RESPONSE', 'UPLOAD'] as const;

/** Aspect ratios for MiniMax H3 video. */
export const MINIMAX_H3_ASPECT_RATIOS = ['21x9', '16x9', '4x3', '1x1', '3x4', '9x16'] as const;
/** Resolution tiers for MiniMax H3 video. */
export const MINIMAX_H3_RESOLUTIONS = ['480P', '768P', '2K', '4K'] as const;
/** Prompt expansion modes for MiniMax H3 video. */
export const MINIMAX_H3_PROMPT_EXPANSION_MODES = ['disabled', 'fast', 'balanced', 'quality'] as const;
/** Aspect ratios for Seedance 2.5 video. */
export const SEEDANCE_25_ASPECT_RATIOS = ['auto', '21x9', '16x9', '4x3', '1x1', '3x4', '9x16'] as const;
/** Resolution tiers for Seedance 2.5 video ('4k' added by Ideogram after 2026-11-22; seen 2026-12-15). */
export const SEEDANCE_25_RESOLUTIONS = ['480p', '720p', '1080p', '4k'] as const;

// ---- Added 2026-12-15 (3.0). Values from the v2 OpenAPI document of that date;
// where a rule came from a live dry run instead, the comment says so. ----

/** v2 style presets: the v1 STYLE_PRESETS, lowercase (inpaint, remix auto). */
export const V2_STYLE_PRESETS: readonly string[] = Object.freeze(STYLE_PRESETS.map((p) => p.toLowerCase()));
/** Style types on the v2 Ideogram 3.0 endpoints (inpaint); same values as AUTO_STYLE_TYPES. */
export const V2_STYLE_TYPES = ['auto', 'general', 'realistic', 'design', 'custom', 'fiction', 'stylized'] as const;
/** Quality for remix 4.5 / 4.6 and GPT Image 2 background replacement. */
export const REMIX_QUALITIES = ['low', 'medium', 'high'] as const;
/** Named sizes for remix 4.6 (besides an exact 'WIDTHxHEIGHT'). 4.5 has only 'source'. */
export const REMIX_V46_SIZES = ['source', 'source_4k'] as const;
/** Resolution tiers for remix auto (no 4k, unlike generate auto). */
export const REMIX_AUTO_RESOLUTION_TIERS = ['1k', '2k'] as const;
/**
 * The upscale models the v2 API offers besides 'auto'. A catalog only: each
 * model is its own endpoint and method (upscaleTopazWonder4, ...); upscale()
 * takes no model option.
 */
export const UPSCALE_MODELS = [
  'nano-banana-pro',
  'topaz-bloom-2',
  'topaz-redefine',
  'topaz-standard-2',
  'topaz-text-refine',
  'topaz-wonder-3-5',
  'topaz-wonder-4',
] as const;
/** Nano Banana Pro upscale tiers (uppercase, as the API spells them). */
export const NANO_BANANA_PRO_RESOLUTION_TIERS = ['1K', '2K', '4K'] as const;
/** Topaz: where enhancements apply. */
export const TOPAZ_SUBJECT_DETECTION = ['all', 'foreground', 'background'] as const;
/** Topaz Wonder 3.5 enhancement strengths. */
export const TOPAZ_WONDER_3_5_STRENGTHS = ['low', 'medium', 'high'] as const;
/** Topaz Wonder 4 factors: no x8 (dry run 2026-12-15: 400 "'x8' is not one of ['x2', 'x4']"). */
export const TOPAZ_WONDER_4_UPSCALE_FACTORS = ['x2', 'x4'] as const;
/** Vectorizer detail modes. */
export const VECTORIZE_MODES = ['simple', 'detailed', 'auto'] as const;
/** GPT Image 2.6 Flare / Sunburst SVG rendering effort. */
export const GPT_SVG_QUALITIES = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
/** GPT Image 2.6 Flare / Sunburst SVG planning effort. */
export const GPT_SVG_THINKING_LEVELS = ['low', 'medium', 'high'] as const;
/**
 * Nano Banana 2 reframe aspect ratios. Written 'W:H' with a colon, unlike the
 * other v2 'WxH' ratios ('16x9' is rejected with a 400).
 */
export const NANO_BANANA_2_REFRAME_ASPECT_RATIOS = [
  '1:1', '3:2', '2:3', '4:3', '3:4', '5:4', '4:5', '16:9', '9:16', '21:9', '4:1', '1:4', '8:1', '1:8',
] as const;
/** Kling 4.0 aspect ratios. */
export const KLING_4_ASPECT_RATIOS = ['16x9', '9x16', '1x1', '21x9'] as const;
/** Kling 4.0 resolution tiers. */
export const KLING_4_RESOLUTIONS = ['720p', '1080p'] as const;
/** Kling v3 Standard aspect ratios (text to video). */
export const KLING_3_ASPECT_RATIOS = ['16x9', '9x16', '1x1'] as const;
/** Kling v3 Standard shot types. */
export const KLING_3_SHOT_TYPES = ['customize', 'intelligent'] as const;
/** Seedance 2.0 aspect ratios (same as 2.5). */
export const SEEDANCE_2_ASPECT_RATIOS = SEEDANCE_25_ASPECT_RATIOS;
/** Seedance 2.0 resolution tiers (no 1080p: dry run 2026-12-15 answered 400). */
export const SEEDANCE_2_RESOLUTIONS = ['480p', '720p'] as const;

const MiB = 1024 * 1024;

/** Documented v2 limits (counts in files, sizes in bytes, areas in pixels). */
export const V2_LIMITS = {
  promptMaxLength: 10000,
  numImages: { min: 1, max: 8 },
  seed: { min: 0, max: 2147483647 },
  webhookUrlMaxLength: 2048,
  customModelUriMaxLength: 512,
  v45: { maxImages: 5, maxImagesWithMask: 4, maxFileBytes: 25 * MiB },
  /** 4.6 generate: same counts as 4.5; exact sizes up to 4096x4096 and 8192 per side (2048x2048 / 4608 at very_low). */
  v46: {
    maxImages: 5,
    maxImagesWithMask: 4,
    maxFileBytes: 25 * MiB,
    maxPixels: 16777216,
    maxSide: 8192,
    veryLowMaxPixels: 4194304,
    veryLowMaxSide: 4608,
  },
  auto: { maxImages: 10, maxFileBytes: 25 * MiB },
  preciseEdit: {
    maxReferenceImages: 4,
    maxReferenceImagesWithMask: 3,
    maxFileBytes: 50 * MiB,
    maxImagePixels: 67108864,
  },
  /** 4.6 precise edit: the whole-image / context-window bound is 4096x4096 (2048x2048 and 4608 per side at very_low). */
  preciseEditV46: {
    maxEditPixels: 16777216,
    veryLowMaxEditPixels: 4194304,
    veryLowMaxSide: 4608,
  },
  svg: { promptMaxLength: 9500 },
  upscale: { maxFileBytes: 50 * MiB, maxOutputSide: 8192 },
  /** Undocumented: the spec gives no per-file limit for SVG source images; this is the client's own 50MB loader cap. */
  svgMaxFileBytes: 50 * MiB,
  minimaxH3: {
    promptMaxLength: 2000,
    duration: { min: 5, max: 15 },
    maxFileBytes: 50 * MiB,
    maxAudioBytes: 15 * MiB,
    maxAudios: 3,
    /** Across images, videos and audio. */
    maxReferences: 12,
  },
  seedance25: {
    promptMaxLength: 30000,
    duration: { min: 4, max: 30 },
    maxFileBytes: 50 * MiB,
    maxAudioBytes: 15 * MiB,
  },
  /** Ideogram 3.0 inpaint (edit()): source and mask max 25MB; style references max 10. */
  inpaint: { maxFileBytes: 25 * MiB, maxStyleReferenceImages: 10 },
  /** Remix 4.5 / 4.6: up to 4 references. 4.0 and auto document 50MB sources. */
  remix: { maxReferenceImages: 4, maxFileBytes: 50 * MiB, imageWeight: { min: 1, max: 100 } },
  describeV4: { maxFileBytes: 10 * MiB },
  removeBackground: { maxFileBytes: 25 * MiB },
  removeObject: { maxFileBytes: 50 * MiB },
  replaceBackground: { maxFileBytes: 50 * MiB, gptPromptMaxLength: 4000 },
  reframeNanoBanana2: { maxFileBytes: 50 * MiB, maxImages: 4 },
  upscaleModels: {
    maxFileBytes: 50 * MiB,
    nanoBananaProPromptMaxLength: 2000,
    topazPromptMaxLength: 1024,
    creativity: { min: 1, max: 9 },
    texture: { min: 1, max: 5 },
  },
  vectorize: { maxFileBytes: 50 * MiB, shapeDensity: { min: 1, max: 16 }, colorVariety: { min: 1, max: 8 } },
  gptSvg: { promptMaxLength: 9500 },
  kling4: { promptMaxLength: 11000, maxFrames: 10, maxReferenceImages: 10, duration: { min: 3, max: 30 }, maxFileBytes: 50 * MiB },
  kling3: { promptMaxLength: 2000, duration: { min: 3, max: 15 }, maxFileBytes: 50 * MiB },
  seedance2: {
    promptMaxLength: 2000,
    duration: { min: 4, max: 15 },
    maxFileBytes: 50 * MiB,
    maxAudioBytes: 15 * MiB,
  },
  /** Area bound for a 4.5 edit / exact size: 2048x2048. */
  maxEditPixels: 4194304,
  minSide: 256,
  maxAspect: 6,
} as const;

/** Prompt length limit for a v2 operation. */
function promptMaxLengthFor(operation: V2OperationKey): number {
  const L = V2_LIMITS;
  if (operation === 'generate-svg') return L.svg.promptMaxLength;
  if (operation.startsWith('generate-svg-gpt-')) return L.gptSvg.promptMaxLength;
  if (operation.startsWith('minimax-h3-')) return L.minimaxH3.promptMaxLength;
  // Match the model exactly: 'seedance-2-' is also a prefix of 'seedance-2-5-', so a prefix test
  // would depend on line order (consumer-validate run #25).
  const family = operation.replace(/-(text|image|reference)-to-video$/, '');
  if (family === 'seedance-2-5') return L.seedance25.promptMaxLength;
  if (family === 'seedance-2') return L.seedance2.promptMaxLength;
  if (operation === 'kling-4') return L.kling4.promptMaxLength;
  if (operation.startsWith('kling-3-')) return L.kling3.promptMaxLength;
  if (operation === 'replace-background-gpt-image-2') return L.replaceBackground.gptPromptMaxLength;
  if (operation === 'upscale-nano-banana-pro') return L.upscaleModels.nanoBananaProPromptMaxLength;
  if (operation === 'upscale-topaz-bloom-2' || operation === 'upscale-topaz-redefine') {
    return L.upscaleModels.topazPromptMaxLength;
  }
  return L.promptMaxLength;
}

/** Operations that take no prompt at all. */
const NO_PROMPT_OPERATIONS: readonly string[] = [
  'upscale-auto',
  'describe-v4',
  'remove-background',
  'remove-object',
  'replace-background-v45',
  'reframe-nano-banana-2',
  'vectorize',
  'upscale-topaz-standard-2',
  'upscale-topaz-text-refine',
  'upscale-topaz-wonder-3-5',
  'upscale-topaz-wonder-4',
];

/** Operations whose prompt is optional guidance. */
const OPTIONAL_PROMPT_OPERATIONS: readonly string[] = [
  'upscale-nano-banana-pro',
  'upscale-topaz-bloom-2',
  'upscale-topaz-redefine',
];

/** Operations that accept no webhook URL. */
const NO_WEBHOOK_OPERATIONS: readonly string[] = [
  'generate-auto',
  'describe-v4',
  'remove-background',
  'remove-object',
  'reframe-nano-banana-2',
];

/** Operations whose num_images tops out at 4 rather than 8. */
const MAX_FOUR_IMAGES_OPERATIONS: readonly string[] = ['replace-background-v45', 'reframe-nano-banana-2'];

/** Parameters accepted by validateV2Params (camelCase, as passed to the API methods). */
export interface V2ValidationParams {
  prompt?: string;
  seed?: number;
  numImages?: number;
  magicPrompt?: string;
  resolution?: string;
  renderingSpeed?: string;
  aspectRatio?: string;
  outputResolution?: string;
  customModelUri?: string;
  size?: string;
  background?: string;
  quality?: string;
  imageCount?: number;
  hasMask?: boolean;
  referenceImageCount?: number;
  contextWindow?: string;
  negativePrompt?: string;
  resolutionTier?: string;
  webhookUrl?: string;
  hasImage?: boolean;
  /** generate-auto */
  styleType?: string;
  /** generate-auto: a preset name, `{ name }` or `{ members }`. */
  colorPalette?: unknown;
  /** upscale-auto */
  upscaleFactor?: string;
  /** generate-svg */
  imageAssetIdentifiers?: Array<{ asset_type?: string; asset_id?: string; collection_id?: string }>;
  /** Video: length in seconds. */
  duration?: number;
  /** Video reference-to-video: number of reference audio files. */
  referenceAudioCount?: number;
  /** minimax-h3-reference-to-video */
  promptExpansionMode?: string;
  // ---- added 2026-12-15 (3.0) ----
  /** remix-*: how closely the result follows the source (1-100). */
  imageWeight?: number;
  /** remix-v45/-v46, vectorize: an asset identifier was given in place of the image. */
  imageAssetIdentifier?: { asset_type?: string; asset_id?: string; collection_id?: string };
  /** remix-v45/-v46: reference asset identifiers. */
  referenceImageAssetIdentifiers?: Array<{ asset_type?: string; asset_id?: string; collection_id?: string }>;
  /** inpaint-v3: number of style reference images. */
  styleReferenceImageCount?: number;
  /** inpaint-v3, remix-auto: lowercase style preset. */
  stylePreset?: string;
  /** inpaint-v3, remix-auto: 8-hex-digit style codes. */
  styleCodes?: string[];
  /** replace-background-v45: a background reference image was given. */
  hasBackgroundReference?: boolean;
  /** kling-4: number of frames. */
  frameCount?: number;
  /** kling-3-*: shot type. */
  shotType?: string;
  /** kling-3-*: prompt adherence (0-1). */
  cfgScale?: number;
  /** vectorize */
  mode?: string;
  shapeDensity?: number;
  colorVariety?: number;
  /** generate-svg-gpt-* */
  thinkingLevel?: string;
  /** upscale-topaz-* */
  creativity?: number;
  texture?: number;
  detailStrength?: number;
  strength?: number;
  sharpen?: number;
  denoise?: number;
  fixCompression?: number;
  faceEnhancement?: boolean;
  faceEnhancementStrength?: number;
  faceEnhancementCreativity?: number;
  subjectDetection?: string;
  enhancementStrength?: string;
}

/**
 * Membership test for a literal tuple: `list.includes(x)` rejects a plain string argument.
 *
 * @param list - The allowed values (e.g. a `V45_QUALITIES` tuple)
 * @param value - The string to look for
 * @returns True when `value` is in `list`
 *
 * @example
 * isOneOf(V45_QUALITIES, userInput); // true for 'high', false for 'best'
 */
export function isOneOf(list: readonly string[], value: string): boolean {
  return list.includes(value);
}

function checkEnum(name: string, value: string | undefined, allowed: readonly string[]): void {
  if (value !== undefined && !isOneOf(allowed, value)) {
    throw new Error(`Invalid ${name} '${value}'. Must be one of: ${allowed.join(', ')}`);
  }
}

function checkIntRange(name: string, value: number | undefined, min: number, max: number): void {
  if (value !== undefined && (!Number.isInteger(value) || value < min || value > max)) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
}

/** A finite number in [min, max] (fractions allowed). */
function checkNumberRange(name: string, value: number | undefined, min: number, max: number): void {
  if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)) {
    throw new Error(`${name} must be a number between ${min} and ${max}`);
  }
}

/** Validate an asset identifier's shape (type, id, optional 22-character collection id). */
function checkAssetIdentifier(id: { asset_type?: string; asset_id?: string; collection_id?: string } | undefined): void {
  checkEnum('asset_type', id?.asset_type ?? '(missing)', ASSET_TYPES);
  if (!id?.asset_id) throw new Error('Every image asset identifier needs an asset_id');
  if (id.collection_id !== undefined && !/^[A-Za-z0-9_-]{22}$/.test(id.collection_id)) {
    throw new Error(`Invalid collection_id '${id.collection_id}' (22 URL-safe base64 characters)`);
  }
}

/** Style presets and codes as the v2 Ideogram 3.0-style endpoints take them. */
function checkStyle(params: V2ValidationParams): void {
  checkEnum('style preset', params.stylePreset, V2_STYLE_PRESETS);
  for (const code of params.styleCodes ?? []) {
    if (!/^[0-9a-fA-F]{8}$/.test(code)) throw new Error(`Invalid style code '${code}' (8 hexadecimal characters)`);
  }
}

function parseDims(value: string): [number, number] | null {
  const m = /^(\d+)x(\d+)$/.exec(value);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Area and side bounds for a context window or exact size. */
export interface PixelBounds {
  /** Maximum width x height. */
  maxPixels: number;
  /** Maximum length of either side, when the model has one. */
  maxSide?: number;
}

/**
 * Whole-image edit bound for a precise-edit model at a quality.
 *
 * @param model - Precise-edit model, '4.5' or '4.6'
 * @param quality - 4.6 only: 'very_low' has a smaller area and a side limit
 * @returns The pixel-area bound, plus `maxSide` when the model has one
 *
 * @example
 * preciseEditBounds('4.6', 'very_low'); // { maxPixels: ..., maxSide: ... }
 * preciseEditBounds('4.5');             // { maxPixels: 4194304 }
 */
export function preciseEditBounds(model: '4.5' | '4.6', quality?: string): PixelBounds {
  if (model === '4.5') return { maxPixels: V2_LIMITS.maxEditPixels };
  const L = V2_LIMITS.preciseEditV46;
  return quality === 'very_low'
    ? { maxPixels: L.veryLowMaxEditPixels, maxSide: L.veryLowMaxSide }
    : { maxPixels: L.maxEditPixels };
}

/**
 * Parse an explicit precise-edit context window `y_min,x_min,y_max,x_max`.
 * Returns null for 'none' / 'auto'. Throws on a malformed or out-of-rule region.
 * Bounds against the image itself need its dimensions; pass them when known.
 * `bounds` defaults to the Ideogram 4.5 limit (2048x2048 pixels); use
 * preciseEditBounds('4.6', quality) for 4.6.
 *
 * @param value - `y_min,x_min,y_max,x_max` in pixels, or 'none' / 'auto'
 * @param imageDims - The image's size, to check the region against it when known
 * @param bounds - Area and side limits (default: the 4.5 limit)
 * @returns The parsed region, or null for 'none' / 'auto'
 * @throws Error if the region is malformed or breaks a size rule
 *
 * @example
 * parseContextWindow('0,0,512,512', { width: 1024, height: 1024 });
 * // { yMin: 0, xMin: 0, yMax: 512, xMax: 512 }
 * parseContextWindow('auto'); // null
 */
export function parseContextWindow(
  value: string,
  imageDims?: { width: number; height: number },
  bounds: PixelBounds = { maxPixels: V2_LIMITS.maxEditPixels }
): { yMin: number; xMin: number; yMax: number; xMax: number } | null {
  if (value === 'none' || value === 'auto') return null;
  const m = /^(\d+),(\d+),(\d+),(\d+)$/.exec(value);
  if (!m) {
    throw new Error(
      `Invalid contextWindow '${value}'. Use 'none', 'auto', or 'y_min,x_min,y_max,x_max'`
    );
  }
  const [yMin, xMin, yMax, xMax] = m.slice(1).map(Number);
  const w = xMax - xMin;
  const h = yMax - yMin;
  if (w < V2_LIMITS.minSide || h < V2_LIMITS.minSide) {
    throw new Error(
      `contextWindow region must be at least ${V2_LIMITS.minSide}px on each side (got ${w}x${h}; rows come first: y_min,x_min,y_max,x_max)`
    );
  }
  if (Math.max(w / h, h / w) > V2_LIMITS.maxAspect) {
    throw new Error('contextWindow region aspect ratio must be between 1:6 and 6:1');
  }
  if (w * h > bounds.maxPixels) {
    const side = Math.sqrt(bounds.maxPixels);
    throw new Error(
      `contextWindow region covers ${w * h} pixels; the maximum is ${bounds.maxPixels} (${side}x${side})`
    );
  }
  if (bounds.maxSide !== undefined && Math.max(w, h) > bounds.maxSide) {
    throw new Error(`contextWindow region sides must be at most ${bounds.maxSide}px`);
  }
  if (imageDims && (xMax > imageDims.width || yMax > imageDims.height)) {
    throw new Error(
      `contextWindow region ${value} lies outside the ${imageDims.width}x${imageDims.height} image`
    );
  }
  return { yMin, xMin, yMax, xMax };
}

/** Rules shared by 4.5 and 4.6 generate for source images and the mask. */
function checkV4xImages(params: V2ValidationParams, maxImages: number, maxWithMask: number): number {
  const count = params.imageCount ?? 0;
  if (count > maxImages) {
    throw new Error(`At most ${maxImages} source images are allowed`);
  }
  if (params.hasMask) {
    if (count === 0) throw new Error('A mask requires at least one source image');
    if (count > maxWithMask) {
      throw new Error(
        `A masked request allows at most ${maxWithMask - 1} source images besides the first`
      );
    }
    if (params.size !== undefined) {
      throw new Error("size cannot be set with a mask (the output is the first source image's size)");
    }
  }
  return count;
}

/** Validate an exact 'WIDTHxHEIGHT' size: multiples of 32, >= 256px, aspect <= 6:1, and the given bounds. */
function checkExactSize(size: string, bounds: PixelBounds, allowed: string): void {
  const dims = parseDims(size);
  if (!dims) {
    throw new Error(`Invalid size '${size}'. Use ${allowed} or 'WIDTHxHEIGHT'`);
  }
  const [w, h] = dims;
  const L = V2_LIMITS;
  if (w % 32 !== 0 || h % 32 !== 0) throw new Error('size sides must be multiples of 32');
  if (w < L.minSide || h < L.minSide) throw new Error(`size sides must be at least ${L.minSide}px`);
  if (bounds.maxSide !== undefined && Math.max(w, h) > bounds.maxSide) {
    throw new Error(`size sides must be at most ${bounds.maxSide}px`);
  }
  if (w * h > bounds.maxPixels) {
    const side = Math.sqrt(bounds.maxPixels);
    throw new Error(`size must total at most ${side}x${side} pixels`);
  }
  if (Math.max(w / h, h / w) > L.maxAspect) throw new Error('size aspect ratio must be at most 6:1');
}

/** Validate an optional v2 color palette (undefined passes). */
function checkColorPalette(palette: unknown): void {
  if (palette === undefined) return;
  assertColorPalette(palette);
}

/**
 * Assert that a value is a v2 color palette: a preset name, `{ name }`, or
 * `{ members: [{ color_hex, color_weight? }] }`.
 *
 * @param palette - The value to check
 * @returns Nothing; narrows `palette` to `V2ColorPalette` when it returns
 * @throws Error describing the first violated rule
 *
 * @example
 * assertColorPalette({ members: [{ color_hex: '#FF0000', color_weight: 0.5 }] });
 */
export function assertColorPalette(palette: unknown): asserts palette is V2ColorPalette {
  if (typeof palette === 'string') {
    checkEnum('color palette preset', palette, V2_COLOR_PALETTE_PRESETS);
    return;
  }
  if (typeof palette !== 'object' || palette === null) {
    throw new Error('colorPalette must be a preset name, { name }, or { members }');
  }
  const p = palette as { name?: unknown; members?: unknown };
  if ((p.name === undefined) === (p.members === undefined)) {
    throw new Error('colorPalette must set exactly one of name or members');
  }
  if (p.name !== undefined) {
    checkEnum('color palette preset', String(p.name), V2_COLOR_PALETTE_PRESETS);
    return;
  }
  if (!Array.isArray(p.members) || p.members.length === 0) {
    throw new Error('colorPalette.members must be a non-empty array');
  }
  for (const member of p.members as Array<{ color_hex?: unknown; color_weight?: unknown }>) {
    if (typeof member?.color_hex !== 'string' || !/^#(?:[0-9a-fA-F]{3}){1,2}$/.test(member.color_hex)) {
      throw new Error(`Invalid color_hex '${String(member?.color_hex)}'. Use #RGB or #RRGGBB`);
    }
    if (member.color_weight !== undefined) {
      const w = member.color_weight;
      if (typeof w !== 'number' || w < 0.05 || w > 1) {
        throw new Error('color_weight must be a number between 0.05 and 1');
      }
    }
  }
}

/** Every v2 operation key, for rejecting an unknown one by name. `V2OperationKey` is derived from it. */
export const V2_OPERATION_KEYS = [
  'generate-v4',
  'generate-v4-transparent',
  'generate-v4-custom',
  'generate-v45',
  'generate-v46',
  'generate-auto',
  'precise-edit-v45',
  'precise-edit-v46',
  'upscale-auto',
  'generate-svg',
  'minimax-h3-text-to-video',
  'minimax-h3-image-to-video',
  'minimax-h3-reference-to-video',
  'seedance-2-5-text-to-video',
  'seedance-2-5-image-to-video',
  'seedance-2-5-reference-to-video',
  // added 2026-12-15 (3.0)
  'inpaint-v3',
  'remix-v46',
  'remix-v45',
  'remix-v4',
  'remix-auto',
  'describe-v4',
  'remove-background',
  'remove-object',
  'replace-background-v45',
  'replace-background-gpt-image-2',
  'reframe-nano-banana-2',
  'upscale-nano-banana-pro',
  'upscale-topaz-bloom-2',
  'upscale-topaz-redefine',
  'upscale-topaz-standard-2',
  'upscale-topaz-text-refine',
  'upscale-topaz-wonder-3-5',
  'upscale-topaz-wonder-4',
  'vectorize',
  'generate-svg-gpt-image-2-6-flare',
  'generate-svg-gpt-image-2-6-sunburst',
  'kling-4',
  'kling-3-text-to-video',
  'kling-3-image-to-video',
  'seedance-2-text-to-video',
  'seedance-2-image-to-video',
  'seedance-2-reference-to-video',
] as const;

/** v2 operation keys accepted by validateV2Params (re-exported from types). */
export type V2OperationKey = (typeof V2_OPERATION_KEYS)[number];

/**
 * Validate parameters for a v2 operation against the documented rules.
 * Catches mistakes before a request is sent; the CLI runs it on every v2 command.
 * The API client does not call it, so library callers opt in.
 *
 * @param operation - The v2 operation the parameters are for (e.g. 'generate-v46')
 * @param params - The parameters, camelCase as passed to the API method
 * @returns Nothing when the parameters are valid
 *
 * @example
 * ```ts
 * validateV2Params('generate-v46', { prompt: 'a lighthouse at dusk', size: 'auto' }); // valid: returns undefined
 * validateV2Params('generate-v46', { prompt: 'a lighthouse at dusk', quality: 'best' });
 * // throws: Invalid quality 'best'. Must be one of: very_low, low, medium, high
 * ```
 *
 * @throws Error describing the first violated rule
 */
export function validateV2Params(operation: V2OperationKey, params: V2ValidationParams): void {
  const L = V2_LIMITS;

  if (!(V2_OPERATION_KEYS as readonly string[]).includes(operation)) {
    throw new Error(`Unknown v2 operation '${String(operation)}'. Valid: ${V2_OPERATION_KEYS.join(', ')}`);
  }

  // Most v2 operations take a prompt; a few take none, and some upscalers take optional guidance.
  if (!NO_PROMPT_OPERATIONS.includes(operation)) {
    const optional = OPTIONAL_PROMPT_OPERATIONS.includes(operation);
    if (!(optional && params.prompt === undefined)) {
      if (!params.prompt || typeof params.prompt !== 'string') {
        throw new Error(
          `Prompt is required and must be a string: pass the prompt text as a non-empty string (got ${describeValue(params.prompt)})`
        );
      }
      // The GPT Image 2 background prompt must contain a non-space character (spec pattern \S; "   " is a 400).
      if (operation === 'replace-background-gpt-image-2' && !/\S/.test(params.prompt)) {
        throw new Error('Prompt must contain a non-space character');
      }
      const promptMax = promptMaxLengthFor(operation);
      if (params.prompt.length > promptMax) {
        throw new Error(`Prompt exceeds maximum length of ${promptMax} characters`);
      }
    }
  }
  if (params.numImages !== undefined) {
    const n = params.numImages;
    const max = MAX_FOUR_IMAGES_OPERATIONS.includes(operation) ? 4 : L.numImages.max;
    if (!Number.isInteger(n) || n < L.numImages.min || n > max) {
      throw new Error(`numImages must be an integer between ${L.numImages.min} and ${max}`);
    }
  }
  if (params.seed !== undefined) {
    const s = params.seed;
    if (!Number.isInteger(s) || s < L.seed.min || s > L.seed.max) {
      throw new Error(`seed must be an integer between ${L.seed.min} and ${L.seed.max}`);
    }
  }
  if (operation !== 'inpaint-v3') checkEnum('magic prompt mode', params.magicPrompt, V2_MAGIC_PROMPT_MODES);

  if (params.webhookUrl !== undefined) {
    if (NO_WEBHOOK_OPERATIONS.includes(operation)) {
      throw new Error(`${operation === 'generate-auto' ? 'The auto endpoint' : operation} does not accept a webhook URL`);
    }
    if (!params.webhookUrl.startsWith('https://')) {
      throw new Error('webhookUrl must be an HTTPS URL');
    }
    if (params.webhookUrl.length > L.webhookUrlMaxLength) {
      throw new Error(`webhookUrl exceeds ${L.webhookUrlMaxLength} characters`);
    }
  }

  switch (operation) {
    case 'generate-v4':
    case 'generate-v4-custom': {
      checkEnum('resolution', params.resolution, V4_RESOLUTIONS);
      checkEnum('rendering speed', params.renderingSpeed, V4_RENDERING_SPEEDS);
      if (operation === 'generate-v4-custom') {
        const uri = params.customModelUri;
        if (!uri || !/^model\/[^/]+\/version\/[^/]+$/.test(uri)) {
          throw new Error(
            "customModelUri is required, in the form 'model/<model_name>/version/<version_name>'"
          );
        }
        if (uri.length > L.customModelUriMaxLength) {
          throw new Error(`customModelUri exceeds ${L.customModelUriMaxLength} characters`);
        }
      }
      break;
    }
    case 'generate-v4-transparent': {
      checkEnum('aspect ratio', params.aspectRatio, V4_ASPECT_RATIOS);
      checkEnum('output resolution', params.outputResolution, V4_OUTPUT_RESOLUTIONS);
      checkEnum('rendering speed', params.renderingSpeed, V4_RENDERING_SPEEDS);
      break;
    }
    case 'generate-v45': {
      checkEnum('quality', params.quality, V45_QUALITIES);
      checkEnum('background', params.background, V45_BACKGROUNDS);
      const count = checkV4xImages(params, L.v45.maxImages, L.v45.maxImagesWithMask);
      if (params.quality === 'very_low' && count === 0) {
        throw new Error("quality 'very_low' requires source images");
      }
      if (params.size !== undefined && params.size !== 'auto') {
        if (params.size === 'source') {
          if (count === 0) throw new Error("size 'source' requires source images");
        } else {
          checkExactSize(params.size, { maxPixels: L.maxEditPixels }, "'auto', 'source'");
          if (count === 0 && !isOneOf(V4_RESOLUTIONS, params.size)) {
            throw new Error(
              `Without source images, an exact size must be a supported preset (see V4_RESOLUTIONS)`
            );
          }
        }
      }
      break;
    }
    case 'generate-v46': {
      // 4.6 differs from 4.5: 'very_low' needs no source images, 'auto_2k' /
      // 'auto_4k' exist, exact sizes need not be presets, and the bounds are
      // 4096x4096 / 8192 per side (2048x2048 / 4608 at very_low).
      checkEnum('quality', params.quality, V45_QUALITIES);
      checkEnum('background', params.background, V45_BACKGROUNDS);
      const count = checkV4xImages(params, L.v46.maxImages, L.v46.maxImagesWithMask);
      const veryLow = params.quality === 'very_low';
      const size = params.size;
      if (size === undefined || size === 'auto' || size === 'auto_2k') break;
      if (size === 'auto_4k') {
        if (veryLow) throw new Error("size 'auto_4k' is not available at quality 'very_low'");
        break;
      }
      if (size === 'source') {
        if (count === 0) throw new Error("size 'source' requires source images");
        break;
      }
      checkExactSize(
        size,
        veryLow
          ? { maxPixels: L.v46.veryLowMaxPixels, maxSide: L.v46.veryLowMaxSide }
          : { maxPixels: L.v46.maxPixels, maxSide: L.v46.maxSide },
        "'auto', 'auto_2k', 'auto_4k', 'source'"
      );
      break;
    }
    case 'generate-auto': {
      checkEnum('resolution tier', params.resolutionTier, AUTO_RESOLUTION_TIERS);
      checkEnum('style type', params.styleType, AUTO_STYLE_TYPES);
      checkColorPalette(params.colorPalette);
      const count = params.imageCount ?? 0;
      if (count > L.auto.maxImages) {
        throw new Error(`At most ${L.auto.maxImages} source images are allowed`);
      }
      if (count > 0) {
        if (params.negativePrompt !== undefined) {
          throw new Error('negativePrompt cannot be combined with source images');
        }
        if (params.styleType !== undefined) {
          throw new Error('styleType cannot be combined with source images');
        }
        if (params.colorPalette !== undefined) {
          throw new Error('colorPalette cannot be combined with source images');
        }
      }
      const ar = params.aspectRatio;
      if (ar !== undefined && ar !== 'auto') {
        if (params.resolution !== undefined) {
          throw new Error('Set either aspectRatio or resolution, not both');
        }
        if (!/^[1-9][0-9]{0,4}x[1-9][0-9]{0,4}$/.test(ar)) {
          throw new Error(`Invalid aspect ratio '${ar}'. Use 'auto' or 'WIDTHxHEIGHT' (e.g. 16x9)`);
        }
        if (count === 0) checkEnum('aspect ratio', ar, V4_ASPECT_RATIOS);
      }
      if (params.resolution !== undefined && !/^[1-9][0-9]{1,4}x[1-9][0-9]{1,4}$/.test(params.resolution)) {
        throw new Error(`Invalid resolution '${params.resolution}'. Use 'WIDTHxHEIGHT' (e.g. 1280x800)`);
      }
      break;
    }
    case 'precise-edit-v45':
    case 'precise-edit-v46': {
      checkEnum('quality', params.quality, V45_QUALITIES);
      if (params.hasImage === false) {
        throw new Error('image is required: pass a file path or a Buffer as `image`');
      }
      const refs = params.referenceImageCount ?? 0;
      const maxRefs = params.hasMask
        ? L.preciseEdit.maxReferenceImagesWithMask
        : L.preciseEdit.maxReferenceImages;
      if (refs > maxRefs) {
        throw new Error(
          `At most ${maxRefs} reference images are allowed${params.hasMask ? ' with a mask' : ''}`
        );
      }
      if (params.contextWindow !== undefined) {
        // 'auto' (the default) without a mask is legal: it edits the whole image, like 'none'.
        const model = operation === 'precise-edit-v46' ? '4.6' : '4.5';
        parseContextWindow(params.contextWindow, undefined, preciseEditBounds(model, params.quality));
      }
      break;
    }
    case 'upscale-auto': {
      if (params.hasImage === false) {
        throw new Error('image is required: pass a file path or a Buffer as `image`');
      }
      checkEnum('upscale factor', params.upscaleFactor, UPSCALE_FACTORS);
      break;
    }
    case 'generate-svg': {
      checkEnum('aspect ratio', params.aspectRatio, V4_ASPECT_RATIOS);
      checkEnum('quality', params.quality, SVG_QUALITIES);
      for (const id of params.imageAssetIdentifiers ?? []) {
        checkEnum('asset_type', id?.asset_type ?? '(missing)', ASSET_TYPES);
        if (!id.asset_id) throw new Error('Every image asset identifier needs an asset_id');
        if (id.collection_id !== undefined && !/^[A-Za-z0-9_-]{22}$/.test(id.collection_id)) {
          throw new Error(`Invalid collection_id '${id.collection_id}' (22 URL-safe base64 characters)`);
        }
      }
      break;
    }
    case 'minimax-h3-text-to-video':
    case 'minimax-h3-image-to-video':
    case 'minimax-h3-reference-to-video': {
      const M = L.minimaxH3;
      checkEnum('resolution', params.resolution, MINIMAX_H3_RESOLUTIONS);
      checkIntRange('duration', params.duration, M.duration.min, M.duration.max);
      if (operation === 'minimax-h3-image-to-video') {
        if (params.hasImage === false) throw new Error('image (the first frame) is required: pass a file path or a Buffer as `image`');
        break;
      }
      checkEnum('aspect ratio', params.aspectRatio, MINIMAX_H3_ASPECT_RATIOS);
      if (operation === 'minimax-h3-reference-to-video') {
        checkEnum('prompt expansion mode', params.promptExpansionMode, MINIMAX_H3_PROMPT_EXPANSION_MODES);
        const images = params.referenceImageCount ?? 0;
        const audios = params.referenceAudioCount ?? 0;
        if (audios > M.maxAudios) throw new Error(`At most ${M.maxAudios} reference audios are allowed`);
        if (audios > 0 && images === 0) throw new Error('Reference audio requires at least one reference image');
        if (images + audios > M.maxReferences) {
          throw new Error(`At most ${M.maxReferences} references are allowed across images and audio`);
        }
      }
      break;
    }
    case 'seedance-2-5-text-to-video':
    case 'seedance-2-5-image-to-video':
    case 'seedance-2-5-reference-to-video': {
      const D = L.seedance25.duration;
      checkEnum('resolution', params.resolution, SEEDANCE_25_RESOLUTIONS);
      checkIntRange('duration', params.duration, D.min, D.max);
      if (operation === 'seedance-2-5-image-to-video') {
        if (params.hasImage === false) throw new Error('image (the first frame) is required: pass a file path or a Buffer as `image`');
        break;
      }
      checkEnum('aspect ratio', params.aspectRatio, SEEDANCE_25_ASPECT_RATIOS);
      if (operation === 'seedance-2-5-reference-to-video' && (params.referenceImageCount ?? 0) === 0) {
        throw new Error('Seedance reference-to-video requires at least one reference image');
      }
      break;
    }
    case 'inpaint-v3': {
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      if (params.hasMask === false) throw new Error('mask is required: pass a file path or a Buffer as `mask`');
      // edit() sends 2.x uppercase values lowercase, so validate them as the API receives them.
      const low = (v: string | undefined) => v?.toLowerCase();
      checkEnum('magic prompt mode', low(params.magicPrompt), V2_MAGIC_PROMPT_MODES);
      checkEnum('rendering speed', low(params.renderingSpeed), V4_RENDERING_SPEEDS);
      checkEnum('style type', low(params.styleType), V2_STYLE_TYPES);
      checkStyle({ ...params, stylePreset: low(params.stylePreset) });
      const refs = params.styleReferenceImageCount ?? 0;
      if (refs > L.inpaint.maxStyleReferenceImages) {
        throw new Error(`At most ${L.inpaint.maxStyleReferenceImages} style reference images are allowed`);
      }
      break;
    }
    case 'remix-v46':
    case 'remix-v45':
    case 'remix-v4':
    case 'remix-auto': {
      const assetSource = params.imageAssetIdentifier != null;
      if (assetSource && (operation === 'remix-v4' || operation === 'remix-auto')) {
        throw new Error(`${operation} takes an uploaded image only, not an image asset identifier`);
      }
      if (assetSource && params.hasImage) {
        throw new Error('Pass the source as image or imageAssetIdentifier, not both');
      }
      if (!assetSource && params.hasImage === false) {
        throw new Error('image is required: pass a file path or a Buffer as `image`');
      }
      if (assetSource) checkAssetIdentifier(params.imageAssetIdentifier);
      if (operation !== 'remix-auto' && params.seed !== undefined) {
        throw new Error(`${operation} takes no seed (the endpoint ignores one)`);
      }
      checkIntRange('imageWeight', params.imageWeight, L.remix.imageWeight.min, L.remix.imageWeight.max);
      if (operation === 'remix-v46' || operation === 'remix-v45') {
        checkEnum('quality', params.quality, REMIX_QUALITIES);
        const uploaded = params.referenceImageCount ?? 0;
        const ids = params.referenceImageAssetIdentifiers ?? [];
        if (uploaded > 0 && ids.length > 0) {
          throw new Error('Pass reference images or reference asset identifiers, not both');
        }
        if (Math.max(uploaded, ids.length) > L.remix.maxReferenceImages) {
          throw new Error(`At most ${L.remix.maxReferenceImages} reference images are allowed`);
        }
        ids.forEach(checkAssetIdentifier);
        const size = params.size;
        if (size !== undefined && size !== 'source') {
          if (operation === 'remix-v46') {
            if (size !== 'source_4k') {
              checkExactSize(size, { maxPixels: L.v46.maxPixels }, "'source', 'source_4k'");
            }
          } else if (!isOneOf(V4_RESOLUTIONS, size)) {
            throw new Error(`Invalid size '${size}'. Use 'source' or an Ideogram 4.5 size (see V4_RESOLUTIONS)`);
          }
        }
      }
      if (operation === 'remix-v4') {
        checkEnum('resolution', params.resolution, V4_RESOLUTIONS);
        checkEnum('rendering speed', params.renderingSpeed, V4_RENDERING_SPEEDS);
      }
      if (operation === 'remix-auto') {
        checkEnum('resolution tier', params.resolutionTier, REMIX_AUTO_RESOLUTION_TIERS);
        checkEnum('style type', params.styleType, AUTO_STYLE_TYPES);
        checkEnum('aspect ratio', params.aspectRatio, V4_ASPECT_RATIOS);
        checkColorPalette(params.colorPalette);
        checkStyle(params);
        if (params.aspectRatio !== undefined && params.aspectRatio !== 'auto' && params.resolution !== undefined) {
          throw new Error('Set either aspectRatio or resolution, not both');
        }
        if (params.resolution !== undefined && !/^[1-9][0-9]{1,4}x[1-9][0-9]{1,4}$/.test(params.resolution)) {
          throw new Error(`Invalid resolution '${params.resolution}'. Use 'WIDTHxHEIGHT' (e.g. 1280x800)`);
        }
      }
      break;
    }
    case 'describe-v4':
    case 'remove-background': {
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      break;
    }
    case 'remove-object': {
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      if (params.hasMask === false) throw new Error('mask is required: pass a file path or a Buffer as `mask`');
      break;
    }
    case 'replace-background-v45':
    case 'replace-background-gpt-image-2': {
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      if (operation === 'replace-background-v45' && params.hasBackgroundReference === false) {
        throw new Error('backgroundReference is required: pass a file path or a Buffer as `backgroundReference`');
      }
      if (operation === 'replace-background-gpt-image-2') checkEnum('quality', params.quality, REMIX_QUALITIES);
      break;
    }
    case 'reframe-nano-banana-2': {
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      if (params.aspectRatio === undefined) throw new Error('aspectRatio is required (e.g. 16:9)');
      checkEnum('aspect ratio', params.aspectRatio, NANO_BANANA_2_REFRAME_ASPECT_RATIOS);
      break;
    }
    case 'upscale-nano-banana-pro':
    case 'upscale-topaz-bloom-2':
    case 'upscale-topaz-redefine':
    case 'upscale-topaz-standard-2':
    case 'upscale-topaz-text-refine':
    case 'upscale-topaz-wonder-3-5':
    case 'upscale-topaz-wonder-4': {
      const U = L.upscaleModels;
      if (params.hasImage === false) throw new Error('image is required: pass a file path or a Buffer as `image`');
      if (operation === 'upscale-nano-banana-pro') {
        checkEnum('resolution tier', params.resolutionTier, NANO_BANANA_PRO_RESOLUTION_TIERS);
        break;
      }
      checkEnum(
        'upscale factor',
        params.upscaleFactor,
        operation === 'upscale-topaz-wonder-4' ? TOPAZ_WONDER_4_UPSCALE_FACTORS : UPSCALE_FACTORS
      );
      checkIntRange('creativity', params.creativity, U.creativity.min, U.creativity.max);
      checkIntRange('texture', params.texture, U.texture.min, U.texture.max);
      checkNumberRange('detailStrength', params.detailStrength, 0, 10);
      checkNumberRange('strength', params.strength, 0.01, 1);
      checkNumberRange('sharpen', params.sharpen, 0, 1);
      checkNumberRange('denoise', params.denoise, 0, 1);
      checkNumberRange('fixCompression', params.fixCompression, 0, 1);
      checkNumberRange('faceEnhancementStrength', params.faceEnhancementStrength, 0, 1);
      checkNumberRange('faceEnhancementCreativity', params.faceEnhancementCreativity, 0, 1);
      checkEnum('subject detection', params.subjectDetection, TOPAZ_SUBJECT_DETECTION);
      checkEnum('enhancement strength', params.enhancementStrength, TOPAZ_WONDER_3_5_STRENGTHS);
      // Documented, not enforced by the dry run (2026-12-15 priced face_enhancement alone).
      if (
        params.faceEnhancement === true &&
        (params.faceEnhancementStrength === undefined || params.faceEnhancementCreativity === undefined)
      ) {
        throw new Error('faceEnhancement needs faceEnhancementStrength and faceEnhancementCreativity');
      }
      break;
    }
    case 'vectorize': {
      const V = L.vectorize;
      // "Provide exactly one of image_asset_identifier or image." is the API's own 400 (dry run 2026-12-15).
      const hasAsset = params.imageAssetIdentifier != null;
      if (hasAsset && params.hasImage) throw new Error('Pass the source as image or imageAssetIdentifier, not both');
      if (!hasAsset && params.hasImage === false) {
        throw new Error('image is required: pass a file path or a Buffer as `image`, or an imageAssetIdentifier');
      }
      if (hasAsset) checkAssetIdentifier(params.imageAssetIdentifier);
      checkEnum('mode', params.mode, VECTORIZE_MODES);
      checkNumberRange('shapeDensity', params.shapeDensity, V.shapeDensity.min, V.shapeDensity.max);
      checkNumberRange('colorVariety', params.colorVariety, V.colorVariety.min, V.colorVariety.max);
      break;
    }
    case 'generate-svg-gpt-image-2-6-flare':
    case 'generate-svg-gpt-image-2-6-sunburst': {
      checkEnum('quality', params.quality, GPT_SVG_QUALITIES);
      checkEnum('thinking level', params.thinkingLevel, GPT_SVG_THINKING_LEVELS);
      const ar = params.aspectRatio;
      if (ar !== undefined && ar !== 'auto') {
        const m = /^([1-9][0-9]*):([1-9][0-9]*)$/.exec(ar);
        if (!m) throw new Error(`Invalid aspect ratio '${ar}'. Use 'auto' or 'W:H' (e.g. 16:9)`);
        const [w, h] = [Number(m[1]), Number(m[2])];
        if (Math.max(w / h, h / w) > 3) throw new Error('aspect ratio must be at most 3:1');
      }
      break;
    }
    case 'kling-4': {
      const K = L.kling4;
      checkEnum('aspect ratio', params.aspectRatio, KLING_4_ASPECT_RATIOS);
      checkEnum('resolution', params.resolution, KLING_4_RESOLUTIONS);
      checkIntRange('duration', params.duration, K.duration.min, K.duration.max);
      if ((params.frameCount ?? 0) > K.maxFrames) throw new Error(`At most ${K.maxFrames} frames are allowed`);
      if ((params.referenceImageCount ?? 0) > K.maxReferenceImages) {
        throw new Error(`At most ${K.maxReferenceImages} reference images are allowed`);
      }
      break;
    }
    case 'kling-3-text-to-video':
    case 'kling-3-image-to-video': {
      const K = L.kling3;
      checkIntRange('duration', params.duration, K.duration.min, K.duration.max);
      checkEnum('shot type', params.shotType, KLING_3_SHOT_TYPES);
      checkNumberRange('cfgScale', params.cfgScale, 0, 1);
      if (operation === 'kling-3-image-to-video') {
        if (params.hasImage === false) throw new Error('image (the first frame) is required: pass a file path or a Buffer as `image`');
      } else {
        checkEnum('aspect ratio', params.aspectRatio, KLING_3_ASPECT_RATIOS);
      }
      break;
    }
    case 'seedance-2-text-to-video':
    case 'seedance-2-image-to-video':
    case 'seedance-2-reference-to-video': {
      const D = L.seedance2.duration;
      checkEnum('resolution', params.resolution, SEEDANCE_2_RESOLUTIONS);
      checkEnum('aspect ratio', params.aspectRatio, SEEDANCE_2_ASPECT_RATIOS);
      checkIntRange('duration', params.duration, D.min, D.max);
      if (operation === 'seedance-2-image-to-video' && params.hasImage === false) {
        throw new Error('image (the first frame) is required: pass a file path or a Buffer as `image`');
      }
      if (operation === 'seedance-2-reference-to-video') {
        const images = params.referenceImageCount ?? 0;
        if (images === 0) throw new Error('Seedance reference-to-video requires at least one reference image');
      }
      break;
    }
    default:
      throw new Error(`Unknown v2 operation: ${operation as string}`);
  }
}

/** Per-operation constraints for the v1 models, read by validateOperationParams. */
export const OPERATION_CONSTRAINTS: OperationConstraints = {
  'generate-v3': {
    prompt: { required: true, maxLength: 10000 },
    resolution: { options: RESOLUTIONS },
    aspectRatio: { options: ASPECT_RATIOS },
    renderingSpeed: { options: RENDERING_SPEEDS, default: 'DEFAULT' },
    magicPrompt: { options: MAGIC_PROMPT_OPTIONS, default: 'AUTO' },
    numImages: { min: 1, max: 8, default: 1 },
    styleType: { options: STYLE_TYPES },
    stylePreset: { options: STYLE_PRESETS },
    colorPalette: { presets: COLOR_PALETTE_PRESETS },
  },
  'remix-v3': {
    prompt: { required: true, maxLength: 10000 },
    image: { required: true, formats: ['JPEG', 'PNG', 'WebP', 'GIF'] },
    imageWeight: { min: 0, max: 100 },
    resolution: { options: RESOLUTIONS },
    aspectRatio: { options: ASPECT_RATIOS },
    renderingSpeed: { options: RENDERING_SPEEDS, default: 'DEFAULT' },
    magicPrompt: { options: MAGIC_PROMPT_OPTIONS, default: 'AUTO' },
    numImages: { min: 1, max: 8, default: 1 },
    styleType: { options: STYLE_TYPES },
    stylePreset: { options: STYLE_PRESETS },
  },
  'reframe-v3': {
    image: { required: true, formats: ['JPEG', 'PNG', 'WebP', 'GIF'], mustBeSquare: true },
    resolution: { required: true, options: RESOLUTIONS },
    numImages: { min: 1, max: 8, default: 1 },
    renderingSpeed: { options: RENDERING_SPEEDS, default: 'DEFAULT' },
    stylePreset: { options: STYLE_PRESETS },
  },
  'replace-background-v3': {
    prompt: { required: true, maxLength: 10000 },
    image: { required: true, formats: ['JPEG', 'PNG', 'WebP', 'GIF'] },
    magicPrompt: { options: MAGIC_PROMPT_OPTIONS, default: 'AUTO' },
    numImages: { min: 1, max: 8, default: 1 },
    renderingSpeed: { options: RENDERING_SPEEDS, default: 'DEFAULT' },
    stylePreset: { options: STYLE_PRESETS },
  },
  'describe': {
    image: { required: true, formats: ['JPEG', 'PNG', 'WebP', 'GIF'] },
    describeModelVersion: { options: DESCRIBE_MODEL_VERSIONS },
  },
};

/** Default output directory (can be overridden via the IDEOGRAM_OUTPUT_DIR environment variable). */
export const DEFAULT_OUTPUT_DIR = process.env.IDEOGRAM_OUTPUT_DIR || 'datasets/ideogram';

/**
 * Retrieve Ideogram API key from environment variables or CLI flag.
 *
 * @param cliApiKey - Optional API key passed via CLI flag (highest priority)
 * @returns The Ideogram API key
 * @throws Error if IDEOGRAM_API_KEY is not found in any location
 *
 * @example
 * const apiKey = getIdeogramApiKey();
 * const apiKey = getIdeogramApiKey('your_key'); // From CLI flag
 */
export function getIdeogramApiKey(cliApiKey: string | null = null): string {
  // Priority order:
  // 1. CLI flag (if provided and not empty)
  // 2. Environment variable
  const apiKey = (cliApiKey && cliApiKey.trim() !== '') ? cliApiKey : process.env.IDEOGRAM_API_KEY;

  if (!apiKey || (typeof apiKey === 'string' && apiKey.trim() === '')) {
    const errorMessage = [
      'IDEOGRAM_API_KEY not found. Please provide your API key via one of these methods:',
      '',
      '  1. CLI flag:           ideogram --api-key YOUR_KEY generate --prompt "..."',
      '  2. Environment var:    export IDEOGRAM_API_KEY=YOUR_KEY',
      '  3. Local .env file:    (CLI only) Create .env in current directory with IDEOGRAM_API_KEY=YOUR_KEY',
      '  4. Global config:      (CLI only) Create ~/.ideogram/.env with IDEOGRAM_API_KEY=YOUR_KEY',
      '',
      'Get your API key at https://ideogram.ai/api',
    ].join('\n');

    throw new Error(errorMessage);
  }

  return apiKey;
}

/**
 * Redact API key for safe logging (show only last 4 characters).
 * CRITICAL SECURITY: Never log full API keys, even in DEBUG mode.
 *
 * @param apiKey - The API key to redact
 * @returns Redacted API key (e.g., "xxx...xyz")
 *
 * @example
 * redactApiKey('abcdef123456789'); // 'xxx...6789'
 */
export function redactApiKey(apiKey: string): string {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.length < 4) {
    return 'xxx...xxx';
  }
  return `xxx...${apiKey.slice(-4)}`;
}

/**
 * Validate operation-specific parameters before making API calls.
 * Catches invalid parameters early to save API credits.
 *
 * @param operation - Operation name (e.g., 'generate-v3', 'remix-v3', 'describe'). For edit
 *   (v2 inpaint since 3.0: 'inpaint-v3'), upscaling and every other v2 operation use validateV2Params.
 * @param params - Parameters to validate
 * @throws Error if validation fails
 *
 * @example
 * validateOperationParams('generate-v3', { prompt: 'a cat', aspectRatio: '1x1' });
 * validateOperationParams('remix-v3', { prompt: 'watercolor', imageWeight: 55 });
 */
export function validateOperationParams(operation: string, params: ValidationParams): void {
  if (operation === 'edit-v3') {
    throw new Error(
      "edit moved to Ideogram's v2 inpaint endpoint in 3.0: validate it with validateV2Params('inpaint-v3', params)"
    );
  }
  const constraints = OPERATION_CONSTRAINTS[operation as OperationKey];

  if (!constraints) {
    throw new Error(`Unknown operation: ${operation}`);
  }

  // Validate prompt (if applicable)
  if (constraints.prompt?.required) {
    if (!params.prompt || typeof params.prompt !== 'string') {
      throw new Error(
        `Prompt is required and must be a string: pass the prompt text as a non-empty string (got ${describeValue(params.prompt)})`
      );
    }
    if (params.prompt.length > constraints.prompt.maxLength) {
      throw new Error(`Prompt exceeds maximum length of ${constraints.prompt.maxLength} characters`);
    }
  }

  // Validate resolution (if provided)
  if (params.resolution && constraints.resolution?.options) {
    if (!constraints.resolution.options.includes(params.resolution)) {
      throw new Error(
        `Invalid resolution '${params.resolution}'. Must be one of the supported resolutions.`
      );
    }
  }

  // Validate aspect ratio (if provided)
  if (params.aspectRatio && constraints.aspectRatio?.options) {
    if (!constraints.aspectRatio.options.includes(params.aspectRatio)) {
      throw new Error(
        `Invalid aspect ratio '${params.aspectRatio}'. Must be one of: ${ASPECT_RATIOS.join(', ')}`
      );
    }
  }

  // Validate rendering speed (if provided)
  if (params.renderingSpeed && constraints.renderingSpeed?.options) {
    if (!constraints.renderingSpeed.options.includes(params.renderingSpeed)) {
      throw new Error(
        `Invalid rendering speed '${params.renderingSpeed}'. Must be one of: ${RENDERING_SPEEDS.join(', ')}`
      );
    }
  }

  // Validate magic prompt option (if provided)
  if (params.magicPrompt && constraints.magicPrompt?.options) {
    if (!constraints.magicPrompt.options.includes(params.magicPrompt)) {
      throw new Error(
        `Invalid magic prompt option '${params.magicPrompt}'. Must be one of: ${MAGIC_PROMPT_OPTIONS.join(', ')}`
      );
    }
  }

  // Validate number of images (if provided)
  if (params.numImages !== undefined && constraints.numImages) {
    const num = params.numImages;
    if (isNaN(num) || num < constraints.numImages.min || num > constraints.numImages.max) {
      throw new Error(
        `numImages must be between ${constraints.numImages.min} and ${constraints.numImages.max}`
      );
    }
  }

  // Validate style type (if provided)
  if (params.styleType && constraints.styleType?.options) {
    if (!constraints.styleType.options.includes(params.styleType)) {
      throw new Error(
        `Invalid style type '${params.styleType}'. Must be one of: ${STYLE_TYPES.join(', ')}`
      );
    }
  }

  // Validate style preset (if provided)
  if (params.stylePreset && constraints.stylePreset?.options) {
    if (!constraints.stylePreset.options.includes(params.stylePreset)) {
      throw new Error(
        `Invalid style preset '${params.stylePreset}'. Must be one of the supported presets.`
      );
    }
  }

  // Validate image weight (if provided)
  if (params.imageWeight !== undefined && constraints.imageWeight) {
    const weight = params.imageWeight;
    if (isNaN(weight) || weight < constraints.imageWeight.min || weight > constraints.imageWeight.max) {
      throw new Error(
        `imageWeight must be between ${constraints.imageWeight.min} and ${constraints.imageWeight.max}`
      );
    }
  }


}
