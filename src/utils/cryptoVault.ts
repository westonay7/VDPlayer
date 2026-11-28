// Real Web Crypto API encryption & salted PBKDF2 PIN verification for Private Vault

function toBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return toBase64(salt);
}

export function generateRecoveryKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let seg = '';
    for (let i = 0; i < 4; i++) {
      seg += chars[bytes[g * 4 + i] % chars.length];
    }
    groups.push(seg);
  }
  return groups.join('-');
}

export async function hashSecret(secret: string, saltBase64: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const salt = fromBase64(saltBase64);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toBase64(bits);
}

export async function deriveWrappingKey(secret: string, saltBase64: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const salt = fromBase64(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function generateVaultMasterKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapMasterKey(masterKey: CryptoKey, wrappingKey: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', masterKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, raw);
  return JSON.stringify({
    iv: toBase64(iv),
    data: toBase64(encrypted),
  });
}

export async function unwrapMasterKey(wrappedJson: string, wrappingKey: CryptoKey): Promise<CryptoKey> {
  const parsed = JSON.parse(wrappedJson) as { iv: string; data: string };
  const iv = fromBase64(parsed.iv);
  const ciphertext = fromBase64(parsed.data);
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    wrappingKey,
    ciphertext as BufferSource
  );
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptBlob(
  blob: Blob,
  key: CryptoKey
): Promise<{ ivBase64: string; encryptedBuffer: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBuffer = await blob.arrayBuffer();
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBuffer
  );
  return {
    ivBase64: toBase64(iv),
    encryptedBuffer,
  };
}

export async function decryptBlob(
  encryptedBuffer: ArrayBuffer,
  ivBase64: string,
  key: CryptoKey,
  mimeType: string
): Promise<Blob> {
  const iv = fromBase64(ivBase64);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encryptedBuffer
  );
  return new Blob([plainBuffer], { type: mimeType || 'video/mp4' });
}

export async function generateBiometricWrappingKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function verifyWebAuthnAssertion(
  credential: PublicKeyCredential,
  expectedChallenge: Uint8Array
): boolean {
  try {
    const resp = credential.response as AuthenticatorAssertionResponse;
    if (!resp || !resp.clientDataJSON || !resp.authenticatorData) return false;

    const clientDataText = new TextDecoder().decode(resp.clientDataJSON);
    const clientData = JSON.parse(clientDataText) as {
      type?: string;
      challenge?: string;
    };
    if (clientData.type !== 'webauthn.get') return false;
    if (clientData.challenge !== toBase64Url(expectedChallenge)) return false;

    const authData = new Uint8Array(resp.authenticatorData);
    if (authData.length < 37) return false;
    const flags = authData[32];
    const userPresent = Boolean(flags & 0x01);
    const userVerified = Boolean(flags & 0x04);
    return userPresent && userVerified;
  } catch {
    return false;
  }
}
