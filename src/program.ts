
/**
 * Ideogram API CLI
 *
 * Command-line tool for generating and manipulating images using Ideogram API.
 * Supports all Ideogram operations with comprehensive options.
 *
 * Usage:
 *   ideogram generate --prompt "a serene landscape"
 *   ideogram edit --prompt "change sky" --image photo.jpg --mask mask.png
 *   ideogram remix --prompt "watercolor style" --image photo.jpg
 *   ideogram reframe --image square.jpg --resolution "1536x640"
 *   ideogram replace-background --prompt "tropical beach" --image portrait.jpg
 *   ideogram upscale --image low_res.jpg --upscale-factor x4
 *   ideogram describe --image photo.jpg
 *
 * Ideogram 4.x / auto (v2 API):
 *   ideogram generate-v4 --prompt "a lighthouse at dawn"
 *   ideogram generate-transparent --prompt "a fox mascot" --output-resolution 2k
 *   ideogram generate-custom --prompt "..." --model model/my-model/version/1
 *   ideogram generate-v45 --prompt "make it night" --images street.jpg
 *   ideogram generate-v46 --prompt "a poster" --size auto_4k
 *   ideogram generate-auto --prompt "a watercolor map"
 *   ideogram precise-edit --prompt "add sunglasses" --image photo.png --mask mask.png
 *   ideogram precise-edit-v46 --prompt "add sunglasses" --image photo_4k.png
 *
 * SVG and video (v2 API, always asynchronous; --wait polls and downloads):
 *   ideogram generate-svg --prompt "a flat fox logo" --wait
 *   ideogram minimax-text-to-video --prompt "a fox in snow" --wait
 *   ideogram seedance-image-to-video --prompt "waves roll in" --image beach.png --wait
 *
 *   ideogram get-generation <generation_id> --wait
 *   (any v2 command) --dry-run   price the request without running it (the library checks that a price quote came back)
 */

import { Command } from 'commander';
import path from 'path';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import {
  IdeogramAPI,
  extractImages,
  extractDescriptions,
} from './api.js';
import type {
  GenerationResponse,
  DescribeResponse,
  ImageData,
} from './types/index.js';
import {
  getIdeogramApiKey,
  validateOperationParams,
  DEFAULT_OUTPUT_DIR,
  ASPECT_RATIOS,
  RESOLUTIONS,
  RENDERING_SPEEDS,
  STYLE_PRESETS,
  V4_RESOLUTIONS,
  V4_ASPECT_RATIOS,
  V4_RENDERING_SPEEDS,
  V4_OUTPUT_RESOLUTIONS,
  V45_QUALITIES,
  V45_BACKGROUNDS,
  V46_SIZES,
  AUTO_RESOLUTION_TIERS,
  AUTO_STYLE_TYPES,
  V2_COLOR_PALETTE_PRESETS,
  SVG_QUALITIES,
  UPSCALE_FACTORS,
  ASSET_TYPES,
  MINIMAX_H3_ASPECT_RATIOS,
  MINIMAX_H3_RESOLUTIONS,
  MINIMAX_H3_PROMPT_EXPANSION_MODES,
  SEEDANCE_25_ASPECT_RATIOS,
  SEEDANCE_25_RESOLUTIONS,
  V2_STYLE_TYPES,
  REMIX_QUALITIES,
  REMIX_V46_SIZES,
  REMIX_AUTO_RESOLUTION_TIERS,
  NANO_BANANA_PRO_RESOLUTION_TIERS,
  TOPAZ_SUBJECT_DETECTION,
  TOPAZ_WONDER_3_5_STRENGTHS,
  TOPAZ_WONDER_4_UPSCALE_FACTORS,
  VECTORIZE_MODES,
  GPT_SVG_QUALITIES,
  GPT_SVG_THINKING_LEVELS,
  NANO_BANANA_2_REFRAME_ASPECT_RATIOS,
  KLING_4_ASPECT_RATIOS,
  KLING_4_RESOLUTIONS,
  KLING_3_ASPECT_RATIOS,
  KLING_3_SHOT_TYPES,
  SEEDANCE_2_ASPECT_RATIOS,
  SEEDANCE_2_RESOLUTIONS,
} from './config.js';
import {
  saveImage,
  saveMetadata,
  generateFilename,
  ensureDirectory,
  createSpinner,
  claimPath,
  loadDotenvApiKey,
} from './cli-io.js';
import { logger, normalizeLogLevel } from './logger.js';
import { discardFile, serverText } from './http.js';
import { setLogLevel, assertSquareImage, toError } from './utils.js';
import {
  executeV2,
  executeAsyncV2,
  executeGetGeneration,
  executeDescribeV4,
  describeError,
  reportCommandError,
  fetchImage,
  parseIntOption,
} from './cli-v2.js';
import type { GlobalOptions, V2CliOptions } from './cli-v2.js';
import type { V2OperationKey as V2OperationKeyLocal } from './config.js';

// ES modules __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Read the package version. program.ts sits in dist/ or src/, one level below
 * package.json, so the first path resolves from both; the second is kept as a
 * fallback for a deeper layout.
 */
function getVersion(): string {
  const tried: string[] = [];
  for (const rel of [['..'], ['..', '..']]) {
    const file = path.join(__dirname, ...rel, 'package.json');
    try {
      const pkg: unknown = JSON.parse(readFileSync(file, 'utf8'));
      const version = (pkg as { version?: unknown } | null)?.version;
      if (typeof version === 'string') return version;
      tried.push(`${file} (no string "version" field)`);
    } catch (error) {
      tried.push(`${file} (${toError(error).message})`);
    }
  }
  // Report no version rather than a made-up one.
  logger.debug(`Could not read the package version; tried: ${tried.join('; ')}`);
  return 'unknown';
}


/**
 * Generate command options interface.
 */
interface GenerateOptions {
  prompt?: string[];
  allowSingleWordPrompts?: boolean;
  resolution?: string;
  aspectRatio?: string;
  renderingSpeed?: string;
  magicPrompt?: string;
  negativePrompt?: string;
  numImages?: string;
  seed?: string;
  colorPalette?: string;
  styleType?: string;
  stylePreset?: string;
}

/**
 * Remix command options interface.
 */
interface RemixOptions {
  prompt: string;
  image: string;
  imageWeight?: string;
  resolution?: string;
  aspectRatio?: string;
  renderingSpeed?: string;
  magicPrompt?: string;
  negativePrompt?: string;
  numImages?: string;
  seed?: string;
  styleType?: string;
  stylePreset?: string;
}

/**
 * Reframe command options interface.
 */
interface ReframeOptions {
  image: string;
  resolution: string;
  numImages?: string;
  seed?: string;
  renderingSpeed?: string;
  stylePreset?: string;
}

/**
 * Replace background command options interface.
 */
interface ReplaceBackgroundOptions {
  prompt: string;
  image: string;
  magicPrompt?: string;
  numImages?: string;
  seed?: string;
  renderingSpeed?: string;
  stylePreset?: string;
}

/**
 * Describe command options interface.
 */
interface DescribeOptions {
  image: string;
  describeModelVersion?: string;
}

/**
 * Display usage examples.
 */
