# Changelog

All notable changes to this project are documented in this file. From 2.0.0 it is written by hand.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Brings the library up to Ideogram's v2 API as published on 2026-12-15: 27 more endpoints, and `edit()` off the deprecated v1 edit endpoint. The `edit()` move breaks 2.x callers in the ways listed under **Changed**, so this is a major release (3.0.0); the README's "Migrating from 2.x" section has the before-and-after code. Fields were checked against Ideogram's OpenAPI document of 2026-12-15, and every new endpoint was dry-run live that day (free, unbilled) except `describe/ideogram-4`, which ignores `dry_run` (see below). A paid battery then ran each of the 27 new CLI commands once for real (sync image, `--wait` for SVG and video): all 27 exited 0 and saved their output, and Ideogram's usage log billed $3.10 over 27 line items, matching the dry-run quotes call for call.

### Added

- **Remix on v2:** `remixV46`, `remixV45`, `remixV4` and `remixAuto` (CLI `remix-v46`, `remix-v45`, `remix-v4`, `remix-auto`), one shared helper. 4.5 / 4.6 take an uploaded source or an `imageAssetIdentifier` (4.0 and auto throw on one), up to 4 reference images or reference asset identifiers, `imageWeight`, `size` (`source`, 4.6 `source_4k`, or `WxH`) and `quality`; 4.0 takes `resolution` and `renderingSpeed`; auto takes the style, palette, aspect-ratio, resolution and `seed` fields. The 4.6 / 4.5 / 4.0 remixes take no `seed`: the endpoints have none and ignore one (a negative seed priced, 2026-12-15), so the types omit it and `validateV2Params` refuses it.
- **Describe 4.0:** `describeV4` (CLI `describe-v4`) returns a structured `json_prompt`, with `includeBbox`, `includeStyleDescriptions`, `includeTags`. It has no dry run: the endpoint ignored `?dry_run=true` on 2026-12-15, described the image and billed $0.01, so the method and command refuse `dryRun`.
- **Background and object tools:** `removeBackground` (sync or async), `removeObject`, `replaceBackgroundV45` (from a reference photo) and `replaceBackgroundGptImage2` (from a prompt); CLI `remove-background`, `remove-object`, `replace-background-v45`, `replace-background-gpt-image-2`.
- **Reframe with Nano Banana 2:** `reframeNanoBanana2` (CLI `reframe-nano-banana-2`). Its aspect ratios are written `W:H` (`16:9`); `16x9` is a 400.
- **Upscale model choice:** `upscaleNanoBananaPro`, `upscaleTopazBloom2`, `upscaleTopazRedefine`, `upscaleTopazStandard2`, `upscaleTopazTextRefine`, `upscaleTopazWonder35`, `upscaleTopazWonder4` (CLI `upscale-<model>`), each with its own fields. `upscale()` still calls the automatic upscaler.
- **Vectors:** `vectorize` (CLI `vectorize`: `mode` simple / detailed / auto, `shapeDensity`, `colorVariety`, from an upload or an asset identifier), and `generateSvgGptImage26Flare` / `generateSvgGptImage26Sunburst` (CLI `generate-svg-gpt-image-2-6-flare`, `generate-svg-gpt-image-2-6-sunburst`; JSON, `W:H` aspect ratios up to 3:1, `quality`, `thinkingLevel`).
- **Video:** `kling4` (frames and reference images up to 10 each, 3-30 s, 720p / 1080p), `kling3TextToVideo` and `kling3ImageToVideo` (`negativePrompt`, `shotType`, `cfgScale`, `generateAudio`), and `seedance2TextToVideo`, `seedance2ImageToVideo`, `seedance2ReferenceToVideo`; CLI `kling-4`, `kling-3-text-to-video`, `kling-3-image-to-video`, `seedance-2-*-to-video`. Every command added in 3.0 names its model version, so a later model adds a command instead of renaming one.
- **Validation for all of the above** in `validateV2Params` (27 new operation keys; `V2_OPERATION_KEYS` has 43), with the rules the 2026-12-15 dry runs showed beyond the schema: Topaz Wonder 4 has no `x8`, Seedance 2.0 has no `1080p`, Kling v3 `cfgScale` must be a number. New option lists in `ideogram-api/config` (`UPSCALE_MODELS`, `VECTORIZE_MODES`, `KLING_4_RESOLUTIONS`, `SEEDANCE_2_RESOLUTIONS`, `NANO_BANANA_2_REFRAME_ASPECT_RATIOS`, `V2_STYLE_PRESETS` and others) and `ENDPOINTS` entries.

