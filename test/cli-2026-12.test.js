/**
 * CLI commands added in 3.0 (2026-12-15), driven in-process through
 * createProgram() with fetch stubbed: each new command reaches its endpoint
 * with --dry-run, maps its options to the documented field names, and refuses
 * bad input before any request.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

vi.mock('dns/promises', () => ({
  lookup: vi.fn(async () => ({ address: '8.8.8.8', family: 4 })),
}));

import { fetchMock, resetHttp, fakeResponse, formFields, formNames } from './helpers/http.js';
import { createProgram } from '../src/program.js';

const KEY = 'test-key-1234567890';
const CDN = 'https://cdn.ideogram.ai';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
/** A decodable 1x1 (square) PNG. */
const SQUARE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

class ExitSignal extends Error {
  constructor(code) {
    super(`process.exit(${code})`);
    this.code = code;
  }
}

let outDir;
let logs;
let errors;
let spies = [];
const out = () => logs.join('\n');
const err = () => errors.join('\n');

function withExitOverride(cmd) {
  cmd.exitOverride();
  cmd.configureOutput({ writeOut: (s) => logs.push(s), writeErr: (s) => errors.push(s) });
  cmd.commands.forEach(withExitOverride);
  return cmd;
}

async function run(...args) {
  const program = withExitOverride(createProgram());
  try {
    await program.parseAsync(['node', 'ideogram', '--api-key', KEY, '-o', outDir, '--log-level', 'error', ...args]);
    return {};
  } catch (e) {
    if (e instanceof ExitSignal) return { exit: e.code };
    if (e?.name === 'CommanderError') return { error: e };
    throw e;
  }
}


const QUOTE = { object: 'price_quote', billing_identifier: 'x', quantity: 1, usd_micros: 12345, credit_millis: 1235, qualifier: 'exact' };
const apiCalls = () => fetchMock.mock.calls.filter(([u]) => new URL(u).host === 'api.ideogram.ai');
const sent = () => {
  expect(apiCalls()).toHaveLength(1);
  const [url, init] = apiCalls()[0];
  return { url: new URL(url), data: typeof init.body === 'string' ? JSON.parse(init.body) : init.body };
};
let img;

beforeEach(() => {
  resetHttp();
  outDir = mkdtempSync(join(tmpdir(), 'ideogram-cmd3-'));
  img = join(outDir, 'in.png');
  writeFileSync(img, SQUARE_PNG);
  logs = [];
  errors = [];
  spies = [
    vi.spyOn(console, 'log').mockImplementation((...a) => void logs.push(a.join(' '))),
    vi.spyOn(console, 'error').mockImplementation((...a) => void errors.push(a.join(' '))),
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true),
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new ExitSignal(code);
    }),
  ];
  fetchMock.mockResolvedValue(fakeResponse(200, QUOTE));
});

afterEach(() => {
  spies.forEach((s) => s.mockRestore());
});

/** The exact multipart field names each command sends for the options in its row above. */
const FORM_NAMES = {
  'remix-v46': ['prompt', 'image', 'image_weight', 'size'],
  'remix-v45': ['prompt', 'image', 'quality'],
  'remix-v4': ['prompt', 'image', 'rendering_speed'],
  'remix-auto': ['prompt', 'image', 'style_preset'],
  'remove-background': ['image'],
  'remove-object': ['image', 'mask', 'seed'],
  'replace-background-v45': ['image', 'background_reference', 'num_images', 'webhook_url'],
  'replace-background-gpt-image-2': ['image', 'prompt', 'quality'],
  'reframe-nano-banana-2': ['image', 'aspect_ratio'],
  'upscale-nano-banana-pro': ['image', 'resolution_tier'],
  'upscale-topaz-bloom-2': ['image', 'creativity', 'color_preservation'],
  'upscale-topaz-redefine': ['image', 'autoprompt', 'sharpen'],
  'upscale-topaz-standard-2': ['image', 'strength'],
  'upscale-topaz-text-refine': ['image'],
  'upscale-topaz-wonder-3-5': ['image', 'enhancement_strength'],
  'upscale-topaz-wonder-4': ['image', 'upscale_factor'],
  'vectorize': ['image', 'mode', 'shape_density', 'use_gradient'],
  'kling-4': ['prompt', 'frames', 'aspect_ratio', 'duration'],
  'kling-3-image-to-video': ['prompt', 'image', 'end_image', 'negative_prompt', 'shot_type', 'cfg_scale'],
  'seedance-2-image-to-video': ['prompt', 'image', 'aspect_ratio', 'generate_audio'],
  'seedance-2-reference-to-video': ['prompt', 'reference_images'],
};

