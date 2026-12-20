/** @file mapStorage.ts — Store mapper room snapshots outside the small localStorage quota. */

const DB_NAME = 'MumeMapStorage';
const STORE = 'rooms';
const PREFIX = 'mume_mapper_data_';
let database: Promise<IDBDatabase> | undefined;
let operations: Promise<void> = Promise.resolve();

// --- IndexedDB snapshots ---
function openMapDatabase(): Promise<IDBDatabase> {
    if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Map database is blocked'));
    }).catch(error => { database = undefined; throw error; });
    return database;
}

async function readSnapshot(key: string): Promise<string | null> {
    const db = await openMapDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readonly');
        const request = transaction.objectStore(STORE).get(key);
        request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
        request.onerror = () => reject(request.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

async function writeSnapshot(key: string, value: string): Promise<void> {
    const db = await openMapDatabase();
    await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        transaction.objectStore(STORE).put(value, key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

function serialized<T>(work: () => Promise<T>): Promise<T> {
    const result = operations.then(work, work);
    operations = result.then(() => undefined, () => undefined);
    return result;
}

// --- Safe migration of existing room snapshots ---
export async function migrateMapSnapshots(storage: Storage = localStorage): Promise<void> {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
        .filter((key): key is string => Boolean(key?.startsWith(PREFIX)));
    for (const key of keys) {
        await serialized(() => migrateLegacyMapSnapshot(storage, key, readSnapshot, writeSnapshot));
    }
}

export async function migrateLegacyMapSnapshot(storage: Storage, key: string,
    read: (key: string) => Promise<string | null>, write: (key: string, value: string) => Promise<void>): Promise<void> {
    const value = storage.getItem(key);
    if (!value || await read(key) !== null) return;
    await write(key, value);
    if (await read(key) === value && storage.getItem(key) === value) storage.removeItem(key);
}

export async function loadMapSnapshot(key: string): Promise<string | null> {
    return serialized(() => readSnapshot(key));
}

export async function saveMapSnapshot(key: string, value: string): Promise<void> {
    await serialized(async () => {
        const legacy = localStorage.getItem(key);
        await writeSnapshot(key, value);
        if (legacy !== null && await readSnapshot(key) === value && localStorage.getItem(key) === legacy) localStorage.removeItem(key);
    });
}
