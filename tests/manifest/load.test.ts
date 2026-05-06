import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  ManifestError,
  loadManifest,
  parseManifest,
  validateManifest,
} from '../../src/manifest/load.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(__dirname, '../../fixtures/manifests');
const fixture = (name: string) => path.join(fixtures, name);

describe('validateManifest', () => {
  it('accepts a valid object and returns typed data', () => {
    const { manifest } = validateManifest({
      name: '@moment/solid-electrolytes',
      version: '0.1.0',
      citations: [{ key: 'banerjee2020', doi: '10.1021/acs.chemmater.9b04449' }],
    });
    expect(manifest.name).toBe('@moment/solid-electrolytes');
    expect(manifest.citations[0].key).toBe('banerjee2020');
  });

  it('throws ManifestError with field path for missing name', () => {
    try {
      validateManifest({ version: '0.1.0' });
      throw new Error('expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ManifestError);
      const e = err as ManifestError;
      expect(e.issues.some((i) => i.path === 'name')).toBe(true);
    }
  });
});

describe('parseManifest', () => {
  it('throws a syntax-flavoured error on bad JSON', () => {
    try {
      parseManifest('{ not json', 'inline');
      throw new Error('expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ManifestError);
      const e = err as ManifestError;
      expect(e.isSyntaxError).toBe(true);
      expect(e.source).toBe('inline');
    }
  });
});

describe('loadManifest fixtures', () => {
  it('parses valid-minimal.json', async () => {
    const { manifest } = await loadManifest(fixture('valid-minimal.json'));
    expect(manifest.name).toBe('@moment/solid-electrolytes');
    expect(manifest.version).toBe('0.1.0');
  });

  it('parses valid-rich.json with all optional fields', async () => {
    const { manifest } = await loadManifest(fixture('valid-rich.json'));
    expect(manifest.authors?.length).toBe(2);
    expect(manifest.dependencies?.['@moment/electrochemistry-core']).toBe('^0.3.0');
    expect(manifest.citations).toHaveLength(2);
  });

  it.each([
    ['invalid-missing-name.json', /name/],
    ['invalid-bad-semver.json', /SemVer|version/],
    ['invalid-bad-doi.json', /doi|10\.XXXX/],
    ['invalid-duplicate-keys.json', /duplicate citation key/],
    ['invalid-bad-name.json', /name/],
    ['invalid-extra-key.json', /unrecognized|vibes/i],
  ])('rejects %s with a field-specific error', async (name, pattern) => {
    await expect(loadManifest(fixture(name))).rejects.toThrow(ManifestError);
    try {
      await loadManifest(fixture(name));
    } catch (err) {
      const e = err as ManifestError;
      const blob = `${e.message} ${e.issues.map((i) => `${i.path}:${i.message}`).join('|')}`;
      expect(blob).toMatch(pattern);
    }
  });

  it('reports a missing-file error gracefully', async () => {
    await expect(loadManifest(fixture('does-not-exist.json'))).rejects.toThrow(
      ManifestError,
    );
  });
});
