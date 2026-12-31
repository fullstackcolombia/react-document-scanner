# react-document-scanner 📄

Escáner de documentos completo para React: toma una foto con la cámara o elige una imagen, encuentra la
hoja, la endereza, quita las sombras y entrega imágenes o un PDF de varias páginas. Todo ocurre en el
navegador, sin dependencias y sin enviar nada a un servidor.

[English, with the full reference](./README.md)

![Vista de la cámara con la hoja detectada](https://unpkg.com/@fullstackcolombia/react-document-scanner@0.1.0/docs/preview.png)

## DEMO

Pruébalo en tu navegador: **[probar-plugins.vercel.app/react-document-scanner](https://probar-plugins.vercel.app/react-document-scanner)**

## Instalación

```bash
npm install @fullstackcolombia/react-document-scanner
```

Importa los estilos una sola vez en tu aplicación:

```tsx
import '@fullstackcolombia/react-document-scanner/styles.css';
```

La cámara exige HTTPS (`localhost` también sirve). Sin cámara o sin permiso, se pueden elegir imágenes.

## Inicio rápido

```tsx
import { createPdf, DocumentScanner } from '@fullstackcolombia/react-document-scanner';

export function EscanearDocumento() {
  return (
    <DocumentScanner
      locale="es"
      onSave={async (paginas) => {
        const pdf = await createPdf(paginas, { pageSize: 'letter', title: 'Cotización' });
        console.log(pdf); // Blob listo para subir
      }}
    />
  );
}
```

## Usos frecuentes

**Una sola factura o tirilla, como imagen:**

```tsx
import { DocumentScanner, renderPage } from '@fullstackcolombia/react-document-scanner';

export function CampoFactura({ onImagen }: { onImagen: (imagen: Blob) => void }) {
  return (
    <DocumentScanner
      locale="es"
      maxPages={1}
      onSave={async ([pagina]) => {
        if (pagina) onImagen(await renderPage(pagina, { maxSize: 1600 }));
      }}
    />
  );
}
```

**Cámara simple, sin detección de hojas:** `<DocumentScanner locale="es" mode="photo" maxPages={1} />`

**Disparo automático cuando la hoja queda quieta:** `<DocumentScanner locale="es" autoStart autoCapture />`

**Enderezar una foto sin mostrar nada:** `createPage(archivo)` y luego `renderPage(pagina)`.

## Ten en cuenta

- La hoja necesita un borde visible. Si no se detecta, las esquinas se ubican a mano.
- No hay reconocimiento de texto: las páginas del PDF son imágenes.
- `pagina.source` es la foto completa. Si solo necesitas el documento, sube el resultado de `renderPage` o
  `createPdf`.

La referencia de props, métodos, errores, temas y teclado está en el [README en inglés](./README.md).

## Licencia

MIT © [FullStack Colombia](https://fullstackcolombia.com)
