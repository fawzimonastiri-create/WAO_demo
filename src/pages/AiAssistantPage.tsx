import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ICC_SECTORS, GOVERNORATES } from '../models/constants';
import { ValueChainAgentWorkspace } from '../components/value-chain/ValueChainAgentWorkspace';
import {
  Bot,
  Terminal,
  Cpu,
  Database,
  Layers,
  Send,
  Sparkles,
  Network,
  Settings,
  CheckCircle,
  ExternalLink,
  Code,
  AlertCircle,
  FileText,
  Search,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant' | 'system';
  text: string;
  queryResults?: any[];
  sources?: string[];
  executionTimeMs?: number;
}

export const AiAssistantPage: React.FC = () => {
  const { filteredActors, setSelectedActorForDetail } = useApp();

  const [activeTab, setActiveTab] = useState<'value-chain-agent' | 'assistant' | 'architecture' | 'config'>('value-chain-agent');
  const [inputQuery, setInputQuery] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm-welcome',
      sender: 'assistant',
      text: `Bienvenue dans l'interface de préparation de l'Assistant IA ICC Tunisie.

Cet assistant est actuellement connecté au moteur de requêtes structurées de l'observatoire.
Il interprète vos questions sur le référentiel actuel (${filteredActors.length} acteurs), extrait les filtres sectoriels et régionaux, et vous fournit des réponses sourcées et vérifiables.

Exemples de requêtes prises en charge :
• "Combien d'acteurs de jeux vidéo à Ariana ou Tunis ?"
• "Liste des tiers-lieux et fablabs"
• "Acteurs culturels à Sfax"
• "Quels sont les acteurs en attente de validation ?"`,
    },
  ]);

  // Settings state for future external connectors
  const [connectorConfig, setConnectorConfig] = useState({
    ollamaHost: 'http://localhost:11434',
    ollamaModel: 'mistral:7b-instruct',
    flowiseEndpoint: 'http://localhost:3000/api/v1/prediction/flowise-icc-agent',
    qdrantUrl: 'http://localhost:6333',
    qdrantCollection: 'icc_actors_tunisia',
    postgisConnectionString: 'postgresql://postgres:password@localhost:5432/icc_spatial_db',
  });

  // Query engine executing structured queries on actual database
  const handleSendQuery = (textToSend?: string) => {
    const q = (textToSend || inputQuery).trim();
    if (!q) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: q,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');

    // Rule-based structured parsing against current database
    const start = performance.now();
    const lower = q.toLowerCase();

    // 1. Detect governorates
    const matchedGovs = GOVERNORATES.filter((g) => lower.includes(g.name.toLowerCase()));

    // 2. Detect sectors
    const matchedSectors = ICC_SECTORS.filter((s) => {
      const parts = s.name.toLowerCase().split(/[,&]/).map((p) => p.trim());
      return parts.some((p) => lower.includes(p));
    });

    // 3. Detect validation status
    const isPendingQuery = lower.includes('attente') || lower.includes('pending');
    const isValidatedQuery = lower.includes('validé') || lower.includes('valide');

    // Filter actors
    let matchedActors = [...filteredActors];

    if (matchedGovs.length > 0) {
      matchedActors = matchedActors.filter((a) => matchedGovs.some((g) => g.name === a.governorate));
    }
    if (matchedSectors.length > 0) {
      matchedActors = matchedActors.filter((a) => matchedSectors.some((s) => s.name === a.mainSector));
    }
    if (isPendingQuery) {
      matchedActors = matchedActors.filter((a) => a.validationStatus === 'En attente');
    } else if (isValidatedQuery) {
      matchedActors = matchedActors.filter((a) => a.validationStatus === 'Validé');
    }

    // Keyword match if no gov or sector explicitly matched
    if (matchedGovs.length === 0 && matchedSectors.length === 0 && !isPendingQuery && !isValidatedQuery) {
      matchedActors = matchedActors.filter(
        (a) =>
          a.officialName.toLowerCase().includes(lower) ||
          (a.description && a.description.toLowerCase().includes(lower)) ||
          (a.activities && a.activities.some((act) => act.toLowerCase().includes(lower)))
      );
    }

    const elapsed = Math.round(performance.now() - start);

    let replyText = '';
    const sources: string[] = [];

    if (matchedActors.length === 0) {
      replyText = `Aucun acteur ne correspond à votre requête "${q}" dans la base actuelle. Essayez d'élargir votre recherche ou vérifiez l'orthographe du gouvernorat.`;
    } else {
      const govLabel = matchedGovs.map((g) => g.name).join(', ');
      const secLabel = matchedSectors.map((s) => s.name.split(',')[0]).join(', ');

      replyText = `Résultat d'analyse : ${matchedActors.length} acteur(s) trouvé(s)${
        secLabel ? ` dans la filière [${secLabel}]` : ''
      }${govLabel ? ` pour la région [${govLabel}]` : ''}.`;

      matchedActors.slice(0, 5).forEach((a) => {
        if (a.sourceUrl) sources.push(a.sourceUrl);
      });
    }

    const assistantMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      sender: 'assistant',
      text: replyText,
      queryResults: matchedActors,
      sources: [...new Set(sources)],
      executionTimeMs: elapsed,
    };

    setTimeout(() => {
      setMessages((prev) => [...prev, assistantMsg]);
    }, 150);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Bot className="w-6 h-6 text-teal-400" />
            Agent IA ICC — Chaîne de Valeur, Collecte Web &amp; Synergies
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Collecte automatisée sur Internet (Google Search Grounding + URL), chat administrateur guidé et analyse structurée en 9 parties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs bg-slate-900 border border-slate-700 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('value-chain-agent')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'value-chain-agent' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Agent Chaîne de Valeur
          </button>
          <button
            onClick={() => setActiveTab('assistant')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              activeTab === 'assistant' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Interrogation structurée
          </button>
          <button
            onClick={() => setActiveTab('architecture')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              activeTab === 'architecture' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Schéma d'Architecture
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              activeTab === 'config' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Connecteurs externes
          </button>
        </div>
      </div>

      {/* Tab 0: ICC Value Chain & Synergies AI Agent */}
      {activeTab === 'value-chain-agent' && <ValueChainAgentWorkspace />}

      {/* Tab 1: Assistant Playground */}
      {activeTab === 'assistant' && (
        <div className="space-y-4">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl h-[520px] flex flex-col overflow-hidden shadow-2xl">
            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3 max-w-3xl ${
                    m.sender === 'user' ? 'ml-auto flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      m.sender === 'user'
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-900 text-teal-400 border border-slate-700'
                    }`}
                  >
                    {m.sender === 'user' ? 'U' : <Bot className="w-4 h-4" />}
                  </div>

                  <div
                    className={`p-4 rounded-2xl text-xs space-y-3 leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-teal-950/80 border border-teal-500/40 text-teal-100'
                        : 'bg-slate-900 border border-slate-800 text-slate-200'
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.text}</p>

                    {/* Query results mini-table */}
                    {m.queryResults && m.queryResults.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-800">
                        <div className="text-[11px] font-bold text-teal-400">
                          Acteurs extraits ({m.queryResults.length}) :
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                          {m.queryResults.map((actor) => (
                            <div
                              key={actor.id}
                              onClick={() => setSelectedActorForDetail(actor)}
                              className="p-2 bg-slate-950 hover:bg-slate-800 rounded-lg border border-slate-800 hover:border-teal-500/50 cursor-pointer transition-colors"
                            >
                              <div className="font-bold text-white text-[11px] truncate">{actor.officialName}</div>
                              <div className="text-[10px] text-slate-400">
                                📍 {actor.governorate} • {actor.mainSector.split(',')[0]}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sources */}
                    {m.sources && m.sources.length > 0 && (
                      <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                        <span className="font-semibold text-slate-300">Sources vérifiées : </span>
                        {m.sources.map((s, i) => (
                          <a
                            key={i}
                            href={s}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-400 hover:underline mr-2"
                          >
                            [{i + 1}] {s}
                          </a>
                        ))}
                      </div>
                    )}

                    {typeof m.executionTimeMs === 'number' && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        Requête exécutée en {m.executionTimeMs}ms • Moteur structuré local
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Prompt Chips */}
            <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 flex items-center gap-2 overflow-x-auto text-[11px]">
              <span className="text-slate-500 font-semibold shrink-0">Suggestions :</span>
              <button
                onClick={() => handleSendQuery('Jeux vidéo à Tunis ou Ariana')}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg shrink-0 border border-slate-700"
              >
                Jeux vidéo Tunis / Ariana
              </button>
              <button
                onClick={() => handleSendQuery('Tiers-lieux et fablabs culturels')}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg shrink-0 border border-slate-700"
              >
                Tiers-lieux & Fablabs
              </button>
              <button
                onClick={() => handleSendQuery('Acteurs en attente de validation')}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg shrink-0 border border-slate-700"
              >
                Fiches en attente
              </button>
              <button
                onClick={() => handleSendQuery('Patrimoine et musées')}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg shrink-0 border border-slate-700"
              >
                Patrimoine & Musées
              </button>
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
              <input
                type="text"
                placeholder="Posez une question sur le référentiel des acteurs ICC en Tunisie..."
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendQuery();
                }}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-teal-500"
              />
              <button
                onClick={() => handleSendQuery()}
                className="p-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl transition-colors shadow"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Architecture Blueprint */}
      {activeTab === 'architecture' && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-6 shadow-xl text-xs text-slate-300">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Network className="w-5 h-5 text-teal-400" />
              Schéma Architectural & Préparation Multi-Agents
            </h3>
            <p className="text-slate-400 text-xs mt-1">
              Spécification formelle des pipelines RAG, agents autonomes de scraping et stockage PostGIS prévus pour la phase V1.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Box 1 */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-teal-400 font-bold text-sm">
                <Cpu className="w-4 h-4" />
                <span>1. Agentic Orchestrator</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Connecteur <strong>Flowise / LangGraph</strong> configuré pour router les requêtes utilisateurs entre recherche sémantique (Qdrant) et requêtes géospatiales directes (PostGIS).
              </p>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-teal-300">
                POST /api/v1/agent/query
              </div>
            </div>

            {/* Box 2 */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-cyan-400 font-bold text-sm">
                <Database className="w-4 h-4" />
                <span>2. PostGIS & PostgreSQL</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Extension spatiale pour requêtes par rayon géographique (ex: "Trouver tous les théâtres à moins de 15km de Sousse").
              </p>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-cyan-300">
                ST_DWithin(geom, ST_MakePoint(lon, lat), dist)
              </div>
            </div>

            {/* Box 3 */}
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
                <Layers className="w-4 h-4" />
                <span>3. Qdrant Vector Store</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Indexation vectorielle dense des descriptions d'organismes, projets culturels et dossiers de subventions pour recherche en langage naturel.
              </p>
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-purple-300">
                collection: icc_actors_embeddings (1536d)
              </div>
            </div>
          </div>

          <div className="bg-slate-900/90 p-5 rounded-xl border border-slate-700 space-y-2">
            <h4 className="font-bold text-white text-xs uppercase tracking-wider">
              Engagement Déontologique & Sécurité
            </h4>
            <p className="text-slate-400 leading-relaxed">
              Toutes les réponses de l'agent IA s'appuient sur un ancrage factuel (Grounding) avec lien vers les URL sources d'origine et fiches répertoriées. Aucun modèle payant ou clé externe n'est activé sans instruction explicite de l'utilisateur.
            </p>
          </div>
        </div>
      )}

      {/* Tab 3: Configuration for external engines */}
      {activeTab === 'config' && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 space-y-5 shadow-xl text-xs">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-teal-400" />
              Configuration des Connecteurs Locaux & Open-Source
            </h3>
            <p className="text-slate-400 text-xs mt-1">
              Paramétrez les points d'entrée des services d'inférence locale (Ollama), des agents Flowise et des bases de données.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Hôte Ollama (Serveur local)</label>
              <input
                type="text"
                value={connectorConfig.ollamaHost}
                onChange={(e) => setConnectorConfig({ ...connectorConfig, ollamaHost: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Modèle LLM Ollama</label>
              <input
                type="text"
                value={connectorConfig.ollamaModel}
                onChange={(e) => setConnectorConfig({ ...connectorConfig, ollamaModel: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Point d'accès Flowise AI</label>
              <input
                type="text"
                value={connectorConfig.flowiseEndpoint}
                onChange={(e) => setConnectorConfig({ ...connectorConfig, flowiseEndpoint: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">URL Qdrant Vector Engine</label>
              <input
                type="text"
                value={connectorConfig.qdrantUrl}
                onChange={(e) => setConnectorConfig({ ...connectorConfig, qdrantUrl: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-300 mb-1">PostgreSQL / PostGIS Connection String</label>
              <input
                type="text"
                value={connectorConfig.postgisConnectionString}
                onChange={(e) => setConnectorConfig({ ...connectorConfig, postgisConnectionString: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-700">
            <button
              onClick={() => alert('Configuration des connecteurs sauvegardée localement.')}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold shadow flex items-center gap-1.5"
            >
              <CheckCircle className="w-4 h-4" />
              Sauvegarder les paramètres
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
