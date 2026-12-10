export function decodeBase64Url(value: string): string {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(padded), char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeJwtPayload<T>(token: string): T {
  return JSON.parse(decodeBase64Url(token.split('.')[1])) as T;
}
