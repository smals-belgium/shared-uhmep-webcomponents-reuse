import { decodeBase64Url, decodeJwtPayload } from './jwt';

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

describe('decodeBase64Url', () => {
  it('shouldDecodeUnpaddedValue_whenLengthIsNotMultipleOfFour', () => {
    expect(decodeBase64Url(toBase64Url('ab'))).toBe('ab');
  });

  it('shouldDecodeUrlSafeAlphabet_whenValueContainsDashAndUnderscore', () => {
    const original = '??>>~~';
    const encoded = toBase64Url(original);

    expect(encoded).toMatch(/[-_]/);
    expect(decodeBase64Url(encoded)).toBe(original);
  });

  it('shouldDecodeMultiByteCharacters_whenPayloadIsUtf8', () => {
    expect(decodeBase64Url(toBase64Url('Zoë – Hélène'))).toBe('Zoë – Hélène');
  });
});

describe('decodeJwtPayload', () => {
  it('shouldReturnParsedPayload_whenTokenIsWellFormed', () => {
    const token = `${toBase64Url('{"alg":"none"}')}.${toBase64Url('{"iss":"issuer","name":"Zoë"}')}.signature`;

    expect(decodeJwtPayload<{ iss: string; name: string }>(token)).toEqual({ iss: 'issuer', name: 'Zoë' });
  });

  it('shouldThrow_whenTokenHasNoPayloadSegment', () => {
    expect(() => decodeJwtPayload('not-a-jwt')).toThrow();
  });
});