### Changed

- **`edit()` posts to `/v2/image/inpaint/ideogram-3` (BREAKING).** Ideogram deprecated `/v1/ideogram-v3/edit` on 2026-04-29. `edit()` now returns an `EditResponse` (`generation_id`, `seed`, `width`, `height`, optional `data` whose items have `url: string | null`; no `created`) or a `PriceQuote`, and accepts `dryRun`, `async`, `webhookUrl`, `enableCopyrightDetection` and `styleReferenceImages`. The 2.x uppercase values are sent lowercase (v2 answers 400 to `AUTO`). `colorPalette` and `renderingSpeed: 'FLASH'` throw before any request: v2 inpaint has no palette (a nonsense palette prices the same as none) and no FLASH speed. `edit()` no longer sends `magic_prompt`, `num_images` or `rendering_speed` defaults of its own. `ENDPOINTS.EDIT_V3` is kept but unused; `ENDPOINTS.INPAINT_V3` is the new path. `EditParams` no longer extends `BaseGenerationParams`.
- **`OPERATION_CONSTRAINTS['edit-v3']` removed (BREAKING).** It described the deprecated v1 endpoint (allowed `FLASH`, uppercase only). `validateOperationParams('edit-v3', …)` now throws and names `validateV2Params('inpaint-v3', …)`, which takes either case; `OperationKey` lost `'edit-v3'`.
- **Failures reported as HTTP 200.** A synchronous request that fails after Ideogram began streaming comes back as 200 `{ error, status_code }`; `edit()`, the remix methods, the model upscalers and `removeBackground` throw `IdeogramAPIError` for it (`code: 'ESTREAMFAILED'`, `possiblyBilled: true`, `status` 200). `describeV4` does the same for a body without `json_prompt`.
- **CLI `edit` runs the v2 path (BREAKING for scripts):** output goes to `inpaint-v3/` (was `edit-v3/`) with the v2 metadata shape, `--dry-run`, `--async`, `--wait`, `--webhook-url`, `--copyright-detection`, `--style-codes` and `--style-reference-images` are added, and `--magic-prompt` / `--rendering-speed` lost their `AUTO` / `DEFAULT` defaults.
- **`validateV2Params` prompt rule:** the operations that take no prompt (remove background, remove object, vectorize, the prompt-less upscalers and others) no longer require one; the three upscalers with optional guidance accept none.

### Fixed

- **Seedance 2.5 accepts `4k`.** Ideogram added the tier after 2026-11-22; `SEEDANCE_25_RESOLUTIONS` and the `Seedance25Resolution` type lacked it, so the CLI refused a valid request.

## [2.0.0] - 2026-11-22

Brings the library up to Ideogram's current API (the v2 endpoints: Ideogram 4.x, auto, SVG, video and the v2 upscaler), replaces axios with Node's built-in `fetch`, and makes the paths where money may already have moved say so. 2.0 breaks 1.x callers in the ways listed under **Changed** and **Removed**; the README's "Migrating from 1.x" section has the before-and-after code.

Every endpoint except `generate-custom` (it needs a custom model this account does not have) was exercised live on 2026-11-22: dry runs priced on the v2 commands, and a full paid battery whose bill matched the calls it made.

### Added

