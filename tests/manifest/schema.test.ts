import { describe, expect, it } from 'vitest';
import {
  doiSchema,
  manifestSchema,
  packageNameSchema,
  semverRangeSchema,
  semverSchema,
} from '../../src/manifest/schema.js';

describe('packageNameSchema', () => {
  it('accepts simple lowercase names', () => {
    expect(packageNameSchema.safeParse('paperpack-core').success).toBe(true);
  });

  it('accepts scoped names', () => {
    expect(packageNameSchema.safeParse('@moment/solid-electrolytes').success).toBe(true);
  });

  it('rejects uppercase, spaces, and bangs', () => {
    expect(packageNameSchema.safeParse('Paperpack Core!').success).toBe(false);
  });

  it('rejects empty string', () => {
    expect(packageNameSchema.safeParse('').success).toBe(false);
  });
});

describe('semverSchema', () => {
  it.each([
    '0.0.1',
    '1.2.3',
    '1.2.3-beta.1',
    '1.2.3-rc.1+build.42',
  ])('accepts %s', (v) => {
    expect(semverSchema.safeParse(v).success).toBe(true);
  });

  it.each(['1.0', 'v1.0.0', '1', '1.2.3.4', 'one.two.three'])(
    'rejects %s',
    (v) => {
      expect(semverSchema.safeParse(v).success).toBe(false);
    },
  );
});

describe('semverRangeSchema', () => {
  it.each([
    '1.2.3',
    '^1.2.3',
    '~1.2.3',
    '>=1.2.3',
    '<2.0.0',
    '>=1.2.3 <2.0.0',
    '1.x',
    '1.2.x',
    '*',
    'latest',
    '1.2.3 - 1.5.0',
  ])('accepts %s', (r) => {
    expect(semverRangeSchema.safeParse(r).success).toBe(true);
  });

  it.each(['v1.0', 'banana', '1.2.3..4'])('rejects %s', (r) => {
    expect(semverRangeSchema.safeParse(r).success).toBe(false);
  });
});

describe('doiSchema', () => {
  it('accepts canonical DOIs', () => {
    expect(doiSchema.safeParse('10.1021/acs.chemmater.9b04449').success).toBe(true);
    expect(doiSchema.safeParse('10.1038/nature12373').success).toBe(true);
  });

  it('rejects malformed DOIs', () => {
    expect(doiSchema.safeParse('not-a-doi').success).toBe(false);
    expect(doiSchema.safeParse('10/foo').success).toBe(false);
    expect(doiSchema.safeParse('https://doi.org/10.1038/nature12373').success).toBe(false);
  });
});

describe('manifestSchema', () => {
  it('accepts the example manifest from the spec', () => {
    const result = manifestSchema.safeParse({
      name: '@moment/solid-electrolytes',
      version: '0.1.0',
      citations: [
        { key: 'banerjee2020', doi: '10.1021/acs.chemmater.9b04449' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('reports duplicate citation keys with both indices', () => {
    const result = manifestSchema.safeParse({
      name: '@moment/x',
      version: '0.1.0',
      citations: [
        { key: 'a', doi: '10.1021/x' },
        { key: 'a', doi: '10.1038/y' },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const dupIssues = result.error.issues.filter((i) =>
        /duplicate citation key/.test(i.message),
      );
      expect(dupIssues).toHaveLength(2);
      expect(dupIssues.map((i) => i.path.join('.')).sort()).toEqual([
        'citations.0.key',
        'citations.1.key',
      ]);
    }
  });

  it('rejects unknown top-level fields (strict)', () => {
    const result = manifestSchema.safeParse({
      name: '@moment/x',
      version: '0.1.0',
      citations: [],
      vibes: 'immaculate',
    });
    expect(result.success).toBe(false);
  });

  it('defaults citations to an empty array', () => {
    const result = manifestSchema.safeParse({
      name: '@moment/x',
      version: '0.1.0',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.citations).toEqual([]);
    }
  });

  it('allows author entries as either string or object', () => {
    const result = manifestSchema.safeParse({
      name: '@moment/x',
      version: '0.1.0',
      authors: ['Aisha Patel', { name: 'Ben', orcid: '0000-0001-5934-7525' }],
      citations: [],
    });
    expect(result.success).toBe(true);
  });
});