function showExamples(): void {
  console.log(`
${'='.repeat(80)}
IDEOGRAM API - USAGE EXAMPLES
${'='.repeat(80)}

START HERE (current models; add --dry-run to any v2 command to price it first)
==============================================================================
   $ ideogram generate-v46 --prompt "A lighthouse at dawn" --quality low --dry-run
   $ ideogram edit --prompt "Golden-hour sky" --image ./photo.jpg --mask ./mask.png   # black = repaint
   $ ideogram remix-v46 --prompt "As a watercolor" --image ./photo.jpg --image-weight 60
   $ ideogram remove-background --image ./product.jpg
   $ ideogram upscale-topaz-wonder-4 --image ./old.jpg --upscale-factor x4
   $ ideogram vectorize --image ./logo.png --mode simple --wait
   $ ideogram kling-4 --prompt "A red fox in snow" --duration 5 --dry-run
   $ ideogram describe-v4 --image ./photo.jpg   # billed; no dry run

   Every command: ideogram <command> --help. The numbered examples below
   start with the Ideogram 3.0 commands on the v1 API.

GENERATE (Text-to-Image)
========================
1. Basic generation
   $ ideogram generate --prompt "A serene mountain landscape at sunset"

2. With aspect ratio and rendering speed
   $ ideogram generate \\
       --prompt "Futuristic cityscape" \\
       --aspect-ratio "16x9" \\
       --rendering-speed QUALITY

3. Multiple images with style
   $ ideogram generate \\
       --prompt "Character design concepts" \\
       --num-images 4 \\
       --style-preset WATERCOLOR

4. With custom resolution and color palette
   $ ideogram generate \\
       --prompt "Abstract art" \\
       --resolution "1024x1024" \\
       --color-palette "EMBER"

EDIT (Image Editing with Mask)
===============================
5. Edit with mask
   $ ideogram edit \\
       --prompt "Change the sky to golden hour" \\
       --image ./photo.jpg \\
       --mask ./mask.png

6. Edit with style
   $ ideogram edit \\
       --prompt "Make it vintage" \\
       --image ./photo.jpg \\
       --mask ./mask.png \\
       --style-preset ANALOG_NOSTALGIA

REMIX (Image-to-Image Transformation)
======================================
7. Remix with prompt
   $ ideogram remix \\
       --prompt "Transform into watercolor painting" \\
       --image ./photo.jpg

8. Remix with image weight control
   $ ideogram remix \\
       --prompt "Cyberpunk aesthetic" \\
       --image ./photo.jpg \\
       --image-weight 75

REFRAME (Square to Different Resolution)
=========================================
9. Reframe square image
   $ ideogram reframe \\
       --image ./square_photo.jpg \\
       --resolution "1536x640"

10. Reframe with style
    $ ideogram reframe \\
        --image ./square_photo.jpg \\
        --resolution "1344x768" \\
        --style-preset DRAMATIC_CINEMA

REPLACE BACKGROUND
==================
11. Replace background
    $ ideogram replace-background \\
        --prompt "A tropical beach at sunset" \\
        --image ./portrait.jpg

12. Replace background with style
    $ ideogram replace-background \\
        --prompt "Modern office interior" \\
        --image ./portrait.jpg \\
        --style-preset EDITORIAL

UPSCALE
=======
13. Basic upscale (2x)
    $ ideogram upscale --image ./low_res.jpg

14. Upscale 4x, priced first
    $ ideogram upscale --image ./low_res.jpg --upscale-factor x4 --dry-run

15. Upscale 8x asynchronously, then wait and download
    $ ideogram upscale --image ./low_res.jpg --upscale-factor x8 --async --wait

DESCRIBE
========
16. Describe image
    $ ideogram describe --image ./photo.jpg

17. Describe with specific model
    $ ideogram describe \\
        --image ./photo.jpg \\
        --describe-model-version V_3

BATCH PROCESSING
================
18. Multiple prompts (generate)
    $ ideogram generate \\
        --prompt "red apple" \\
        --prompt "green apple" \\
        --prompt "yellow apple"

ADVANCED OPTIONS
================
19. Custom output directory
    $ ideogram generate \\
        --prompt "test" \\
        --output-dir ./my-outputs

20. Debug logging
    $ ideogram generate \\
        --prompt "test" \\
        --log-level debug

IDEOGRAM 4.0 / 4.5 / AUTO (v2 API)
==================================
21. Ideogram 4.0
    $ ideogram generate-v4 --prompt "A lighthouse at dawn" --resolution 2048x2048

22. Price a request first (the request is priced instead of run; a result that is not a quote is an error)
    $ ideogram generate-v4 --prompt "A lighthouse at dawn" --dry-run

23. Transparent PNG at 4k
    $ ideogram generate-transparent --prompt "A cartoon fox mascot" --output-resolution 4k

24. Custom 4.0 model
    $ ideogram generate-custom --prompt "Product shot" --model model/my-model/version/1

25. Ideogram 4.5 text-to-image
    $ ideogram generate-v45 --prompt "A poster that says OPEN LATE" --quality high

26. Ideogram 4.5 edit (first image is edited, others are references)
    $ ideogram generate-v45 --prompt "Make it night" --images street.jpg ref.jpg

27. Automatic model selection
    $ ideogram generate-auto --prompt "A watercolor map of Lisbon" --aspect-ratio 16x9

28. Precise edit of a region of an 8K image at full resolution
    $ ideogram precise-edit --prompt "Add round black sunglasses." \\
        --image photo_8k.png --mask mask_8k.png --context-window auto

29. Async: submit, then wait and download
    $ ideogram generate-v45 --prompt "..." --async --wait
    $ ideogram get-generation <generation_id> --wait

30. Ideogram 4.6 at 4K, aspect ratio picked from the prompt
    $ ideogram generate-v46 --prompt "A poster that says OPEN LATE" --size auto_4k

31. Auto model selection with a style and a palette
    $ ideogram generate-auto --prompt "A coffee shop logo" --style-type design --color-palette ember

SVG AND VIDEO (always asynchronous: --wait polls, then downloads)
=================================================================
32. Flat-color SVG
    $ ideogram generate-svg --prompt "A fox logo" --no-gradient --wait

33. Price a video first (video is priced per second and tier)
    $ ideogram seedance-text-to-video --prompt "A red fox in snow" --resolution 1080p --duration 10 --dry-run

34. Animate a still, ending on a second frame
    $ ideogram minimax-image-to-video --prompt "The camera pans right" \\
        --image beach.png --end-image sunset.png --resolution 768P --wait

35. Reference to video with an audio track
    $ ideogram minimax-reference-to-video --prompt "Image 1 sings along to Audio 1" \\
        --reference-images singer.png --reference-audios song.mp3 --wait

AUTHENTICATION OPTIONS:
A. CLI flag (highest priority)
   $ ideogram --api-key YOUR_KEY generate --prompt "test"

B. Environment variable
   $ export IDEOGRAM_API_KEY=YOUR_KEY
   $ ideogram generate --prompt "test"

C. Local .env file
   Create .env in current directory:
   IDEOGRAM_API_KEY=YOUR_KEY

D. Global config
   Create ~/.ideogram/.env:
   IDEOGRAM_API_KEY=YOUR_KEY

Get your API key at: https://ideogram.ai/api

RENDERING SPEEDS (3.0): ${RENDERING_SPEEDS.join(', ')}
ASPECT RATIOS (3.0): ${ASPECT_RATIOS.join(', ')}
RENDERING SPEEDS (4.0): ${V4_RENDERING_SPEEDS.join(', ')}
QUALITY (4.5 / 4.6): ${V45_QUALITIES.join(', ')}
SIZES (4.6): ${V46_SIZES.join(', ')}, or WIDTHxHEIGHT
VIDEO RESOLUTIONS: MiniMax H3 ${MINIMAX_H3_RESOLUTIONS.join(', ')}; Seedance 2.5 ${SEEDANCE_25_RESOLUTIONS.join(', ')}

${'='.repeat(80)}
  `);
}

/**
 * Download image from URL with SSRF protection.
 * Validates URL before downloading to prevent security vulnerabilities.
 * Returns the path written (the requested one, or a suffixed variant if it was taken).
 */
async function downloadImage(url: string, outputPath: string): Promise<string> {
  const buffer = await fetchImage(url);
  // Never overwrite: a taken name gets a -2, -3 ... suffix; the final path is returned.
  const claimed = await claimPath(outputPath);
  try {
    await saveImage(buffer, claimed);
  } catch (error) {
    // Remove the placeholder claimPath created; ENOENT is fine, anything else is logged by discardFile.
    await discardFile(claimed, 'the unfinished output file');
    throw error;
  }
  return claimed;
}

/**
 * Execute operation configuration interface.
 */
interface ExecuteOperationConfig<R> {
  operation: string;
  spinnerMessage: string;
  successMessage: string;
  failureMessage: string;
  validateParams?: Record<string, unknown>;
  apiMethodCaller: (api: IdeogramAPI) => Promise<R>;
  resultHandler: (response: R, globalOpts: GlobalOptions) => Promise<void>;
  globalOptions: GlobalOptions;
}

/**
 * Generic function to execute an API operation with common orchestration logic.
 * Reduces code duplication across all execute functions.
 */
async function executeOperation<R extends GenerationResponse | DescribeResponse>({
  operation,
  spinnerMessage,
  successMessage,
  failureMessage,
  validateParams,
  apiMethodCaller,
  resultHandler,
  globalOptions,
}: ExecuteOperationConfig<R>): Promise<void> {
  try {
    setLogLevel(globalOptions.logLevel);
    const apiKey = getIdeogramApiKey(globalOptions.apiKey || null);
    const api = new IdeogramAPI(apiKey, undefined, globalOptions.logLevel);

    // Pre-flight validation (optional) - throws if invalid
    if (validateParams) {
      validateOperationParams(operation, validateParams);
    }

    const spinner = createSpinner(spinnerMessage);
    spinner.start();

    // After the call succeeds the work is done (and billed): a later save failure
    // is reported as such, never as a failed operation that invites a paid retry.
    let response: R;
    try {
      response = await apiMethodCaller(api);
    } catch (error) {
      spinner.stop(failureMessage);
      throw error;
    }
    spinner.stop(successMessage);
    await resultHandler(response, globalOptions);
    console.log('\n✓ Done!\n');
  } catch (error) {
    reportCommandError(toError(error));
    process.exit(1);
  }
}

/**
 * Main CLI program.
 * Builds a fresh commander program; nothing runs until it is parsed.
 */
