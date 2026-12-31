# react-document-scanner 📄

**A complete document scanner for React.** Point the camera at a sheet or pick a photo: the page is
found, flattened and cleaned in the browser. Review it, add more pages and get images or a PDF.

[![npm version](https://img.shields.io/npm/v/@fullstackcolombia/react-document-scanner)](https://www.npmjs.com/package/@fullstackcolombia/react-document-scanner)
[![license](https://img.shields.io/npm/l/@fullstackcolombia/react-document-scanner)](https://www.npmjs.com/package/@fullstackcolombia/react-document-scanner)
![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)
![React](https://img.shields.io/badge/React-18%20%7C%2019-61dafb)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)

![Camera view with the detected sheet outlined, ready to take the picture](https://unpkg.com/@fullstackcolombia/react-document-scanner@0.1.0/docs/preview.png)

MIT licensed. No account, no watermark, no runtime dependencies. Nothing is uploaded: every step
runs on the device.
Documentación en español: [README.es.md](https://github.com/fullstackcolombia/react-document-scanner/blob/main/README.es.md)

## 🎮 DEMO

Try it in your browser: **[probar-plugins.vercel.app/react-document-scanner](https://probar-plugins.vercel.app/react-document-scanner)**

## 📚 Contents

- [DEMO](#-demo)
- [Features](#-features)
- [Installation](#-installation)
- [Quick start](#-quick-start)
- [How it works](#-how-it-works)
- [Usage examples](#-usage-examples)
- [Next.js](#-nextjs-app-router)
- [API reference](#-api-reference)
- [Saving and reopening pages](#-saving-and-reopening-pages)
- [Privacy](#-privacy)
- [Theming](#-theming)
- [Languages](#-languages)
- [Keyboard and accessibility](#-keyboard-and-accessibility)
- [Limits](#-limits)
- [Troubleshooting](#-troubleshooting)
- [Migrating from react-webcam](#-migrating-from-react-webcam)

## ✨ Features

- 📷 **Live camera** with the sheet outlined, camera switching and flashlight where the device has one
- 🎯 **Automatic page detection** in plain JavaScript: no OpenCV, no WebAssembly, no model to download
- 📐 **Perspective correction**, with draggable corners and a magnifier to fix them by hand
- 🧹 **Clean-up filters** that remove shadows: color, grayscale, black and white, or the original
- 📑 **Multiple pages**: reorder, rotate, retake, delete and undo
- 🧾 **PDF or images**, in A4, Letter or the size of each page
- 🖼️ **Camera optional**: choose, drop or paste images, also when the camera is blocked
- ♻️ **Non-destructive**: each page keeps its photo, corners and filter, so it can be edited again later
- 🤳 **Photo mode** when all you need is a camera
- ⌨️ **Keyboard and screen reader support**, light and dark themes, English and Spanish
- ⚡ **SSR safe**, written in TypeScript, for React 18 and 19

**Common uses:** receipts and expense reports, signed contracts, identity documents in sign-up
forms, delivery notes, and any upload field that receives crooked phone photos.

## 📦 Installation

```bash
npm install @fullstackcolombia/react-document-scanner
```

```bash
yarn add @fullstackcolombia/react-document-scanner
```

```bash
pnpm add @fullstackcolombia/react-document-scanner
```

Then import the stylesheet **once** in your app, for example in `main.tsx` or `app/layout.tsx`:

```tsx
import '@fullstackcolombia/react-document-scanner/styles.css';
```

You do not need Tailwind or any other CSS framework.

> **HTTPS is required for the camera.** Browsers only allow it on secure pages; `localhost` counts as
> secure. Without it, people can still choose images.

## 🚀 Quick start

```tsx
import { createPdf, DocumentScanner } from '@fullstackcolombia/react-document-scanner';
import '@fullstackcolombia/react-document-scanner/styles.css';

export function ScanDocument() {
  return (
    <DocumentScanner
      onSave={async (pages) => {
        const pdf = await createPdf(pages, { pageSize: 'a4' });
        console.log(pdf); // a Blob, ready to upload
      }}
    />
  );
}
```

That is a full scanner: camera, detection, corner adjustment, filters, page list and a Save button.

## 🔍 How it works

1. **Capture.** The sheet is outlined on the live video. Taking the picture keeps the whole photo.
2. **Adjust.** If the sheet was not found, the corner editor opens. If it was, the camera stays open for
   the next page and the corners are one tap away.
3. **Review.** Pages can be filtered, rotated, reordered, retaken or deleted.
4. **Export.** `createPdf`, `renderPage` or the ref methods compute the final files.

Pages are plain objects with the original photo and its settings. The result is only computed when you
ask for it, so changing a filter or a corner never loses quality.

## 📖 Usage examples

Every example assumes that the stylesheet is already imported.

### 1. Upload a PDF

Return a promise from `onSave` and the Save button stays disabled until it finishes. If it rejects, the
component shows an error message and calls `onError`.

```tsx
import { createPdf, DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function UploadPdf() {
  return (
    <DocumentScanner
      onSave={async (pages) => {
        const body = new FormData();
        const pdf = await createPdf(pages, { pageSize: 'letter', margin: 18, title: 'Contract' });
        body.append('file', pdf, 'contract.pdf');

        const response = await fetch('/api/documents', { method: 'POST', body });
        if (!response.ok) throw new Error('Upload failed');
      }}
    />
  );
}
```

### 2. One receipt, as an image

With `maxPages={1}` the page is shown as soon as it is taken, and it can still be retaken.

```tsx
import { useState } from 'react';
import { DocumentScanner, renderPage } from '@fullstackcolombia/react-document-scanner';

export function ReceiptField() {
  const [receipt, setReceipt] = useState<File | null>(null);

  return (
    <>
      <DocumentScanner
        maxPages={1}
        defaultFilter="gray"
        onSave={async ([page]) => {
          if (!page) return;
          const image = await renderPage(page, { maxSize: 1600, quality: 0.85 });
          setReceipt(new File([image], 'receipt.jpg', { type: image.type }));
        }}
      />
      {receipt && <p>{Math.round(receipt.size / 1024)} kB ready to send</p>}
    </>
  );
}
```

### 3. Open the scanner in a dialog

`onCancel` adds a Close button. The camera is turned off when the component is closed or unmounted.

```tsx
import { useEffect, useRef, useState } from 'react';
import { DocumentScanner, type ScanPage } from '@fullstackcolombia/react-document-scanner';

export function ScanDialog({ onScan }: { onScan: (pages: ScanPage[]) => void }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Scan document
      </button>
      {open && (
        <dialog ref={dialog} onClose={() => setOpen(false)} style={{ width: 'min(100%, 640px)' }}>
          <DocumentScanner
            autoStart
            style={{ height: '80vh' }}
            onCancel={() => setOpen(false)}
            onSave={(pages) => {
              onScan(pages);
              setOpen(false);
            }}
          />
        </dialog>
      )}
    </>
  );
}
```

### 4. Hands-free capture

The picture is taken when the sheet stays still, after a countdown that can be cancelled. The same sheet
is not taken twice: it has to leave the picture first.

```tsx
import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function BatchScanner() {
  return (
    <DocumentScanner
      autoStart
      autoCapture
      maxPages={20}
      onSave={(pages) => console.log(`${pages.length} pages`)}
    />
  );
}
```

### 5. Control the pages from your own state

Use `value` and `onChange` as in any other React input.

```tsx
import { useState } from 'react';
import { DocumentScanner, type ScanPage } from '@fullstackcolombia/react-document-scanner';

export function ControlledScanner() {
  const [pages, setPages] = useState<ScanPage[]>([]);

  return (
    <>
      <p>{pages.length} pages</p>
      <button type="button" onClick={() => setPages([])}>
        Start again
      </button>
      <DocumentScanner value={pages} onChange={setPages} />
    </>
  );
}
```

### 6. A simple camera

`mode="photo"` takes plain pictures: no detection, no corners and no filter by default.

```tsx
import { DocumentScanner, renderPage } from '@fullstackcolombia/react-document-scanner';

export function ProfilePhoto({ onPhoto }: { onPhoto: (photo: Blob) => void }) {
  return (
    <DocumentScanner
      mode="photo"
      facingMode="user"
      maxPages={1}
      filters={['original']}
      onSave={async ([page]) => {
        if (page) onPhoto(await renderPage(page, { maxSize: 800 }));
      }}
    />
  );
}
```

### 7. Use your own buttons

```tsx
import { useRef } from 'react';
import {
  DocumentScanner,
  type DocumentScannerHandle,
} from '@fullstackcolombia/react-document-scanner';

export function OwnButtons() {
  const scanner = useRef<DocumentScannerHandle>(null);

  async function openPdf() {
    if (!scanner.current?.getPages().length) return;
    const pdf = await scanner.current.toPdf({ pageSize: 'a4' });
    window.open(URL.createObjectURL(pdf));
  }

  return (
    <>
      <button type="button" onClick={() => scanner.current?.startCamera().catch(() => {})}>
        Open camera
      </button>
      <button type="button" onClick={() => scanner.current?.clear()}>
        Clear
      </button>
      <button type="button" onClick={openPdf}>
        Open PDF
      </button>
      <DocumentScanner ref={scanner} />
    </>
  );
}
```

### 8. Images only, without the camera

```tsx
import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function StraightenPhotos() {
  return (
    <DocumentScanner
      sources={['file']}
      filters={['color', 'bw']}
      onSave={(pages) => console.log(pages)}
    />
  );
}
```

### 9. Straighten a photo without showing anything

The engine works without the component, for example behind an existing upload field.

```tsx
import { createPage, renderPage } from '@fullstackcolombia/react-document-scanner';

export function CleanUpload({ onFile }: { onFile: (file: Blob) => void }) {
  return (
    <input
      type="file"
      accept="image/*"
      onChange={async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const page = await createPage(file, { filter: 'color' });
        // `corners` is null when no sheet was found: keep the photo as it came.
        onFile(page.corners ? await renderPage(page) : file);
      }}
    />
  );
}
```

### 10. React to errors

Branch on `code`, not on the message. The component already shows a message to the user.

```tsx
import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function TrackedScanner() {
  return (
    <DocumentScanner
      onError={(error) => {
        if (error.code === 'permission-denied') console.info('The user blocked the camera');
        else console.error(error.code, error.cause);
      }}
    />
  );
}
```

### 11. Plug in another detector

`detector` receives a small frame and returns the four corners in pixels of that frame, or `null`. It is
called several times per second on the live video and once more on the picture taken.

```tsx
import {
  detectDocument,
  DocumentScanner,
  type Detector,
} from '@fullstackcolombia/react-document-scanner';

// Ask your own service or model first, then fall back to the built-in detector.
const detector: Detector = async (frame) => {
  const corners = await myModel(frame);
  return corners ?? detectDocument(frame);
};

const myModel: Detector = () => null;

export function CustomDetector() {
  return <DocumentScanner detector={detector} />;
}
```

## ▲ Next.js (App Router)

Import the stylesheet in the root layout:

```tsx
// app/layout.tsx
import type { ReactNode } from 'react';
import '@fullstackcolombia/react-document-scanner/styles.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Then use the scanner from a client component, because `onSave` is a function:

```tsx
// app/scan/page.tsx
'use client';

import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export default function ScanPage() {
  return <DocumentScanner onSave={(pages) => console.log(pages.length)} />;
}
```

You do not need `dynamic(..., { ssr: false })`. If your site sends a `Permissions-Policy` header, it must
allow the camera: `camera=(self)`.

## 📋 API reference

### `<DocumentScanner>` props

| Prop | Type | Default | Description |
|---|---|---|---|
| `mode` | `'document' \| 'photo'` | `'document'` | `photo` takes plain pictures, without detection or corners |
| `value` | `ScanPage[]` | – | Pages, controlled |
| `defaultValue` | `ScanPage[]` | – | Initial pages, uncontrolled |
| `onChange` | `(pages) => void` | – | Called when an action that changes the pages finishes |
| `onSave` | `(pages) => void \| Promise<void>` | – | Adds the Save button |
| `onCancel` | `() => void` | – | Adds the Close button |
| `onError` | `(error: DocumentScannerError) => void` | – | Called for every failure |
| `maxPages` | `number` | no limit | `1` goes straight to the page taken |
| `sources` | `('camera' \| 'file')[]` | both | Ways of adding pages |
| `autoStart` | `boolean` | `false` | Asks for the camera on mount instead of on a click |
| `autoCapture` | `boolean` | `false` | Takes the picture when the sheet stays still |
| `facingMode` | `'environment' \| 'user'` | `'environment'` | Preferred camera |
| `filters` | `ScanFilter[]` | all four | Filters offered, in this order. With one, the choice is hidden |
| `defaultFilter` | `ScanFilter` | `'color'` | `'original'` in `photo` mode |
| `detector` | `Detector` | built-in | Replaces the page detector |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'light'` | `auto` follows the system |
| `locale` | `'en' \| 'es'` | `'en'` | Interface language |
| `labels` | `Partial<Labels>` | – | Replaces any text |
| `readOnly` | `boolean` | `false` | Shows the pages without editing |
| `className` | `string` | – | Added to the root element |
| `style` | `CSSProperties` | – | Applied to the root element |

In controlled mode, to **reject** a change reported by `onChange`, pass a new array. Keeping the same one
means that the update is still on its way, so that quick captures are not lost.

### Ref methods

| Method | Returns | Description |
|---|---|---|
| `startCamera()` | `Promise<void>` | Opens the camera. Rejects with a `DocumentScannerError` |
| `stopCamera()` | `void` | Turns the camera off |
| `capture()` | `Promise<ScanPage>` | Takes a picture and adds it |
| `addFiles(files)` | `Promise<ScanPage[]>` | Adds images; the unreadable ones go to `onError` |
| `getPages()` | `ScanPage[]` | Current pages |
| `toBlobs(options?)` | `Promise<Blob[]>` | One image per page |
| `toPdf(options?)` | `Promise<Blob>` | One PDF. Rejects if there are no pages |
| `clear()` | `void` | Removes every page |

### Functions

| Function | Returns | Description |
|---|---|---|
| `createPage(blob, { detect?, filter?, detector? })` | `Promise<ScanPage>` | Turns a photo into a page and finds the sheet |
| `renderPage(page, options?)` | `Promise<Blob>` | Final image of a page |
| `createPdf(pages, options?)` | `Promise<Blob>` | PDF with one page each |
| `detectDocument(imageData)` | `Quad \| null` | Corners of the sheet. Does not need a browser |

### `ImageOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `type` | `'image/jpeg' \| 'image/png' \| 'image/webp'` | `'image/jpeg'` | File format |
| `quality` | `number` | `0.9` | From 0 to 1, for JPEG and WebP |
| `maxSize` | `number` | `2480` | Longest side in pixels. Pages are never enlarged |

### `PdfOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `pageSize` | `'auto' \| 'a4' \| 'letter'` | `'auto'` | `auto` follows the proportion of each page |
| `margin` | `number` | `0` | Blank margin in points (72 per inch) |
| `quality` | `number` | `0.9` | JPEG quality of the pages |
| `maxSize` | `number` | `2480` | Longest side of each page in pixels |
| `title` | `string` | – | Title of the document |

### Types

| Type | Description |
|---|---|
| `ScanPage` | `{ id, source, width, height, corners, rotation, filter }`, see [below](#-saving-and-reopening-pages) |
| `ScanFilter` | `'original' \| 'color' \| 'gray' \| 'bw'` |
| `Quad` | Four `Point`s: top left, top right, bottom right, bottom left |
| `Rotation` | `0 \| 90 \| 180 \| 270` |
| `Detector` | `(frame: ImageData) => Quad \| null \| Promise<Quad \| null>` |
| `DocumentScannerHandle` | The ref methods |

`DocumentScannerProps`, `ImageOptions`, `PdfOptions`, `Point`, `ScanSource`, `Labels` and
`DocumentScannerErrorCode` are exported too.

### Error codes

`DocumentScannerError` extends `Error` and adds `code` and, when there is one, the original `cause`.

| Code | Meaning |
|---|---|
| `insecure-context` | The page is not served over HTTPS |
| `unsupported` | The browser lacks a required feature |
| `permission-denied` | The user or a policy blocked the camera |
| `camera-not-found` | There is no camera |
| `camera-in-use` | Another application is using it |
| `camera-failed` | The camera stopped or was disconnected |
| `camera-not-ready` | `capture()` was called before there was a picture |
| `invalid-file` | A file is not a readable image |
| `max-pages` | The page limit was reached |
| `detector-failed` | A custom `detector` threw |
| `export-failed` | An image or PDF could not be generated, or `onSave` rejected |

## 💾 Saving and reopening pages

A finished PDF cannot be edited, but pages can. Store them and pass them back in `defaultValue` or `value`
to move a corner or change a filter later.

`source` is a `Blob`, so `JSON.stringify` does not include it. IndexedDB stores pages as they are; for a
server, send the photo and the settings separately:

```tsx
import { useEffect, useState } from 'react';
import { DocumentScanner, type ScanPage } from '@fullstackcolombia/react-document-scanner';

type StoredPage = Omit<ScanPage, 'source'> & { photoUrl: string };

async function save(pages: ScanPage[]) {
  const body = new FormData();
  body.append('pages', JSON.stringify(pages.map(({ source: _photo, ...settings }) => settings)));
  pages.forEach((page) => body.append(page.id, page.source, `${page.id}.jpg`));
  await fetch('/api/scans', { method: 'POST', body });
}

async function load(stored: StoredPage[]): Promise<ScanPage[]> {
  return Promise.all(
    stored.map(async ({ photoUrl, ...settings }) => ({
      ...settings,
      source: await (await fetch(photoUrl)).blob(),
    })),
  );
}

export function EditScan({ stored }: { stored: StoredPage[] }) {
  const [pages, setPages] = useState<ScanPage[]>();
  useEffect(() => {
    void load(stored).then(setPages);
  }, [stored]);

  return pages ? <DocumentScanner defaultValue={pages} onSave={save} /> : <p>Loading…</p>;
}
```

`corners` are in pixels of `source`, so store the photo without resizing it.

## 🔒 Privacy

- Detection, correction and PDF generation run in the browser. The library makes no network requests.
- Page photos carry no EXIF data, so the location saved by phones is not in `source` nor in the results.
- `source` is the **whole photo**, including what surrounds the sheet. If you only need the document, upload
  the output of `renderPage` or `createPdf` instead.
- The camera is turned off when leaving the capture step, closing the component or hiding the tab.

## 🎨 Theming

Use `theme="dark"` or `theme="auto"`, and override the variables to match your brand:

```css
.my-scanner {
  --rds-accent: #0f766e;
  --rds-radius: 4px;
}
```

```tsx
import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function BrandedScanner() {
  return <DocumentScanner className="my-scanner" theme="auto" />;
}
```

| Variable | Light default | Used for |
|---|---|---|
| `--rds-bg` | `#ffffff` | Background |
| `--rds-surface` | `#f6f8fa` | Buttons and thumbnails |
| `--rds-fg` | `#1f2328` | Text |
| `--rds-muted` | `#59636e` | Secondary text |
| `--rds-border` | `#d0d7de` | Borders |
| `--rds-accent` | `#1d4ed8` | Main button, outline, selection and focus |
| `--rds-accent-fg` | `#ffffff` | Text over the accent color |
| `--rds-danger` | `#b42318` | Errors |
| `--rds-warning` | `#92400e` | "Sheet not detected" mark |
| `--rds-warning-fg` | `#ffffff` | Text over the mark |
| `--rds-hud-bg` | `rgb(0 0 0 / 66%)` | Controls over the video |
| `--rds-hud-fg` | `#ffffff` | Text of those controls |
| `--rds-radius` | `10px` | Rounded corners |
| `--rds-gap` | `8px` | Space between elements |

![Page review in the dark theme, with the cleaned document, filters and actions](https://unpkg.com/@fullstackcolombia/react-document-scanner@0.1.0/docs/dark.png)

The layout follows the size of its container, not of the window. Without a height it takes the space it
needs; with one, the picture shrinks and the controls stay in view.

## 🌍 Languages

English is the default and Spanish is included with `locale="es"`. Replace any text with `labels`, or
translate all of them:

```tsx
import { DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function FrenchScanner() {
  return (
    <DocumentScanner
      labels={{ startCamera: 'Ouvrir la caméra', capture: 'Prendre la photo', save: 'Enregistrer' }}
    />
  );
}
```

Some texts have markers such as `{n}`, which are replaced by a number. The `Labels` type lists every key;
error messages use the error code as their key.

## ⌨ Keyboard and accessibility

| Key | Where | Action |
|---|---|---|
| `Tab`, `Enter`, `Space` | Everywhere | Move between controls and use them |
| Arrow keys | On a corner | Move it 1 pixel of the photo |
| `Shift` + arrow keys | On a corner | Move it 10 pixels |
| `Esc` | Corner editor | Undo the drag in progress, or leave without changes |
| `Ctrl`/`⌘` + `V` | Focus inside the component | Add the copied image |

- Every action has a button: dragging is never the only way.
- Focus follows each step, and nothing listens to the keyboard outside the component.
- Detected sheets, added pages, moves and corner positions are announced to screen readers.
- Text meets the WCAG AA contrast ratio in both themes.

## 📏 Limits

- **Detection needs a visible border.** White paper on a white table may not be found, nor a sheet whose edge
  touches the border of the picture. The corners can always be placed by hand.
- **There is no text recognition.** PDF pages are images, so their text cannot be selected or searched.
- **PDF files cannot be imported**, only images that the browser can read. HEIC photos work in Safari.
- **Proportions are computed from the perspective.** In some angles this is not possible and the page may come
  out slightly wider or narrower.
- **Curled pages stay curled**: the correction is for flat sheets.

## 🛠 Troubleshooting

| Problem | Solution |
|---|---|
| The component has no styles | Import `@fullstackcolombia/react-document-scanner/styles.css` once |
| "The camera only works over a secure connection" | Serve the page over HTTPS. A phone opening `http://192.168…` is not secure |
| The camera does not open inside an `<iframe>` | Add `allow="camera"` to the iframe |
| The camera was blocked | The browser does not ask again: allow it in the site settings, then use Try again |
| There is no flashlight button | The browser does not expose it for that camera |
| The file is too large | Lower `maxSize` or `quality` in the export options |
| The sheet is not detected | Use a darker or plain background and keep a margin around the sheet |
| `source` is missing after `JSON.stringify` | See [Saving and reopening pages](#-saving-and-reopening-pages) |

## 🔁 Migrating from react-webcam

| react-webcam | react-document-scanner |
|---|---|
| `<Webcam />` | `<DocumentScanner mode="photo" autoStart />` |
| `ref.getScreenshot()` | `await renderPage(await ref.capture())`, a `Blob` instead of a data URL |
| `videoConstraints={{ facingMode }}` | `facingMode` |
| `screenshotFormat`, `screenshotQuality` | `type` and `quality` in `renderPage` |
| `onUserMediaError` | `onError`, with a stable `code` |

There is no equivalent for audio, video recording or custom `videoConstraints`.

## 🤝 Contributing

Report bugs and suggest ideas in [GitHub issues](https://github.com/fullstackcolombia/react-document-scanner/issues).
To work on the code:

```bash
npm install
npm test
npm run build
```

## 📄 License

MIT © [FullStack Colombia](https://fullstackcolombia.com)

---

<div align="center">
  <p>Made with ❤️ by <a href="https://fullstackcolombia.com">FullStack Colombia</a></p>
  <p>Also by us: <a href="https://www.npmjs.com/package/@fullstackcolombia/react-image-markup">react-image-markup</a>, an image annotation editor for React · <a href="https://www.npmjs.com/package/@fullstackcolombia/roseselect">RoseSelector</a>, an azimuth and compass selector</p>
</div>
