import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NationalReferenceStudy } from '../../src/models/nationalStrategyTypes';
import { TFANEN_REFERENCE_STUDY } from '../services/tfanenReferenceStudy';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_STRATEGY_FILE = path.resolve(__dirname, '../data/national_reference_studies.json');

/**
 * Dépôt persistant local pour les études stratégiques de référence de l'Observatoire ICC.
 * Initialisé automatiquement avec l'étude nationale Tfanen – Tunisie Créative / MAC.
 */
export class StrategyRepository {
  private filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customFilePath?: string) {
    this.filePath = customFilePath || DEFAULT_STRATEGY_FILE;
  }

  private ensureStorage(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(
        this.filePath,
        JSON.stringify({ studies: [TFANEN_REFERENCE_STUDY] }, null, 2),
        'utf8'
      );
    }
  }

  private readAllRaw(): NationalReferenceStudy[] {
    this.ensureStorage();
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed?.studies) ? parsed.studies : [];
      if (list.length === 0) {
        return [TFANEN_REFERENCE_STUDY];
      }
      return list;
    } catch {
      return [TFANEN_REFERENCE_STUDY];
    }
  }

  private async writeAllRaw(studies: NationalReferenceStudy[]): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      this.ensureStorage();
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify({ studies }, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    });
    return this.writeQueue;
  }

  async listStudies(): Promise<NationalReferenceStudy[]> {
    return this.readAllRaw();
  }

  async getStudyById(id: string): Promise<NationalReferenceStudy | null> {
    const all = this.readAllRaw();
    return all.find((s) => s.id === id) || null;
  }

  async saveStudy(study: NationalReferenceStudy): Promise<NationalReferenceStudy> {
    const all = this.readAllRaw();
    const idx = all.findIndex((s) => s.id === study.id);
    if (idx >= 0) {
      all[idx] = study;
    } else {
      all.push(study);
    }
    await this.writeAllRaw(all);
    return study;
  }
}

export const strategyRepo = new StrategyRepository();