export function createProgram(): Command {
  const version = getVersion();
  const program = new Command();

  program
    .name('ideogram')
    .description('Ideogram API - Image generation and manipulation')
    .version(version)
    .option('--api-key <key>', 'Ideogram API key')
    .option('-o, --output-dir <path>', 'Output directory', DEFAULT_OUTPUT_DIR)
    .option('--log-level <level>', 'Logging level (debug, info, warn, error; case-insensitive)', 'info')
    .option('--examples', 'Show usage examples')
    // Set on the root before any subcommand exists: commander copies it into each one at
    // creation. Left at its default, `generate-v46 -p A fox runs` sends (and bills) "A".
    .allowExcessArguments(false)
    // Before any command runs: an unknown level is a usage error, not a silent fallback.
    .hook('preAction', () => {
      try {
        normalizeLogLevel(String(program.opts().logLevel), '--log-level');
      } catch (error) {
        console.error(`Error: ${toError(error).message}`);
        process.exit(1);
      }
    });

  // GENERATE command
  program
    .command('generate')
    .description('Generate images with Ideogram 3.0')
    .option(
      '-p, --prompt <text...>',
      'Generation prompt(s) (required); quote each prompt: -p "a red fox" "a blue owl" makes two generations, -p a red fox makes three'
    )
    .option(
      '--allow-single-word-prompts',
      'Allow several prompts that are each a single word (otherwise refused as a likely unquoted prompt)'
    )
    .option('-r, --resolution <size>', 'Image resolution (e.g., 1024x1024)')
    .option('-a, --aspect-ratio <ratio>', 'Aspect ratio (e.g., 1x1, 16x9)')
    .option(
      '--rendering-speed <speed>',
      `Rendering speed (${RENDERING_SPEEDS.join(', ')})`,
      'DEFAULT'
    )
    .option('--magic-prompt <option>', 'Magic prompt (AUTO, ON, OFF)', 'AUTO')
    .option('--negative-prompt <text>', 'Negative prompt')
    .option('-n, --num-images <number>', 'Number of images (1-8)', '1')
    .option('--seed <number>', 'Random seed')
    .option('--color-palette <palette>', 'Color palette preset name')
    .option('--style-type <type>', 'Style type (AUTO, GENERAL, REALISTIC, DESIGN, FICTION)')
    .option('--style-preset <preset>', 'Style preset name')
    .action(async (options: GenerateOptions) => {
      await executeGenerate(options, program.opts() as GlobalOptions);
    });

  // REMIX command
  program
    .command('remix')
    .description('Remix image with Ideogram 3.0')
    .requiredOption('-p, --prompt <text>', 'Remix prompt (required)')
    .requiredOption('-i, --image <path>', 'Input image path (required)')
    .option('--image-weight <weight>', 'Image weight (0-100)')
    .option('-r, --resolution <size>', 'Output resolution')
    .option('-a, --aspect-ratio <ratio>', 'Output aspect ratio')
    .option('--rendering-speed <speed>', 'Rendering speed', 'DEFAULT')
    .option('--magic-prompt <option>', 'Magic prompt (AUTO, ON, OFF)', 'AUTO')
    .option('--negative-prompt <text>', 'Negative prompt')
    .option('-n, --num-images <number>', 'Number of images (1-8)', '1')
    .option('--seed <number>', 'Random seed')
    .option('--style-type <type>', 'Style type')
    .option('--style-preset <preset>', 'Style preset name')
    .action(async (options: RemixOptions) => {
      await executeRemix(options, program.opts() as GlobalOptions);
    });

  // REFRAME command
  program
    .command('reframe')
    .description('Reframe square image to different resolution')
    .requiredOption('-i, --image <path>', 'Input square image path (required)')
    .requiredOption('-r, --resolution <size>', 'Target resolution (required)')
    .option('-n, --num-images <number>', 'Number of images (1-8)', '1')
    .option('--seed <number>', 'Random seed')
    .option('--rendering-speed <speed>', 'Rendering speed', 'DEFAULT')
    .option('--style-preset <preset>', 'Style preset name')
    .action(async (options: ReframeOptions) => {
      await executeReframe(options, program.opts() as GlobalOptions);
    });

  // REPLACE-BACKGROUND command
  program
    .command('replace-background')
    .description('Replace image background')
    .requiredOption('-p, --prompt <text>', 'Background description (required)')
    .requiredOption('-i, --image <path>', 'Input image path (required)')
    .option('--magic-prompt <option>', 'Magic prompt (AUTO, ON, OFF)', 'AUTO')
    .option('-n, --num-images <number>', 'Number of images (1-8)', '1')
    .option('--seed <number>', 'Random seed')
    .option('--rendering-speed <speed>', 'Rendering speed', 'DEFAULT')
    .option('--style-preset <preset>', 'Style preset name')
    .action(async (options: ReplaceBackgroundOptions) => {
      await executeReplaceBackground(options, program.opts() as GlobalOptions);
    });

  // UPSCALE command: Ideogram's v2 upscaler since 2.0 (the v1 endpoint was retired)
  program
    .command('upscale')
    .description('Upscale an image 2x, 4x or 8x (Ideogram picks the model)')
    .requiredOption('-i, --image <path>', 'Input image path (required, max 50MB)')
    .option('--upscale-factor <factor>', `Enlargement (${UPSCALE_FACTORS.join(', ')}; default x2); output is capped at 8192px per side`)
    .option('--seed <number>', 'Random seed (0-2147483647)')
    .option('--dry-run', 'Price the request without running it (the library checks that a price quote came back)')
    .option('--async', 'Return a generation_id immediately instead of waiting')
    .option('--wait', 'With --async: poll until done, then download')
    .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '2000')
    .option('--webhook-url <url>', 'HTTPS URL Ideogram POSTs the finished result to')
    .option('--timeout <ms>', 'Request timeout (ms)')
    .action(async (options: V2CliOptions) => {
      await executeV2('upscale-auto', options, program.opts() as GlobalOptions);
    });

  // DESCRIBE command
  program
    .command('describe')
    .description('Get image description')
    .requiredOption('-i, --image <path>', 'Input image path (required)')
    .option('--describe-model-version <version>', 'Model version (V_2, V_3)')
    .action(async (options: DescribeOptions) => {
      await executeDescribe(options, program.opts() as GlobalOptions);
    });

  // ==================== v2 COMMANDS (Ideogram 4.0 / 4.5 / auto) ====================

  /**
   * Add the options every v2 generation command shares.
   */
  function addV2CommonOptions(cmd: Command, { delivery = true, magic = true, seed = true } = {}): Command {
    cmd.option('-n, --num-images <number>', 'Number of images (1-8)');
    if (seed) cmd.option('--seed <number>', 'Random seed (0-2147483647)');
    if (magic) cmd.option('--magic-prompt <mode>', 'Magic prompt (auto, on, off)');
    cmd
      .option('--dry-run', 'Price the request without running it (the library checks that a price quote came back)')
      .option('--async', 'Return a generation_id immediately instead of waiting')
      .option('--wait', 'With --async: poll until done, then download')
      .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '2000')
      .option('--timeout <ms>', 'Request timeout (ms)');
    if (delivery) {
      cmd
        .option('--webhook-url <url>', 'HTTPS URL Ideogram POSTs the finished result to')
        .option('--copyright-detection', 'Run copyright detection on generated images');
    }
    return cmd;
  }

  // GENERATE-V4 command
  addV2CommonOptions(
    program
      .command('generate-v4')
      .description('Generate images with Ideogram 4.0')
      .requiredOption('-p, --prompt <text>', 'Prompt, or a structured JSON prompt (required)')
      .option('-r, --resolution <size>', 'Resolution (see list-v4-resolutions); omit to pick from the prompt')
      .option('--rendering-speed <speed>', `Rendering speed (${V4_RENDERING_SPEEDS.join(', ')})`)
  ).action(async (options: V2CliOptions) => {
    await executeV2('generate-v4', options, program.opts() as GlobalOptions);
  });

  // GENERATE-TRANSPARENT command
  addV2CommonOptions(
    program
      .command('generate-transparent')
      .description('Generate transparent-background PNGs with Ideogram 4.0')
      .requiredOption('-p, --prompt <text>', 'Prompt (required)')
      .option('-a, --aspect-ratio <ratio>', `Aspect ratio (${V4_ASPECT_RATIOS.join(', ')})`)
      .option('--output-resolution <tier>', `Pixel budget (${V4_OUTPUT_RESOLUTIONS.join(', ')}); above 2k is upscaled`)
      .option('--rendering-speed <speed>', `Rendering speed (${V4_RENDERING_SPEEDS.join(', ')})`)
  ).action(async (options: V2CliOptions) => {
    await executeV2('generate-v4-transparent', options, program.opts() as GlobalOptions);
  });

  // GENERATE-CUSTOM command
  addV2CommonOptions(
    program
      .command('generate-custom')
      .description('Generate images with a custom Ideogram 4.0 model')
      .requiredOption('-p, --prompt <text>', 'Prompt (required)')
      .requiredOption('--model <uri>', 'Custom model URI: model/<name>/version/<version> (required)')
      .option('--transparent-background', 'Remove the background and return transparent PNGs')
      .option('-r, --resolution <size>', 'Resolution (see list-v4-resolutions)')
      .option('--rendering-speed <speed>', 'Rendering speed (the model decides which are supported)')
  ).action(async (options: V2CliOptions) => {
    await executeV2('generate-v4-custom', options, program.opts() as GlobalOptions);
  });

  // GENERATE-V45 / GENERATE-V46 commands (identical fields; 4.6 has its own limits and sizes)
  for (const [name, op, model, sizes] of [
    ['generate-v45', 'generate-v45', '4.5', 'auto, source, or WIDTHxHEIGHT'],
    ['generate-v46', 'generate-v46', '4.6', `${V46_SIZES.join(', ')}, or WIDTHxHEIGHT`],
  ] as const) {
    addV2CommonOptions(
      program
        .command(name)
        .description(`Generate with Ideogram ${model}, or edit source images with a prompt`)
        .requiredOption('-p, --prompt <text>', 'Prompt, or the edit instruction with --images (required)')
        .option('-i, --images <paths...>', 'Source images (max 5); the first is edited, others are references')
        .option('-m, --mask <path>', 'Mask for the first image (black = edit, white = keep; the API may still change pixels outside the mask)')
        .option('--size <size>', `Output size: ${sizes}`)
        .option('--background <bg>', `Background (${V45_BACKGROUNDS.join(', ')})`)
        .option('--quality <q>', `Quality (${V45_QUALITIES.join(', ')})`)
    ).action(async (options: V2CliOptions) => {
      await executeV2(op, options, program.opts() as GlobalOptions);
    });
  }

  // GENERATE-AUTO command
  addV2CommonOptions(
    program
      .command('generate-auto')
      .description('Generate with the model Ideogram picks for the request')
      .requiredOption('-p, --prompt <text>', 'Prompt, or the change to make with --images (required)')
      .option('-i, --images <paths...>', 'Source images to edit (max 10)')
      .option('--negative-prompt <text>', 'What to exclude (not with --images)')
      .option('-a, --aspect-ratio <ratio>', 'Aspect ratio (auto, or e.g. 16x9); not with --resolution')
      .option('-r, --resolution <size>', 'Resolution WIDTHxHEIGHT; not with --aspect-ratio')
      .option('--resolution-tier <tier>', `Resolution tier (${AUTO_RESOLUTION_TIERS.join(', ')})`)
      .option('--style-type <type>', `Style type (${AUTO_STYLE_TYPES.join(', ')}); not with --images`)
      .option(
        '--color-palette <palette>',
        `Preset (${V2_COLOR_PALETTE_PRESETS.join(', ')}) or JSON {"members":[{"color_hex":"#..."}]}; not with --images`
      ),
    { delivery: false }
  ).action(async (options: V2CliOptions) => {
    await executeV2('generate-auto', options, program.opts() as GlobalOptions);
  });

  // PRECISE-EDIT (4.5) / PRECISE-EDIT-V46 commands
  for (const [name, op, model, bound] of [
    ['precise-edit', 'precise-edit-v45', '4.5', '2048x2048'],
    ['precise-edit-v46', 'precise-edit-v46', '4.6', '4096x4096'],
  ] as const) {
    addV2CommonOptions(
      program
        .command(name)
        .description(`Edit an image with Ideogram ${model}, keeping its exact width and height`)
        .requiredOption('-p, --prompt <text>', 'Edit instruction (required)')
        .requiredOption('-i, --image <path>', 'Image to edit (required)')
        .option('--reference-images <paths...>', 'Guide images (max 4; max 3 with --mask)')
        .option('-m, --mask <path>', 'Mask (black = edit, white = keep; the API may still change pixels outside the mask), same size as the image')
        .option(
          '--context-window <window>',
          `Region to edit: auto (default; around the mask, else the whole image), none, or y_min,x_min,y_max,x_max. Whole-image edits are bounded by ${bound}`
        )
        .option('--quality <q>', `Quality (${V45_QUALITIES.join(', ')})`)
    ).action(async (options: V2CliOptions) => {
      await executeV2(op, options, program.opts() as GlobalOptions);
    });
  }


  // ==================== v2 COMMANDS added 2026-12-15 (3.0) ====================

  // EDIT command: Ideogram 3.0 inpaint on v2 since 3.0 (the v1 edit endpoint was deprecated 2026-04-29)
  addV2CommonOptions(
    program
      .command('edit')
      .description('Edit (inpaint) the masked region of an image with Ideogram 3.0')
      .requiredOption('-p, --prompt <text>', 'Editing prompt (required)')
      .requiredOption('-i, --image <path>', 'Input image path (required, max 25MB)')
      .requiredOption('-m, --mask <path>', 'Mask, same size as the image: black = repaint (required)')
      .option('--rendering-speed <speed>', `Rendering speed (${V4_RENDERING_SPEEDS.join(', ')}; uppercase accepted)`)
      .option('--style-type <type>', `Style type (${V2_STYLE_TYPES.join(', ')}; uppercase accepted)`)
      .option('--style-preset <preset>', 'Style preset name (see list-style-presets; either case)')
      .option('--style-codes <codes...>', '8-character hexadecimal style codes')
      .option('--style-reference-images <paths...>', 'Style reference images (max 10)')
  ).action(async (options: V2CliOptions) => {
    await executeV2('inpaint-v3', options, program.opts() as GlobalOptions);
  });

  // REMIX-V46 / REMIX-V45 commands (identical fields; 4.6 adds source_4k and free exact sizes)
  for (const [name, op, model, sizes] of [
    ['remix-v46', 'remix-v46', '4.6', `${REMIX_V46_SIZES.join(', ')}, or WIDTHxHEIGHT`],
    ['remix-v45', 'remix-v45', '4.5', 'source, or a 4.5 size (see list-v4-resolutions)'],
  ] as const) {
    addV2CommonOptions(
      program
        .command(name)
        .description(`Remix an image with Ideogram ${model}, optionally bringing in up to 4 references`)
        .requiredOption('-p, --prompt <text>', 'Remix instruction (required)')
        .option('-i, --image <path>', 'Image to transform (or --image-asset)')
        .option('--image-asset <spec>', `Existing asset as the source: TYPE:ID or TYPE:ID:COLLECTION (types: ${ASSET_TYPES.join(', ')})`)
        .option('--reference-images <paths...>', 'Reference images (max 4)')
        .option('--reference-asset <specs...>', 'Existing assets as references (max 4; not with --reference-images)')
        .option('--image-weight <1-100>', 'How closely to follow the source; not with a size of another aspect ratio')
        .option('--size <size>', `Output size: ${sizes}`)
        .option('--quality <q>', `Quality (${REMIX_QUALITIES.join(', ')})`),
      { magic: false, seed: false }
    ).action(async (options: V2CliOptions) => {
      await executeV2(op, options, program.opts() as GlobalOptions);
    });
  }

  // REMIX-V4 command
  addV2CommonOptions(
    program
      .command('remix-v4')
      .description('Remix an image with Ideogram 4.0')
      .requiredOption('-p, --prompt <text>', 'Remix instruction (required)')
      .requiredOption('-i, --image <path>', 'Image to transform (required, max 50MB)')
      .option('--image-weight <1-100>', 'How closely to follow the source')
      .option('-r, --resolution <size>', 'Resolution (see list-v4-resolutions); omit to keep the source shape')
      .option('--rendering-speed <speed>', `Rendering speed (${V4_RENDERING_SPEEDS.join(', ')})`),
    { magic: false, seed: false }
  ).action(async (options: V2CliOptions) => {
    await executeV2('remix-v4', options, program.opts() as GlobalOptions);
  });

  // REMIX-AUTO command
  addV2CommonOptions(
    program
      .command('remix-auto')
      .description('Remix an image with the model Ideogram picks')
      .requiredOption('-p, --prompt <text>', 'Remix prompt (required)')
      .requiredOption('-i, --image <path>', 'Image to remix (required, max 50MB)')
      .option('--image-weight <1-100>', 'How closely to follow the source')
      .option('--negative-prompt <text>', 'What to exclude')
      .option('-a, --aspect-ratio <ratio>', 'Aspect ratio (auto, or e.g. 16x9); not with --resolution')
      .option('-r, --resolution <size>', 'Resolution WIDTHxHEIGHT; not with --aspect-ratio')
      .option('--resolution-tier <tier>', `Resolution tier (${REMIX_AUTO_RESOLUTION_TIERS.join(', ')}); style options need 1k`)
      .option('--style-type <type>', `Style type (${AUTO_STYLE_TYPES.join(', ')})`)
      .option('--style-preset <preset>', 'Style preset name, lowercase (see list-style-presets)')
      .option('--style-codes <codes...>', '8-character hexadecimal style codes')
      .option('--color-palette <palette>', `Preset (${V2_COLOR_PALETTE_PRESETS.join(', ')}) or JSON {"members":[...]}`)
  ).action(async (options: V2CliOptions) => {
    await executeV2('remix-auto', options, program.opts() as GlobalOptions);
  });

  // DESCRIBE-V4 command
  program
    .command('describe-v4')
    .description('Describe an image as a structured Ideogram 4.0 JSON prompt (billed; no dry run)')
    .requiredOption('-i, --image <path>', 'Image to describe (required, max 10MB)')
    .option('--no-bbox', 'Leave out bounding boxes')
    .option('--style-descriptions', 'Include a free-form style description')
    .option('--tags', 'Include free-form tags')
    .option('--timeout <ms>', 'Request timeout (ms)')
    .action(async (options: V2CliOptions) => {
      await executeDescribeV4(options, program.opts() as GlobalOptions);
    });

  // REMOVE-BACKGROUND command
  program
    .command('remove-background')
    .description('Remove the background; returns a transparent PNG')
    .requiredOption('-i, --image <path>', 'Input image (required, max 25MB)')
    .option('--private', 'Keep the result out of the public gallery')
    .option('--dry-run', 'Price the request without running it')
    .option('--async', 'Return a generation_id immediately instead of waiting')
    .option('--wait', 'With --async: poll until done, then download')
    .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '2000')
    .option('--timeout <ms>', 'Request timeout (ms)')
    .action(async (options: V2CliOptions) => {
      await executeV2('remove-background', options, program.opts() as GlobalOptions);
    });

  // UPSCALE-<MODEL> commands
  const factorHelp = `Enlargement (${UPSCALE_FACTORS.join(', ')}; default x2)`;
  const faceOptions = (cmd: Command) =>
    cmd
      .option('--sharpen <0-1>', 'Edge sharpening; omit to let the model choose')
      .option('--denoise <0-1>', 'Noise reduction; omit to let the model choose')
      .option('--face-enhancement', 'Recover faces (needs --face-enhancement-strength and --face-enhancement-creativity)')
      .option('--face-enhancement-strength <0-1>', 'Face recovery strength')
      .option('--face-enhancement-creativity <0-1>', 'Face recovery creativity')
      .option('--subject-detection <where>', `Where enhancements apply (${TOPAZ_SUBJECT_DETECTION.join(', ')})`);
  const UPSCALE_COMMANDS: Array<{ name: string; op: V2OperationKeyLocal; describe: string; add: (c: Command) => Command }> = [
    {
      name: 'upscale-nano-banana-pro',
      op: 'upscale-nano-banana-pro',
      describe: 'Upscale by regenerating at a higher tier with Nano Banana Pro',
      add: (c) =>
        c
          .option('-p, --prompt <text>', 'Optional guidance (max 2,000 characters)')
          .option('--resolution-tier <tier>', `Tier (${NANO_BANANA_PRO_RESOLUTION_TIERS.join(', ')}; default 2K)`),
    },
    {
      name: 'upscale-topaz-bloom-2',
      op: 'upscale-topaz-bloom-2',
      describe: 'Creative upscale with Topaz Bloom 2',
      add: (c) =>
        c
          .option('--upscale-factor <factor>', factorHelp)
          .option('-p, --prompt <text>', 'Optional guidance (max 1,024 characters)')
          .option('--creativity <1-9>', '1 faithful to 9 creative (default 3)')
          .option('--no-color-preservation', 'Let the model adjust colors')
          .option('--seed <number>', 'Random seed (0-2147483647)'),
    },
    {
      name: 'upscale-topaz-redefine',
      op: 'upscale-topaz-redefine',
      describe: 'Creative upscale with Topaz Redefine',
      add: (c) =>
        faceOptions(
          c
            .option('--upscale-factor <factor>', factorHelp)
            .option('-p, --prompt <text>', 'Optional guidance (max 1,024 characters)')
            .option('--autoprompt', 'Let the model describe the image (ignores --prompt)')
            .option('--creativity <1-9>', '1 faithful to 9 creative (default 3)')
            .option('--texture <1-5>', 'Fine texture added (default 1)')
            .option('--detail', 'Apply a detail adjustment after rendering')
            .option('--detail-strength <0-10>', 'Detail adjustment intensity')
            .option('--seed <number>', 'Random seed (0-2147483647)')
        ),
    },
    {
      name: 'upscale-topaz-standard-2',
      op: 'upscale-topaz-standard-2',
      describe: 'Upscale with Topaz Standard V2 (no prompt)',
      add: (c) =>
        faceOptions(
          c
            .option('--upscale-factor <factor>', factorHelp)
            .option('--strength <0.01-1>', 'Overall intensity; omit to let the model choose')
            .option('--fix-compression <0-1>', 'Compression artifact removal')
        ),
    },
    {
      name: 'upscale-topaz-text-refine',
      op: 'upscale-topaz-text-refine',
      describe: 'Upscale with Topaz Text Refine (no prompt)',
      add: (c) =>
        faceOptions(
          c
            .option('--upscale-factor <factor>', factorHelp)
            .option('--strength <0.01-1>', 'Overall intensity; omit to let the model choose')
            .option('--fix-compression <0-1>', 'Compression artifact removal')
        ),
    },
    {
      name: 'upscale-topaz-wonder-3-5',
      op: 'upscale-topaz-wonder-3-5',
      describe: 'Upscale with Topaz Wonder 3.5',
      add: (c) =>
        c
          .option('--upscale-factor <factor>', factorHelp)
          .option('--enhancement-strength <s>', `Detail reconstruction (${TOPAZ_WONDER_3_5_STRENGTHS.join(', ')}; default high)`)
          .option('--seed <number>', 'Random seed (0-2147483647)'),
    },
    {
      name: 'upscale-topaz-wonder-4',
      op: 'upscale-topaz-wonder-4',
      describe: 'Restore and upscale in one pass with Topaz Wonder 4 (output <= 100 megapixels)',
      add: (c) => c.option('--upscale-factor <factor>', `Enlargement (${TOPAZ_WONDER_4_UPSCALE_FACTORS.join(', ')}; default x2)`),
    },
  ];
  for (const u of UPSCALE_COMMANDS) {
    u.add(
      program
        .command(u.name)
        .description(u.describe)
        .requiredOption('-i, --image <path>', 'Input image path (required, max 50MB)')
    )
      .option('--dry-run', 'Price the request without running it')
      .option('--async', 'Return a generation_id immediately instead of waiting')
      .option('--wait', 'With --async: poll until done, then download')
      .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '2000')
      .option('--webhook-url <url>', 'HTTPS URL Ideogram POSTs the finished result to')
      .option('--timeout <ms>', 'Request timeout (ms)')
      .action(async (options: V2CliOptions) => {
        await executeV2(u.op, options, program.opts() as GlobalOptions);
      });
  }

  // ==================== v2 ALWAYS-ASYNC COMMANDS (SVG, video) ====================

  /** Options for commands whose endpoint always answers with a generation_id. */
  function addAsyncOptions(cmd: Command): Command {
    return cmd
      .option('--webhook-url <url>', 'HTTPS URL Ideogram POSTs the finished result to')
      .option('--dry-run', 'Price the request without running it (the library checks that a price quote came back)')
      .option('--wait', 'Poll until done, then download the results')
      .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '5000')
      .option('--wait-timeout <ms>', 'Give up waiting after this many ms (the job keeps running)', '1800000')
      .option('--timeout <ms>', 'Request timeout for the upload (ms)');
  }

  // GENERATE-SVG command
  addAsyncOptions(
    program
      .command('generate-svg')
      .description('Generate SVG artwork with Ideogram Vector 1')
      .requiredOption('-p, --prompt <text>', 'Prompt (max 9,500 characters) (required)')
      .option('-i, --images <paths...>', 'Source images to transform; the first is the primary source')
      .option(
        '--asset <specs...>',
        `Existing Ideogram assets as sources, each TYPE:ID or TYPE:ID:COLLECTION (types: ${ASSET_TYPES.join(', ')}); take priority over --images`
      )
      .option('-a, --aspect-ratio <ratio>', `Aspect ratio (${V4_ASPECT_RATIOS.join(', ')})`)
      .option('--quality <q>', `Quality (${SVG_QUALITIES.join(', ')})`)
      .option('-n, --num-images <number>', 'Number of SVGs (1-8)')
      .option('--seed <number>', 'Random seed (0-2147483647)')
      .option('--no-gradient', 'Fill every shape with one flat color')
      .option('--private', 'Keep outputs private (the default for most accounts)')
      .option('--target-collection <id>', 'Writable destination collection ID')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('generate-svg', options, program.opts() as GlobalOptions);
  });

  // VIDEO commands: MiniMax H3 and Seedance 2.5, each as text / image / reference to video
  const VIDEO_COMMANDS = [
    {
      name: 'minimax-text-to-video',
      op: 'minimax-h3-text-to-video',
      describe: 'Text to video with MiniMax H3 (5-15s, up to 4K)',
      inputs: 'text',
      family: 'minimax',
    },
    {
      name: 'minimax-image-to-video',
      op: 'minimax-h3-image-to-video',
      describe: 'Image to video with MiniMax H3: animate a first frame',
      inputs: 'image',
      family: 'minimax',
    },
    {
      name: 'minimax-reference-to-video',
      op: 'minimax-h3-reference-to-video',
      describe: 'Reference to video with MiniMax H3 (address references as "Image 1", "Audio 1")',
      inputs: 'reference',
      family: 'minimax',
    },
    {
      name: 'seedance-text-to-video',
      op: 'seedance-2-5-text-to-video',
      describe: 'Text to video with Seedance 2.5 (4-30s, up to 4k)',
      inputs: 'text',
      family: 'seedance',
    },
    {
      name: 'seedance-image-to-video',
      op: 'seedance-2-5-image-to-video',
      describe: 'Image to video with Seedance 2.5: animate a first frame',
      inputs: 'image',
      family: 'seedance',
    },
    {
      name: 'seedance-reference-to-video',
      op: 'seedance-2-5-reference-to-video',
      describe: 'Reference to video with Seedance 2.5 (needs a reference image; address as "[Image1]")',
      inputs: 'reference',
      family: 'seedance',
    },
  ] as const;

  for (const v of VIDEO_COMMANDS) {
    const minimax = v.family === 'minimax';
    const cmd = program
      .command(v.name)
      .description(v.describe)
      .requiredOption(
        '-p, --prompt <text>',
        `Prompt (max ${minimax ? '2,000' : '30,000'} characters) (required)`
      )
      .option(
        '-r, --resolution <tier>',
        `Resolution (${(minimax ? MINIMAX_H3_RESOLUTIONS : SEEDANCE_25_RESOLUTIONS).join(', ')})`
      )
      .option(
        '-d, --duration <seconds>',
        minimax
          ? 'Length in seconds (5-15, default 5)'
          : v.inputs === 'text'
            ? 'Length in seconds (4-30; omit to let the model pick)'
            : 'Length in seconds (4-30). Omitted, the request is priced at the maximum length: run --dry-run to see the price'
      );
    if (v.inputs !== 'image') {
      cmd.option(
        '-a, --aspect-ratio <ratio>',
        `Aspect ratio (${(minimax ? MINIMAX_H3_ASPECT_RATIOS : SEEDANCE_25_ASPECT_RATIOS).join(', ')})`
      );
    }
    if (v.inputs === 'image') {
      cmd
        .requiredOption('-i, --image <path>', 'First frame (required)')
        .option('--end-image <path>', 'Last frame; the video transitions to it');
    }
    if (v.inputs === 'reference') {
      cmd
        .option('--reference-images <paths...>', 'Reference images, in prompt order')
        .option('--reference-audios <paths...>', 'MP3 or WAV references, in prompt order (need a reference image)');
    }
    if (minimax && v.inputs === 'reference') {
      cmd.option(
        '--prompt-expansion-mode <mode>',
        `How much the prompt may be rewritten (${MINIMAX_H3_PROMPT_EXPANSION_MODES.join(', ')})`
      );
    }
    if (!minimax) {
      cmd.option('--generate-audio', "Generate an audio track (Ideogram's docs say audio roughly doubles the cost; at 480p / 4 s it did not change the quote or the bill (2026-11-22). Run --dry-run to see the price.)");
    }
    addAsyncOptions(cmd).action(async (options: V2CliOptions) => {
      await executeAsyncV2(v.op, options, program.opts() as GlobalOptions);
    });
  }


  // ---- always-async commands added 2026-12-15 (3.0) ----
  /** Async options without --webhook-url, for endpoints that take none. */
  function addAsyncOptionsNoWebhook(cmd: Command): Command {
    return cmd
      .option('--dry-run', 'Price the request without running it (the library checks that a price quote came back)')
      .option('--wait', 'Poll until done, then download the results')
      .option('--poll-interval <ms>', 'Poll interval for --wait (ms)', '5000')
      .option('--wait-timeout <ms>', 'Give up waiting after this many ms (the job keeps running)', '1800000')
      .option('--timeout <ms>', 'Request timeout for the upload (ms)');
  }

  addAsyncOptionsNoWebhook(
    program
      .command('remove-object')
      .description('Remove a masked object from an image')
      .requiredOption('-i, --image <path>', 'Input image (required, max 50MB)')
      .requiredOption('-m, --mask <path>', 'Mask, same size: WHITE = remove (the opposite of edit) (required)')
      .option('--seed <number>', 'Random seed (0-2147483647)')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('remove-object', options, program.opts() as GlobalOptions);
  });

  addAsyncOptions(
    program
      .command('replace-background-v45')
      .description('Rebuild the background as the setting in a reference photo (Ideogram 4.5)')
      .requiredOption('-i, --image <path>', 'Source image; its people are kept (required, max 50MB)')
      .requiredOption('--background-reference <path>', 'Photo of the setting to match; its people are not copied (required)')
      .option('-n, --num-images <number>', 'Number of images (1-4)')
      .option('--no-private', 'Allow results into the public gallery (private is the default)')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('replace-background-v45', options, program.opts() as GlobalOptions);
  });

  addAsyncOptions(
    program
      .command('replace-background-gpt-image-2')
      .description('Replace the background from a prompt with GPT Image 2 (no mask)')
      .requiredOption('-p, --prompt <text>', 'The new background (max 4,000 characters) (required)')
      .requiredOption('-i, --image <path>', 'Source image (required; sides multiples of 16, 655,360-8,294,400 pixels)')
      .option('--quality <q>', `Quality (${REMIX_QUALITIES.join(', ')})`)
      .option('-n, --num-images <number>', 'Number of images (1-8)')
      .option('--private', 'Keep results private')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('replace-background-gpt-image-2', options, program.opts() as GlobalOptions);
  });

  addAsyncOptionsNoWebhook(
    program
      .command('reframe-nano-banana-2')
      .description('Expand an image to a new aspect ratio with Nano Banana 2')
      .requiredOption('-i, --image <path>', 'Image to expand (required, max 50MB)')
      .requiredOption('-a, --aspect-ratio <ratio>', `Aspect ratio, W:H (${NANO_BANANA_2_REFRAME_ASPECT_RATIOS.join(', ')}) (required)`)
      .option('-n, --num-images <number>', 'Number of images (1-4)')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('reframe-nano-banana-2', options, program.opts() as GlobalOptions);
  });

  addAsyncOptions(
    program
      .command('vectorize')
      .description('Convert an image to SVG with Ideogram Vector 1')
      .option('-i, --image <path>', 'Image to convert (max 50MB), or --image-asset')
      .option('--image-asset <spec>', `Existing asset: TYPE:ID or TYPE:ID:COLLECTION (types: ${ASSET_TYPES.join(', ')})`)
      .option('--mode <mode>', `Detail (${VECTORIZE_MODES.join(', ')}; default auto)`)
      .option('--shape-density <1-16>', 'Shape detail level, fractions allowed (default 14)')
      .option('--color-variety <1-8>', 'Color variety level, fractions allowed (default 7)')
      .option('--no-gradient', 'Fill every shape with one flat color')
      .option('--no-private', 'Allow outputs into the public gallery (private is the default)')
      .option('--target-collection <id>', 'Writable destination collection ID')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('vectorize', options, program.opts() as GlobalOptions);
  });

  for (const [name, op, model] of [
    ['generate-svg-gpt-image-2-6-flare', 'generate-svg-gpt-image-2-6-flare', 'GPT Image 2.6 Flare'],
    ['generate-svg-gpt-image-2-6-sunburst', 'generate-svg-gpt-image-2-6-sunburst', 'GPT Image 2.6 Sunburst'],
  ] as const) {
    addAsyncOptions(
      program
        .command(name)
        .description(`Generate SVG artwork from a prompt with ${model} (text only)`)
        .requiredOption('-p, --prompt <text>', 'Prompt (max 9,500 characters) (required)')
        .option('-a, --aspect-ratio <ratio>', "auto (default) or W:H such as 16:9, at most 3:1")
        .option('--quality <q>', `Rendering effort (${GPT_SVG_QUALITIES.join(', ')})`)
        .option('--thinking-level <level>', `Planning effort (${GPT_SVG_THINKING_LEVELS.join(', ')})`)
        .option('-n, --num-images <number>', 'Number of SVGs (1-8)')
        .option('--seed <number>', 'Random seed (0-2147483647)')
        .option('--no-private', 'Allow outputs into the public gallery (private is the default)')
        .option('--target-collection <id>', 'Writable destination collection ID')
    ).action(async (options: V2CliOptions) => {
      await executeAsyncV2(op, options, program.opts() as GlobalOptions);
    });
  }

  addAsyncOptions(
    program
      .command('kling-4')
      .description('Generate a video with Kling 4.0 (3-30s, up to 1080p)')
      .requiredOption('-p, --prompt <text>', 'Prompt (max 11,000 characters); refer to references as [Image1] (required)')
      .option('--frames <paths...>', 'Up to 10 images in timeline order: the first opens, the last closes')
      .option('--reference-images <paths...>', 'Up to 10 reference images, in prompt order')
      .option('-a, --aspect-ratio <ratio>', `Aspect ratio (${KLING_4_ASPECT_RATIOS.join(', ')})`)
      .option('-r, --resolution <tier>', `Resolution (${KLING_4_RESOLUTIONS.join(', ')}; default 1080p)`)
      .option('-d, --duration <seconds>', 'Length in seconds (3-30, default 10)')
  ).action(async (options: V2CliOptions) => {
    await executeAsyncV2('kling-4', options, program.opts() as GlobalOptions);
  });

  for (const [name, op, inputs] of [
    ['kling-3-text-to-video', 'kling-3-text-to-video', 'text'],
    ['kling-3-image-to-video', 'kling-3-image-to-video', 'image'],
  ] as const) {
    const cmd = program
      .command(name)
      .description(`${inputs === 'text' ? 'Text' : 'Image'} to video with Kling v3 Standard (3-15s)`)
      .requiredOption('-p, --prompt <text>', 'Prompt (max 2,000 characters) (required)')
      .option('--negative-prompt <text>', 'What to keep out of the video')
      .option('-d, --duration <seconds>', 'Length in seconds (3-15, default 5)')
      .option('--shot-type <type>', `Staging (${KLING_3_SHOT_TYPES.join(', ')})`)
      .option('--cfg-scale <0-1>', 'Prompt adherence (default 0.5)')
      .option('--generate-audio', 'Generate an audio track (documented to roughly double the cost; run --dry-run)');
    if (inputs === 'text') {
      cmd.option('-a, --aspect-ratio <ratio>', `Aspect ratio (${KLING_3_ASPECT_RATIOS.join(', ')})`);
    } else {
      cmd
        .requiredOption('-i, --image <path>', 'First frame (required)')
        .option('--end-image <path>', 'Last frame; the video transitions to it');
    }
    addAsyncOptions(cmd).action(async (options: V2CliOptions) => {
      await executeAsyncV2(op, options, program.opts() as GlobalOptions);
    });
  }

  for (const [name, op, inputs] of [
    ['seedance-2-text-to-video', 'seedance-2-text-to-video', 'text'],
    ['seedance-2-image-to-video', 'seedance-2-image-to-video', 'image'],
    ['seedance-2-reference-to-video', 'seedance-2-reference-to-video', 'reference'],
  ] as const) {
    const cmd = program
      .command(name)
      .description(
        inputs === 'reference'
          ? 'Reference to video with Seedance 2.0 (needs a reference image; address as "@Image1")'
          : `${inputs === 'text' ? 'Text' : 'Image'} to video with Seedance 2.0 (4-15s, up to 720p)`
      )
      .requiredOption('-p, --prompt <text>', 'Prompt (max 2,000 characters) (required)')
      .option('-r, --resolution <tier>', `Resolution (${SEEDANCE_2_RESOLUTIONS.join(', ')})`)
      .option('-a, --aspect-ratio <ratio>', `Aspect ratio (${SEEDANCE_2_ASPECT_RATIOS.join(', ')})`)
      .option('-d, --duration <seconds>', 'Length in seconds (4-15; omit to let the model pick)')
      .option('--generate-audio', 'Generate an audio track (documented to roughly double the cost; run --dry-run)');
    if (inputs === 'image') {
      cmd
        .requiredOption('-i, --image <path>', 'First frame (required)')
        .option('--end-image <path>', 'Last frame; the video transitions to it');
    }
    if (inputs === 'reference') {
      cmd
        .option('--reference-images <paths...>', 'Reference images, in prompt order')
        .option('--reference-audios <paths...>', 'MP3 or WAV references, in prompt order (need a reference image)');
    }
    addAsyncOptions(cmd).action(async (options: V2CliOptions) => {
      await executeAsyncV2(op, options, program.opts() as GlobalOptions);
    });
  }

  // GET-GENERATION command
  program
    .command('get-generation <generationId>')
    .description(
      "Get the status of an async v2 generation; downloads results when complete. An ID starting with '-' goes after --: get-generation --wait -- <id>"
    )
    .option('--wait', 'Poll until the generation completes or fails')
    .option('--poll-interval <ms>', 'Poll interval (ms)', '2000')
    .option('--wait-timeout <ms>', 'With --wait: give up after this many ms', '1800000')
    .action(
      async (generationId: string, options: { wait?: boolean; pollInterval?: string; waitTimeout?: string }) => {
        await executeGetGeneration(generationId, options, program.opts() as GlobalOptions);
      }
    );

  // LIST-V4-RESOLUTIONS command
  program
    .command('list-v4-resolutions')
    .description('List the Ideogram 4.0 resolutions (also the 4.5 presets)')
    .action(() => {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`IDEOGRAM 4.0 RESOLUTIONS (${V4_RESOLUTIONS.length} total)`);
      console.log(`${'='.repeat(80)}\n`);
      const columns = 6;
      for (let i = 0; i < V4_RESOLUTIONS.length; i += columns) {
        console.log('  ' + V4_RESOLUTIONS.slice(i, i + columns).map((r) => r.padEnd(12)).join(''));
      }
      console.log(`\n${'='.repeat(80)}`);
      console.log('Usage: ideogram generate-v4 --prompt "..." --resolution <WIDTHxHEIGHT>');
      console.log(`${'='.repeat(80)}\n`);
      process.exit(0);
    });

  // LIST-STYLE-PRESETS command
  program
    .command('list-style-presets')
    .description('List all available style presets')
    .action(() => {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`IDEOGRAM API - AVAILABLE STYLE PRESETS (${STYLE_PRESETS.length} total)`);
      console.log(`${'='.repeat(80)}\n`);

      // Display in 3 columns for better readability
      const columns = 3;
      for (let i = 0; i < STYLE_PRESETS.length; i += columns) {
        const row = STYLE_PRESETS.slice(i, i + columns)
          .map((preset) => preset.padEnd(25))
          .join('');
        console.log(`  ${row}`);
      }

      console.log(`\n${'='.repeat(80)}`);
      console.log('Usage: ideogram generate --prompt "..." --style-preset <PRESET_NAME>');
      console.log(`${'='.repeat(80)}\n`);
      process.exit(0);
    });

  // LIST-ASPECT-RATIOS command
  program
    .command('list-aspect-ratios')
    .description('List all available aspect ratios')
    .action(() => {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`IDEOGRAM API - AVAILABLE ASPECT RATIOS (${ASPECT_RATIOS.length} total)`);
      console.log(`${'='.repeat(80)}\n`);

      console.log('  ' + ASPECT_RATIOS.join(', '));

      console.log(`\n${'='.repeat(80)}`);
      console.log('Usage: ideogram generate --prompt "..." --aspect-ratio <RATIO>');
      console.log('Example: ideogram generate --prompt "landscape" --aspect-ratio "16x9"');
      console.log(`${'='.repeat(80)}\n`);
      process.exit(0);
    });

  // LIST-RESOLUTIONS command
  program
    .command('list-resolutions')
    .description('List all available resolutions')
    .action(() => {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`IDEOGRAM API - AVAILABLE RESOLUTIONS (${RESOLUTIONS.length} total)`);
      console.log(`${'='.repeat(80)}\n`);

      // Group by aspect ratio patterns for better organization
      console.log('  Portrait (tall):');
      const portrait = RESOLUTIONS.filter((r) => {
        const [w, h] = r.split('x').map(Number);
        return h > w;
      }).slice(0, 20);
      console.log('    ' + portrait.join(', '));
      console.log('    ... and more\n');

      console.log('  Square:');
      const square = RESOLUTIONS.filter((r) => {
        const [w, h] = r.split('x').map(Number);
        return h === w;
      });
      console.log('    ' + square.join(', ') + '\n');

      console.log('  Landscape (wide):');
      const landscape = RESOLUTIONS.filter((r) => {
        const [w, h] = r.split('x').map(Number);
        return w > h;
      }).slice(0, 20);
      console.log('    ' + landscape.join(', '));
      console.log('    ... and more\n');

      console.log(`${'='.repeat(80)}`);
      console.log('Usage: ideogram generate --prompt "..." --resolution <WIDTHxHEIGHT>');
      console.log('Example: ideogram generate --prompt "logo" --resolution "1024x1024"');
      console.log(
        '\nNote: Use --aspect-ratio for simpler size selection, or --resolution for precise control'
      );
      console.log(`${'='.repeat(80)}\n`);
      process.exit(0);
    });

  return program;
}

