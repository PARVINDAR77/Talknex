import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private redisClient: Redis | null = null;
  private readonly inMemoryCache = new Map<string, MemoryCacheEntry>();
  private readonly maxEntries = 1000;
  private isRedisConnected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    if (this.configService.get<string>('NODE_ENV') === 'test' && !this.configService.get<string>('REDIS_URL') && !this.configService.get<string>('RUN_LIVE_REDIS_TESTS')) {
      this.logger.log('Test mode without live Redis: using bounded LRU in-memory cache.');
      return;
    }

    const redisUrl = this.configService.get<string>('REDIS_URL');
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = Number(this.configService.get<number>('REDIS_PORT', 6379));
    const password = this.configService.get<string>('REDIS_PASSWORD');

    try {
      this.redisClient = redisUrl
        ? new Redis(redisUrl, {
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
            connectTimeout: 2000,
            lazyConnect: true,
            retryStrategy: (times) => (times > 3 ? null : Math.min(times * 100, 2000))
          })
        : new Redis({
            host,
            port,
            password: password || undefined,
            enableOfflineQueue: false,
            retryStrategy: (times) => {
              if (times > 3) {
                this.logger.warn('Redis reconnection attempts exceeded. Using bounded LRU in-memory fallback.');
                return null;
              }
              return Math.min(times * 100, 2000);
            },
            maxRetriesPerRequest: 1,
            connectTimeout: 2000,
            lazyConnect: true
          });

      this.redisClient.on('connect', () => {
        this.isRedisConnected = true;
        this.logger.log('Redis cache connected successfully.');
      });

      this.redisClient.on('close', () => {
        this.isRedisConnected = false;
      });

      this.redisClient.on('error', () => {
        this.isRedisConnected = false;
      });

      await this.redisClient.connect().catch((err) => {
        this.logger.warn(`Redis not available (${err.message}). Defaulting to bounded LRU in-memory cache.`);
      });
    } catch {
      this.logger.warn('Failed to initialize Redis client. Defaulting to bounded LRU in-memory cache.');
    }
  }

  getClient(): Redis | null {
    return this.isRedisConnected && this.redisClient ? this.redisClient : null;
  }

  isRedisActive(): boolean {
    return this.isRedisConnected && this.redisClient !== null;
  }

  private setMemoryLru(key: string, value: string, ttlSeconds: number): void {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    if (this.inMemoryCache.has(key)) {
      this.inMemoryCache.delete(key);
    } else if (this.inMemoryCache.size >= this.maxEntries) {
      const oldestKey = this.inMemoryCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.inMemoryCache.delete(oldestKey);
      }
    }
    this.inMemoryCache.set(key, { value, expiresAt });
  }

  private getMemoryLru(key: string): string | null {
    const item = this.inMemoryCache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.inMemoryCache.delete(key);
      return null;
    }
    // Refresh LRU position
    this.inMemoryCache.delete(key);
    this.inMemoryCache.set(key, item);
    return item.value;
  }

  getMemorySize(): number {
    return this.inMemoryCache.size;
  }

  getMaxEntries(): number {
    return this.maxEntries;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      if (this.isRedisConnected && this.redisClient) {
        const data = await this.redisClient.get(key);
        return data ? (JSON.parse(data) as T) : null;
      }
    } catch {
      // Fallback to bounded LRU
    }

    const raw = this.getMemoryLru(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async set(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
    const serialized = JSON.stringify(value);
    try {
      if (this.isRedisConnected && this.redisClient) {
        await this.redisClient.set(key, serialized, 'EX', ttlSeconds);
        return;
      }
    } catch {
      // Fallback to bounded LRU
    }

    this.setMemoryLru(key, serialized, ttlSeconds);
  }

  async del(key: string): Promise<void> {
    try {
      if (this.isRedisConnected && this.redisClient) {
        await this.redisClient.del(key);
      }
    } catch {
      // Ignore
    }
    this.inMemoryCache.delete(key);
  }

  async incr(key: string): Promise<number> {
    try {
      if (this.isRedisConnected && this.redisClient) {
        return await this.redisClient.incr(key);
      }
    } catch {
      // Fallback to bounded LRU
    }

    const raw = this.getMemoryLru(key);
    const next = (raw ? Number(raw) : 0) + 1;
    this.setMemoryLru(key, String(next), 86400 * 30);
    return next;
  }

  async getRaw(key: string): Promise<string | null> {
    try {
      if (this.isRedisConnected && this.redisClient) {
        return await this.redisClient.get(key);
      }
    } catch {
      // Fallback to bounded LRU
    }

    return this.getMemoryLru(key);
  }

  async incrWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    try {
      if (this.isRedisConnected && this.redisClient) {
        const count = await this.redisClient.incr(key);
        if (count === 1) {
          await this.redisClient.expire(key, ttlSeconds);
        }
        return count;
      }
    } catch {
      // Fallback to bounded LRU
    }

    const raw = this.getMemoryLru(key);
    const next = (raw ? Number(raw) : 0) + 1;
    this.setMemoryLru(key, String(next), ttlSeconds);
    return next;
  }

  async invalidatePattern(pattern: string): Promise<number> {
    let deletedCount = 0;

    try {
      if (this.isRedisConnected && this.redisClient) {
        let cursor = '0';
        do {
          const [nextCursor, keys] = await this.redisClient.scan(
            cursor,
            'MATCH',
            pattern,
            'COUNT',
            100
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            await this.redisClient.del(...keys);
            deletedCount += keys.length;
          }
        } while (cursor !== '0');
      }
    } catch {
      // Ignore Redis scan error during fallback
    }

    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const regex = new RegExp(`^${escaped}$`);
    for (const key of Array.from(this.inMemoryCache.keys())) {
      if (regex.test(key)) {
        this.inMemoryCache.delete(key);
        deletedCount += 1;
      }
    }

    return deletedCount;
  }

  isReady(): boolean {
    return true;
  }

  async onModuleDestroy() {
    if (this.redisClient) {
      try {
        await this.redisClient.quit();
      } catch {
        // Ignore
      }
    }
  }
}
