/**
 * IndexedDB Core Storage Engine for ICC Mapping Intelligence
 * Clean repository / DAL designed for zero-latency local persistence
 * and 1-to-1 parity with database/schema_v1.sql for PostgreSQL / PostGIS migration.
 */

import {
  ICCActor,
  WebSource,
  EcosystemNews,
  ImportReport,
  Infrastructure,
  ProjectEvent,
  FundingMechanism,
  ActorRelationship,
} from '../models/types';
import {
  INITIAL_DEMO_ACTORS,
  INITIAL_WEB_SOURCES,
  INITIAL_ECOSYSTEM_NEWS,
  INITIAL_INFRASTRUCTURES,
  INITIAL_PROJECTS_EVENTS,
  INITIAL_FUNDING_MECHANISMS,
  INITIAL_ACTOR_RELATIONSHIPS,
} from '../models/constants';

const DB_NAME = 'icc_mapping_intelligence_db';
const DB_VERSION = 2; // Incremented for consolidated multi-entity stores

export const STORES = {
  ACTORS: 'actors',
  INFRASTRUCTURES: 'infrastructures',
  PROJECTS_EVENTS: 'projects_events',
  FUNDING_MECHANISMS: 'funding_mechanisms',
  RELATIONSHIPS: 'relationships',
  SOURCES: 'sources',
  NEWS: 'news',
  REPORTS: 'import_reports',
  RESOLVED_DUPLICATES: 'resolved_duplicates',
} as const;

export class IndexedDBEngine {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORES.ACTORS)) {
          const actorStore = db.createObjectStore(STORES.ACTORS, { keyPath: 'id' });
          actorStore.createIndex('officialName', 'officialName', { unique: false });
          actorStore.createIndex('governorate', 'governorate', { unique: false });
          actorStore.createIndex('mainSector', 'mainSector', { unique: false });
          actorStore.createIndex('validationStatus', 'validationStatus', { unique: false });
          actorStore.createIndex('geoPrecision', 'geoPrecision', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.INFRASTRUCTURES)) {
          const infraStore = db.createObjectStore(STORES.INFRASTRUCTURES, { keyPath: 'id' });
          infraStore.createIndex('actorId', 'actorId', { unique: false });
          infraStore.createIndex('governorate', 'governorate', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.PROJECTS_EVENTS)) {
          const projStore = db.createObjectStore(STORES.PROJECTS_EVENTS, { keyPath: 'id' });
          projStore.createIndex('organizerActorId', 'organizerActorId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.FUNDING_MECHANISMS)) {
          const fundStore = db.createObjectStore(STORES.FUNDING_MECHANISMS, { keyPath: 'id' });
          fundStore.createIndex('providerActorId', 'providerActorId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.RELATIONSHIPS)) {
          const relStore = db.createObjectStore(STORES.RELATIONSHIPS, { keyPath: 'id' });
          relStore.createIndex('sourceActorId', 'sourceActorId', { unique: false });
          relStore.createIndex('targetActorId', 'targetActorId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.SOURCES)) {
          db.createObjectStore(STORES.SOURCES, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(STORES.NEWS)) {
          db.createObjectStore(STORES.NEWS, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(STORES.REPORTS)) {
          db.createObjectStore(STORES.REPORTS, { keyPath: 'id', autoIncrement: true });
        }

        if (!db.objectStoreNames.contains(STORES.RESOLVED_DUPLICATES)) {
          db.createObjectStore(STORES.RESOLVED_DUPLICATES, { keyPath: 'id' });
        }
      };

      request.onsuccess = async (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        await this.seedInitialDataIfEmpty(db);
        resolve(db);
      };

      request.onerror = (event) => {
        console.error('IndexedDB error:', (event.target as IDBOpenDBRequest).error);
        reject((event.target as IDBOpenDBRequest).error);
      };
    });

    return this.dbPromise;
  }

  private async seedInitialDataIfEmpty(db: IDBDatabase): Promise<void> {
    return new Promise((resolve) => {
      const transaction = db.transaction(
        [
          STORES.ACTORS,
          STORES.SOURCES,
          STORES.NEWS,
          STORES.INFRASTRUCTURES,
          STORES.PROJECTS_EVENTS,
          STORES.FUNDING_MECHANISMS,
          STORES.RELATIONSHIPS,
        ],
        'readwrite'
      );
      const actorStore = transaction.objectStore(STORES.ACTORS);
      const countReq = actorStore.count();

      countReq.onsuccess = () => {
        if (countReq.result === 0) {
          // Seed actors
          INITIAL_DEMO_ACTORS.forEach((actor) => actorStore.put(actor));
          // Seed web sources
          const sourceStore = transaction.objectStore(STORES.SOURCES);
          INITIAL_WEB_SOURCES.forEach((source) => sourceStore.put(source));
          // Seed news
          const newsStore = transaction.objectStore(STORES.NEWS);
          INITIAL_ECOSYSTEM_NEWS.forEach((item) => newsStore.put(item));
          // Seed infrastructures
          const infraStore = transaction.objectStore(STORES.INFRASTRUCTURES);
          INITIAL_INFRASTRUCTURES.forEach((infra) => infraStore.put(infra));
          // Seed projects & events
          const projStore = transaction.objectStore(STORES.PROJECTS_EVENTS);
          INITIAL_PROJECTS_EVENTS.forEach((proj) => projStore.put(proj));
          // Seed funding mechanisms
          const fundStore = transaction.objectStore(STORES.FUNDING_MECHANISMS);
          INITIAL_FUNDING_MECHANISMS.forEach((fund) => fundStore.put(fund));
          // Seed actor relationships
          const relStore = transaction.objectStore(STORES.RELATIONSHIPS);
          INITIAL_ACTOR_RELATIONSHIPS.forEach((rel) => relStore.put(rel));
        }
        resolve();
      };

      countReq.onerror = () => resolve();
    });
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result as T[]);
      request.onerror = () => reject(request.error);
    });
  }

  public async getById<T>(storeName: string, id: string): Promise<T | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve((request.result as T) || null);
      request.onerror = () => reject(request.error);
    });
  }

  public async put<T>(storeName: string, value: T): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(value);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  public async putMany<T>(storeName: string, values: T[]): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);

      values.forEach((v) => store.put(v));

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  public async delete(storeName: string, id: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  public async clearStore(storeName: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  public async resetWithDefaults(): Promise<void> {
    await this.clearStore(STORES.ACTORS);
    await this.clearStore(STORES.SOURCES);
    await this.clearStore(STORES.NEWS);
    await this.clearStore(STORES.INFRASTRUCTURES);
    await this.clearStore(STORES.PROJECTS_EVENTS);
    await this.clearStore(STORES.FUNDING_MECHANISMS);
    await this.clearStore(STORES.RELATIONSHIPS);
    await this.clearStore(STORES.RESOLVED_DUPLICATES);

    await this.putMany(STORES.ACTORS, INITIAL_DEMO_ACTORS);
    await this.putMany(STORES.SOURCES, INITIAL_WEB_SOURCES);
    await this.putMany(STORES.NEWS, INITIAL_ECOSYSTEM_NEWS);
    await this.putMany(STORES.INFRASTRUCTURES, INITIAL_INFRASTRUCTURES);
    await this.putMany(STORES.PROJECTS_EVENTS, INITIAL_PROJECTS_EVENTS);
    await this.putMany(STORES.FUNDING_MECHANISMS, INITIAL_FUNDING_MECHANISMS);
    await this.putMany(STORES.RELATIONSHIPS, INITIAL_ACTOR_RELATIONSHIPS);
  }
}

export const dbEngine = new IndexedDBEngine();