/**
 * Entry point for the bin: handles --examples and the no-argument help before
 * handing argv to commander.
 */
export async function main(argv: string[] = process.argv): Promise<void> {
  // The CLI (not the library) reads IDEOGRAM_API_KEY from a .env file; see loadDotenvApiKey.
  loadDotenvApiKey();

  // Handle examples flag before parsing (to avoid help display)
  if (argv.includes('--examples')) {
    showExamples();
    process.exit(0);
  }

  const program = createProgram();

  // Show help if no command
  if (!argv.slice(2).length) {
    program.help();
  }

  await program.parseAsync(argv);
}

/**
 * Execute generate command.
 */
async function executeGenerate(
  options: GenerateOptions,
  globalOptions: GlobalOptions
): Promise<void> {
  try {
    setLogLevel(globalOptions.logLevel);

    if (!options.prompt) {
      console.error('Error: --prompt is required\n');
      process.exit(1);
    }

    const apiKey = getIdeogramApiKey(globalOptions.apiKey || null);
    const api = new IdeogramAPI(apiKey, undefined, globalOptions.logLevel);

    const prompts = Array.isArray(options.prompt) ? options.prompt : [options.prompt];
    // -p is variadic: an unquoted prompt (-p a red fox) is one paid generation per word.
    if (prompts.length > 1 && !options.allowSingleWordPrompts && prompts.every((p) => !/\s/.test(p.trim()))) {
      throw new Error(
        `${prompts.length} prompts, each a single word (${prompts.map((p) => `"${p}"`).join(', ')}): ` +
          'looks like an unquoted prompt; quote it, or pass --allow-single-word-prompts'
      );
    }
    logger.info(`Processing ${prompts.length} prompt(s)`);

    // Pre-flight validation of EVERY prompt before the first request: each prompt is a billed
    // generation, so a bad later prompt must be refused before an earlier one is paid for.
    for (const prompt of prompts) {
      validateOperationParams('generate-v3', {
        prompt,
        aspectRatio: options.aspectRatio,
        resolution: options.resolution,
        renderingSpeed: options.renderingSpeed,
        magicPrompt: options.magicPrompt,
        numImages: parseIntOption('--num-images', options.numImages) ?? 1,
      });
    }

    for (let i = 0; i < prompts.length; i++) {
      const prompt = prompts[i];
      logger.info(`\nProcessing prompt ${i + 1}/${prompts.length}: "${prompt}"`);

      const spinner = createSpinner('Generating images...');
      spinner.start();

      let response: GenerationResponse;
      try {
        response = await api.generate({
          prompt,
          resolution: options.resolution,
          aspectRatio: options.aspectRatio,
          renderingSpeed: options.renderingSpeed as
            | 'FLASH'
            | 'TURBO'
            | 'DEFAULT'
            | 'QUALITY'
            | undefined,
          magicPrompt: options.magicPrompt as 'AUTO' | 'ON' | 'OFF' | undefined,
          negativePrompt: options.negativePrompt,
          numImages: parseIntOption('--num-images', options.numImages) ?? 1,
          seed: parseIntOption('--seed', options.seed),
          colorPalette: options.colorPalette,
          styleType: options.styleType as
            | 'AUTO'
            | 'GENERAL'
            | 'REALISTIC'
            | 'DESIGN'
            | 'FICTION'
            | undefined,
          stylePreset: options.stylePreset,
        });

      } catch (error) {
        spinner.stop('✗ Generation failed\n');
        throw error;
      }
      // The call succeeded (and was billed): a save failure below is not a failed generation.
      spinner.stop('✓ Generation complete\n');
      await saveResults(response, 'generate-v3', prompt, globalOptions.outputDir, {
        ...options,
        prompt: [prompt],
      });
    }

    console.log(`\n✓ All done! Processed ${prompts.length} prompt(s)\n`);
  } catch (error) {
    reportCommandError(toError(error));
    process.exit(1);
  }
}

