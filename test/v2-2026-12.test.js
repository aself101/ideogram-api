/**
 * Endpoints added in 3.0 (2026-12-15), from the v2 OpenAPI document of that
 * day. Where a rule is not in the schema it was observed by a live dry run on
 * 2026-12-15 (free: nothing generated or billed); the comment says which.
 * describe-v4 is the exception: it ignores dry_run and bills.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { fetchMock, ok, resetHttp, sentConfig, formFields, fileParts, formNames, spyRequests } from './helpers/http.js';

import { IdeogramAPI, IdeogramAPIError, BILLING_NOTE } from '../src/api.js';
import {
  validateV2Params,
  V2_OPERATION_KEYS,
  ENDPOINTS,
  SEEDANCE_25_RESOLUTIONS,
  V2_STYLE_PRESETS,
  STYLE_PRESETS,
} from '../src/config.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const BASE = 'https://api.ideogram.ai';
const SYNC = { generation_id: 'g', seed: 1, data: [] };
const ACK = { generation_id: 'gen_ack' };
const QUOTE = { object: 'price_quote', billing_identifier: 'x', quantity: 1, usd_micros: 1, credit_millis: 1, qualifier: 'exact' };
const WAV = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'binary');
const ASSET = { asset_type: 'RESPONSE', asset_id: 'abc' };

let api;
beforeEach(() => {
  resetHttp();
  api = new IdeogramAPI('test-key-1234567890', undefined, 'error');
});

describe('remix: one shared helper, four endpoints', () => {
  it.each([
    ['remixV46', '/v2/image/remix/ideogram-4-6'],
    ['remixV45', '/v2/image/remix/ideogram-4-5'],
    ['remixV4', '/v2/image/remix/ideogram-4'],
    ['remixAuto', '/v2/image/remix/auto'],
  ])('%s posts prompt + image to %s', async (method, path) => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api[method]({ prompt: 'as a watercolor', image: PNG, imageWeight: 60 });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}${path}`);
    expect(formFields(cfg, 'prompt')).toEqual(['as a watercolor']);
    expect(fileParts(cfg, 'image')).toHaveLength(1);
    expect(formFields(cfg, 'image_weight')).toEqual(['60']);
  });

  it('4.6 sends references, size, quality and delivery fields', async () => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixV46({
      prompt: 'p',
      image: PNG,
      referenceImages: [PNG, PNG],
      size: 'source_4k',
      quality: 'low',
      numImages: 2,
      seed: 4, // not in RemixV46Params; a JS caller's seed must not be sent
      async: true,
      webhookUrl: 'https://example.com/h',
      enableCopyrightDetection: true,
    });
    const cfg = sentConfig();
    expect(fileParts(cfg, 'reference_images')).toHaveLength(2);
    expect(formFields(cfg, 'size')).toEqual(['source_4k']);
    expect(formFields(cfg, 'quality')).toEqual(['low']);
    expect(formFields(cfg, 'num_images')).toEqual(['2']);
    expect(formFields(cfg, 'async')).toEqual(['true']);
    expect(formFields(cfg, 'webhook_url')).toEqual(['https://example.com/h']);
    expect(formNames(cfg)).not.toContain('magic_prompt');
    expect(formNames(cfg)).not.toContain('seed');
  });

  it('remixV4 and remixAuto refuse an asset identifier instead of dropping it; a null one is absent', async () => {
    await expect(api.remixV4({ prompt: 'p', imageAssetIdentifier: ASSET })).rejects.toThrow(/uploaded `image` only/);
    await expect(api.remixAuto({ prompt: 'p', image: PNG, imageAssetIdentifier: ASSET })).rejects.toThrow(/uploaded `image` only/);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixV46({ prompt: 'p', image: PNG, imageAssetIdentifier: null });
    expect(formNames(sentConfig())).not.toContain('image_asset_identifier');
  });

  it('remixAuto sends seed (its endpoint has one)', async () => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixAuto({ prompt: 'p', image: PNG, seed: 9 });
    expect(formFields(sentConfig(), 'seed')).toEqual(['9']);
  });

  it('4.5 takes an asset identifier as the source (one JSON part) and reference ids as one JSON array part', async () => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixV45({ prompt: 'p', imageAssetIdentifier: ASSET, referenceImageAssetIdentifiers: [ASSET, ASSET] });
    const cfg = sentConfig();
    expect(fileParts(cfg, 'image')).toHaveLength(0);
    expect(formFields(cfg, 'image_asset_identifier')).toEqual([JSON.stringify(ASSET)]);
    expect(formFields(cfg, 'reference_image_asset_identifiers')).toEqual([JSON.stringify([ASSET, ASSET])]);
  });

  it('refuses no source, both sources, and both kinds of reference before any request', async () => {
    await expect(api.remixV46({ prompt: 'p' })).rejects.toThrow(/^image is required/);
    await expect(api.remixV46({ prompt: 'p', image: PNG, imageAssetIdentifier: ASSET })).rejects.toThrow(/not both/);
    await expect(
      api.remixV46({ prompt: 'p', image: PNG, referenceImages: [PNG], referenceImageAssetIdentifiers: [ASSET] })
    ).rejects.toThrow(/not both/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('4.0 sends resolution and rendering speed; auto sends its style fields with the palette as a JSON part', async () => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixV4({ prompt: 'p', image: PNG, resolution: '1024x1024', renderingSpeed: 'turbo' });
    let cfg = sentConfig();
    expect(formFields(cfg, 'resolution')).toEqual(['1024x1024']);
    expect(formFields(cfg, 'rendering_speed')).toEqual(['turbo']);
    resetHttp();
    fetchMock.mockReturnValue(ok(SYNC));
    await api.remixAuto({ prompt: 'p', image: PNG, aspectRatio: '16x9', stylePreset: 'bauhaus', colorPalette: 'ember', styleType: 'design' });
    cfg = sentConfig();
    expect(formFields(cfg, 'aspect_ratio')).toEqual(['16x9']);
    expect(formFields(cfg, 'style_preset')).toEqual(['bauhaus']);
    expect(formFields(cfg, 'color_palette')).toEqual(['{"name":"ember"}']);
    expect(formFields(cfg, 'style_type')).toEqual(['design']);
  });
});

describe('describeV4', () => {
  it('posts the image and the include flags, and returns the json_prompt response', async () => {
    const body = { description_id: 'd', created: 't', json_prompt: { high_level_description: 'h', compositional_deconstruction: {} } };
    fetchMock.mockReturnValue(ok(body));
    await expect(api.describeV4({ image: PNG, includeBbox: false, includeTags: true })).resolves.toEqual(body);
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/describe/ideogram-4`);
    expect(formFields(cfg, 'include_bbox')).toEqual(['false']);
    expect(formFields(cfg, 'include_tags')).toEqual(['true']);
  });

  it('refuses dryRun: the endpoint ignores dry_run and bills (live, 2026-12-15: $0.01)', async () => {
    await expect(api.describeV4({ image: PNG, dryRun: true })).rejects.toThrow(/no dry run/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('background and object tools', () => {
  it('removeBackground posts image, private and async', async () => {
    fetchMock.mockReturnValue(ok(SYNC));
    await api.removeBackground({ image: PNG, private: true, async: true });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/remove-background/ideogram-1`);
    expect(formFields(cfg, 'private')).toEqual(['true']);
    expect(formFields(cfg, 'async')).toEqual(['true']);
  });

  it.each([
    ['removeBackground', () => api.removeBackground({ image: PNG })],
    ['edit', () => api.edit({ prompt: 'p', image: PNG, mask: PNG })],
    ['remixV46', () => api.remixV46({ prompt: 'p', image: PNG })],
    ['upscaleTopazWonder4', () => api.upscaleTopazWonder4({ image: PNG })],
  ])('%s turns a 200 { error, status_code } (failure after streaming began) into a possibly-billed error', async (_n, call) => {
    fetchMock.mockReturnValue(ok({ error: 'model crashed', status_code: 500 }));
    const e = await call().catch((x) => x);
    expect(e).toBeInstanceOf(IdeogramAPIError);
    expect(e.status).toBe(200); // the HTTP status; the body's 500 is in the message and on e.body
    expect(e.code).toBe('ESTREAMFAILED');
    expect(e.body).toEqual({ error: 'model crashed', status_code: 500 });
    expect(e.possiblyBilled).toBe(true);
    expect(e.message).toContain('model crashed');
    expect(e.message).toContain('status_code 500');
    expect(e.message.endsWith(BILLING_NOTE)).toBe(true);
  });

  it('a real sync success passes the stream-failure check (shape seen live: generation_id + data)', async () => {
    const body = { generation_id: 'N_Po', data: [{ url: 'https://x/a.png', is_image_safe: true }] };
    fetchMock.mockReturnValue(ok(body));
    await expect(api.removeBackground({ image: PNG })).resolves.toEqual(body);
  });

  it('describeV4 throws a possibly-billed error for a body without json_prompt', async () => {
    fetchMock.mockReturnValue(ok({ error: 'model crashed', status_code: 500 }));
    const e = await api.describeV4({ image: PNG }).catch((x) => x);
    expect(e.code).toBe('ESTREAMFAILED');
    expect(e.possiblyBilled).toBe(true);
  });

  it('describeV4 accepts dryRun: false (only true is refused)', async () => {
    fetchMock.mockReturnValue(ok({ description_id: 'd', created: 't', json_prompt: { high_level_description: 'h', compositional_deconstruction: {} } }));
    await expect(api.describeV4({ image: PNG, dryRun: false })).resolves.toBeDefined();
  });

  it('removeObject posts image, mask and seed', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await expect(api.removeObject({ image: PNG, mask: PNG, seed: 3 })).resolves.toEqual(ACK);
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/remove-object/ideogram-1`);
    expect(fileParts(cfg, 'mask')).toHaveLength(1);
    expect(formFields(cfg, 'seed')).toEqual(['3']);
  });

  it('replaceBackgroundV45 sends background_reference; GPT Image 2 sends prompt and quality', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.replaceBackgroundV45({ image: PNG, backgroundReference: PNG, numImages: 2 });
    let cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/replace-background/ideogram-4-5`);
    expect(fileParts(cfg, 'background_reference')).toHaveLength(1);
    expect(formFields(cfg, 'num_images')).toEqual(['2']);
    resetHttp();
    fetchMock.mockReturnValue(ok(ACK));
    await api.replaceBackgroundGptImage2({ image: PNG, prompt: 'a beach', quality: 'low' });
    cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/replace-background/gpt-image-2`);
    expect(formFields(cfg, 'prompt')).toEqual(['a beach']);
    expect(formFields(cfg, 'quality')).toEqual(['low']);
  });

  it('a missing required image input is refused by name', async () => {
    await expect(api.removeObject({ image: PNG })).rejects.toThrow(/^mask is required/);
    await expect(api.replaceBackgroundV45({ image: PNG })).rejects.toThrow(/^backgroundReference is required/);
    await expect(api.reframeNanoBanana2({ image: PNG })).rejects.toThrow(/aspectRatio is required/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reframeNanoBanana2 sends the W:H ratio as given', async () => {
    fetchMock.mockReturnValue(ok({ ...ACK, seed: 1, width: 1, height: 1 }));
    await api.reframeNanoBanana2({ image: PNG, aspectRatio: '16:9', numImages: 2 });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/reframe/nano-banana-2`);
    expect(formFields(cfg, 'aspect_ratio')).toEqual(['16:9']);
  });
});

describe('upscale models', () => {
  const UP = { generation_id: 'g', seed: 1, width: 2, height: 2, data: [] };
  it.each([
    ['upscaleNanoBananaPro', 'nano-banana-pro', { prompt: 'crisp', resolutionTier: '4K' }, { prompt: ['crisp'], resolution_tier: ['4K'] }],
    ['upscaleTopazBloom2', 'topaz-bloom-2', { upscaleFactor: 'x4', creativity: 5, colorPreservation: false }, { upscale_factor: ['x4'], creativity: ['5'], color_preservation: ['false'] }],
    ['upscaleTopazRedefine', 'topaz-redefine', { autoprompt: true, texture: 2, detailStrength: 4, sharpen: 0.5, subjectDetection: 'foreground' }, { autoprompt: ['true'], texture: ['2'], detail_strength: ['4'], sharpen: ['0.5'], subject_detection: ['foreground'] }],
    ['upscaleTopazStandard2', 'topaz-standard-2', { strength: 0.5, fixCompression: 0.3, denoise: 0.2 }, { strength: ['0.5'], fix_compression: ['0.3'], denoise: ['0.2'] }],
    ['upscaleTopazTextRefine', 'topaz-text-refine', { upscaleFactor: 'x2' }, { upscale_factor: ['x2'] }],
    ['upscaleTopazWonder35', 'topaz-wonder-3-5', { enhancementStrength: 'low', seed: 7 }, { enhancement_strength: ['low'], seed: ['7'] }],
    ['upscaleTopazWonder4', 'topaz-wonder-4', { upscaleFactor: 'x4' }, { upscale_factor: ['x4'] }],
  ])('%s posts to /v2/image/upscale/%s with its fields', async (method, model, params, fields) => {
    fetchMock.mockReturnValue(ok(UP));
    await api[method]({ image: PNG, ...params });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/image/upscale/${model}`);
    for (const [name, values] of Object.entries(fields)) expect(formFields(cfg, name)).toEqual(values);
  });

  it('dryRun reaches every model upscaler', async () => {
    fetchMock.mockReturnValue(ok(QUOTE));
    await expect(api.upscaleTopazWonder4({ image: PNG, dryRun: true })).resolves.toEqual(QUOTE);
    expect(sentConfig().url).toBe(`${BASE}/v2/image/upscale/topaz-wonder-4?dry_run=true`);
  });
});

describe('vectors', () => {
  it('vectorize posts mode, density and variety; refuses no source', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.vectorize({ image: PNG, mode: 'detailed', shapeDensity: 10.5, colorVariety: 3, useGradient: false });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/svg/vectorize/ideogram-vector-1`);
    expect(formFields(cfg, 'mode')).toEqual(['detailed']);
    expect(formFields(cfg, 'shape_density')).toEqual(['10.5']);
    expect(formFields(cfg, 'color_variety')).toEqual(['3']);
    expect(formFields(cfg, 'use_gradient')).toEqual(['false']);
    await expect(api.vectorize({ mode: 'simple' })).rejects.toThrow(/^image is required/);
  });

  it.each([
    ['generateSvgGptImage26Flare', 'gpt-image-2-6-flare'],
    ['generateSvgGptImage26Sunburst', 'gpt-image-2-6-sunburst'],
  ])('%s posts JSON to /v2/svg/generate/%s', async (method, model) => {
    fetchMock.mockReturnValue(ok(ACK));
    await api[method]({ prompt: 'fox', aspectRatio: '16:9', quality: 'low', thinkingLevel: 'low', numImages: 2 });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/svg/generate/${model}`);
    expect(cfg.data).toEqual({ prompt: 'fox', aspect_ratio: '16:9', quality: 'low', thinking_level: 'low', num_images: 2 });
  });
});

describe('video', () => {
  it('kling4 sends frames and reference images as repeated file parts', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.kling4({ prompt: '[Image1] runs', frames: [PNG, PNG], referenceImages: [PNG], duration: 5, resolution: '720p', aspectRatio: '1x1' });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/video/generate/kling-4`);
    expect(fileParts(cfg, 'frames')).toHaveLength(2);
    expect(fileParts(cfg, 'reference_images')).toHaveLength(1);
    expect(formFields(cfg, 'duration')).toEqual(['5']);
  });

  it('kling3TextToVideo sends cfg_scale as a JSON number (a string is a 400, dry run 2026-12-15)', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.kling3TextToVideo({ prompt: 'fox', cfgScale: 0.4, shotType: 'intelligent', negativePrompt: 'blur', duration: 5 });
    const cfg = sentConfig();
    expect(cfg.url).toBe(`${BASE}/v2/video/generate/kling-3-standard-text-to-video`);
    expect(cfg.data).toEqual({ prompt: 'fox', cfg_scale: 0.4, shot_type: 'intelligent', negative_prompt: 'blur', duration: 5 });
  });

  it('kling3ImageToVideo and the Seedance 2.0 methods post to their endpoints', async () => {
    const calls = [
      [() => api.kling3ImageToVideo({ prompt: 'p', image: PNG, endImage: PNG }), 'kling-3-standard-image-to-video'],
      [() => api.seedance2TextToVideo({ prompt: 'p', resolution: '480p' }), 'seedance-2-text-to-video'],
      [() => api.seedance2ImageToVideo({ prompt: 'p', image: PNG, aspectRatio: '1x1' }), 'seedance-2-image-to-video'],
      [() => api.seedance2ReferenceToVideo({ prompt: '@Image1', referenceImages: [PNG] }), 'seedance-2-reference-to-video'],
    ];
    for (const [call, model] of calls) {
      resetHttp();
      fetchMock.mockReturnValue(ok(ACK));
      await call();
      expect(sentConfig().url).toBe(`${BASE}/v2/video/generate/${model}`);
    }
  });

  it('seedance 2.0 image to video takes an aspect ratio (2.5 does not)', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.seedance2ImageToVideo({ prompt: 'p', image: PNG, aspectRatio: '1x1' });
    expect(formFields(sentConfig(), 'aspect_ratio')).toEqual(['1x1']);
  });
});

describe('video field mapping', () => {
  it('kling3ImageToVideo sends end_image as a file and its scalar options', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.kling3ImageToVideo({ prompt: 'p', image: PNG, endImage: PNG, negativePrompt: 'blur', shotType: 'intelligent', cfgScale: 0.3, generateAudio: true });
    const cfg = sentConfig();
    expect(fileParts(cfg, 'image')).toHaveLength(1);
    expect(fileParts(cfg, 'end_image')).toHaveLength(1);
    expect(formFields(cfg, 'negative_prompt')).toEqual(['blur']);
    expect(formFields(cfg, 'shot_type')).toEqual(['intelligent']);
    expect(formFields(cfg, 'cfg_scale')).toEqual(['0.3']);
    expect(formFields(cfg, 'generate_audio')).toEqual(['true']);
  });

  it('seedance2TextToVideo sends exactly its JSON body', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.seedance2TextToVideo({ prompt: 'fox', aspectRatio: '16:9', resolution: '720p', duration: 8, generateAudio: false });
    expect(sentConfig().data).toEqual({ prompt: 'fox', aspect_ratio: '16:9', resolution: '720p', duration: 8, generate_audio: false });
  });

  it('seedance2ReferenceToVideo sends reference_audios as file parts', async () => {
    fetchMock.mockReturnValue(ok(ACK));
    await api.seedance2ReferenceToVideo({ prompt: '@Image1', referenceImages: [PNG], referenceAudios: [WAV, WAV] });
    const cfg = sentConfig();
    expect(fileParts(cfg, 'reference_images')).toHaveLength(1);
    expect(fileParts(cfg, 'reference_audios')).toHaveLength(2);
  });
});

describe('request ceilings for the new endpoints', () => {
  const MB = 1024 * 1024;
  it.each([
    ['edit', () => api.edit({ prompt: 'p', image: PNG, mask: PNG }), SYNC, 12 * 25 * MB],
    ['remixV46', () => api.remixV46({ prompt: 'p', image: PNG }), SYNC, 5 * 50 * MB],
    ['describeV4', () => api.describeV4({ image: PNG }), { json_prompt: {} }, 10 * MB],
    ['removeObject', () => api.removeObject({ image: PNG, mask: PNG }), ACK, 2 * 50 * MB],
  ])('%s sends maxBodyBytes of at least its documented files', async (_name, call, response, floor) => {
    const requests = spyRequests(api);
    fetchMock.mockReturnValue(ok(response));
    await call();
    expect(requests).toHaveBeenCalledTimes(1);
    expect(requests.mock.calls[0][0].maxBodyBytes).toBeGreaterThanOrEqual(floor);
  });

  it('kling4 sends maxBodyBytes large enough for its documented files', async () => {
    const requests = spyRequests(api);
    fetchMock.mockReturnValue(ok(ACK));
    await api.kling4({ prompt: 'p' });
    expect(requests.mock.calls[0][0].maxBodyBytes).toBeGreaterThanOrEqual(20 * 50 * 1024 * 1024);
  });
});

describe('validateV2Params for the 3.0 operations', () => {
  const ok3 = (op, p) => expect(() => validateV2Params(op, p)).not.toThrow();
  const bad = (op, p, re) => expect(() => validateV2Params(op, p)).toThrow(re);

  it('every new operation key is accepted', () => {
    expect(V2_OPERATION_KEYS).toContain('remix-v46');
    expect(V2_OPERATION_KEYS).toContain('seedance-2-reference-to-video');
  });

  it('prompt policy: required, optional, none', () => {
    bad('remix-v46', { hasImage: true }, /Prompt is required/);
    ok3('upscale-nano-banana-pro', { hasImage: true });
    ok3('upscale-topaz-redefine', { hasImage: true, prompt: 'x' });
    bad('upscale-topaz-bloom-2', { hasImage: true, prompt: 'x'.repeat(1025) }, /1024/);
    ok3('remove-background', { hasImage: true });
    bad('replace-background-gpt-image-2', { prompt: 'x'.repeat(4001), hasImage: true }, /4000/);
    bad('kling-4', { prompt: 'x'.repeat(11001) }, /11000/);
  });

  it('remix rules', () => {
    bad('remix-v46', { prompt: 'p', hasImage: true, imageWeight: 0 }, /imageWeight/);
    bad('remix-v46', { prompt: 'p', hasImage: true, referenceImageCount: 5 }, /At most 4/);
    bad('remix-v46', { prompt: 'p', hasImage: true, imageAssetIdentifier: ASSET }, /not both/);
    ok3('remix-v46', { prompt: 'p', hasImage: false, imageAssetIdentifier: ASSET, size: 'source_4k' });
    bad('remix-v46', { prompt: 'p', hasImage: true, size: '1000x1000' }, /multiples of 32/);
    bad('remix-v45', { prompt: 'p', hasImage: true, size: 'source_4k' }, /Ideogram 4.5 size/);
    bad('remix-v4', { prompt: 'p', hasImage: true, imageAssetIdentifier: ASSET }, /uploaded image only/);
    bad('remix-auto', { prompt: 'p', hasImage: true, resolutionTier: '4k' }, /resolution tier/);
  });

  it('inpaint accepts the 2.x uppercase values edit() lowercases, and refuses FLASH in either case', () => {
    ok3('inpaint-v3', { prompt: 'p', magicPrompt: 'AUTO', renderingSpeed: 'DEFAULT', styleType: 'GENERAL', stylePreset: 'BAUHAUS' });
    bad('inpaint-v3', { prompt: 'p', renderingSpeed: 'FLASH' }, /rendering speed/);
  });

  it('remix 4.x refuse a seed; remix auto takes one', () => {
    for (const op of ['remix-v46', 'remix-v45', 'remix-v4']) bad(op, { prompt: 'p', hasImage: true, seed: 1 }, /takes no seed/);
    ok3('remix-auto', { prompt: 'p', hasImage: true, seed: 1 });
  });

  it('GPT Image 2 background prompt must contain a non-space character (" " is a 400 live)', () => {
    bad('replace-background-gpt-image-2', { prompt: '   ', hasImage: true }, /non-space/);
  });

  it('inpaint (edit) rules', () => {
    ok3('inpaint-v3', { prompt: 'p', hasImage: true, hasMask: true, stylePreset: 'art_deco', styleCodes: ['AAAAAAAA'] });
    bad('inpaint-v3', { prompt: 'p', hasImage: true, hasMask: false }, /^mask is required/);
    bad('inpaint-v3', { prompt: 'p', styleCodes: ['xyz'] }, /style code/);
    bad('inpaint-v3', { prompt: 'p', styleReferenceImageCount: 11 }, /At most 10/);
    bad('inpaint-v3', { prompt: 'p', renderingSpeed: 'flash' }, /rendering speed/);
  });

  it('num_images tops out at 4 where the endpoint says so', () => {
    bad('replace-background-v45', { hasImage: true, hasBackgroundReference: true, numImages: 5 }, /between 1 and 4/);
    ok3('replace-background-gpt-image-2', { prompt: 'p', hasImage: true, numImages: 8 });
  });

  it('webhooks are refused where the endpoint has none', () => {
    for (const op of ['remove-background', 'remove-object', 'reframe-nano-banana-2', 'describe-v4']) {
      bad(op, { hasImage: true, aspectRatio: '1:1', webhookUrl: 'https://x.test' }, /does not accept a webhook/);
    }
  });

  it('upscaler, vector and SVG ranges, including the 400s seen live on 2026-12-15', () => {
    bad('upscale-topaz-wonder-4', { hasImage: true, upscaleFactor: 'x8' }, /upscale factor/);
    bad('upscale-topaz-redefine', { hasImage: true, sharpen: 5 }, /sharpen/);
    bad('upscale-topaz-redefine', { hasImage: true, faceEnhancement: true }, /faceEnhancementStrength/);
    bad('upscale-nano-banana-pro', { hasImage: true, resolutionTier: '2k' }, /resolution tier/);
    bad('vectorize', { hasImage: true, shapeDensity: 20 }, /shapeDensity/);
    bad('vectorize', { hasImage: false }, /image is required/);
    bad('generate-svg-gpt-image-2-6-flare', { prompt: 'p', aspectRatio: '16x9' }, /W:H/);
    bad('generate-svg-gpt-image-2-6-sunburst', { prompt: 'p', aspectRatio: '4:1' }, /3:1/);
    ok3('generate-svg-gpt-image-2-6-sunburst', { prompt: 'p', aspectRatio: '3:1' });
    bad('reframe-nano-banana-2', { hasImage: true, aspectRatio: '16x9' }, /aspect ratio/);
  });

  it('boundaries: exactly at the limit passes, one beyond fails', () => {
    ok3('kling-4', { prompt: 'p', duration: 3 });
    bad('kling-4', { prompt: 'p', duration: 2 }, /duration/);
    ok3('kling-4', { prompt: 'p', duration: 30 });
    ok3('kling-3-text-to-video', { prompt: 'p', duration: 3 });
    bad('kling-3-text-to-video', { prompt: 'p', duration: 2 }, /duration/);
    ok3('kling-3-text-to-video', { prompt: 'p', duration: 15 });
    ok3('vectorize', { hasImage: true, colorVariety: 8 });
    bad('vectorize', { hasImage: true, colorVariety: 9 }, /colorVariety/);
    ok3('vectorize', { hasImage: true, colorVariety: 1 });
    bad('vectorize', { hasImage: true, colorVariety: 0.5 }, /colorVariety/);
    ok3('remix-v46', { prompt: 'p', hasImage: true, imageWeight: 100 });
    bad('remix-v46', { prompt: 'p', hasImage: true, imageWeight: 101 }, /imageWeight/);
    ok3('remix-v46', { prompt: 'p', hasImage: true, imageWeight: 1 });
    ok3('kling-4', { prompt: 'x'.repeat(11000) });
    ok3('replace-background-gpt-image-2', { prompt: 'x'.repeat(4000), hasImage: true });
    ok3('upscale-topaz-bloom-2', { hasImage: true, prompt: 'x'.repeat(1024) });
  });

  it('video ranges', () => {
    bad('kling-4', { prompt: 'p', frameCount: 11 }, /10 frames/);
    bad('kling-4', { prompt: 'p', duration: 31 }, /duration/);
    bad('kling-3-text-to-video', { prompt: 'p', cfgScale: 2 }, /cfgScale/);
    bad('kling-3-text-to-video', { prompt: 'p', duration: 16 }, /duration/);
    bad('seedance-2-text-to-video', { prompt: 'p', resolution: '1080p' }, /resolution/);
    bad('seedance-2-reference-to-video', { prompt: 'p' }, /reference image/);
  });
});

describe('prompt limits by exact model family (seedance-2- is a prefix of seedance-2-5-)', () => {
  it('Seedance 2.5 keeps its 30,000 limit and Seedance 2.0 its 2,000', () => {
    expect(() => validateV2Params('seedance-2-5-text-to-video', { prompt: 'x'.repeat(30000) })).not.toThrow();
    expect(() => validateV2Params('seedance-2-5-reference-to-video', { prompt: 'x'.repeat(30000), referenceImageCount: 1 })).not.toThrow();
    expect(() => validateV2Params('seedance-2-text-to-video', { prompt: 'x'.repeat(2000) })).not.toThrow();
    expect(() => validateV2Params('seedance-2-image-to-video', { prompt: 'x'.repeat(2001), hasImage: true })).toThrow(/2000/);
  });
});

describe('neighbourhood fixes', () => {
  it("Seedance 2.5 accepts '4k' (added by Ideogram after 2026-11-22)", () => {
    expect(SEEDANCE_25_RESOLUTIONS).toContain('4k');
    expect(() => validateV2Params('seedance-2-5-text-to-video', { prompt: 'p', resolution: '4k' })).not.toThrow();
  });

  it('V2_STYLE_PRESETS is frozen, so a caller cannot widen what validateV2Params accepts', () => {
    expect(Object.isFrozen(V2_STYLE_PRESETS)).toBe(true);
    expect(V2_STYLE_PRESETS).toHaveLength(STYLE_PRESETS.length);
  });
});
