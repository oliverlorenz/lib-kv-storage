import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mockReset } from 'vitest-mock-extended';
import type { Keyv } from 'keyv';
import { KvStorageService } from './kv-storage.service.js';
import { mockPromiseQueueService } from '../promise-queue/promise-queue.mocks.js';

type MockedKeyv = {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  has: ReturnType<typeof vi.fn>;
  clear: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

// Keyv.get() is overloaded on its `raw`/array options, which vitest-mock-extended
// resolves to the wrong overload; a plain vi.fn() double avoids that mismatch.
function createKeyvMock(): MockedKeyv & Keyv<unknown> {
  return {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
    has: vi.fn(),
    clear: vi.fn(),
    disconnect: vi.fn(),
  } as unknown as MockedKeyv & Keyv<unknown>;
}

describe('KvStorageService', () => {
  const keyv = createKeyvMock();
  let service: KvStorageService;

  beforeEach(() => {
    keyv.get.mockReset();
    keyv.set.mockReset();
    keyv.delete.mockReset();
    keyv.has.mockReset();
    keyv.clear.mockReset();
    keyv.disconnect.mockReset();
    mockReset(mockPromiseQueueService);
    mockPromiseQueueService.enqueue.mockImplementation(async (_key, task) => task());
    mockPromiseQueueService.enqueueExclusive.mockImplementation(async (task) => task());
    service = KvStorageService.createInstance(keyv, mockPromiseQueueService);
  });

  describe('get', () => {
    test('returns the value when the key exists', async () => {
      keyv.get.mockResolvedValue('value');

      const result = await service.get('key');

      expect(result).toBe('value');
      expect(mockPromiseQueueService.enqueue).toHaveBeenCalledWith('key', expect.any(Function));
    });

    test('returns undefined when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);

      const result = await service.get('key');

      expect(result).toBeUndefined();
    });
  });

  describe('getOrFail', () => {
    test('returns the value when the key exists', async () => {
      keyv.get.mockResolvedValue('value');

      await expect(service.getOrFail('key')).resolves.toBe('value');
    });

    test('throws when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);

      await expect(service.getOrFail('key')).rejects.toThrow(
        'Failed to get key "key": key does not exist',
      );
    });
  });

  describe('set', () => {
    test('sets the value via the promise queue', async () => {
      keyv.set.mockResolvedValue(true);

      const result = await service.set('key', 'value');

      expect(result).toBe(true);
      expect(keyv.set).toHaveBeenCalledWith('key', 'value', undefined);
    });
  });

  describe('delete', () => {
    test('deletes the key via the promise queue', async () => {
      keyv.delete.mockResolvedValue(true);

      const result = await service.delete('key');

      expect(result).toBe(true);
      expect(keyv.delete).toHaveBeenCalledWith('key');
    });
  });

  describe('has', () => {
    test('returns whether the key exists', async () => {
      keyv.has.mockResolvedValue(true);

      const result = await service.has('key');

      expect(result).toBe(true);
      expect(keyv.has).toHaveBeenCalledWith('key');
    });
  });

  describe('clear', () => {
    test('clears the store via an exclusive operation', async () => {
      await service.clear();

      expect(keyv.clear).toHaveBeenCalled();
      expect(mockPromiseQueueService.enqueueExclusive).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('disconnect', () => {
    test('disconnects the store via an exclusive operation', async () => {
      await service.disconnect();

      expect(keyv.disconnect).toHaveBeenCalled();
      expect(mockPromiseQueueService.enqueueExclusive).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('update', () => {
    test('applies the modifier and persists the result when the key exists', async () => {
      keyv.get.mockResolvedValue('value');
      keyv.set.mockResolvedValue(true);
      const modifier = vi.fn().mockReturnValue('updated');

      const result = await service.update('key', modifier);

      expect(result).toBe('updated');
      expect(modifier).toHaveBeenCalledWith('value');
      expect(keyv.set).toHaveBeenCalledWith('key', 'updated');
    });

    test('returns undefined without invoking the modifier when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);
      const modifier = vi.fn();

      const result = await service.update('key', modifier);

      expect(result).toBeUndefined();
      expect(modifier).not.toHaveBeenCalled();
      expect(keyv.set).not.toHaveBeenCalled();
    });
  });

  describe('updateOrFail', () => {
    test('returns the updated value when the key exists', async () => {
      keyv.get.mockResolvedValue('value');
      keyv.set.mockResolvedValue(true);

      const result = await service.updateOrFail('key', () => 'updated');

      expect(result).toBe('updated');
    });

    test('throws when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);

      await expect(service.updateOrFail('key', () => 'updated')).rejects.toThrow(
        'Failed to update key "key": key does not exist',
      );
    });
  });

  describe('append', () => {
    test('concatenates a string value', async () => {
      keyv.get.mockResolvedValue('foo');
      keyv.set.mockResolvedValue(true);

      const result = await service.append('key', 'bar');

      expect(result).toBe('foobar');
      expect(keyv.set).toHaveBeenCalledWith('key', 'foobar');
    });

    test('spreads an array of new items into the stored array', async () => {
      keyv.get.mockResolvedValue([1, 2]);
      keyv.set.mockResolvedValue(true);

      const result = await service.append('key', [3, 4]);

      expect(result).toEqual([1, 2, 3, 4]);
    });

    test('spreads a single new item into the stored array', async () => {
      keyv.get.mockResolvedValue(['a', 'b']);
      keyv.set.mockResolvedValue(true);

      const result = await service.append('key', 'c');

      expect(result).toEqual(['a', 'b', 'c']);
    });

    test('returns undefined without persisting when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);

      const result = await service.append('key', 'bar');

      expect(result).toBeUndefined();
      expect(keyv.set).not.toHaveBeenCalled();
    });

    test('throws when the stored value is a string but the provided value is not', async () => {
      keyv.get.mockResolvedValue('foo');

      await expect(service.append('key', [1])).rejects.toThrow(
        'Failed to append: stored value is a string but the provided value is not a string',
      );
    });

    test('throws when the stored value is neither a string nor an array', async () => {
      keyv.get.mockResolvedValue(42);

      await expect(service.append('key', 'bar')).rejects.toThrow(
        'Failed to append: stored value is neither a string nor an array',
      );
    });
  });

  describe('appendOrFail', () => {
    test('returns the appended value when the key exists', async () => {
      keyv.get.mockResolvedValue('foo');
      keyv.set.mockResolvedValue(true);

      const result = await service.appendOrFail('key', 'bar');

      expect(result).toBe('foobar');
    });

    test('throws when the key does not exist', async () => {
      keyv.get.mockResolvedValue(undefined);

      await expect(service.appendOrFail('key', 'bar')).rejects.toThrow(
        'Failed to append to key "key": key does not exist',
      );
    });
  });
});
