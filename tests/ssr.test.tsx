import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DocumentScanner } from '../src';

describe('server rendering', () => {
  it('renders without a DOM', () => {
    expect(typeof window).toBe('undefined');
    expect(renderToString(<DocumentScanner />)).toContain('rds-root');
  });
});
