import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';

@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly activeVersion = 'v1';
  private readonly keys: Record<string, Buffer> = {};

  constructor(private readonly configService: ConfigService) {
    const rawKey = this.configService.get<string>('ENCRYPTION_KEY')?.trim();
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');

    if (rawKey) {
      const parsed = this.parseKey(rawKey);
      const isAllZero = parsed.equals(Buffer.alloc(32, 0));
      if (nodeEnv === 'production' && isAllZero) {
        throw new Error('ENCRYPTION_KEY must not be an all-zero placeholder in production');
      }
      this.keys[this.activeVersion] = parsed;
    } else if (nodeEnv === 'production') {
      throw new Error('ENCRYPTION_KEY environment variable is required in production (32-byte hex or base64)');
    } else {
      this.logger.warn(
        'ENCRYPTION_KEY is not configured; generating an ephemeral 256-bit key for non-production runtime.'
      );
      this.keys[this.activeVersion] = crypto.randomBytes(32);
    }

    const previousKey = this.configService.get<string>('ENCRYPTION_KEY_PREVIOUS')?.trim();
    if (previousKey) {
      this.keys['v0'] = this.parseKey(previousKey);
    }
  }

  private parseKey(raw: string): Buffer {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    const base64Buf = Buffer.from(raw, 'base64');
    if (base64Buf.length === 32) {
      return base64Buf;
    }
    const utf8Buf = Buffer.from(raw, 'utf8');
    if (utf8Buf.length === 32) {
      return utf8Buf;
    }
    throw new Error('ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars or 44 base64 chars)');
  }

  encrypt(plaintext: string): string {
    const key = this.keys[this.activeVersion];
    if (!key || key.length !== 32) {
      throw new Error('Invalid active 256-bit encryption key');
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${this.activeVersion}:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
  }

  decrypt(encoded: string): string {
    const parts = encoded.split(':');
    if (parts.length !== 4) {
      throw new Error('Malformed encrypted payload format');
    }
    const [version, ivB64, tagB64, dataB64] = parts;
    const key = this.keys[version];
    if (!key) {
      throw new Error(`Unknown encryption key version: ${version}`);
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final()
    ]).toString('utf8');
  }
}
