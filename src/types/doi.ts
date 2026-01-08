/**
 * DOI-related type definitions for Paperpack
 */

/**
 * A normalized DOI string (without prefix)
 * Example: "10.1038/nature12373"
 */
export type DOI = string;

/**
 * CrossRef work types
 * See: https://api.crossref.org/types
 */
export type CrossRefWorkType =
  | 'journal-article'
  | 'book-chapter'
  | 'book'
  | 'proceedings-article'
  | 'dataset'
  | 'report'
  | 'preprint'
  | 'posted-content'
  | 'other';

/**
 * Author information from CrossRef
 */
export interface CrossRefAuthor {
  given?: string;
  family?: string;
  name?: string; // For organizational authors
  ORCID?: string;
  affiliation?: Array<{ name: string }>;
}

/**
 * Full CrossRef work metadata
 */
export interface CrossRefWork {
  DOI: string;
  title: string[];
  author?: CrossRefAuthor[];
  published?: {
    'date-parts': number[][];
  };
  'container-title'?: string[];
  publisher?: string;
  type?: CrossRefWorkType;
  URL?: string;
  abstract?: string;
  subject?: string[];
  ISSN?: string[];
  ISBN?: string[];
  'reference-count'?: number;
  'is-referenced-by-count'?: number;
}

/**
 * CrossRef API response wrapper
 */
export interface CrossRefResponse<T> {
  status: string;
  'message-type': string;
  'message-version': string;
  message: T;
}
