import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { EcosystemNews, ICCSector } from '../models/types';
import { ICC_SECTORS } from '../models/constants';
import {
  Bell,
  Plus,
  ExternalLink,
  Calendar,
  Sparkles,
  Award,
  BookOpen,
  Filter,
  Trash2,
  Tag,
} from 'lucide-react';

export const NewsPage: React.FC = () => {
  const { news, createNews, deleteNews } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // New item form
  const [newItem, setNewItem] = useState<Partial<EcosystemNews>>({
    title: '',
    summary: '',
    category: 'Appel à projets',
    sourceName: '',
    sourceUrl: '',
    date: new Date().toISOString().substring(0, 10),
    sectors: ['Arts visuels & Plastiques'],
    status: 'Vérifié',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.title || !newItem.summary) return;

    const entry: EcosystemNews = {
      id: `news-${Date.now()}`,
      title: newItem.title,
      summary: newItem.summary,
      category: newItem.category as any,
      sourceName: newItem.sourceName || 'Veille Observatoire',
      sourceUrl: newItem.sourceUrl,
      date: newItem.date || new Date().toISOString().substring(0, 10),
      sectors: newItem.sectors || [],
      status: 'Vérifié',
    };

    await createNews(entry);
    setShowAddModal(false);
    setNewItem({
      title: '',
      summary: '',
      category: 'Appel à projets',
      sourceName: '',
      sourceUrl: '',
      date: new Date().toISOString().substring(0, 10),
      sectors: ['Arts visuels & Plastiques'],
      status: 'Vérifié',
    });
  };

  const filteredNews = selectedCategory === 'all'
    ? news
    : news.filter((n) => n.category === selectedCategory);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Bell className="w-6 h-6 text-teal-400" />
            Actualités, Appels à Projets & Veille Stratégique
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Suivi des opportunités de financement, résidences, festivals et évolutions des politiques culturelles.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
        >
          <Plus className="w-4 h-4" />
          Ajouter une opportunité
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        {['all', 'Appel à projets', 'Opportunité de financement', 'Événement / Festival', 'Politique culturelle', 'Étude / Rapport'].map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-xl border transition-all ${
              selectedCategory === cat
                ? 'bg-slate-800 text-teal-300 border-teal-500 shadow'
                : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
            }`}
          >
            {cat === 'all' ? 'Toutes les actualités' : cat}
          </button>
        ))}
      </div>

      {/* News Feed List */}
      <div className="space-y-4">
        {filteredNews.map((item) => (
          <div
            key={item.id}
            className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row md:items-start justify-between gap-4 hover:border-slate-600 transition-colors"
          >
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-teal-500/10 text-teal-300 border border-teal-500/30">
                  {item.category}
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {item.date}
                </span>
                <span className="text-[11px] text-slate-500">• Source: {item.sourceName}</span>
              </div>

              <h3 className="text-base font-bold text-white leading-snug">{item.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>

              {/* Sectors tags */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.sectors.map((sec) => (
                  <span
                    key={sec}
                    className="px-2 py-0.5 rounded text-[10px] bg-slate-900 text-slate-400 border border-slate-800"
                  >
                    #{sec.split(',')[0]}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              {item.sourceUrl && (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-700 text-teal-300 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  Consulter la source <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                onClick={() => deleteNews(item.id)}
                className="p-1.5 text-slate-500 hover:text-rose-400 rounded transition-colors"
                title="Supprimer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-teal-400" />
                Publier une nouvelle alerte ou opportunité
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Titre de l'opportunité *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Appel à candidatures Festival de Carthage"
                  value={newItem.title}
                  onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Résumé & Modalités *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Critères d'éligibilité, montant des bourses, dates limites de soumission..."
                  value={newItem.summary}
                  onChange={(e) => setNewItem({ ...newItem, summary: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Catégorie</label>
                  <select
                    value={newItem.category}
                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  >
                    <option value="Appel à projets">Appel à projets</option>
                    <option value="Opportunité de financement">Opportunité de financement</option>
                    <option value="Événement / Festival">Événement / Festival</option>
                    <option value="Politique culturelle">Politique culturelle</option>
                    <option value="Étude / Rapport">Étude / Rapport</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    value={newItem.date}
                    onChange={(e) => setNewItem({ ...newItem, date: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Organisme émetteur</label>
                  <input
                    type="text"
                    placeholder="Ex: Tfanen / Institut Français"
                    value={newItem.sourceName}
                    onChange={(e) => setNewItem({ ...newItem, sourceName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Lien officiel URL</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={newItem.sourceUrl}
                    onChange={(e) => setNewItem({ ...newItem, sourceUrl: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold shadow"
                >
                  Publier l'actualité
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
