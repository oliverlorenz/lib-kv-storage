# lib-kv-storage

a description

## Installation

To install lib-kv-storage, use npm:

```bash
npm install @oliverlorenz/lib-kv-storage
```

## Usage

This package is ESM-only. Use `import`, not `require`.

`KvStorageService` wraps a [`keyv`](https://github.com/jaredwray/keyv) store and serializes all
key-scoped access through a `PromiseQueueService`: operations on different keys run in parallel,
operations on the same key run strictly in order, and whole-store operations (`clear`,
`disconnect`) act as an exclusive barrier that waits for all in-flight operations and blocks new
ones until they finish.

```typescript
import Keyv from 'keyv';
import { KvStorageService, PromiseQueueService } from '@oliverlorenz/lib-kv-storage';

const keyv = new Keyv<string>();
const promiseQueue = PromiseQueueService.createInstance();
const storage = KvStorageService.createInstance(keyv, promiseQueue);

await storage.set('user:1', 'Alice');
await storage.get('user:1'); // 'Alice'
await storage.getOrFail('user:1'); // 'Alice', throws if missing
await storage.has('user:1'); // true
await storage.delete('user:1');

// Read-modify-write helpers. Both return `undefined` (base) or throw (`OrFail`)
// when the key does not exist; the modifier is not invoked in that case.
await storage.set('counter', '1');
await storage.update('counter', (value) => String(Number(value) + 1)); // '2'
await storage.updateOrFail('missing', (value) => value); // throws

// append() concatenates strings and spreads into arrays.
await storage.set('log', 'a');
await storage.append('log', 'b'); // 'ab'

const list = KvStorageService.createInstance(new Keyv<string[]>(), promiseQueue);
await list.set('items', ['a']);
await list.append('items', ['b', 'c']); // ['a', 'b', 'c']

// Whole-store operations wait for in-flight key operations and block new ones until done.
await storage.clear();
await storage.disconnect();
```
