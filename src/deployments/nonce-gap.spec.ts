import { findNonceGap } from './nonce-gap';

describe('findNonceGap', () => {
  it('returns the first gap in an ordered nonce stream', () => {
    expect(findNonceGap([4, 5, 7, 8])).toBe(6);
  });

  it('returns the first gap even when input is unsorted', () => {
    expect(findNonceGap([10, 8, 9, 12])).toBe(11);
  });

  it('returns null when no gap exists', () => {
    expect(findNonceGap([1, 2, 3, 4])).toBeNull();
  });

  it('ignores duplicate values while searching for the next gap', () => {
    expect(findNonceGap([3, 3, 4, 6])).toBe(5);
  });

  it('returns null for a single active nonce', () => {
    expect(findNonceGap([9])).toBeNull();
  });
});
