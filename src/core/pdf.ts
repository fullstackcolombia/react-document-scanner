/**
 * Minimal PDF writer (DS-05): one JPEG per page, embedded as is through DCTDecode, which keeps
 * the library free of dependencies.
 */
import { DocumentScannerError } from './errors';
import type { PdfOptions } from './types';

export interface PdfImage {
  jpeg: Uint8Array;
  width: number;
  height: number;
}

/** Sizes in points. */
const PAPER = { a4: [595.28, 841.89], letter: [612, 792] } as const;

const round = (value: number) => Number(value.toFixed(2));

/** Page box and the rectangle of the image inside it. */
function layout({ width, height }: PdfImage, pageSize: 'auto' | 'a4' | 'letter', margin: number) {
  if (pageSize === 'auto') {
    const scale = PAPER.a4[1] / Math.max(width, height);
    const w = width * scale;
    const h = height * scale;
    return { page: [w + 2 * margin, h + 2 * margin], x: margin, y: margin, w, h };
  }
  const [short, long] = PAPER[pageSize];
  const page = width > height ? [long, short] : [short, long];
  const scale = Math.min((page[0]! - 2 * margin) / width, (page[1]! - 2 * margin) / height);
  if (scale <= 0) {
    throw new DocumentScannerError('export-failed', 'The margin leaves no room for the page.');
  }
  const w = width * scale;
  const h = height * scale;
  return { page, x: (page[0]! - w) / 2, y: (page[1]! - h) / 2, w, h };
}

/** PDF text string in UTF-16BE with byte order mark, so accents survive. */
function textString(text: string): string {
  const units = Array.from({ length: text.length }, (_, i) =>
    text.charCodeAt(i).toString(16).padStart(4, '0'),
  );
  return `<FEFF${units.join('').toUpperCase()}>`;
}

/** Bytes of a PDF with one page per image. */
export function buildPdf(
  images: PdfImage[],
  { pageSize = 'auto', margin = 0, title }: PdfOptions = {},
): Uint8Array<ArrayBuffer> {
  if (images.length === 0) {
    throw new DocumentScannerError('export-failed', 'A PDF needs at least one page.');
  }
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, dictionary: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${dictionary}\n`);
    if (stream) {
      write('stream\n');
      write(stream);
      write('\nendstream\n');
    }
    write('endobj\n');
  };

  // Objects: 1 catalog, 2 page tree, 3 information, then page, content and image per page.
  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = images.map((_, i) => `${4 + i * 3} 0 R`).join(' ');
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`);
  object(3, `<< ${title ? `/Title ${textString(title)}` : ''} >>`);
  images.forEach((image, i) => {
    const id = 4 + i * 3;
    const { page, x, y, w, h } = layout(image, pageSize, Math.max(0, margin));
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${round(page[0]!)} ${round(page[1]!)}] ` +
        `/Resources << /XObject << /Im ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    const content = encoder.encode(
      `q ${round(w)} 0 0 ${round(h)} ${round(x)} ${round(y)} cm /Im Do Q`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
        `/Length ${image.jpeg.length} >>`,
      image.jpeg,
    );
  });

  const xref = length;
  const size = offsets.length;
  write(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++) write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const file = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    file.set(chunk, at);
    at += chunk.length;
  }
  return file;
}