describe('every new command prices with --dry-run at its endpoint', () => {
  const I = () => img;
  it.each([
    [['remix-v46', '-p', 'p', '-i', I, '--image-weight', '60', '--size', 'source_4k'], '/v2/image/remix/ideogram-4-6', { image_weight: ['60'], size: ['source_4k'] }],
    [['remix-v45', '-p', 'p', '-i', I, '--quality', 'low'], '/v2/image/remix/ideogram-4-5', { quality: ['low'] }],
    [['remix-v4', '-p', 'p', '-i', I, '--rendering-speed', 'turbo'], '/v2/image/remix/ideogram-4', { rendering_speed: ['turbo'] }],
    [['remix-auto', '-p', 'p', '-i', I, '--style-preset', 'bauhaus'], '/v2/image/remix/auto', { style_preset: ['bauhaus'] }],
    [['remove-background', '-i', I], '/v2/image/remove-background/ideogram-1', {}],
    [['remove-object', '-i', I, '-m', I, '--seed', '3'], '/v2/image/remove-object/ideogram-1', { seed: ['3'] }],
    [['replace-background-v45', '-i', I, '--background-reference', I, '-n', '2', '--webhook-url', 'https://example.com/h'], '/v2/image/replace-background/ideogram-4-5', { num_images: ['2'], webhook_url: ['https://example.com/h'] }],
    [['replace-background-gpt-image-2', '-p', 'beach', '-i', I, '--quality', 'low'], '/v2/image/replace-background/gpt-image-2', { prompt: ['beach'], quality: ['low'] }],
    [['reframe-nano-banana-2', '-i', I, '-a', '16:9'], '/v2/image/reframe/nano-banana-2', { aspect_ratio: ['16:9'] }],
    [['upscale-nano-banana-pro', '-i', I, '--resolution-tier', '4K'], '/v2/image/upscale/nano-banana-pro', { resolution_tier: ['4K'] }],
    [['upscale-topaz-bloom-2', '-i', I, '--creativity', '5', '--no-color-preservation'], '/v2/image/upscale/topaz-bloom-2', { creativity: ['5'], color_preservation: ['false'] }],
    [['upscale-topaz-redefine', '-i', I, '--sharpen', '0.5', '--autoprompt'], '/v2/image/upscale/topaz-redefine', { sharpen: ['0.5'], autoprompt: ['true'] }],
    [['upscale-topaz-standard-2', '-i', I, '--strength', '0.4'], '/v2/image/upscale/topaz-standard-2', { strength: ['0.4'] }],
    [['upscale-topaz-text-refine', '-i', I], '/v2/image/upscale/topaz-text-refine', {}],
    [['upscale-topaz-wonder-3-5', '-i', I, '--enhancement-strength', 'low'], '/v2/image/upscale/topaz-wonder-3-5', { enhancement_strength: ['low'] }],
    [['upscale-topaz-wonder-4', '-i', I, '--upscale-factor', 'x4'], '/v2/image/upscale/topaz-wonder-4', { upscale_factor: ['x4'] }],
    [['vectorize', '-i', I, '--mode', 'simple', '--shape-density', '9.5', '--no-gradient'], '/v2/svg/vectorize/ideogram-vector-1', { mode: ['simple'], shape_density: ['9.5'], use_gradient: ['false'] }],
    [['kling-4', '-p', 'p', '--frames', I, I, '-d', '5', '-a', '1x1'], '/v2/video/generate/kling-4', { duration: ['5'], aspect_ratio: ['1x1'] }],
    [['kling-3-image-to-video', '-p', 'p', '-i', I, '--cfg-scale', '0.3', '--end-image', I, '--negative-prompt', 'blur', '--shot-type', 'intelligent'], '/v2/video/generate/kling-3-standard-image-to-video', { cfg_scale: ['0.3'], negative_prompt: ['blur'], shot_type: ['intelligent'] }],
    [['seedance-2-image-to-video', '-p', 'p', '-i', I, '-a', '1x1', '--generate-audio'], '/v2/video/generate/seedance-2-image-to-video', { aspect_ratio: ['1x1'], generate_audio: ['true'] }],
    [['seedance-2-reference-to-video', '-p', '@Image1', '--reference-images', I], '/v2/video/generate/seedance-2-reference-to-video', {}],
  ])('%s', async (argv, path, fields) => {
    const res = await run(...argv.map((a) => (typeof a === 'function' ? a() : a)), '--dry-run');
    expect([res, err()]).toEqual([{}, '']);
    const c = sent();
    expect(c.url.pathname).toBe(path);
    expect(c.url.search).toBe('?dry_run=true');
    expect(formNames(c)).toEqual(FORM_NAMES[argv[0]]);
    for (const [name, values] of Object.entries(fields)) expect(formFields(c, name)).toEqual(values);
    expect(out()).toContain('$0.0123');
  });

  it.each([
    [['generate-svg-gpt-image-2-6-flare', '-p', 'fox', '-a', '16:9', '--thinking-level', 'low', '-n', '2'], '/v2/svg/generate/gpt-image-2-6-flare', { prompt: 'fox', aspect_ratio: '16:9', thinking_level: 'low', num_images: 2 }],
    [['generate-svg-gpt-image-2-6-sunburst', '-p', 'fox'], '/v2/svg/generate/gpt-image-2-6-sunburst', { prompt: 'fox' }],
    [['kling-3-text-to-video', '-p', 'fox', '--cfg-scale', '0.4', '-d', '5'], '/v2/video/generate/kling-3-standard-text-to-video', { prompt: 'fox', cfg_scale: 0.4, duration: 5 }],
    [['seedance-2-text-to-video', '-p', 'fox', '-r', '480p'], '/v2/video/generate/seedance-2-text-to-video', { prompt: 'fox', resolution: '480p' }],
  ])('%s (JSON body)', async (argv, path, body) => {
    const res = await run(...argv, '--dry-run');
    expect([res, err()]).toEqual([{}, '']);
    const c = sent();
    expect(c.url.pathname).toBe(path);
    expect(c.data).toEqual(body);
  });
});

