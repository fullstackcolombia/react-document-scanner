/** Data model of the engine. Kept apart from the interface so it can be used headless. */

export type ScanFilter = 'original' | 'color' | 'gray' | 'bw';

/** Clockwise rotation applied to the finished page. */
export type Rotation = 0 | 90 | 180 | 270;

export interface Point {
  x: number;
  y: number;
}

/** Top-left, top-right, bottom-right, bottom-left, in pixels of the original photo. */
export type Quad = [Point, Point, Point, Point];

/** A scanned page. Editing is non-destructive: the result is computed from these fields. */
export interface ScanPage {
  id: string;
  /** Original photo, already upright according to its EXIF data. */
  source: Blob;
  width: number;
  height: number;
  /** `null` keeps the whole photo. */
  corners: Quad | null;
  rotation: Rotation;
  filter: ScanFilter;
}

export interface ImageOptions {
  /** Default `image/jpeg`. */
  type?: 'image/jpeg' | 'image/png' | 'image/webp';
  /** From 0 to 1, default 0.9. */
  quality?: number;
  /** Longest side of the result in pixels, default 2480. Pages are never enlarged. */
  maxSize?: number;
}

export interface PdfOptions {
  /** `auto` (default) follows the proportion of each page. */
  pageSize?: 'auto' | 'a4' | 'letter';
  /** Blank margin in points (1/72 inch), default 0. */
  margin?: number;
  quality?: number;
  maxSize?: number;
  title?: string;
}

/** Finds the sheet in a frame; corners are in pixels of that frame. */
export type Detector = (frame: ImageData) => Quad | null | Promise<Quad | null>;

/** The part of `ImageData` the pixel algorithms need, so they also run without a canvas. */
export type Raster = Pick<ImageData, 'data' | 'width' | 'height'>;
