// Web Crypto API helper for AES-GCM 256-bit encryption with PBKDF2
// High security standard: 100% Client-Side zero-leakage
const CryptoHelper = (() => {
  const ALGO = 'AES-GCM';
  const KDF_ALGO = 'PBKDF2';
  const HASH = 'SHA-256';
  const ITERATIONS = 100000;

  const webCrypto = typeof window !== 'undefined' ? (window.crypto || window.msCrypto) : globalThis.crypto;

  async function getCryptoKey(password, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await webCrypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: KDF_ALGO },
      false,
      ['deriveKey']
    );

    return webCrypto.subtle.deriveKey(
      {
        name: KDF_ALGO,
        salt: salt,
        iterations: ITERATIONS,
        hash: HASH,
      },
      keyMaterial,
      { name: ALGO, length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encrypt(plaintext, password) {
    if (!password) throw new Error('Cần có Master Password để mã hóa');
    const enc = new TextEncoder();
    const salt = webCrypto.getRandomValues(new Uint8Array(16));
    const iv = webCrypto.getRandomValues(new Uint8Array(12));
    const key = await getCryptoKey(password, salt);

    const encryptedContent = await webCrypto.subtle.encrypt(
      { name: ALGO, iv: iv },
      key,
      enc.encode(plaintext)
    );

    // Pack: salt (16 bytes) + iv (12 bytes) + encrypted data
    const combined = new Uint8Array(salt.byteLength + iv.byteLength + encryptedContent.byteLength);
    combined.set(salt, 0);
    combined.set(iv, salt.byteLength);
    combined.set(new Uint8Array(encryptedContent), salt.byteLength + iv.byteLength);

    // Convert to base64
    let binary = '';
    for (let i = 0; i < combined.length; i++) {
      binary += String.fromCharCode(combined[i]);
    }
    return btoa(binary);
  }

  async function decrypt(base64Payload, password) {
    if (!password) throw new Error('Cần có Master Password để giải mã');
    const binStr = atob(base64Payload);
    const combined = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      combined[i] = binStr.charCodeAt(i);
    }

    const salt = combined.slice(0, 16);
    const iv = combined.slice(16, 28);
    const data = combined.slice(28);

    const key = await getCryptoKey(password, salt);
    const decryptedContent = await webCrypto.subtle.decrypt(
      { name: ALGO, iv: iv },
      key,
      data
    );

    const dec = new TextDecoder();
    return dec.decode(decryptedContent);
  }

  return { encrypt, decrypt };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CryptoHelper;
}