/**
 * Execute remix command.
 */
async function executeRemix(options: RemixOptions, globalOptions: GlobalOptions): Promise<void> {
  await executeOperation({
    operation: 'remix-v3',
    spinnerMessage: 'Remixing image...',
    successMessage: '✓ Remix complete\n',
    failureMessage: '✗ Remix failed\n',
    validateParams: { prompt: options.prompt },
    apiMethodCaller: (api) =>
      api.remix({
        prompt: options.prompt,
        image: options.image,
        imageWeight: parseIntOption('--image-weight', options.imageWeight),
        resolution: options.resolution,
        aspectRatio: options.aspectRatio,
        renderingSpeed: options.renderingSpeed as
          | 'FLASH'
          | 'TURBO'
          | 'DEFAULT'
          | 'QUALITY'
          | undefined,
        magicPrompt: options.magicPrompt as 'AUTO' | 'ON' | 'OFF' | undefined,
        negativePrompt: options.negativePrompt,
        numImages: parseIntOption('--num-images', options.numImages, 1, 8) ?? 1,
        seed: parseIntOption('--seed', options.seed),
        styleType: options.styleType as
          | 'AUTO'
          | 'GENERAL'
          | 'REALISTIC'
          | 'DESIGN'
          | 'FICTION'
          | undefined,
        stylePreset: options.stylePreset,
      }),
    resultHandler: (response, globalOpts) =>
      saveResults(
        response,
        'remix-v3',
        options.prompt,
        globalOpts.outputDir,
        options
      ),
    globalOptions,
  });
}

