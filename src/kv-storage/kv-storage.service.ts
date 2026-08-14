import type { Keyv } from 'keyv';
import type { PromiseQueueService } from '../promise-queue/promise-queue.service.js';
import type { AppendableValue, UpdateModifier } from './kv-storage.types.js';

export class KvStorageService<Value = unknown> {
  public static createInstance<Value = unknown>(
    keyv: Keyv<Value>,
    promiseQueue: PromiseQueueService,
  ): KvStorageService<Value> {
    return new KvStorageService(keyv, promiseQueue);
  }

  constructor(
    private readonly keyv: Keyv<Value>,
    private readonly promiseQueue: PromiseQueueService,
  ) {}

  public async get(key: string): Promise<Value | undefined> {
    return this.promiseQueue.enqueue(key, async () => this.keyv.get(key));
  }

  public async getOrFail(key: string): Promise<Value> {
    const result = await this.get(key);
    if (result === undefined) {
      throw new Error(`Failed to get key "${key}": key does not exist`);
    }
    return result;
  }

  public async set(key: string, value: Value, ttl?: number): Promise<boolean> {
    return this.promiseQueue.enqueue(key, async () => this.keyv.set(key, value, ttl));
  }

  public async delete(key: string): Promise<boolean> {
    return this.promiseQueue.enqueue(key, async () => this.keyv.delete(key));
  }

  public async has(key: string): Promise<boolean> {
    return this.promiseQueue.enqueue(key, async () => this.keyv.has(key));
  }

  public async clear(): Promise<void> {
    return this.promiseQueue.enqueueExclusive(async () => this.keyv.clear());
  }

  public async disconnect(): Promise<void> {
    return this.promiseQueue.enqueueExclusive(async () => this.keyv.disconnect());
  }

  public async update(key: string, modifier: UpdateModifier<Value>): Promise<Value | undefined> {
    return this.promiseQueue.enqueue(key, async () => {
      const current = await this.keyv.get(key);
      if (current === undefined) {
        return undefined;
      }
      const updated = await modifier(current);
      await this.keyv.set(key, updated);
      return updated;
    });
  }

  public async updateOrFail(key: string, modifier: UpdateModifier<Value>): Promise<Value> {
    const result = await this.update(key, modifier);
    if (result === undefined) {
      throw new Error(`Failed to update key "${key}": key does not exist`);
    }
    return result;
  }

  public async append(key: string, value: AppendableValue): Promise<Value | undefined> {
    return this.promiseQueue.enqueue(key, async () => {
      const current = await this.keyv.get(key);
      if (current === undefined) {
        return undefined;
      }
      const appended = this.appendToValue(current, value);
      await this.keyv.set(key, appended);
      return appended;
    });
  }

  public async appendOrFail(key: string, value: AppendableValue): Promise<Value> {
    const result = await this.append(key, value);
    if (result === undefined) {
      throw new Error(`Failed to append to key "${key}": key does not exist`);
    }
    return result;
  }

  private appendToValue(current: Value, value: AppendableValue): Value {
    if (typeof current === 'string') {
      if (typeof value !== 'string') {
        throw new Error(
          'Failed to append: stored value is a string but the provided value is not a string',
        );
      }
      return (current + value) as Value;
    }
    if (Array.isArray(current)) {
      const items = Array.isArray(value) ? value : [value];
      return [...current, ...items] as Value;
    }
    throw new Error('Failed to append: stored value is neither a string nor an array');
  }
}
