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
import type { OperationConstraints, ValidationParams, V2ColorPalette } from './types/index.js';
/** Base URL of the Ideogram API. */
export declare const BASE_URL = "https://api.ideogram.ai";
/** Version segment of the v1 endpoint paths (v2 endpoints spell their own /v2/ prefix). */
export declare const API_VERSION = "v1";
/** Ideogram API endpoint paths, relative to BASE_URL. */
export declare const ENDPOINTS: {
    readonly GENERATE_V3: "/v1/ideogram-v3/generate";
    /**
     * Deprecated by Ideogram on 2026-04-29 and no longer called: since 3.0,
     * edit() posts to INPAINT_V3. Kept so code that reads it still resolves.
     */
    readonly EDIT_V3: "/v1/ideogram-v3/edit";
    readonly REMIX_V3: "/v1/ideogram-v3/remix";
    readonly REFRAME_V3: "/v1/ideogram-v3/reframe";
    readonly REPLACE_BACKGROUND_V3: "/v1/ideogram-v3/replace-background";
    readonly DESCRIBE: "/describe";
    readonly GENERATE_V4: "/v2/image/generate/ideogram-4";
    readonly GENERATE_V4_TRANSPARENT: "/v2/image/generate/ideogram-4-transparent";
    readonly GENERATE_V4_CUSTOM: "/v2/image/generate/ideogram-4-custom-model";
    readonly GENERATE_V45: "/v2/image/generate/ideogram-4-5";
    readonly GENERATE_V46: "/v2/image/generate/ideogram-4-6";
    readonly GENERATE_AUTO: "/v2/image/generate/auto";
    readonly PRECISE_EDIT_V45: "/v2/image/precise-edit/ideogram-4-5";
    readonly PRECISE_EDIT_V46: "/v2/image/precise-edit/ideogram-4-6";
    readonly UPSCALE_AUTO: "/v2/image/upscale/auto";
    readonly GENERATE_SVG: "/v2/svg/generate/ideogram-vector-1";
    readonly VIDEO_MINIMAX_H3_TEXT: "/v2/video/generate/minimax-h3-text-to-video";
    readonly VIDEO_MINIMAX_H3_IMAGE: "/v2/video/generate/minimax-h3-image-to-video";
    readonly VIDEO_MINIMAX_H3_REFERENCE: "/v2/video/generate/minimax-h3-reference-to-video";
    readonly VIDEO_SEEDANCE_25_TEXT: "/v2/video/generate/seedance-2-5-text-to-video";
    readonly VIDEO_SEEDANCE_25_IMAGE: "/v2/video/generate/seedance-2-5-image-to-video";
    readonly VIDEO_SEEDANCE_25_REFERENCE: "/v2/video/generate/seedance-2-5-reference-to-video";
    readonly INPAINT_V3: "/v2/image/inpaint/ideogram-3";
    readonly REMIX_V46: "/v2/image/remix/ideogram-4-6";
    readonly REMIX_V45: "/v2/image/remix/ideogram-4-5";
    readonly REMIX_V4: "/v2/image/remix/ideogram-4";
    readonly REMIX_AUTO: "/v2/image/remix/auto";
    readonly DESCRIBE_V4: "/v2/image/describe/ideogram-4";
    readonly REMOVE_BACKGROUND: "/v2/image/remove-background/ideogram-1";
    readonly REMOVE_OBJECT: "/v2/image/remove-object/ideogram-1";
    readonly REPLACE_BACKGROUND_V45: "/v2/image/replace-background/ideogram-4-5";
    readonly REPLACE_BACKGROUND_GPT_IMAGE_2: "/v2/image/replace-background/gpt-image-2";
    readonly REFRAME_NANO_BANANA_2: "/v2/image/reframe/nano-banana-2";
    readonly UPSCALE_NANO_BANANA_PRO: "/v2/image/upscale/nano-banana-pro";
    readonly UPSCALE_TOPAZ_BLOOM_2: "/v2/image/upscale/topaz-bloom-2";
    readonly UPSCALE_TOPAZ_REDEFINE: "/v2/image/upscale/topaz-redefine";
    readonly UPSCALE_TOPAZ_STANDARD_2: "/v2/image/upscale/topaz-standard-2";
    readonly UPSCALE_TOPAZ_TEXT_REFINE: "/v2/image/upscale/topaz-text-refine";
    readonly UPSCALE_TOPAZ_WONDER_3_5: "/v2/image/upscale/topaz-wonder-3-5";
    readonly UPSCALE_TOPAZ_WONDER_4: "/v2/image/upscale/topaz-wonder-4";
    readonly VECTORIZE: "/v2/svg/vectorize/ideogram-vector-1";
    readonly GENERATE_SVG_GPT_IMAGE_2_6_FLARE: "/v2/svg/generate/gpt-image-2-6-flare";
    readonly GENERATE_SVG_GPT_IMAGE_2_6_SUNBURST: "/v2/svg/generate/gpt-image-2-6-sunburst";
    readonly VIDEO_KLING_4: "/v2/video/generate/kling-4";
    readonly VIDEO_KLING_3_TEXT: "/v2/video/generate/kling-3-standard-text-to-video";
    readonly VIDEO_KLING_3_IMAGE: "/v2/video/generate/kling-3-standard-image-to-video";
    readonly VIDEO_SEEDANCE_2_TEXT: "/v2/video/generate/seedance-2-text-to-video";
    readonly VIDEO_SEEDANCE_2_IMAGE: "/v2/video/generate/seedance-2-image-to-video";
    readonly VIDEO_SEEDANCE_2_REFERENCE: "/v2/video/generate/seedance-2-reference-to-video";
    readonly GENERATIONS: "/v2/generations";
};
/** Valid resolutions for Ideogram 3.0. */
export declare const RESOLUTIONS: readonly ["512x1536", "576x1408", "576x1472", "576x1536", "640x1344", "640x1408", "640x1472", "640x1536", "704x1152", "704x1216", "704x1280", "704x1344", "704x1408", "704x1472", "736x1312", "768x1088", "768x1216", "768x1280", "768x1344", "800x1280", "832x960", "832x1024", "832x1088", "832x1152", "832x1216", "832x1248", "864x1152", "896x960", "896x1024", "896x1088", "896x1120", "896x1152", "960x832", "960x896", "960x1024", "960x1088", "1024x832", "1024x896", "1024x960", "1024x1024", "1088x768", "1088x832", "1088x896", "1088x960", "1120x896", "1152x704", "1152x832", "1152x864", "1152x896", "1216x704", "1216x768", "1216x832", "1248x832", "1280x704", "1280x768", "1280x800", "1312x736", "1344x640", "1344x704", "1344x768", "1408x576", "1408x640", "1408x704", "1472x576", "1472x640", "1472x704", "1536x512", "1536x576", "1536x640"];
/** Valid aspect ratios for Ideogram 3.0. */
export declare const ASPECT_RATIOS: readonly ["1x3", "3x1", "1x2", "2x1", "9x16", "16x9", "10x16", "16x10", "2x3", "3x2", "3x4", "4x3", "4x5", "5x4", "1x1"];
/** Rendering speeds (v1; the v2 API uses the lowercase V4_RENDERING_SPEEDS). */
export declare const RENDERING_SPEEDS: readonly ["FLASH", "TURBO", "DEFAULT", "QUALITY"];
/** Magic prompt options (v1; the v2 API uses the lowercase V2_MAGIC_PROMPT_MODES). */
export declare const MAGIC_PROMPT_OPTIONS: readonly ["AUTO", "ON", "OFF"];
/** Style types (v1). */
export declare const STYLE_TYPES: readonly ["AUTO", "GENERAL", "REALISTIC", "DESIGN", "FICTION"];
/** Style presets (62 total). */
export declare const STYLE_PRESETS: readonly ["80S_ILLUSTRATION", "90S_NOSTALGIA", "ABSTRACT_ORGANIC", "ANALOG_NOSTALGIA", "ART_BRUT", "ART_DECO", "ART_POSTER", "AURA", "AVANT_GARDE", "BAUHAUS", "BLUEPRINT", "BLURRY_MOTION", "BRIGHT_ART", "C4D_CARTOON", "CHILDRENS_BOOK", "COLLAGE", "COLORING_BOOK_I", "COLORING_BOOK_II", "CUBISM", "DARK_AURA", "DOODLE", "DOUBLE_EXPOSURE", "DRAMATIC_CINEMA", "EDITORIAL", "EMOTIONAL_MINIMAL", "ETHEREAL_PARTY", "EXPIRED_FILM", "FLAT_ART", "FLAT_VECTOR", "FOREST_REVERIE", "GEO_MINIMALIST", "GLASS_PRISM", "GOLDEN_HOUR", "GRAFFITI_I", "GRAFFITI_II", "HALFTONE_PRINT", "HIGH_CONTRAST", "HIPPIE_ERA", "ICONIC", "JAPANDI_FUSION", "JAZZY", "LONG_EXPOSURE", "MAGAZINE_EDITORIAL", "MINIMAL_ILLUSTRATION", "MIXED_MEDIA", "MONOCHROME", "NIGHTLIFE", "OIL_PAINTING", "OLD_CARTOONS", "PAINT_GESTURE", "POP_ART", "RETRO_ETCHING", "RIVIERA_POP", "SPOTLIGHT_80S", "STYLIZED_RED", "SURREAL_COLLAGE", "TRAVEL_POSTER", "VINTAGE_GEO", "VINTAGE_POSTER", "WATERCOLOR", "WEIRD", "WOODBLOCK_PRINT"];
/** Color palette preset names (v1, uppercase; v2 uses V2_COLOR_PALETTE_PRESETS). */
export declare const COLOR_PALETTE_PRESETS: readonly ["EMBER", "FRESH", "JUNGLE", "MAGIC", "MELON", "MOSAIC", "PASTEL", "ULTRAMARINE"];
/** Model versions the describe endpoint accepts. */
export declare const DESCRIBE_MODEL_VERSIONS: readonly ["V_2", "V_3"];
/** Ideogram 4.0 resolutions (ResolutionV4, 38 values); also the 4.5 presets. */
export declare const V4_RESOLUTIONS: readonly ["2048x2048", "1440x2880", "2880x1440", "1664x2496", "2496x1664", "1792x2240", "2240x1792", "1440x2560", "2560x1440", "1600x2560", "2560x1600", "1728x2304", "2304x1728", "1296x3168", "3168x1296", "1152x2944", "2944x1152", "1248x3328", "3328x1248", "1280x3072", "3072x1280", "1024x3072", "3072x1024", "1024x1024", "896x1120", "1120x896", "864x1152", "1152x864", "832x1248", "1248x832", "800x1280", "1280x800", "720x1280", "1280x720", "720x1440", "1440x720", "512x1536", "1536x512"];
/** Ideogram 4.0 aspect ratios (IdeogramV4AspectRatio). */
export declare const V4_ASPECT_RATIOS: readonly ["auto", "1x4", "1x3", "1x2", "9x16", "10x16", "2x3", "3x4", "4x5", "1x1", "5x4", "4x3", "3x2", "16x10", "16x9", "2x1", "3x1", "4x1"];
/** Ideogram 4.0 rendering speeds (v2, lowercase). */
export declare const V4_RENDERING_SPEEDS: readonly ["turbo", "default", "quality"];
/** Magic prompt modes on the v2 API (lowercase). */
export declare const V2_MAGIC_PROMPT_MODES: readonly ["auto", "on", "off"];
/** Pixel-budget tiers for Ideogram 4.0 transparent generation; above 2k is upscaled. */
export declare const V4_OUTPUT_RESOLUTIONS: readonly ["1k", "2k", "4k", "8k"];
/** Quality levels for Ideogram 4.5 / 4.6 generate and precise-edit. */
export declare const V45_QUALITIES: readonly ["very_low", "low", "medium", "high"];
/** Background modes for Ideogram 4.5 / 4.6 generate. */
export declare const V45_BACKGROUNDS: readonly ["auto", "transparent", "opaque"];
/** Resolution tiers for automatic model selection (generate-auto). */
export declare const AUTO_RESOLUTION_TIERS: readonly ["1k", "2k", "4k"];
/** Ideogram 4.6 named sizes (besides an exact 'WIDTHxHEIGHT'). 4.5 has only 'auto' and 'source'. */
export declare const V46_SIZES: readonly ["auto", "auto_2k", "auto_4k", "source"];
/** Style types for automatic model selection (IdeogramV3StyleType, lowercase on v2). */
export declare const AUTO_STYLE_TYPES: readonly ["auto", "general", "realistic", "design", "custom", "fiction", "stylized"];
/** v2 color palette preset names (lowercase; v3's are uppercase). */
export declare const V2_COLOR_PALETTE_PRESETS: readonly ["ember", "fresh", "jungle", "magic", "melon", "mosaic", "pastel", "ultramarine"];
/** Quality levels for SVG generation (Ideogram Vector 1). */
export declare const SVG_QUALITIES: readonly ["low", "medium", "high"];
/** Enlargement factors the v2 upscaler accepts. */
export declare const UPSCALE_FACTORS: readonly ["x2", "x4", "x8"];
/** Types of an existing Ideogram asset used as a source (TYPE:ID[:COLLECTION]). */
export declare const ASSET_TYPES: readonly ["ASSET", "CANVAS_ASSET", "LAYERED_ASSET", "RESPONSE", "UPLOAD"];
/** Aspect ratios for MiniMax H3 video. */
export declare const MINIMAX_H3_ASPECT_RATIOS: readonly ["21x9", "16x9", "4x3", "1x1", "3x4", "9x16"];
/** Resolution tiers for MiniMax H3 video. */
export declare const MINIMAX_H3_RESOLUTIONS: readonly ["480P", "768P", "2K", "4K"];
/** Prompt expansion modes for MiniMax H3 video. */
export declare const MINIMAX_H3_PROMPT_EXPANSION_MODES: readonly ["disabled", "fast", "balanced", "quality"];
/** Aspect ratios for Seedance 2.5 video. */
export declare const SEEDANCE_25_ASPECT_RATIOS: readonly ["auto", "21x9", "16x9", "4x3", "1x1", "3x4", "9x16"];
/** Resolution tiers for Seedance 2.5 video ('4k' added by Ideogram after 2026-11-22; seen 2026-12-15). */
export declare const SEEDANCE_25_RESOLUTIONS: readonly ["480p", "720p", "1080p", "4k"];
/** v2 style presets: the v1 STYLE_PRESETS, lowercase (inpaint, remix auto). */
export declare const V2_STYLE_PRESETS: readonly string[];
/** Style types on the v2 Ideogram 3.0 endpoints (inpaint); same values as AUTO_STYLE_TYPES. */
export declare const V2_STYLE_TYPES: readonly ["auto", "general", "realistic", "design", "custom", "fiction", "stylized"];
/** Quality for remix 4.5 / 4.6 and GPT Image 2 background replacement. */
export declare const REMIX_QUALITIES: readonly ["low", "medium", "high"];
/** Named sizes for remix 4.6 (besides an exact 'WIDTHxHEIGHT'). 4.5 has only 'source'. */
export declare const REMIX_V46_SIZES: readonly ["source", "source_4k"];
/** Resolution tiers for remix auto (no 4k, unlike generate auto). */
export declare const REMIX_AUTO_RESOLUTION_TIERS: readonly ["1k", "2k"];
/**
 * The upscale models the v2 API offers besides 'auto'. A catalog only: each
 * model is its own endpoint and method (upscaleTopazWonder4, ...); upscale()
 * takes no model option.
 */