/**
 * Execute reframe command.
 */
async function executeReframe(
  options: ReframeOptions,
  globalOptions: GlobalOptions
): Promise<void> {
  // Checked before executeOperation, whose try/catch formats errors, so it
  // needs its own: until 2026-11-22 a non-square image crashed with a stack trace.
  try {
    await assertSquareImage(options.image);
  } catch (error) {
    console.error(`\n✗ Error: ${describeError(toError(error))}\n`);
    process.exit(1);
  }

  await executeOperation({
    operation: 'reframe-v3',
    spinnerMessage: 'Reframing image...',
    successMessage: '✓ Reframe complete\n',
    failureMessage: '✗ Reframe failed\n',
    validateParams: { resolution: options.resolution },
    apiMethodCaller: (api) =>
      api.reframe({
        image: options.image,
        resolution: options.resolution,
        numImages: parseIntOption('--num-images', options.numImages, 1, 8) ?? 1,
        seed: parseIntOption('--seed', options.seed),
        renderingSpeed: options.renderingSpeed as
          | 'FLASH'
          | 'TURBO'
          | 'DEFAULT'
          | 'QUALITY'
          | undefined,
        stylePreset: options.stylePreset,
      }),
    resultHandler: (response, globalOpts) =>
      saveResults(
        response,
        'reframe-v3',
        `reframe-${options.resolution}`,
        globalOpts.outputDir,
        options
      ),
    globalOptions,
  });
}

