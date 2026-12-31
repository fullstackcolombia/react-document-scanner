// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DocumentScanner } from '../src';

afterEach(cleanup);

describe('<DocumentScanner>', () => {
  it('keeps its own class next to the one it receives', () => {
    const { container } = render(<DocumentScanner className="mine" />);
    expect(container.querySelector('.rds-root.mine')).not.toBeNull();
  });
});