export declare const UPSCALE_MODELS: readonly ["nano-banana-pro", "topaz-bloom-2", "topaz-redefine", "topaz-standard-2", "topaz-text-refine", "topaz-wonder-3-5", "topaz-wonder-4"];
/** Nano Banana Pro upscale tiers (uppercase, as the API spells them). */
export declare const NANO_BANANA_PRO_RESOLUTION_TIERS: readonly ["1K", "2K", "4K"];
/** Topaz: where enhancements apply. */
export declare const TOPAZ_SUBJECT_DETECTION: readonly ["all", "foreground", "background"];
/** Topaz Wonder 3.5 enhancement strengths. */
export declare const TOPAZ_WONDER_3_5_STRENGTHS: readonly ["low", "medium", "high"];
/** Topaz Wonder 4 factors: no x8 (dry run 2026-12-15: 400 "'x8' is not one of ['x2', 'x4']"). */
export declare const TOPAZ_WONDER_4_UPSCALE_FACTORS: readonly ["x2", "x4"];
/** Vectorizer detail modes. */
export declare const VECTORIZE_MODES: readonly ["simple", "detailed", "auto"];
/** GPT Image 2.6 Flare / Sunburst SVG rendering effort. */
export declare const GPT_SVG_QUALITIES: readonly ["auto", "low", "medium", "high", "xhigh", "max"];
/** GPT Image 2.6 Flare / Sunburst SVG planning effort. */
export declare const GPT_SVG_THINKING_LEVELS: readonly ["low", "medium", "high"];
/**
 * Nano Banana 2 reframe aspect ratios. Written 'W:H' with a colon, unlike the
 * other v2 'WxH' ratios ('16x9' is rejected with a 400).
 */