- **Ideogram 4.x and auto image models:** `generateV4`, `generateV4Transparent`, `generateV4Custom`, `generateV45`, `generateV46` and `generateAuto` (CLI `generate-v4`, `generate-transparent`, `generate-custom`, `generate-v45`, `generate-v46`, `generate-auto`), with masks, source and reference images where the model takes them.
- **Precise edit:** `preciseEditV45` and `preciseEditV46` (CLI `precise-edit`, `precise-edit-v46`), including reference images and the 4.6 context window.
- **SVG:** `generateSvg` (CLI `generate-svg`).
- **Video:** MiniMax Hailuo 3 and Seedance 2.5, text-, image- and reference-to-video (`minimaxH3TextToVideo`, `minimaxH3ImageToVideo`, `minimaxH3ReferenceToVideo`, `seedance25TextToVideo`, `seedance25ImageToVideo`, `seedance25ReferenceToVideo`, and the matching CLI commands).
- **Asynchronous generations:** `getGeneration` and `waitForGeneration` (with an `onPoll` callback; resumable poll failures such as timeouts, 5xx, 408 and 425 are retried with backoff until the deadline), CLI `get-generation <id> [--wait]` and `--async` / `--wait`. `get-generation` also fetches a finished synchronous v2 result again, with freshly signed URLs.
- **Dry runs:** `dryRun: true` / `--dry-run` prices a v2 request instead of running it and returns a quote (`isPriceQuote`). If Ideogram returns a real result instead, the library throws `EDRYRUNIGNORED` with the result attached and the CLI saves it.
- **Billing-aware errors:** `IdeogramAPIError` carries `status`, `code`, `possiblyBilled`, `resumable`, `generationId`, `generationStatus`, `rejectReason`, `failureReason`, `body` and `result`. `classifyPollFailure` is the rule behind `resumable`; `BILLING_NOTE` is the closing sentence of every possibly-billed message.
- **Helpers:** `extractImageUrls`, `extractVideoUrls`, `extractSvgUrls`; `validateV2Params` and `V2_OPERATION_KEYS` in `ideogram-api/config`; CLI `list-v4-resolutions`.
- **CLI result handling:** the generation id and result URLs are printed before anything is written; the metadata file is written atomically before downloading; output files never overwrite each other. A failed download says whether the generation was billed, not to re-run it, and how to fetch the result again.

### Changed

- **Node.js 22 or later is required.** HTTP uses the built-in `fetch`; `buildFormData` returns a native `FormData` and names and types each file part from its bytes (1.x sent every file as `image.jpg`).
- **A request that gets no HTTP response throws `IdeogramAPIError` with `code`** (e.g. `ECONNRESET`), not an axios error.
- **`upscale()` uses `/v2/image/upscale/auto`,** because Ideogram retired the v1 endpoint (every request answered 400). It takes `upscaleFactor` (`x2` / `x4` / `x8`) and `seed`, returns `UpscaleResponse`, and throws on the v1 fields `prompt`, `resemblance`, `detail`, `magicPromptOption` and `numImages`. The CLI `upscale` command lost those flags and writes to `upscale-auto/` (was `upscale/`), with `items` / `itemCount` in its metadata (was `images` / `imageCount`).
- **Importing the library no longer loads `.env` files.** Only the CLI reads them, and only `IDEOGRAM_API_KEY`.
- **Logging:** the library logs at `warn` by default (was `info`), every level on stderr. The CLI's log lines also go to stderr, so stdout carries only results, prices, ids and paths. `setLogLevel` and the constructor's `logLevel` are case-insensitive and throw on anything but `error`, `warn`, `info` or `debug` (1.x accepted any string).
- **Option-list constants** in `ideogram-api/config` are readonly literal tuples (`as const`) rather than `string[]`.
- **v1 `numImages` outside 1..8 throws before any request,** in the library and on the v1 CLI commands (1.x sent an explicit 0 as one billed image). The strings `"1"`..`"8"` still work.
- **Timeouts and poll intervals** must be whole milliseconds from 1 to 2147483647; other values are rejected before anything is sent.
- **CLI exit codes and arguments:** a request that returns zero results exits 1 (was 0); `get-generation` exits 1 for a failed generation; excess arguments are rejected, so multi-word prompts must be quoted, and v1 `generate` refuses a list of single-word prompts unless `--allow-single-word-prompts` is passed. A multi-prompt `generate` validates every prompt before the first request.

### Removed

- The `axios` and `form-data` dependencies.
- The exported type `IdeogramApiOptions` (nothing accepted it); the constructor is `new IdeogramAPI(apiKey, baseUrl?, logLevel?)`.
- The CLI helpers `saveImage`, `generateFilename`, `ensureDirectory`, `saveMetadata`, `pause`, `createSpinner` and the `logger` re-export from `ideogram-api/utils` (`setLogLevel` remains).
- `ENDPOINTS.UPSCALE` (now `ENDPOINTS.UPSCALE_AUTO`) and the `'upscale'` entry in `OPERATION_CONSTRAINTS`.

