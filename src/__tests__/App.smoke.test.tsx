/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import App from '../App';

describe('App smoke', () => {
  it('mounts without crashing', () => {
    render(<App />);
    expect(document.body).toBeTruthy();
  });
});