export declare const NANO_BANANA_2_REFRAME_ASPECT_RATIOS: readonly ["1:1", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5", "16:9", "9:16", "21:9", "4:1", "1:4", "8:1", "1:8"];
/** Kling 4.0 aspect ratios. */
export declare const KLING_4_ASPECT_RATIOS: readonly ["16x9", "9x16", "1x1", "21x9"];
/** Kling 4.0 resolution tiers. */
export declare const KLING_4_RESOLUTIONS: readonly ["720p", "1080p"];
/** Kling v3 Standard aspect ratios (text to video). */
export declare const KLING_3_ASPECT_RATIOS: readonly ["16x9", "9x16", "1x1"];
/** Kling v3 Standard shot types. */
export declare const KLING_3_SHOT_TYPES: readonly ["customize", "intelligent"];
/** Seedance 2.0 aspect ratios (same as 2.5). */
export declare const SEEDANCE_2_ASPECT_RATIOS: readonly ["auto", "21x9", "16x9", "4x3", "1x1", "3x4", "9x16"];
/** Seedance 2.0 resolution tiers (no 1080p: dry run 2026-12-15 answered 400). */
export declare const SEEDANCE_2_RESOLUTIONS: readonly ["480p", "720p"];
/** Documented v2 limits (counts in files, sizes in bytes, areas in pixels). */
export declare const V2_LIMITS: {
    readonly promptMaxLength: 10000;
    readonly numImages: {
        readonly min: 1;
        readonly max: 8;
    };
    readonly seed: {
        readonly min: 0;
        readonly max: 2147483647;
    };
    readonly webhookUrlMaxLength: 2048;
    readonly customModelUriMaxLength: 512;
    readonly v45: {
        readonly maxImages: 5;
        readonly maxImagesWithMask: 4;
        readonly maxFileBytes: number;
    };
    /** 4.6 generate: same counts as 4.5; exact sizes up to 4096x4096 and 8192 per side (2048x2048 / 4608 at very_low). */
    readonly v46: {
        readonly maxImages: 5;
        readonly maxImagesWithMask: 4;
        readonly maxFileBytes: number;
        readonly maxPixels: 16777216;
        readonly maxSide: 8192;
        readonly veryLowMaxPixels: 4194304;
        readonly veryLowMaxSide: 4608;
    };
    readonly auto: {
        readonly maxImages: 10;
        readonly maxFileBytes: number;
    };
    readonly preciseEdit: {
        readonly maxReferenceImages: 4;
        readonly maxReferenceImagesWithMask: 3;
        readonly maxFileBytes: number;
        readonly maxImagePixels: 67108864;
    };
    /** 4.6 precise edit: the whole-image / context-window bound is 4096x4096 (2048x2048 and 4608 per side at very_low). */
    readonly preciseEditV46: {
        readonly maxEditPixels: 16777216;
        readonly veryLowMaxEditPixels: 4194304;
        readonly veryLowMaxSide: 4608;
    };
    readonly svg: {
        readonly promptMaxLength: 9500;
    };
    readonly upscale: {
        readonly maxFileBytes: number;
        readonly maxOutputSide: 8192;
    };
    /** Undocumented: the spec gives no per-file limit for SVG source images; this is the client's own 50MB loader cap. */
    readonly svgMaxFileBytes: number;
    readonly minimaxH3: {
        readonly promptMaxLength: 2000;
        readonly duration: {
            readonly min: 5;
            readonly max: 15;
        };
        readonly maxFileBytes: number;
        readonly maxAudioBytes: number;
        readonly maxAudios: 3;
        /** Across images, videos and audio. */
        readonly maxReferences: 12;
    };
    readonly seedance25: {
        readonly promptMaxLength: 30000;
        readonly duration: {
            readonly min: 4;
            readonly max: 30;
        };
        readonly maxFileBytes: number;
        readonly maxAudioBytes: number;
    };
    /** Ideogram 3.0 inpaint (edit()): source and mask max 25MB; style references max 10. */
    readonly inpaint: {
        readonly maxFileBytes: number;
        readonly maxStyleReferenceImages: 10;
    };
    /** Remix 4.5 / 4.6: up to 4 references. 4.0 and auto document 50MB sources. */
    readonly remix: {
        readonly maxReferenceImages: 4;
        readonly maxFileBytes: number;
        readonly imageWeight: {
            readonly min: 1;
            readonly max: 100;
        };
    };
    readonly describeV4: {
        readonly maxFileBytes: number;
    };
    readonly removeBackground: {
        readonly maxFileBytes: number;
    };
    readonly removeObject: {
        readonly maxFileBytes: number;
    };
    readonly replaceBackground: {
        readonly maxFileBytes: number;
        readonly gptPromptMaxLength: 4000;
    };
    readonly reframeNanoBanana2: {
        readonly maxFileBytes: number;
        readonly maxImages: 4;
    };
    readonly upscaleModels: {
        readonly maxFileBytes: number;
        readonly nanoBananaProPromptMaxLength: 2000;
        readonly topazPromptMaxLength: 1024;
        readonly creativity: {
            readonly min: 1;
            readonly max: 9;
        };
        readonly texture: {
            readonly min: 1;
            readonly max: 5;
        };
    };
    readonly vectorize: {
        readonly maxFileBytes: number;
        readonly shapeDensity: {
            readonly min: 1;
            readonly max: 16;
        };
        readonly colorVariety: {
            readonly min: 1;
            readonly max: 8;
        };
    };
    readonly gptSvg: {
        readonly promptMaxLength: 9500;
    };
    readonly kling4: {
        readonly promptMaxLength: 11000;
        readonly maxFrames: 10;
        readonly maxReferenceImages: 10;
        readonly duration: {
            readonly min: 3;
            readonly max: 30;
        };
        readonly maxFileBytes: number;
    };
    readonly kling3: {
        readonly promptMaxLength: 2000;
        readonly duration: {
            readonly min: 3;
            readonly max: 15;
        };
        readonly maxFileBytes: number;
    };
    readonly seedance2: {
        readonly promptMaxLength: 2000;
        readonly duration: {
            readonly min: 4;
            readonly max: 15;
        };
        readonly maxFileBytes: number;
        readonly maxAudioBytes: number;
    };
    /** Area bound for a 4.5 edit / exact size: 2048x2048. */
    readonly maxEditPixels: 4194304;
    readonly minSide: 256;
    readonly maxAspect: 6;
};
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
    imageAssetIdentifiers?: Array<{
        asset_type?: string;
        asset_id?: string;
        collection_id?: string;
    }>;
    /** Video: length in seconds. */
    duration?: number;
    /** Video reference-to-video: number of reference audio files. */
    referenceAudioCount?: number;
    /** minimax-h3-reference-to-video */
    promptExpansionMode?: string;
    /** remix-*: how closely the result follows the source (1-100). */
    imageWeight?: number;
    /** remix-v45/-v46, vectorize: an asset identifier was given in place of the image. */
    imageAssetIdentifier?: {
        asset_type?: string;
        asset_id?: string;
        collection_id?: string;
    };
    /** remix-v45/-v46: reference asset identifiers. */
    referenceImageAssetIdentifiers?: Array<{
        asset_type?: string;
        asset_id?: string;
        collection_id?: string;
    }>;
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
export declare function isOneOf(list: readonly string[], value: string): boolean;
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
export declare function preciseEditBounds(model: '4.5' | '4.6', quality?: string): PixelBounds;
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
export declare function parseContextWindow(value: string, imageDims?: {
    width: number;
    height: number;
}, bounds?: PixelBounds): {
    yMin: number;
    xMin: number;
    yMax: number;
    xMax: number;
} | null;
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
export declare function assertColorPalette(palette: unknown): asserts palette is V2ColorPalette;
/** Every v2 operation key, for rejecting an unknown one by name. `V2OperationKey` is derived from it. */
export declare const V2_OPERATION_KEYS: readonly ["generate-v4", "generate-v4-transparent", "generate-v4-custom", "generate-v45", "generate-v46", "generate-auto", "precise-edit-v45", "precise-edit-v46", "upscale-auto", "generate-svg", "minimax-h3-text-to-video", "minimax-h3-image-to-video", "minimax-h3-reference-to-video", "seedance-2-5-text-to-video", "seedance-2-5-image-to-video", "seedance-2-5-reference-to-video", "inpaint-v3", "remix-v46", "remix-v45", "remix-v4", "remix-auto", "describe-v4", "remove-background", "remove-object", "replace-background-v45", "replace-background-gpt-image-2", "reframe-nano-banana-2", "upscale-nano-banana-pro", "upscale-topaz-bloom-2", "upscale-topaz-redefine", "upscale-topaz-standard-2", "upscale-topaz-text-refine", "upscale-topaz-wonder-3-5", "upscale-topaz-wonder-4", "vectorize", "generate-svg-gpt-image-2-6-flare", "generate-svg-gpt-image-2-6-sunburst", "kling-4", "kling-3-text-to-video", "kling-3-image-to-video", "seedance-2-text-to-video", "seedance-2-image-to-video", "seedance-2-reference-to-video"];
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
export declare function validateV2Params(operation: V2OperationKey, params: V2ValidationParams): void;
/** Per-operation constraints for the v1 models, read by validateOperationParams. */
export declare const OPERATION_CONSTRAINTS: OperationConstraints;
/** Default output directory (can be overridden via the IDEOGRAM_OUTPUT_DIR environment variable). */
export declare const DEFAULT_OUTPUT_DIR: string;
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
export declare function getIdeogramApiKey(cliApiKey?: string | null): string;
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
export declare function redactApiKey(apiKey: string): string;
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
export declare function validateOperationParams(operation: string, params: ValidationParams): void;
//# sourceMappingURL=config.d.ts.map