### Fixed

- No POST is ever retried, and a failure after a request was sent is reported as possibly billed (`possiblyBilled`) instead of inviting a retry. Polling failures say whether polling again can work, and the CLI prints the matching resume command.
- Validation that costs nothing runs before anything billable is sent, including every prompt of a multi-prompt `generate` and non-image input files.

### Security

- API calls refuse redirects, so the `Api-Key` header never reaches another host. Downloads follow at most 5 redirects and re-run the SSRF check on every hop.
- The SSRF guard checks every address a hostname resolves to and blocks more ranges (IPv4-mapped, NAT64 and 6to4 addresses are checked by their embedded IPv4). DNS rebinding between the check and the connection is not prevented; the README says so.
- Server-supplied text is stripped of escape sequences, control characters and invisible formatting characters before it reaches messages, logs or the terminal; raw values stay on the error object. A printed `get-generation` command only includes ids of URL-safe characters.

# [1.1.0](https://github.com/aself101/ideogram-api/compare/v1.0.3...v1.1.0) (2025-12-03)


### Features

* **typescript:** migrate codebase to TypeScript with full type definitions ([cceb808](https://github.com/aself101/ideogram-api/commit/cceb80821189c4edad07e46285209cc22faa81e9))

## [1.0.3](https://github.com/aself101/ideogram-api/compare/v1.0.2...v1.0.3) (2025-11-23)


### Bug Fixes

* **api:** use 'image_file' for upscale and describe endpoints ([0ea4646](https://github.com/aself101/ideogram-api/commit/0ea4646f151595446af586dde77a432572d84541))

## [1.0.2](https://github.com/aself101/ideogram-api/compare/v1.0.1...v1.0.2) (2025-11-23)


### Bug Fixes

* **api:** use correct 'image' field name for multipart form data ([1897b42](https://github.com/aself101/ideogram-api/commit/1897b4269e808e6e8385da5b385a355bb0ef17e5))

## [1.0.1](https://github.com/aself101/ideogram-api/compare/v1.0.0...v1.0.1) (2025-11-21)


### Bug Fixes

* **cli:** use dynamic version from package.json to prevent drift ([129272c](https://github.com/aself101/ideogram-api/commit/129272c62c067bbc051135efdb392e261d9458e4))

# 1.0.0 (2025-11-20)


### Bug Fixes

* **security:** initial release with DNS rebinding prevention ([853611a](https://github.com/aself101/ideogram-api/commit/853611afaf7c45615ac569c94531a45f5bdcfbbd))

## [1.0.0] - 2025-11-19

### Added

#### Core API Features
- **IdeogramAPI wrapper class** with support for all 7 Ideogram operations:
  - `generate()` - Ideogram 3.0 text-to-image generation
  - `edit()` - Image editing with masks
  - `remix()` - Image remixing with prompts
  - `reframe()` - Reframe square images to different resolutions
  - `replaceBackground()` - Replace image backgrounds
  - `upscale()` - Image upscaling with optional prompts
  - `describe()` - Get AI-generated descriptions of images
- **Helper functions**: `extractImages()`, `extractDescriptions()`
- **Configuration management** with multi-source API key priority:
  - CLI flag (highest priority)
  - `IDEOGRAM_API_KEY` environment variable
  - Local `.env` file
  - Global `~/.ideogram/.env` file (lowest priority)

#### CLI Features
- **Comprehensive CLI** built with Commander.js supporting all 7 operations
- **Batch processing** support for generate command (multiple prompts)
- **Progress indicators** with spinners for all operations
- **Detailed examples** via `--examples` flag
- **Flexible output** with `--output-dir` option
- **Debug logging** with `--log-level` option (debug, info, warn, error)

#### Security Features
- **HTTPS enforcement**: All API base URLs must use HTTPS protocol
- **SSRF protection** with comprehensive URL validation:
  - Blocks localhost (`127.0.0.1`, `::1`, `localhost`)
  - Blocks private IP ranges (10.x.x.x, 192.168.x.x, 172.16-31.x.x, 169.254.x.x)
  - Blocks cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`)
  - **IPv4-mapped IPv6 bypass prevention**: Detects and blocks `[::ffff:127.0.0.1]`, `[::ffff:10.0.0.1]`, etc.
  - IPv6 loopback, link-local, and unique local address blocking
- **API key redaction**: API keys shown only as `xxx...last4` in all logs
- **Error sanitization**: Generic error messages in production mode (`NODE_ENV=production`)
- **DoS prevention**:
  - Request timeout: 30 seconds for API calls
  - Download timeout: 60 seconds for image downloads
  - File size limit: 50MB maximum
  - Redirect limit: Maximum 5 redirects
- **FormData size validation**: Pre-flight validation with 50MB limit
- **Content-Type validation**: Validates API responses are JSON
- **Image file validation**: Magic byte checking for PNG, JPEG, WebP, GIF
- **File extension sanitization**: Prevents path traversal via file extensions

#### Data Management
- **Automatic file organization**: Images saved to `datasets/{operation}/`
- **Timestamped filenames**: Format `YYYYMMDD_HHMMSS_sanitized-prompt.png`
- **Metadata preservation**: JSON files with complete request/response details
- **Directory auto-creation**: Ensures output directories exist

#### Testing & Quality
- **Comprehensive test suite**: 193 tests across 3 test files
  - 76 configuration tests
  - 69 API class tests
  - 48 utility function tests
- **Security testing**: Extensive SSRF and validation tests
- **100% core functionality coverage**: All API methods and utilities tested
- **Vitest framework**: Fast, modern testing with watch mode and UI

#### Documentation
- **README.md**: Comprehensive project documentation
- **LICENSE**: MIT License
- **CLAUDE.md**: AI agent guidance and architecture documentation
- **JSDoc comments**: Inline documentation for all functions
- **Usage examples**: 20+ CLI examples in `--examples` output

### Changed

#### Code Quality Improvements
- **Refactored CLI execute functions**: Extracted common orchestration logic into `executeOperation()` generic function
  - Reduced code duplication by ~120 lines
  - Unified error handling, validation, and spinner management
  - Improved maintainability across 6 execute functions
- **Removed unused imports**:
  - `utils.js`: Removed `createReadStream`, `statSync`, `existsSync`
  - `api.js`: Removed `downloadImageAsBuffer`

### Security

#### Critical Security Fixes (Priority 1)
- **Fixed SSRF vulnerability** in CLI `downloadImage()` function (cli.js:200-216)
  - Added `validateImageUrl()` call before downloading images
  - Added `maxRedirects: 5` to prevent redirect loops
- **Added FormData size validation** in `api.js` `_makeRequest()` (lines 101-108)
  - Pre-flight validation using `formData.getLengthSync()`
  - 50MB limit to prevent DoS attacks
- **Added Content-Type validation** in `api.js` `_makeRequest()` (lines 121-126)
  - Validates API responses contain `application/json`
  - Prevents processing of malicious non-JSON responses
- **Enhanced file extension sanitization** in `generateFilename()` (utils.js:337-343)
  - Removes leading dots and path separators
  - Limits extension length to 10 characters
  - Falls back to 'png' for invalid extensions
  - Prevents path traversal attacks

### Fixed
- **Parameter validation**: All operations validate parameters before API calls to save credits
- **Error messages**: Consistent error messages across all validation functions
- **Edge cases**: Proper handling of null/undefined values in validation functions

---

## Version History

- **[1.0.0]** - 2025-01-19: Initial release with full Ideogram API support

---

## Upgrade Notes

### Security Considerations
When upgrading to 1.0.0, note the following security enhancements:

1. **HTTPS Only**: API base URLs must use HTTPS. HTTP URLs will throw an error.
2. **SSRF Protection**: Image URLs are validated. Private IPs and localhost are blocked.
3. **Production Mode**: Set `NODE_ENV=production` to enable error sanitization.

### Breaking Changes
None - this is the initial release.

---

## Contributing

When contributing to this project:
1. Add security features proactively
2. Write tests for all new features
3. Update this CHANGELOG with your changes
4. Follow the existing code patterns and documentation style

---

## References

- [Ideogram API Documentation](https://ideogram.ai/api)
- [Keep a Changelog](https://keepachangelog.com/)
- [Semantic Versioning](https://semver.org/)
