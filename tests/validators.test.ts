/**
 * Tests for DOI Validation Utility
 *
 * Run with: npx vitest run tests/validators.test.ts
 * Or with Jest: npx jest tests/validators.test.ts
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  validateDOI,
  normalizeDOI,
  isValidDOIFormat,
  clearDOICache,
  getDOICacheSize,
} from '../src/lib/validators';

describe('DOI Validation Utility', () => {
  beforeEach(() => {
    clearDOICache();
    vi.restoreAllMocks();
  });

  describe('normalizeDOI', () => {
    it('removes https://doi.org/ prefix', () => {
      expect(normalizeDOI('https://doi.org/10.1038/nature12373')).toBe(
        '10.1038/nature12373'
      );
    });

    it('removes http://doi.org/ prefix', () => {
      expect(normalizeDOI('http://doi.org/10.1038/nature12373')).toBe(
        '10.1038/nature12373'
      );
    });

    it('removes https://dx.doi.org/ prefix', () => {
      expect(normalizeDOI('https://dx.doi.org/10.1038/nature12373')).toBe(
        '10.1038/nature12373'
      );
    });

    it('removes doi: prefix', () => {
      expect(normalizeDOI('doi:10.1038/nature12373')).toBe('10.1038/nature12373');
    });

    it('trims whitespace', () => {
      expect(normalizeDOI('  10.1038/nature12373  ')).toBe('10.1038/nature12373');
    });

    it('handles already normalized DOIs', () => {
      expect(normalizeDOI('10.1038/nature12373')).toBe('10.1038/nature12373');
    });
  });

  describe('isValidDOIFormat', () => {
    it('accepts valid DOI formats', () => {
      const validDOIs = [
        '10.1038/nature12373',
        '10.1126/science.1157784',
        '10.1000/xyz123',
        '10.12345/some.complex/path-here',
        '10.1234/a',
      ];

      validDOIs.forEach((doi) => {
        expect(isValidDOIFormat(doi)).toBe(true);
      });
    });

    it('rejects invalid DOI formats', () => {
      const invalidDOIs = [
        'not-a-doi',
        '11.1038/nature12373', // Wrong prefix (11 instead of 10)
        '10.123/short', // Registrant too short (3 digits)
        '10.1234', // Missing suffix
        '10.1234/', // Empty suffix
        '', // Empty string
      ];

      invalidDOIs.forEach((doi) => {
        expect(isValidDOIFormat(doi)).toBe(false);
      });
    });

    it('handles DOIs with URL prefixes', () => {
      expect(isValidDOIFormat('https://doi.org/10.1038/nature12373')).toBe(true);
    });
  });

  describe('validateDOI - format validation only', () => {
    it('returns valid for correct DOI format', async () => {
      const result = await validateDOI('10.1038/nature12373');

      expect(result.valid).toBe(true);
      expect(result.formatValid).toBe(true);
      expect(result.doi).toBe('10.1038/nature12373');
      expect(result.exists).toBeUndefined();
    });

    it('returns invalid for incorrect DOI format', async () => {
      const result = await validateDOI('not-a-doi');

      expect(result.valid).toBe(false);
      expect(result.formatValid).toBe(false);
      expect(result.error).toContain('Invalid DOI format');
    });

    it('normalizes DOI before validation', async () => {
      const result = await validateDOI('https://doi.org/10.1038/nature12373');

      expect(result.doi).toBe('10.1038/nature12373');
      expect(result.valid).toBe(true);
    });
  });

  describe('validateDOI - API verification', () => {
    it('returns metadata for existing DOI', async () => {
      // Mock fetch
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            message: {
              title: ['Test Paper Title'],
              author: [{ given: 'John', family: 'Doe' }],
              published: { 'date-parts': [[2023, 5, 15]] },
              publisher: 'Nature Publishing',
              type: 'journal-article',
              URL: 'https://doi.org/10.1038/nature12373',
            },
          }),
      });

      const result = await validateDOI('10.1038/nature12373', {
        checkExists: true,
      });

      expect(result.exists).toBe(true);
      expect(result.metadata?.title).toBe('Test Paper Title');
      expect(result.metadata?.authors).toContain('John Doe');
      expect(result.metadata?.publisher).toBe('Nature Publishing');
    });

    it('returns exists=false for non-existent DOI', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      });

      const result = await validateDOI('10.1234/nonexistent', {
        checkExists: true,
      });

      expect(result.exists).toBe(false);
      expect(result.formatValid).toBe(true);
      expect(result.error).toContain('not found');
    });

    it('handles rate limiting gracefully', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
      });

      const result = await validateDOI('10.1038/nature12373', {
        checkExists: true,
      });

      expect(result.error).toContain('Rate limited');
      expect(result.formatValid).toBe(true);
      expect(result.valid).toBe(true); // Format is still valid
    });

    it('handles network errors', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const result = await validateDOI('10.1038/nature12373', {
        checkExists: true,
      });

      expect(result.error).toBe('Network error');
      expect(result.formatValid).toBe(true);
      expect(result.valid).toBe(true); // Format is still valid
    });

    it('uses cache for repeated requests', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            message: { title: ['Cached Paper'] },
          }),
      });

      // First request
      await validateDOI('10.1038/nature12373', { checkExists: true });
      expect(getDOICacheSize()).toBe(1);

      // Second request - should use cache
      await validateDOI('10.1038/nature12373', { checkExists: true });

      // Fetch should only be called once
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('clears cache correctly', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ message: { title: ['Test'] } }),
      });

      await validateDOI('10.1038/nature12373', { checkExists: true });
      expect(getDOICacheSize()).toBe(1);

      clearDOICache();
      expect(getDOICacheSize()).toBe(0);
    });
  });
});
