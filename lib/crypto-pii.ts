import crypto from 'node:crypto';

function getKeyBuffer(): Buffer {
  const keyHex = process.env.PII_ENCRYPTION_KEY || '';
  return keyHex.length === 64
    ? Buffer.from(keyHex, 'hex')
    : crypto.createHash('sha256').update(keyHex || 'dev-fallback-key').digest();
}

export function encryptNik(nikPlain: string): {
  encryptedBuffer: Buffer;
  encryptedString: string;
  nikHash: string;
  nikMasked: string;
} {
  const salt = process.env.PII_HASH_SALT || '';
  const keyBuf = getKeyBuffer();

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(nikPlain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const encryptedString = `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
  const encryptedBuffer = Buffer.from(encryptedString, 'utf8');
  const nikHash = crypto
    .createHmac('sha256', salt || 'dev-fallback-salt')
    .update(nikPlain)
    .digest('hex');
  const nikMasked =
    nikPlain.length >= 10
      ? `${nikPlain.slice(0, 4)}********${nikPlain.slice(-4)}`
      : '****************';

  return { encryptedBuffer, encryptedString, nikHash, nikMasked };
}

export function decryptNik(encryptedInput: Buffer | string | null | undefined): string | null {
  if (!encryptedInput) return null;
  try {
    const raw = Buffer.isBuffer(encryptedInput)
      ? encryptedInput.toString('utf8')
      : String(encryptedInput);
    const parts = raw.split(':');
    if (parts.length !== 3) return null;

    const [ivHex, tagHex, cipherHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getKeyBuffer(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}
