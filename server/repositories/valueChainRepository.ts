import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ValueChainDossier } from '../../src/models/valueChainTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_FILE = path.resolve(__dirname, '../data/value_chain_dossiers.json');

/**
 * Dépôt persistant local (JSON atomique) pour les dossiers d'analyse de chaîne de valeur ICC.
 * Fonctionne sans configuration Supabase tout en conservant l'historique complet des collectes,
 * des échanges chat admin et des qualifications de sources.
 */
export class ValueChainRepository {
  private filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customFilePath?: string) {
    this.filePath = customFilePath || DEFAULT_DATA_FILE;
  }

  private ensureStorage(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify({ dossiers: [] }, null, 2), 'utf8');
    }
  }

  private readAllRaw(): ValueChainDossier[] {
    this.ensureStorage();
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.dossiers) ? parsed.dossiers : [];
    } catch {
      return [];
    }
  }

  private async writeAllRaw(dossiers: ValueChainDossier[]): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      this.ensureStorage();
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify({ dossiers }, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    });
    return this.writeQueue;
  }

  async listDossiers(): Promise<ValueChainDossier[]> {
    const all = this.readAllRaw();
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getDossierById(id: string): Promise<ValueChainDossier | null> {
    const all = this.readAllRaw();
    return all.find((d) => d.id === id) || null;
  }

  async saveDossier(dossier: ValueChainDossier): Promise<ValueChainDossier> {
    const all = this.readAllRaw();
    const idx = all.findIndex((d) => d.id === dossier.id);
    if (idx >= 0) {
      all[idx] = dossier;
    } else {
      all.push(dossier);
    }
    await this.writeAllRaw(all);
    return dossier;
  }

  async deleteDossier(id: string): Promise<boolean> {
    const all = this.readAllRaw();
    const filtered = all.filter((d) => d.id !== id);
    if (filtered.length === all.length) return false;
    await this.writeAllRaw(filtered);
    return true;
  }
}

export const valueChainRepo = new ValueChainRepository();
