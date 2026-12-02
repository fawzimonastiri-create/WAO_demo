import {
  AgentChatMessage,
  ValueChainDossier,
  WebCollectionRun,
} from '../models/valueChainTypes';
import type {
  ActorRelationship,
  FundingMechanism,
  ICCActor,
  Infrastructure,
  ProjectEvent,
  WebSource,
} from '../models/types';

export interface AgentStatusResponse {
  success: boolean;
  geminiConfigured: boolean;
  supportedModels: string[];
  capabilities: string[];
  dossiersCount: number;
}

export interface FinancialAggregateRow {
  categorieFlux: string;
  uniteMonetaire: string;
  periode: string;
  statut: string;
  isObservedVsEstimate: 'donnee_observee' | 'estimation';
  totalMontant: number;
  count: number;
}

function buildHeaders(adminJwtToken?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (adminJwtToken && adminJwtToken.trim()) {
    headers['Authorization'] = `Bearer ${adminJwtToken.trim()}`;
  }
  return headers;
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || payload?.error || `Erreur HTTP ${res.status}`);
  }
  return payload as T;
}

export const ValueChainAgentService = {
  async getStatus(adminJwtToken?: string): Promise<AgentStatusResponse> {
    const res = await fetch('/api/v1/agent/value-chain/status', {
      headers: buildHeaders(adminJwtToken),
    });
    return handleJsonResponse<AgentStatusResponse>(res);
  },

  async listDossiers(adminJwtToken?: string): Promise<ValueChainDossier[]> {
    const res = await fetch('/api/v1/agent/value-chain/dossiers', {
      headers: buildHeaders(adminJwtToken),
    });
    const data = await handleJsonResponse<{ data: ValueChainDossier[] }>(res);
    return data.data || [];
  },

  async getDossier(id: string, adminJwtToken?: string): Promise<{
    dossier: ValueChainDossier;
    financialAggregates: FinancialAggregateRow[];
  }> {
    const res = await fetch(`/api/v1/agent/value-chain/dossiers/${encodeURIComponent(id)}`, {
      headers: buildHeaders(adminJwtToken),
    });
    const data = await handleJsonResponse<{
      data: ValueChainDossier;
      financialAggregates: FinancialAggregateRow[];
    }>(res);
    return {
      dossier: data.data,
      financialAggregates: data.financialAggregates || [],
    };
  },

  async createDossier(
    params: {
      filiere: string;
      territoire?: string;
      periodeReference?: string;
      perimetreGeographique?: string;
      perimetreEconomique?: string;
      title?: string;
    },
    adminJwtToken?: string
  ): Promise<ValueChainDossier> {
    const res = await fetch('/api/v1/agent/value-chain/dossiers', {
      method: 'POST',
      headers: buildHeaders(adminJwtToken),
      body: JSON.stringify(params),
    });
    const data = await handleJsonResponse<{ data: ValueChainDossier }>(res);
    return data.data;
  },

  async deleteDossier(id: string, adminJwtToken?: string): Promise<void> {
    const res = await fetch(`/api/v1/agent/value-chain/dossiers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildHeaders(adminJwtToken),
    });
    await handleJsonResponse(res);
  },

  async seedFromObservatory(
    dossierId: string,
    observatoryData: {
      actors: ICCActor[];
      relationships: ActorRelationship[];
      fundingMechanisms: FundingMechanism[];
      projectsEvents: ProjectEvent[];
      infrastructures: Infrastructure[];
      webSources: WebSource[];
    },
    adminJwtToken?: string
  ): Promise<{ dossier: ValueChainDossier; addedCounts: Record<string, number> }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/seed-from-observatory`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
        body: JSON.stringify(observatoryData),
      }
    );
    const data = await handleJsonResponse<{
      data: ValueChainDossier;
      addedCounts: Record<string, number>;
    }>(res);
    return { dossier: data.data, addedCounts: data.addedCounts || {} };
  },

  async collectFromInternet(
    dossierId: string,
    params: {
      queries?: string[];
      targetUrls?: string[];
      model?: string;
    },
    adminJwtToken?: string
  ): Promise<{
    dossier: ValueChainDossier;
    run: WebCollectionRun;
    extractedSummary: string[];
  }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/collect-web`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
        body: JSON.stringify(params),
      }
    );
    const data = await handleJsonResponse<{
      data: ValueChainDossier;
      run: WebCollectionRun;
      extractedSummary: string[];
    }>(res);
    return {
      dossier: data.data,
      run: data.run,
      extractedSummary: data.extractedSummary || [],
    };
  },

  async ingestDocument(
    dossierId: string,
    params: { title: string; content: string; sourceReference?: string; model?: string },
    adminJwtToken?: string
  ): Promise<{ dossier: ValueChainDossier; summary: string[] }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/ingest-document`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
        body: JSON.stringify(params),
      }
    );
    const data = await handleJsonResponse<{ data: ValueChainDossier; summary: string[] }>(res);
    return { dossier: data.data, summary: data.summary || [] };
  },

  async sendAdminChat(
    dossierId: string,
    params: { message: string; allowWebLookup?: boolean; model?: string },
    adminJwtToken?: string
  ): Promise<{ dossier: ValueChainDossier; reply: AgentChatMessage }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/chat`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
        body: JSON.stringify(params),
      }
    );
    const data = await handleJsonResponse<{ data: ValueChainDossier; reply: AgentChatMessage }>(res);
    return { dossier: data.data, reply: data.reply };
  },

  async synthesize(
    dossierId: string,
    model?: string,
    adminJwtToken?: string
  ): Promise<{ dossier: ValueChainDossier; summary: string[] }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/synthesize`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
        body: JSON.stringify({ model }),
      }
    );
    const data = await handleJsonResponse<{ data: ValueChainDossier; summary: string[] }>(res);
    return { dossier: data.data, summary: data.summary || [] };
  },

  async enrichFromStrategy(
    dossierId: string,
    adminJwtToken?: string
  ): Promise<{ dossier: ValueChainDossier; matchedOfficialSectors: string[]; summary: string[] }> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/enrich-from-strategy`,
      {
        method: 'POST',
        headers: buildHeaders(adminJwtToken),
      }
    );
    const data = await handleJsonResponse<{
      data: ValueChainDossier;
      matchedOfficialSectors: string[];
      summary: string[];
    }>(res);
    return {
      dossier: data.data,
      matchedOfficialSectors: data.matchedOfficialSectors || [],
      summary: data.summary || [],
    };
  },

  async exportMarkdown(dossierId: string, adminJwtToken?: string): Promise<string> {
    const res = await fetch(
      `/api/v1/agent/value-chain/dossiers/${encodeURIComponent(dossierId)}/export/markdown`,
      { headers: buildHeaders(adminJwtToken) }
    );
    const data = await handleJsonResponse<{ markdown: string }>(res);
    return data.markdown;
  },
};