describe('asset-identifier options', () => {
  it('remix-v46 --reference-asset is one JSON array part; --image-asset (no -i) is the source', async () => {
    const res = await run('remix-v46', '-p', 'p', '--image-asset', 'RESPONSE:abc', '--reference-asset', 'RESPONSE:abc', '--dry-run');
    expect([res, err()]).toEqual([{}, '']);
    const c = sent();
    expect(c.url.pathname).toBe('/v2/image/remix/ideogram-4-6');
    expect(formNames(c)).toEqual(['prompt', 'image_asset_identifier', 'reference_image_asset_identifiers']);
    expect(formFields(c, 'image_asset_identifier')).toEqual([JSON.stringify({ asset_type: 'RESPONSE', asset_id: 'abc' })]);
    expect(formFields(c, 'reference_image_asset_identifiers')).toEqual([JSON.stringify([{ asset_type: 'RESPONSE', asset_id: 'abc' }])]);
  });
});

describe('refused before any request', () => {
  it.each([
    [['remix-v46', '-p', 'p'], /image is required/],
    [['upscale-topaz-wonder-4', '-i', '__IMG__', '--upscale-factor', 'x8'], /upscale factor/],
    [['seedance-2-text-to-video', '-p', 'p', '-r', '1080p'], /resolution/],
    [['generate-svg-gpt-image-2-6-flare', '-p', 'p', '-a', '16x9'], /W:H/],
    [['kling-3-text-to-video', '-p', 'p', '--cfg-scale', 'high'], /--cfg-scale must be a number/],
    [['vectorize'], /image is required/],
  ])('%s', async (argv, re) => {
    const res = await run(...argv.map((a) => (a === '__IMG__' ? img : a)));
    expect(res.exit).toBe(1);
    expect(err()).toMatch(re);
    expect(apiCalls()).toHaveLength(0);
  });

  it('the 4.x remix commands offer no --seed (the endpoints ignore one)', async () => {
    for (const cmd of ['remix-v46', 'remix-v45', 'remix-v4']) {
      const res = await run(cmd, '-p', 'p', '-i', img, '--seed', '3', '--dry-run');
      expect(res.error?.code).toBe('commander.unknownOption');
    }
    expect(apiCalls()).toHaveLength(0);
  });

  it('--no-private sends private=false; without it, private is left to the API default', async () => {
    let res = await run('vectorize', '-i', img, '--no-private', '--dry-run');
    expect([res, err()]).toEqual([{}, '']);
    expect(formFields(sent(), 'private')).toEqual(['false']);
    fetchMock.mockClear();
    res = await run('vectorize', '-i', img, '--dry-run');
    expect(formFields(sent(), 'private')).toEqual([]);
  });

  it('describe-v4 offers no --dry-run (the endpoint bills regardless)', async () => {
    const res = await run('describe-v4', '-i', img, '--dry-run');
    expect(res.error?.code).toBe('commander.unknownOption');
    expect(apiCalls()).toHaveLength(0);
  });
});

describe('describe-v4', () => {
  it('a billed response without json_prompt is saved before the error, which says it may be billed', async () => {
    fetchMock.mockResolvedValue(fakeResponse(200, { error: 'model crashed', status_code: 500 }));
    const res = await run('describe-v4', '-i', img);
    expect(res.exit).toBe(1);
    expect(err()).toMatch(/may have run and been billed/);
  });

  it('prints and saves the json_prompt', async () => {
    fetchMock.mockResolvedValue(
      fakeResponse(200, { description_id: 'd', created: 't', json_prompt: { high_level_description: 'A grid', compositional_deconstruction: {} } })
    );
    const res = await run('describe-v4', '-i', img, '--no-bbox', '--tags');
    expect([res, err()]).toEqual([{}, '']);
    const c = sent();
    expect(c.url.pathname).toBe('/v2/image/describe/ideogram-4');
    expect(formFields(c, 'include_bbox')).toEqual(['false']);
    expect(formFields(c, 'include_tags')).toEqual(['true']);
    expect(out()).toContain('A grid');
    const saved = readdirSync(join(outDir, 'describe-v4'));
    expect(JSON.parse(readFileSync(join(outDir, 'describe-v4', saved[0]), 'utf8')).response.json_prompt.high_level_description).toBe('A grid');
  });
});
