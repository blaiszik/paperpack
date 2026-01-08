/**
 * DOI Validation Utilities for Paperpack
 *
 * Provides functions to validate DOI format and optionally verify
 * existence via the CrossRef API.
 */

// Simple in-memory cache for DOI lookups
const doiCache = new Map<string, DOIValidationResult>();

/**
 * Result of DOI validation
 */
export interface DOIValidationResult {
  valid: boolean;
  doi: string;
  formatValid: boolean;
  exists?: boolean;
  metadata?: DOIMetadata;
  error?: string;
  cached?: boolean;
}

/**
 * Metadata returned from CrossRef API
 */
export interface DOIMetadata {
  title?: string;
  authors?: string[];
  published?: string;
  journal?: string;
  publisher?: string;
  type?: string;
  url?: string;
}

/**
 * Options for DOI validation
 */
export interface ValidateDOIOptions {
  /** Check if DOI exists via CrossRef API (default: false) */
  checkExists?: boolean;
  /** Use cached results if available (default: true) */
  useCache?: boolean;
  /** Timeout for API requests in ms (default: 5000) */
  timeout?: number;
}

/**
 * DOI format regex
 * Matches: 10.XXXX/suffix where XXXX is 4+ digits
 * Examples: 10.1038/nature12373, 10.1126/science.1157784
 */
const DOI_REGEX = /^10\.\d{4,}\/[^\s]+$/;

/**
 * Validates a DOI string format and optionally checks existence via CrossRef API.
 *
 * @param doi - The DOI string to validate
 * @param options - Validation options
 * @returns Promise<DOIValidationResult> - Validation result with optional metadata
 *
 * @example
 * // Basic format validation
 * const result = await validateDOI('10.1038/nature12373');
 * console.log(result.valid); // true
 *
 * @example
 * // With existence check
 * const result = await validateDOI('10.1038/nature12373', { checkExists: true });
 * console.log(result.metadata?.title); // "The structure of..."
 */
export async function validateDOI(
  doi: string,
  options: ValidateDOIOptions = {}
): Promise<DOIValidationResult> {
  const { checkExists = false, useCache = true, timeout = 5000 } = options;

  // Normalize DOI (trim whitespace, remove doi: prefix if present)
  const normalizedDoi = normalizeDOI(doi);

  // Check cache first
  if (useCache && doiCache.has(normalizedDoi)) {
    const cached = doiCache.get(normalizedDoi)!;
    return { ...cached, cached: true };
  }

  // Validate format
  const formatValid = DOI_REGEX.test(normalizedDoi);

  if (!formatValid) {
    const result: DOIValidationResult = {
      valid: false,
      doi: normalizedDoi,
      formatValid: false,
      error: 'Invalid DOI format. Expected: 10.XXXX/suffix',
    };
    return result;
  }

  // If only format validation requested, return early
  if (!checkExists) {
    const result: DOIValidationResult = {
      valid: true,
      doi: normalizedDoi,
      formatValid: true,
    };
    if (useCache) {
      doiCache.set(normalizedDoi, result);
    }
    return result;
  }

  // Check existence via CrossRef API
  try {
    const metadata = await fetchDOIMetadata(normalizedDoi, timeout);
    const result: DOIValidationResult = {
      valid: true,
      doi: normalizedDoi,
      formatValid: true,
      exists: true,
      metadata,
    };
    if (useCache) {
      doiCache.set(normalizedDoi, result);
    }
    return result;
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';

    // DOI format is valid but couldn't verify existence
    const result: DOIValidationResult = {
      valid: true, // Format is still valid
      doi: normalizedDoi,
      formatValid: true,
      exists: false,
      error: `Could not verify DOI existence: ${errorMessage}`,
    };
    return result;
  }
}

/**
 * Normalize a DOI string by trimming whitespace and removing common prefixes
 */
export function normalizeDOI(doi: string): string {
  let normalized = doi.trim();

  // Remove common prefixes
  const prefixes = [
    'doi:',
    'DOI:',
    'https://doi.org/',
    'http://doi.org/',
    'https://dx.doi.org/',
    'http://dx.doi.org/',
  ];

  for (const prefix of prefixes) {
    if (normalized.startsWith(prefix)) {
      normalized = normalized.slice(prefix.length);
      break;
    }
  }

  return normalized.trim();
}

/**
 * Check if a string is a valid DOI format (synchronous, no API call)
 */
export function isValidDOIFormat(doi: string): boolean {
  return DOI_REGEX.test(normalizeDOI(doi));
}

/**
 * Fetch DOI metadata from CrossRef API
 */
async function fetchDOIMetadata(
  doi: string,
  timeout: number
): Promise<DOIMetadata> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(`https://api.crossref.org/works/${doi}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Paperpack/1.0 (https://github.com/blaiszik/paperpack)',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('DOI not found in CrossRef');
      }
      throw new Error(`CrossRef API error: ${response.status}`);
    }

    const data = await response.json();
    const work = data.message;

    return {
      title: work.title?.[0],
      authors: work.author?.map(
        (a: { given?: string; family?: string }) =>
          `${a.given || ''} ${a.family || ''}`.trim()
      ),
      published: work.published?.['date-parts']?.[0]?.join('-'),
      journal: work['container-title']?.[0],
      publisher: work.publisher,
      type: work.type,
      url: work.URL,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Clear the DOI cache
 */
export function clearDOICache(): void {
  doiCache.clear();
}

/**
 * Get the current cache size
 */
export function getDOICacheSize(): number {
  return doiCache.size;
}
