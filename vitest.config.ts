/**
 * Stylesheets are processed in tests so that the layout rules jsdom cannot
 * apply can still be asserted on their text.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { css: { include: /\.css/ } } });
