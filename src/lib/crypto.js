/**
 * Cryptographic helper for secure salted password hashing
 * Compatible with Node.js crypto.pbkdf2Sync(password, salt, 10000, 32, 'sha256')
 */

export async function hashPasswordWeb(password, saltHex = null) {
    let saltBytes;
    if (!saltHex) {
        saltBytes = new Uint8Array(16);
        window.crypto.getRandomValues(saltBytes);
        saltHex = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    } else {
        const matches = saltHex.match(/.{1,2}/g) || [];
        saltBytes = new Uint8Array(matches.map(byte => parseInt(byte, 16)));
    }

    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
    );

    const derivedKey = await window.crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt: saltBytes,
            iterations: 10000,
            hash: 'SHA-256',
        },
        keyMaterial,
        256
    );

    const hashHex = Array.from(new Uint8Array(derivedKey))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');

    return { hash: hashHex, salt: saltHex };
}

export async function verifyPasswordWeb(password, storedHash, storedSalt) {
    if (!password || !storedHash || !storedSalt) return false;
    const { hash } = await hashPasswordWeb(password, storedSalt);
    return hash === storedHash;
}
