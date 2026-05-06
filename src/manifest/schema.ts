/**
 * Zod schema for the paperpack.json manifest.
 *
 * The manifest is the source of truth for a citation pack. It declares the
 * pack's identity (name, version, metadata), its citations (DOIs and keys),
 * and any other packs it depends on. The schema is intentionally strict so
 * that malformed packs fail fast — before they are published or installed.
 */

import { z } from 'zod';

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

// A permissive SemVer range — covers the npm dialect we care about:
// exact ("1.2.3"), caret ("^1.2.3"), tilde ("~1.2.3"), comparators
// (">=1.2.3", "<2.0.0"), wildcards ("1.x", "1.2.x"), unions (" || "),
// hyphen ranges ("1.2.3 - 1.5.0"), and the special tokens "*" and "latest".
const SEMVER_RANGE_REGEX =
  /^(?:\*|latest|(?:[~^]|>=?|<=?|=)?\s*\d+(?:\.(?:\d+|x|X|\*))?(?:\.(?:\d+|x|X|\*))?(?:-[0-9A-Za-z.-]+)?(?:\s*-\s*\d+(?:\.(?:\d+|x|X|\*))?(?:\.(?:\d+|x|X|\*))?(?:-[0-9A-Za-z.-]+)?)?(?:\s*(?:\|\|)?\s*(?:[~^]|>=?|<=?|=)?\s*\d+(?:\.(?:\d+|x|X|\*))?(?:\.(?:\d+|x|X|\*))?(?:-[0-9A-Za-z.-]+)?)*)$/;

const PACKAGE_NAME_REGEX = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;

const DOI_REGEX = /^10\.\d{4,}\/\S+$/;

const CITATION_KEY_REGEX = /^[A-Za-z][A-Za-z0-9._:-]*$/;

export const semverSchema = z
  .string()
  .regex(SEMVER_REGEX, 'must be a valid SemVer string (e.g. "1.2.3" or "1.2.3-beta.1")');

export const semverRangeSchema = z
  .string()
  .regex(
    SEMVER_RANGE_REGEX,
    'must be a valid SemVer range (e.g. "1.2.3", "^1.2.0", "~1.2.0", ">=1.2.3 <2.0.0", "1.x", "*")',
  );

export const packageNameSchema = z
  .string()
  .min(1, 'name is required')
  .max(214, 'name must be 214 characters or fewer')
  .regex(
    PACKAGE_NAME_REGEX,
    'name must be lowercase, may include @scope/, and use only [a-z0-9._-]',
  );

export const doiSchema = z
  .string()
  .regex(DOI_REGEX, 'doi must match the format "10.XXXX/suffix"');

export const citationKeySchema = z
  .string()
  .regex(
    CITATION_KEY_REGEX,
    'citation key must start with a letter and use only [A-Za-z0-9._:-]',
  );

export const authorSchema = z.union([
  z.string().min(1),
  z.object({
    name: z.string().min(1, 'author name is required'),
    email: z.string().email().optional(),
    orcid: z
      .string()
      .regex(
        /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/,
        'orcid must look like 0000-0000-0000-0000',
      )
      .optional(),
  }),
]);

export const citationSchema = z
  .object({
    key: citationKeySchema,
    doi: doiSchema.optional(),
    title: z.string().min(1).optional(),
    authors: z.array(z.string().min(1)).optional(),
    year: z
      .number()
      .int()
      .min(1500)
      .max(new Date().getFullYear() + 1)
      .optional(),
    url: z.string().url().optional(),
    note: z.string().optional(),
  })
  .strict();

export const dependenciesSchema = z
  .record(packageNameSchema, semverRangeSchema)
  .optional();

export const manifestSchema = z
  .object({
    name: packageNameSchema,
    version: semverSchema,
    description: z.string().optional(),
    license: z.string().optional(),
    authors: z.array(authorSchema).optional(),
    keywords: z.array(z.string()).optional(),
    homepage: z.string().url().optional(),
    repository: z.string().optional(),
    citations: z.array(citationSchema).default([]),
    dependencies: dependenciesSchema,
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const seen = new Map<string, number[]>();
    for (let i = 0; i < manifest.citations.length; i++) {
      const key = manifest.citations[i].key;
      const indices = seen.get(key);
      if (indices) {
        indices.push(i);
      } else {
        seen.set(key, [i]);
      }
    }
    for (const [key, indices] of seen) {
      if (indices.length > 1) {
        for (const i of indices) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['citations', i, 'key'],
            message: `duplicate citation key "${key}" (also used at indices ${indices
              .filter((j) => j !== i)
              .join(', ')})`,
          });
        }
      }
    }
  });

export type Manifest = z.infer<typeof manifestSchema>;
export type Citation = z.infer<typeof citationSchema>;
export type Author = z.infer<typeof authorSchema>;
