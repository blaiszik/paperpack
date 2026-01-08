/**
 * Tests for DOI Validation Utilities
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  validateDOI,
  normalizeDOI,
  isValidDOIFormat,
  clearDOICache,
  getDOICacheSize,
} from '../src/lib/validators';

describe('normalizeDOI', () => {
  it('should trim whitespace', () => {
    expect(normalizeDOI('  10.1038/nature12373  ')).toBe('10.1038/nature12373');
  });

  it('should remove doi: prefix', () => {
    expect(normalizeDOI('doi:10.1038/nature12373')).toBe('10.1038/nature12373');
    expect(normalizeDOI('DOI:10.1038/nature12373')).toBe('10.1038/nature12373');
  });

  it('should remove URL prefixes', () => {
    expect(normalizeDOI('https://doi.org/10.1038/nature12373')).toBe(
      '10.1038/nature12373'
    );
    expect(normalizeDOI('http://doi.org/10.1038/nature12373')).toBe(
      '10.1038/nature12373'
    );
    expect(normalizeDOI('https://dx.doi.org/10.1038/nature12373')).toBe(
      '10.1038/nature12373'
    );
  });
});

describe('isValidDOIFormat', () => {
  it('should return true for valid DOI formats', () => {
    expect(isValidDOIFormat('10.1038/nature12373')).toBe(true);
    expect(isValidDOIFormat('10.1126/science.1157784')).toBe(true);
    expect(isValidDOIFormat('10.1000/xyz123')).toBe(true);
    expect(isValidDOIFormat('10.12345/very-long-suffix/with/slashes')).toBe(
      true
    );
  });

  it('should return false for invalid DOI formats', () => {
    expect(isValidDOIFormat('')).toBe(false);
    expect(isValidDOIFormat('not a doi')).toBe(false);
    expect(isValidDOIFormat('10.123/too-short-prefix')).toBe(false); // Less than 4 digits
    expect(isValidDOIFormat('11.1234/wrong-start')).toBe(false); // Doesn't start with 10.
    expect(isValidDOIFormat('10.1234')).toBe(false); // Missing suffix
    expect(isValidDOIFormat('10.1234/ spaces bad')).toBe(false); // Contains spaces
  });

  it('should handle normalized DOIs with prefixes', () => {
    expect(isValidDOIFormat('doi:10.1038/nature12373')).toBe(true);
    expect(isValidDOIFormat('https://doi.org/10.1038/nature12373')).toBe(true);
  });
});

describe('validateDOI', () => {
  beforeEach(() => {
    clearDOICache();
  });

  it('should validate correct DOI format', async () => {
    const result = await validateDOI('10.1038/nature12373');
    expect(result.valid).toBe(true);
    expect(result.formatValid).toBe(true);
    expect(result.doi).toBe('10.1038/nature12373');
  });

  it('should reject invalid DOI format', async () => {
    const result = await validateDOI('invalid-doi');
    expect(result.valid).toBe(false);
    expect(result.formatValid).toBe(false);
    expect(result.error).toContain('Invalid DOI format');
  });

  it('should handle DOIs with prefixes', async () => {
    const result = await validateDOI('doi:10.1038/nature12373');
    expect(result.valid).toBe(true);
    expect(result.doi).toBe('10.1038/nature12373');
  });

  it('should cache results when useCache is true', async () => {
    const result1 = await validateDOI('10.1038/nature12373', { useCache: true });
    expect(result1.cached).toBeUndefined();
    expect(getDOICacheSize()).toBe(1);

    const result2 = await validateDOI('10.1038/nature12373', { useCache: true });
    expect(result2.cached).toBe(true);
  });

  it('should not cache results when useCache is false', async () => {
    await validateDOI('10.1038/nature12373', { useCache: false });
    expect(getDOICacheSize()).toBe(0);
  });
});

describe('validateDOI with checkExists', () => {
  beforeEach(() => {
    clearDOICache();
    vi.restoreAllMocks();
  });

  it('should fetch metadata from CrossRef when checkExists is true', async () => {
    // Mock the fetch API
    const mockResponse = {
      message: {
        title: ['Test Article Title'],
        author: [{ given: 'John', family: 'Doe' }],
        published: { 'date-parts': [[2023, 1, 15]] },
        'container-title': ['Nature'],
        publisher: 'Nature Publishing',
        type: 'journal-article',
        URL: 'https://doi.org/10.1038/nature12373',
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    const result = await validateDOI('10.1038/nature12373', {
      checkExists: true,
    });

    expect(result.valid).toBe(true);
    expect(result.exists).toBe(true);
    expect(result.metadata).toBeDefined();
    expect(result.metadata?.title).toBe('Test Article Title');
    expect(result.metadata?.authors).toContain('John Doe');
  });

  it('should handle 404 response for non-existent DOI', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    });

    const result = await validateDOI('10.1038/nonexistent', {
      checkExists: true,
    });

    expect(result.valid).toBe(true); // Format is still valid
    expect(result.exists).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('should handle network errors gracefully', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const result = await validateDOI('10.1038/nature12373', {
      checkExists: true,
    });

    expect(result.valid).toBe(true); // Format is still valid
    expect(result.exists).toBe(false);
    expect(result.error).toContain('Network error');
  });

  it('should respect timeout option', async () => {
    // Create a fetch that takes longer than timeout
    global.fetch = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                ok: true,
                json: () => Promise.resolve({ message: {} }),
              }),
            10000
          );
        })
    );

    const result = await validateDOI('10.1038/nature12373', {
      checkExists: true,
      timeout: 100, // Very short timeout
    });

    // Should fail due to timeout/abort
    expect(result.exists).toBe(false);
  });
});

describe('cache management', () => {
  beforeEach(() => {
    clearDOICache();
  });

  it('should clear cache', async () => {
    await validateDOI('10.1038/nature12373', { useCache: true });
    expect(getDOICacheSize()).toBe(1);

    clearDOICache();
    expect(getDOICacheSize()).toBe(0);
  });

  it('should report correct cache size', async () => {
    expect(getDOICacheSize()).toBe(0);

    await validateDOI('10.1038/nature12373', { useCache: true });
    expect(getDOICacheSize()).toBe(1);

    await validateDOI('10.1126/science.1157784', { useCache: true });
    expect(getDOICacheSize()).toBe(2);

    // Same DOI should not increase cache size
    await validateDOI('10.1038/nature12373', { useCache: true });
    expect(getDOICacheSize()).toBe(2);
  });
});