/**
 * Execute replace-background command.
 */
async function executeReplaceBackground(
  options: ReplaceBackgroundOptions,
  globalOptions: GlobalOptions
): Promise<void> {
  await executeOperation({
    operation: 'replace-background-v3',
    spinnerMessage: 'Replacing background...',
    successMessage: '✓ Background replacement complete\n',
    failureMessage: '✗ Background replacement failed\n',
    validateParams: { prompt: options.prompt },
    apiMethodCaller: (api) =>
      api.replaceBackground({
        prompt: options.prompt,
        image: options.image,
        magicPrompt: options.magicPrompt as 'AUTO' | 'ON' | 'OFF' | undefined,
        numImages: parseIntOption('--num-images', options.numImages, 1, 8) ?? 1,
        seed: parseIntOption('--seed', options.seed),
        renderingSpeed: options.renderingSpeed as
          | 'FLASH'
          | 'TURBO'
          | 'DEFAULT'
          | 'QUALITY'
          | undefined,
        stylePreset: options.stylePreset,
      }),
    resultHandler: (response, globalOpts) =>
      saveResults(
        response,
        'replace-background-v3',
        options.prompt,
        globalOpts.outputDir,
        options
      ),
    globalOptions,
  });
}

/**
 * Execute describe command.
 */
