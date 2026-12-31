/** Public types of `<DocumentScanner>`. */
import type { CSSProperties, Ref } from 'react';
import type { DocumentScannerError } from '../core/errors';
import type { Detector, ImageOptions, PdfOptions, ScanFilter, ScanPage } from '../core/types';
import type { Labels } from './labels';

export type ScanSource = 'camera' | 'file';

export interface DocumentScannerProps {
  /** `photo` takes plain pictures: no detection and no corners. Default `document`. */
  mode?: 'document' | 'photo';
  /**
   * Pages, controlled. A new array replaces what is shown; to reject a change reported by
   * `onChange`, pass a new array too: keeping the same one leaves the component assuming the
   * change is on its way, so that quick shots are not lost while the parent answers.
   */
  value?: ScanPage[];
  /** Initial pages, uncontrolled. */
  defaultValue?: ScanPage[];
  /** Called when an action that changes the pages finishes. */
  onChange?: (pages: ScanPage[]) => void;
  /** Without it there is no Save button. */
  onSave?: (pages: ScanPage[]) => void | Promise<void>;
  /** Without it there is no Close button. */
  onCancel?: () => void;
  onError?: (error: DocumentScannerError) => void;
  /** No limit by default. */
  maxPages?: number;
  /** Ways of adding pages. Default: both. */
  sources?: ScanSource[];
  /** Ask for the camera on mount instead of on a click. Default `false`. */
  autoStart?: boolean;
  /** Take the picture when the sheet stays still. Default `false`. */
  autoCapture?: boolean;
  /** Default `environment`, the rear camera. */
  facingMode?: 'environment' | 'user';
  filters?: ScanFilter[];
  /** Default `color` in `document` mode, `original` in `photo` mode. */
  defaultFilter?: ScanFilter;
  /** Replaces the built-in sheet detector. */
  detector?: Detector;
  theme?: 'light' | 'dark' | 'auto';
  locale?: 'en' | 'es';
  labels?: Partial<Labels>;
  /** Shows the pages without any way of changing them from the interface. */
  readOnly?: boolean;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<DocumentScannerHandle>;
}

/**
 * Methods reached through `ref`. They change the pages but do not move the interface: the
 * review of corners only opens after shots and imports made by the user (or by `autoCapture`).
 */
export interface DocumentScannerHandle {
  startCamera(): Promise<void>;
  stopCamera(): void;
  capture(): Promise<ScanPage>;
  addFiles(files: Iterable<Blob>): Promise<ScanPage[]>;
  getPages(): ScanPage[];
  toBlobs(options?: ImageOptions): Promise<Blob[]>;
  toPdf(options?: PdfOptions): Promise<Blob>;
  clear(): void;
}
