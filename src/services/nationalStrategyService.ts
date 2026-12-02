import {
  NationalReferenceStudy,
  OfficialSectorClassification,
} from '../models/nationalStrategyTypes';
import {
  ActorRelationship,
  FundingMechanism,
  ICCActor,
} from '../models/types';
import { ValueChainDossier } from '../models/valueChainTypes';

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const NationalStrategyService = {
  async listStudies(): Promise<NationalReferenceStudy[]> {
    const res = await fetch('/api/v1/strategy/studies');
    const json = await handleJson<{ data: NationalReferenceStudy[] }>(res);
    return json.data || [];
  },

  async saveStudy(study: Partial<NationalReferenceStudy>): Promise<NationalReferenceStudy> {
    const res = await fetch('/api/v1/strategy/studies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(study),
    });
    const json = await handleJson<{ data: NationalReferenceStudy }>(res);
    return json.data;
  },

  async seedMacroValueChainDossier(): Promise<ValueChainDossier> {
    const res = await fetch('/api/v1/strategy/seed-macro-dossier', {
      method: 'POST',
    });
    const json = await handleJson<{ data: ValueChainDossier }>(res);
    return json.data;
  },

  async getObservatorySeedEntities(): Promise<{
    actors: ICCActor[];
    fundingMechanisms: FundingMechanism[];
    relationships: ActorRelationship[];
  }> {
    const res = await fetch('/api/v1/strategy/observatory-seed');
    const json = await handleJson<{
      data: {
        actors: ICCActor[];
        fundingMechanisms: FundingMechanism[];
        relationships: ActorRelationship[];
      };
    }>(res);
    return json.data;
  },

  async getSectorContext(sector: string): Promise<{
    studyTitle: string;
    sourceAttribution: string;
    matchedSectors: OfficialSectorClassification[];
  }> {
    const res = await fetch(`/api/v1/strategy/sector-context?sector=${encodeURIComponent(sector)}`);
    return handleJson(res);
  },
};
