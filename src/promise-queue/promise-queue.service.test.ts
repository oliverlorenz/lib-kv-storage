import { describe, expect, test } from 'vitest';
import { PromiseQueueService } from './promise-queue.service.js';

function createDeferred<Value>(): {
  promise: Promise<Value>;
  resolve: (value: Value) => void;
} {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('PromiseQueueService', () => {
  test('enqueue runs operations on different keys in parallel', async () => {
    const promiseQueue = PromiseQueueService.createInstance();
    const started: string[] = [];
    const deferredA = createDeferred<void>();
    const deferredB = createDeferred<void>();

    const taskA = promiseQueue.enqueue('a', async () => {
      started.push('a');
      await deferredA.promise;
    });
    const taskB = promiseQueue.enqueue('b', async () => {
      started.push('b');
      await deferredB.promise;
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(started).toEqual(['a', 'b']);

    deferredA.resolve();
    deferredB.resolve();
    await Promise.all([taskA, taskB]);
  });

  test('enqueue runs operations on the same key strictly in order', async () => {
    const promiseQueue = PromiseQueueService.createInstance();
    const order: string[] = [];
    const deferredFirst = createDeferred<void>();

    const first = promiseQueue.enqueue('key', async () => {
      order.push('first-start');
      await deferredFirst.promise;
      order.push('first-end');
    });
    const second = promiseQueue.enqueue('key', async () => {
      order.push('second-start');
      order.push('second-end');
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(['first-start']);

    deferredFirst.resolve();
    await Promise.all([first, second]);

    expect(order).toEqual(['first-start', 'first-end', 'second-start', 'second-end']);
  });

  test('enqueueExclusive waits for in-flight per-key operations to finish', async () => {
    const promiseQueue = PromiseQueueService.createInstance();
    const order: string[] = [];
    const deferredKeyOp = createDeferred<void>();

    const keyOp = promiseQueue.enqueue('a', async () => {
      order.push('key-op-start');
      await deferredKeyOp.promise;
      order.push('key-op-end');
    });

    await Promise.resolve();

    const exclusiveOp = promiseQueue.enqueueExclusive(async () => {
      order.push('exclusive');
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(['key-op-start']);

    deferredKeyOp.resolve();
    await Promise.all([keyOp, exclusiveOp]);

    expect(order).toEqual(['key-op-start', 'key-op-end', 'exclusive']);
  });

  test('enqueueExclusive blocks new per-key operations submitted while it is pending', async () => {
    const promiseQueue = PromiseQueueService.createInstance();
    const order: string[] = [];
    const deferredKeyOpA = createDeferred<void>();

    const keyOpA = promiseQueue.enqueue('a', async () => {
      order.push('a-start');
      await deferredKeyOpA.promise;
      order.push('a-end');
    });

    await Promise.resolve();

    const exclusiveOp = promiseQueue.enqueueExclusive(async () => {
      order.push('exclusive-start');
      order.push('exclusive-end');
    });

    await Promise.resolve();

    const keyOpB = promiseQueue.enqueue('b', async () => {
      order.push('b-start');
      order.push('b-end');
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(['a-start']);

    deferredKeyOpA.resolve();
    await Promise.all([keyOpA, exclusiveOp, keyOpB]);

    expect(order).toEqual([
      'a-start',
      'a-end',
      'exclusive-start',
      'exclusive-end',
      'b-start',
      'b-end',
    ]);
  });

  test('enqueue propagates errors thrown by the task', async () => {
    const promiseQueue = PromiseQueueService.createInstance();

    await expect(
      promiseQueue.enqueue('a', async () => {
        throw new Error('task failed');
      }),
    ).rejects.toThrow('task failed');
  });

  test('enqueueExclusive propagates errors thrown by the task', async () => {
    const promiseQueue = PromiseQueueService.createInstance();

    await expect(
      promiseQueue.enqueueExclusive(async () => {
        throw new Error('exclusive task failed');
      }),
    ).rejects.toThrow('exclusive task failed');
  });

  test('enqueue on a different key still works after an exclusive operation completes', async () => {
    const promiseQueue = PromiseQueueService.createInstance();

    await promiseQueue.enqueueExclusive(async () => undefined);
    const result = await promiseQueue.enqueue('a', async () => 'value');

    expect(result).toBe('value');
  });
});
