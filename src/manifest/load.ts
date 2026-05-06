/**
 * Read a paperpack.json from disk (or from a string), validate it against the
 * schema, and return typed manifest data. Designed to be called from both the
 * CLI and library code; throws a structured `ManifestError` so callers can
 * surface field-specific messages without re-parsing Zod issues.
 */

import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { manifestSchema, type Manifest } from './schema.js';

export class ManifestError extends Error {
  /** True when JSON.parse failed before schema validation ran. */
  readonly isSyntaxError: boolean;
  /** Path to the offending file, when known. */
  readonly source?: string;
  /** Field-level issues from Zod, formatted for human consumption. */
  readonly issues: ManifestIssue[];

  constructor(opts: {
    message: string;
    isSyntaxError?: boolean;
    source?: string;
    issues?: ManifestIssue[];
  }) {
    super(opts.message);
    this.name = 'ManifestError';
    this.isSyntaxError = opts.isSyntaxError ?? false;
    this.source = opts.source;
    this.issues = opts.issues ?? [];
  }
}

export interface ManifestIssue {
  path: string;
  message: string;
}

export interface LoadResult {
  manifest: Manifest;
  source?: string;
}

/** Validate an already-parsed object. Pure — no I/O. */
export function validateManifest(input: unknown, source?: string): LoadResult {
  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) {
    throw new ManifestError({
      message: formatHeadline(parsed.error, source),
      source,
      issues: parsed.error.issues.map(toIssue),
    });
  }
  return { manifest: parsed.data, source };
}

/** Parse a JSON string, then validate. Throws ManifestError on either step. */
export function parseManifest(json: string, source?: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ManifestError({
      message: source
        ? `${source}: invalid JSON — ${detail}`
        : `invalid JSON — ${detail}`,
      isSyntaxError: true,
      source,
    });
  }
  return validateManifest(raw, source);
}

/** Read a file from disk, parse, validate. */
export async function loadManifest(path: string): Promise<LoadResult> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ManifestError({
      message: `${path}: could not read manifest — ${detail}`,
      source: path,
    });
  }
  return parseManifest(text, path);
}

function toIssue(issue: z.ZodIssue): ManifestIssue {
  return {
    path: issue.path.length === 0 ? '<root>' : issue.path.join('.'),
    message: issue.message,
  };
}

function formatHeadline(error: z.ZodError, source?: string): string {
  const first = error.issues[0];
  const where = first
    ? first.path.length === 0
      ? '<root>'
      : first.path.join('.')
    : '<unknown>';
  const prefix = source ? `${source}: ` : '';
  if (!first) {
    return `${prefix}manifest validation failed`;
  }
  const more = error.issues.length > 1 ? ` (+${error.issues.length - 1} more)` : '';
  return `${prefix}${where}: ${first.message}${more}`;
}
