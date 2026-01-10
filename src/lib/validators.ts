/**
 * DOI Validation Utility for Paperpack
 *
 * Validates DOI format and optionally verifies existence via CrossRef API.
 */

// Simple in-memory cache for API results
const doiCache = new Map<string, DOIValidationResult>();

export interface DOIMetadata {
  title: string;
  authors: string[];
  published: string;
  publisher: string;
  type: string;
  url: string;
}

export interface DOIValidationResult {
  valid: boolean;
  doi: string;
  formatValid: boolean;
  exists?: boolean;
  metadata?: DOIMetadata;
  error?: string;
}

export interface ValidateDOIOptions {
  checkExists?: boolean;
  timeout?: number;
}

// DOI format regex: 10.XXXX/suffix (where XXXX is 4+ digits)
const DOI_REGEX = /^10\.\d{4,}\/[^\s]+$/;

/**
 * Validates a DOI string format and optionally checks existence via CrossRef.
 *
 * @param doi - The DOI string to validate
 * @param options - Validation options
 * @returns Validation result with optional metadata
 *
 * @example
 * // Format validation only
 * const result = await validateDOI('10.1038/nature12373');
 *
 * @example
 * // With API verification
 * const result = await validateDOI('10.1038/nature12373', { checkExists: true });
 */
export async function validateDOI(
  doi: string,
  options: ValidateDOIOptions = {}
): Promise<DOIValidationResult> {
  const { checkExists = false, timeout = 10000 } = options;

  // Normalize DOI (trim whitespace, remove doi.org prefix if present)
  const normalizedDOI = normalizeDOI(doi);

  // Check format
  const formatValid = DOI_REGEX.test(normalizedDOI);

  if (!formatValid) {
    return {
      valid: false,
      doi: normalizedDOI,
      formatValid: false,
      error: 'Invalid DOI format. Expected: 10.XXXX/suffix',
    };
  }

  // If only format check requested, return early
  if (!checkExists) {
    return {
      valid: true,
      doi: normalizedDOI,
      formatValid: true,
    };
  }

  // Check cache first
  const cached = doiCache.get(normalizedDOI);
  if (cached) {
    return cached;
  }

  // Verify via CrossRef API
  try {
    const result = await fetchDOIMetadata(normalizedDOI, timeout);
    doiCache.set(normalizedDOI, result);
    return result;
  } catch (error) {
    const errorResult: DOIValidationResult = {
      valid: true, // Format is valid even if API fails
      doi: normalizedDOI,
      formatValid: true,
      exists: undefined,
      error: error instanceof Error ? error.message : 'API request failed',
    };
    return errorResult;
  }
}

/**
 * Normalizes a DOI by removing common prefixes and trimming whitespace.
 */
export function normalizeDOI(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:/i, '');
}

/**
 * Checks if a string is a valid DOI format (synchronous check, no API call).
 */
export function isValidDOIFormat(doi: string): boolean {
  return DOI_REGEX.test(normalizeDOI(doi));
}

/**
 * Fetches DOI metadata from CrossRef API.
 */
async function fetchDOIMetadata(
  doi: string,
  timeout: number
): Promise<DOIValidationResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
      {
        headers: {
          'User-Agent': 'Paperpack/1.0 (https://github.com/blaiszik/paperpack)',
        },
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);

    if (response.status === 404) {
      return {
        valid: false,
        doi,
        formatValid: true,
        exists: false,
        error: 'DOI not found in CrossRef',
      };
    }

    if (response.status === 429) {
      throw new Error('Rate limited by CrossRef API. Please retry later.');
    }

    if (!response.ok) {
      throw new Error(`CrossRef API error: ${response.status}`);
    }

    const data = await response.json();
    const work = data.message;

    const metadata: DOIMetadata = {
      title: work.title?.[0] || '',
      authors: (work.author || []).map(
        (a: { given?: string; family?: string }) =>
          [a.given, a.family].filter(Boolean).join(' ')
      ),
      published: work.published?.['date-parts']?.[0]?.join('-') || '',
      publisher: work.publisher || '',
      type: work.type || '',
      url: work.URL || `https://doi.org/${doi}`,
    };

    return {
      valid: true,
      doi,
      formatValid: true,
      exists: true,
      metadata,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Clears the DOI validation cache.
 */
export function clearDOICache(): void {
  doiCache.clear();
}

/**
 * Gets the current cache size.
 */
export function getDOICacheSize(): number {
  return doiCache.size;
}
