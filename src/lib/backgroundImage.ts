export interface StoredBackground {
  blob: Blob;
  fileName: string;
}

const DATABASE_NAME = "codex-desktop-preferences";
const DATABASE_VERSION = 1;
const STORE_NAME = "appearance";
const BACKGROUND_KEY = "background-image";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB 请求失败。"));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地外观存储。"));
  });
}

export async function saveStoredBackground(background: StoredBackground): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("保存背景图失败。"));
      transaction.onabort = () => reject(transaction.error ?? new Error("保存背景图已取消。"));
    });
    await requestResult(store.put(background, BACKGROUND_KEY));
    await completed;
  } finally {
    database.close();
  }
}

export async function loadStoredBackground(): Promise<StoredBackground | null> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const result = await requestResult(store.get(BACKGROUND_KEY));
    if (
      result &&
      typeof result === "object" &&
      (result as StoredBackground).blob instanceof Blob
    ) {
      return result as StoredBackground;
    }
    return null;
  } finally {
    database.close();
  }
}

export async function deleteStoredBackground(): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("移除背景图失败。"));
      transaction.onabort = () => reject(transaction.error ?? new Error("移除背景图已取消。"));
    });
    await requestResult(store.delete(BACKGROUND_KEY));
    await completed;
  } finally {
    database.close();
  }
}
