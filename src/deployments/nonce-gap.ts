export function findNonceGap(nonces: number[]): number | null {
  const ordered = [...new Set(nonces)].sort((left, right) => left - right);

  for (let index = 0; index < ordered.length - 1; index += 1) {
    if ((ordered[index + 1] - ordered[index]) > 1) {
      return ordered[index] + 1;
    }
  }

  return null;
}
