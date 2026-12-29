/**
 * Browser IndexedDB store for original uploaded Excel workbooks so raw file bytes
 * remain intact and downloadable without exceeding Firestore's 1MB document limit.
 */

const DB_NAME = 'askia_pbd_files_db';
const DB_VERSION = 1;
const STORE_NAME = 'uploaded_workbooks';

interface StoredWorkbook {
  id: string;
  fileName: string;
  mimeType: string;
  data: ArrayBuffer;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOriginalWorkbook(
  id: string,
  fileName: string,
  data: ArrayBuffer,
  mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const record: StoredWorkbook = {
        id,
        fileName,
        mimeType,
        data,
        savedAt: new Date().toISOString(),
      };
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not persist workbook bytes in IndexedDB:', err);
  }
}

export async function loadOriginalWorkbook(id: string): Promise<StoredWorkbook | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredWorkbook | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredWorkbook) || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Could not read workbook bytes from IndexedDB:', err);
    return null;
  }
}

export async function deleteOriginalWorkbook(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not delete workbook bytes from IndexedDB:', err);
  }
}
