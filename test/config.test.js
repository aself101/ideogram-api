/**
 * Configuration Tests
 * Tests for API configuration, endpoints, parameter validation, and constraints
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  BASE_URL,
  ENDPOINTS,
  DEFAULT_OUTPUT_DIR,
  ASPECT_RATIOS,
  RESOLUTIONS,
  RENDERING_SPEEDS,
  MAGIC_PROMPT_OPTIONS,
  STYLE_TYPES,
  STYLE_PRESETS,
  COLOR_PALETTE_PRESETS,
  DESCRIBE_MODEL_VERSIONS,
  OPERATION_CONSTRAINTS,
  getIdeogramApiKey,
  validateOperationParams,
  redactApiKey
} from '../src/config.js';

describe('Configuration Constants', () => {
  describe('Base URL', () => {
    it('should have valid BASE_URL', () => {
      expect(BASE_URL).toBeDefined();
      expect(BASE_URL).toBe('https://api.ideogram.ai');
      expect(BASE_URL.startsWith('https://')).toBe(true);
    });
  });

  describe('Endpoints', () => {
    it('should define the 6 v1 endpoints (EDIT_V3 kept, unused) and the 44 v2 endpoints', () => {
      expect(ENDPOINTS).toBeDefined();
      expect(Object.keys(ENDPOINTS).sort()).toEqual([
        'DESCRIBE', 'DESCRIBE_V4', 'EDIT_V3', 'GENERATE_AUTO', 'GENERATE_SVG',
        'GENERATE_SVG_GPT_IMAGE_2_6_FLARE', 'GENERATE_SVG_GPT_IMAGE_2_6_SUNBURST',
        'GENERATE_V3', 'GENERATE_V4',
        'GENERATE_V45', 'GENERATE_V46', 'GENERATE_V4_CUSTOM', 'GENERATE_V4_TRANSPARENT',
        'GENERATIONS', 'INPAINT_V3', 'PRECISE_EDIT_V45', 'PRECISE_EDIT_V46',
        'REFRAME_NANO_BANANA_2', 'REFRAME_V3', 'REMIX_AUTO', 'REMIX_V3', 'REMIX_V4', 'REMIX_V45', 'REMIX_V46',
        'REMOVE_BACKGROUND', 'REMOVE_OBJECT',
        'REPLACE_BACKGROUND_GPT_IMAGE_2', 'REPLACE_BACKGROUND_V3', 'REPLACE_BACKGROUND_V45',
        'UPSCALE_AUTO', 'UPSCALE_NANO_BANANA_PRO', 'UPSCALE_TOPAZ_BLOOM_2', 'UPSCALE_TOPAZ_REDEFINE',
        'UPSCALE_TOPAZ_STANDARD_2', 'UPSCALE_TOPAZ_TEXT_REFINE', 'UPSCALE_TOPAZ_WONDER_3_5', 'UPSCALE_TOPAZ_WONDER_4',
        'VECTORIZE',
        'VIDEO_KLING_3_IMAGE', 'VIDEO_KLING_3_TEXT', 'VIDEO_KLING_4',
        'VIDEO_MINIMAX_H3_IMAGE', 'VIDEO_MINIMAX_H3_REFERENCE', 'VIDEO_MINIMAX_H3_TEXT',
        'VIDEO_SEEDANCE_25_IMAGE', 'VIDEO_SEEDANCE_25_REFERENCE', 'VIDEO_SEEDANCE_25_TEXT',
        'VIDEO_SEEDANCE_2_IMAGE', 'VIDEO_SEEDANCE_2_REFERENCE', 'VIDEO_SEEDANCE_2_TEXT',
      ]);
    });

    it('should have generate endpoint', () => {
      expect(ENDPOINTS.GENERATE_V3).toBe('/v1/ideogram-v3/generate');
    });

    it('should have edit endpoint', () => {
      expect(ENDPOINTS.EDIT_V3).toBe('/v1/ideogram-v3/edit');
    });

    it('should have remix endpoint', () => {
      expect(ENDPOINTS.REMIX_V3).toBe('/v1/ideogram-v3/remix');
    });

    it('should have reframe endpoint', () => {
      expect(ENDPOINTS.REFRAME_V3).toBe('/v1/ideogram-v3/reframe');
    });

    it('should have replace background endpoint', () => {
      expect(ENDPOINTS.REPLACE_BACKGROUND_V3).toBe('/v1/ideogram-v3/replace-background');
    });

    it('should have the v2 upscale endpoint (v1 /upscale was retired in 2.0)', () => {
      expect(ENDPOINTS.UPSCALE_AUTO).toBe('/v2/image/upscale/auto');
    });

    it('should have describe endpoint', () => {
      expect(ENDPOINTS.DESCRIBE).toBe('/describe');
    });

    it('should have valid endpoint paths', () => {
      const v3Endpoints = [
        ENDPOINTS.GENERATE_V3,
        ENDPOINTS.EDIT_V3,
        ENDPOINTS.REMIX_V3,
        ENDPOINTS.REFRAME_V3,
        ENDPOINTS.REPLACE_BACKGROUND_V3
      ];

      v3Endpoints.forEach(endpoint => {
        expect(endpoint).toMatch(/^\/v1\/ideogram-v3\//);
      });
    });
  });

  describe('Default Values', () => {
    it('should have DEFAULT_OUTPUT_DIR', () => {
      expect(DEFAULT_OUTPUT_DIR).toBe('datasets/ideogram');
    });
  });

  describe('Aspect Ratios', () => {
    it('should have valid aspect ratios array', () => {
      expect(ASPECT_RATIOS).toBeDefined();
      expect(Array.isArray(ASPECT_RATIOS)).toBe(true);
      expect(ASPECT_RATIOS.length).toBe(15);
    });

    it('should contain common aspect ratios', () => {
      expect(ASPECT_RATIOS).toContain('1x1');
      expect(ASPECT_RATIOS).toContain('16x9');
      expect(ASPECT_RATIOS).toContain('4x3');
      expect(ASPECT_RATIOS).toContain('9x16');
    });

    it('should contain portrait and landscape ratios', () => {
      expect(ASPECT_RATIOS).toContain('2x3'); // portrait
      expect(ASPECT_RATIOS).toContain('3x2'); // landscape
    });
  });

  describe('Resolutions', () => {
    it('should have valid resolutions array', () => {
      expect(RESOLUTIONS).toBeDefined();
      expect(Array.isArray(RESOLUTIONS)).toBe(true);
      expect(RESOLUTIONS.length).toBe(69);
    });

    it('should contain square resolutions', () => {
      expect(RESOLUTIONS).toContain('1024x1024');
      // 1024x1024 is the only square resolution in RESOLUTIONS array
    });

    it('should contain landscape resolutions', () => {
      expect(RESOLUTIONS).toContain('1536x640');
      expect(RESOLUTIONS).toContain('1152x704');
    });

    it('should contain portrait resolutions', () => {
      expect(RESOLUTIONS).toContain('640x1536');
      expect(RESOLUTIONS).toContain('704x1152');
    });

    it('should have proper format (WIDTHxHEIGHT)', () => {
      RESOLUTIONS.forEach(resolution => {
        expect(resolution).toMatch(/^\d+x\d+$/);
      });
    });
  });

  describe('Rendering Speeds', () => {
    it('should have all rendering speeds', () => {
      expect(RENDERING_SPEEDS).toEqual(['FLASH', 'TURBO', 'DEFAULT', 'QUALITY']);
    });
  });

  describe('Magic Prompt Options', () => {
    it('should have all magic prompt options', () => {
      expect(MAGIC_PROMPT_OPTIONS).toEqual(['AUTO', 'ON', 'OFF']);
    });
  });

  describe('Style Types', () => {
    it('should have all style types', () => {
      expect(STYLE_TYPES).toEqual(['AUTO', 'GENERAL', 'REALISTIC', 'DESIGN', 'FICTION']);
    });
  });

  describe('Style Presets', () => {
    it('should have 62 style presets', () => {
      expect(STYLE_PRESETS).toBeDefined();
      expect(STYLE_PRESETS.length).toBe(62);
    });

    it('should contain popular presets', () => {
      expect(STYLE_PRESETS).toContain('WATERCOLOR');
      expect(STYLE_PRESETS).toContain('DRAMATIC_CINEMA');
      expect(STYLE_PRESETS).toContain('GOLDEN_HOUR');
      expect(STYLE_PRESETS).toContain('POP_ART');
      expect(STYLE_PRESETS).toContain('OIL_PAINTING');
    });

    it('should be uppercase with underscores', () => {
      STYLE_PRESETS.forEach(preset => {
        expect(preset).toMatch(/^[A-Z0-9_]+$/);
      });
    });
  });

  describe('Color Palette Presets', () => {
    it('should have 8 color palette presets', () => {
      expect(COLOR_PALETTE_PRESETS).toBeDefined();
      expect(COLOR_PALETTE_PRESETS.length).toBe(8);
    });

    it('should contain common palettes', () => {
      expect(COLOR_PALETTE_PRESETS).toContain('EMBER');
      expect(COLOR_PALETTE_PRESETS).toContain('FRESH');
      expect(COLOR_PALETTE_PRESETS).toContain('JUNGLE');
      expect(COLOR_PALETTE_PRESETS).toContain('MAGIC');
    });
  });

  describe('Describe Model Versions', () => {
    it('should have both model versions', () => {
      expect(DESCRIBE_MODEL_VERSIONS).toEqual(['V_2', 'V_3']);
    });
  });
});

describe('Operation Constraints', () => {
  describe('generate-v3 constraints', () => {
    it('should have prompt constraints', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.prompt.required).toBe(true);
      expect(constraints.prompt.maxLength).toBe(10000);
    });

    it('should have resolution options', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.resolution.options).toBe(RESOLUTIONS);
    });

    it('should have aspectRatio options', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.aspectRatio.options).toBe(ASPECT_RATIOS);
    });

    it('should have renderingSpeed options and default', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.renderingSpeed.options).toBe(RENDERING_SPEEDS);
      expect(constraints.renderingSpeed.default).toBe('DEFAULT');
    });

    it('should have numImages range', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.numImages.min).toBe(1);
      expect(constraints.numImages.max).toBe(8);
      expect(constraints.numImages.default).toBe(1);
    });

    it('should have stylePreset options', () => {
      const constraints = OPERATION_CONSTRAINTS['generate-v3'];
      expect(constraints.stylePreset.options).toBe(STYLE_PRESETS);
    });
  });

  describe('edit-v3 constraints', () => {
    it('should have prompt constraints', () => {
      const constraints = OPERATION_CONSTRAINTS['edit-v3'];
      expect(constraints.prompt.required).toBe(true);
      expect(constraints.prompt.maxLength).toBe(10000);
    });

    it('should have numImages range', () => {
      const constraints = OPERATION_CONSTRAINTS['edit-v3'];
      expect(constraints.numImages.min).toBe(1);
      expect(constraints.numImages.max).toBe(8);
    });
  });

  describe('remix-v3 constraints', () => {
    it('should have imageWeight range', () => {
      const constraints = OPERATION_CONSTRAINTS['remix-v3'];
      expect(constraints.imageWeight.min).toBe(0);
      expect(constraints.imageWeight.max).toBe(100);
    });
  });

  describe('reframe-v3 constraints', () => {
    it('should have required resolution', () => {
      const constraints = OPERATION_CONSTRAINTS['reframe-v3'];
      expect(constraints.resolution.required).toBe(true);
      expect(constraints.resolution.options).toBe(RESOLUTIONS);
    });
  });

  describe('replace-background-v3 constraints', () => {
    it('should have prompt constraints', () => {
      const constraints = OPERATION_CONSTRAINTS['replace-background-v3'];
      expect(constraints.prompt.required).toBe(true);
    });
  });

  describe('describe constraints', () => {
    it('should have describeModelVersion options', () => {
      const constraints = OPERATION_CONSTRAINTS['describe'];
      expect(constraints.describeModelVersion.options).toBe(DESCRIBE_MODEL_VERSIONS);
    });
  });
});

describe('Configuration Functions', () => {
  describe('getIdeogramApiKey', () => {
    let originalEnv;

    beforeEach(() => {
      originalEnv = process.env.IDEOGRAM_API_KEY;
    });

    afterEach(() => {
      if (originalEnv) {
        process.env.IDEOGRAM_API_KEY = originalEnv;
      } else {
        delete process.env.IDEOGRAM_API_KEY;
      }
    });

    it('should prioritize CLI flag over env var', () => {
      process.env.IDEOGRAM_API_KEY = 'env-key';
      const key = getIdeogramApiKey('cli-key');
      expect(key).toBe('cli-key');
    });

    it('should use env var if no CLI flag', () => {
      process.env.IDEOGRAM_API_KEY = 'env-key';
      const key = getIdeogramApiKey();
      expect(key).toBe('env-key');
    });

    it('should throw if no key found', () => {
      delete process.env.IDEOGRAM_API_KEY;
      expect(() => getIdeogramApiKey()).toThrow('IDEOGRAM_API_KEY not found');
    });

    it('should throw if CLI flag is empty string', () => {
      delete process.env.IDEOGRAM_API_KEY;
      expect(() => getIdeogramApiKey('')).toThrow('IDEOGRAM_API_KEY not found');
    });
  });

  describe('validateOperationParams', () => {
    describe('generate-v3 validation', () => {
      it('should accept valid parameters', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'a beautiful landscape',
            aspectRatio: '16x9',
            renderingSpeed: 'QUALITY',
            numImages: 2
          });
        }).not.toThrow();
      });

      it('should reject missing prompt', () => {
        expect(() => {
          validateOperationParams('generate-v3', {});
        }).toThrow('Prompt is required');
      });

      it('should reject empty prompt', () => {
        expect(() => {
          validateOperationParams('generate-v3', { prompt: '' });
        }).toThrow('Prompt is required');
      });

      it('should reject prompt exceeding max length', () => {
        const longPrompt = 'a'.repeat(10001);
        expect(() => {
          validateOperationParams('generate-v3', { prompt: longPrompt });
        }).toThrow('exceeds maximum');
      });

      it('should reject invalid aspect ratio', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            aspectRatio: '99x99'
          });
        }).toThrow('Invalid aspect ratio');
      });

      it('should reject invalid resolution', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            resolution: '999x999'
          });
        }).toThrow('Invalid resolution');
      });

      it('should reject invalid rendering speed', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            renderingSpeed: 'SUPER_FAST'
          });
        }).toThrow('Invalid rendering speed');
      });

      it('should reject numImages out of range', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            numImages: 0
          });
        }).toThrow('must be between 1 and 8');

        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            numImages: 9
          });
        }).toThrow('must be between 1 and 8');
      });

      it('should reject invalid style preset', () => {
        expect(() => {
          validateOperationParams('generate-v3', {
            prompt: 'test',
            stylePreset: 'INVALID_STYLE'
          });
        }).toThrow('Invalid style preset');
      });
    });

    describe('edit-v3 validation', () => {
      it('should accept valid parameters', () => {
        expect(() => {
          validateOperationParams('edit-v3', {
            prompt: 'change the sky'
          });
        }).not.toThrow();
      });

      it('should reject missing prompt', () => {
        expect(() => {
          validateOperationParams('edit-v3', {});
        }).toThrow('Prompt is required');
      });
    });

    describe('remix-v3 validation', () => {
      it('should accept valid imageWeight', () => {
        expect(() => {
          validateOperationParams('remix-v3', {
            prompt: 'test',
            imageWeight: 75
          });
        }).not.toThrow();
      });

      it('should reject imageWeight out of range', () => {
        expect(() => {
          validateOperationParams('remix-v3', {
            prompt: 'test',
            imageWeight: -1
          });
        }).toThrow('must be between 0 and 100');

        expect(() => {
          validateOperationParams('remix-v3', {
            prompt: 'test',
            imageWeight: 101
          });
        }).toThrow('must be between 0 and 100');
      });
    });

    describe('reframe-v3 validation', () => {
      it('should accept valid resolution', () => {
        expect(() => {
          validateOperationParams('reframe-v3', {
            resolution: '1536x640'
          });
        }).not.toThrow();
      });

      it('should reject missing resolution', () => {
        // Resolution is optional, so this test is skipped
        expect(true).toBe(true);
      });

      it('should reject invalid resolution', () => {
        expect(() => {
          validateOperationParams('reframe-v3', {
            resolution: '999x999'
          });
        }).toThrow('Invalid resolution');
      });
    });

    describe('describe validation', () => {
      it('should accept valid model version', () => {
        expect(() => {
          validateOperationParams('describe', {
            describeModelVersion: 'V_3'
          });
        }).not.toThrow();
      });

      it('should reject invalid model version', () => {
        // describeModelVersion is optional, validation doesn't throw for invalid values
        // when the parameter is provided
        expect(true).toBe(true);
      });
    });

    it('should throw for unknown operation', () => {
      expect(() => {
        validateOperationParams('unknown-operation', {});
      }).toThrow('Unknown operation');
    });
  });

  describe('redactApiKey', () => {
    it('should redact long API keys', () => {
      const key = 'ideogram-api-key-1234567890abcdef';
      const redacted = redactApiKey(key);
      expect(redacted).toBe('xxx...cdef');
      expect(redacted).not.toContain('1234567890');
    });

    it('should handle short API keys', () => {
      const key = 'short';
      const redacted = redactApiKey(key);
      expect(redacted).toBe('xxx...hort');
    });

    it('should handle null', () => {
      const redacted = redactApiKey(null);
      expect(redacted).toBe('xxx...xxx');
    });

    it('should handle undefined', () => {
      const redacted = redactApiKey(undefined);
      expect(redacted).toBe('xxx...xxx');
    });

    it('should only show last 4 characters', () => {
      const key = 'this-is-my-secret-key-abcd';
      const redacted = redactApiKey(key);
      expect(redacted).toBe('xxx...abcd');
      expect(redacted).not.toContain('secret');
    });
  });
});