async function executeDescribe(
  options: DescribeOptions,
  globalOptions: GlobalOptions
): Promise<void> {
  await executeOperation({
    operation: 'describe',
    spinnerMessage: 'Describing image...',
    successMessage: '✓ Description complete\n',
    failureMessage: '✗ Description failed\n',
    validateParams: {
      image: options.image,
      describeModelVersion: options.describeModelVersion,
    },
    apiMethodCaller: (api) =>
      api.describe({
        image: options.image,
        describeModelVersion: options.describeModelVersion as 'V_2' | 'V_3' | undefined,
      }),
    resultHandler: async (response, globalOpts) => {
      const descriptions = extractDescriptions(response);

      console.log('\nDescriptions:\n');
      descriptions.forEach((desc, idx) => {
        console.log(`${idx + 1}. ${serverText(desc)}\n`);
      });

      // Save metadata
      const outputDir = path.join(globalOpts.outputDir, 'describe');
      await ensureDirectory(outputDir);
      const metadataFilename = generateFilename(path.basename(options.image), 'json');
      const metadataPath = await claimPath(path.join(outputDir, metadataFilename));

      try {
        await saveMetadata(metadataPath, {
          operation: 'describe',
          timestamp: new Date().toISOString(),
          image: options.image,
          parameters: options,
          descriptions,
        });
      } catch (error) {
        // The empty placeholder claimPath made would otherwise be left behind.
        await discardFile(metadataPath, 'the unfinished metadata file');
        throw error;
      }

      console.log(`✓ Saved metadata: ${metadataPath}\n`);
    },
    globalOptions,
  });
}

/**
 * Save results (images and metadata).
 */
async function saveResults(
  response: GenerationResponse,
  operation: string,
  promptOrName: string,
  baseOutputDir: string,
  options:
    | GenerateOptions
    | RemixOptions
    | ReframeOptions
    | ReplaceBackgroundOptions
): Promise<void> {
  const images = extractImages(response);

  // The images are already billed. Before anything touches the disk, print every
  // result URL (console.log: --log-level does not silence it), so no disk
  // failure below can lose them. The v1 response carries no generation id.
  images.forEach((img: ImageData, i: number) => {
    if (img.url) console.log(`Result URL ${i + 1}/${images.length}: ${serverText(img.url)}`);
  });

  const outputDir = path.join(baseOutputDir, operation);

  // Write the metadata first, with every image's URL, so a failed download
  // cannot lose the URLs of the images not yet fetched. It is rewritten with
  // the saved paths once the downloads finish (same order as saveV2Results).
  const metadataFilename = generateFilename(promptOrName, 'json');
  const timestamp = response.created || new Date().toISOString();
  const writeMetadata = (target: string, savedPaths: Map<number, string>) =>
    saveMetadata(target, {
      operation,
      timestamp,
      parameters: options,
      response: {
        imageCount: images.length,
        // A zero-image result records what the response did carry.
        ...(images.length === 0
          ? { responseKeys: typeof response === 'object' && response !== null ? Object.keys(response) : [] }
          : {}),
        images: images.map((img: ImageData, idx: number) => ({
          index: idx + 1,
          url: img.url,
          resolution: img.resolution,
          seed: img.seed,
          isImageSafe: img.is_image_safe,
          path: savedPaths.get(idx),
        })),
      },
    });
  let claimed: string | undefined;
  try {
    await ensureDirectory(outputDir);
    claimed = await claimPath(path.join(outputDir, metadataFilename));
    await writeMetadata(claimed, new Map());
  } catch (error) {
    // The empty placeholder claimPath made would otherwise be left behind.
    if (claimed) await discardFile(claimed, 'the unfinished metadata file');
    console.error(
      `✗ The result was generated (and billed); its URLs are printed above. ` +
        `Nothing could be written under ${outputDir}: ${toError(error).message}`
    );
    throw error;
  }
  const metadataPath: string = claimed;

  if (images.length === 0) {
    console.log(`✓ Saved metadata: ${metadataPath}`);
    throw new Error(
      'The API returned no images for a request that may have been billed. ' +
        `Check your usage before retrying. Details are in ${metadataPath}`
    );
  }

  const savedPaths = new Map<number, string>();
  try {
    for (let i = 0; i < images.length; i++) {
      const image = images[i];

      if (!image.url) {
        console.log(`⚠ Image ${i + 1}/${images.length} failed safety checks; no URL returned`);
        continue;
      }

      // Truncate the prompt before the index is appended, so items stay distinct
      const filename = generateFilename(promptOrName, 'png', 50, images.length > 1 ? i + 1 : undefined);
      const imagePath = path.join(outputDir, filename);

      // Download and save image (never overwriting an existing file)
      const savedPath = await downloadImage(image.url, imagePath);
      savedPaths.set(i, savedPath);

      console.log(`✓ Saved image ${i + 1}/${images.length}: ${savedPath}`);
    }
  } catch (error) {
    console.error(
      `✗ Download failed after ${savedPaths.size}/${images.length} image(s). ` +
        'The images were generated and billed: do not run the command again.\n' +
        `  The result URLs are in ${metadataPath} and may expire; open them directly to fetch the images.`
    );
    // Make the metadata true for what is on disk: the saved images get their paths.
    try {
      await writeMetadata(metadataPath, savedPaths);
    } catch (metadataError) {
      console.error(
        `✗ Could not update ${metadataPath} with the saved files: ${toError(metadataError).message}. ` +
          'Its entries carry no paths; the files that were saved are listed above.'
      );
    }
    throw error;
  }

  try {
    await writeMetadata(metadataPath, savedPaths);
  } catch (error) {
    // Every file is on disk; only the final rewrite failed. Say so, so the caller does not pay again.
    const files = [...savedPaths.values()];
    throw new Error(
      `The result was generated and every file was saved${files.length ? ` (${files.join(', ')})` : ''}, ` +
        `but the final update of ${metadataPath} failed: ${toError(error).message}. ` +
        `${metadataPath} still holds the earlier record (result URLs, entries without paths). ` +
        'Do not retry: nothing was lost.',
      { cause: error }
    );
  }

  console.log(`✓ Saved metadata: ${metadataPath}`);
  console.log(`✓ Generated ${images.length} image(s) successfully`);
}

