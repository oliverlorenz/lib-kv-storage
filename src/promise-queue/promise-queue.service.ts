import AsyncLock from 'async-lock';
import ReadWriteLock from 'rwlock';
import type { Task } from './promise-queue.types.js';

export class PromiseQueueService {
  public static createInstance(): PromiseQueueService {
    return new PromiseQueueService(new AsyncLock(), new ReadWriteLock());
  }

  constructor(
    private readonly lock: AsyncLock,
    private readonly barrier: ReadWriteLock,
  ) {}

  public async enqueue<Result>(key: string, task: Task<Result>): Promise<Result> {
    const release = await this.acquireSharedAccess();
    try {
      return await this.lock.acquire(key, task);
    } finally {
      release();
    }
  }

  public async enqueueExclusive<Result>(task: Task<Result>): Promise<Result> {
    const release = await this.acquireExclusiveAccess();
    try {
      return await task();
    } finally {
      release();
    }
  }

  private acquireSharedAccess(): Promise<() => void> {
    return new Promise((resolve) => {
      this.barrier.readLock((release) => resolve(release));
    });
  }

  private acquireExclusiveAccess(): Promise<() => void> {
    return new Promise((resolve) => {
      this.barrier.writeLock((release) => resolve(release));
    });
  }
}
