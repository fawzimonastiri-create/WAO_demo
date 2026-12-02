import React, { useState } from 'react';
import { useApp, NavTab } from '../context/AppContext';
import {
  LayoutDashboard,
  Map,
  Building2,
  PlusCircle,
  FileSpreadsheet,
  Radio,
  Layers,
  FileText,
  Bell,
  Bot,
  ShieldCheck,
  Menu,
  X,
  Compass,
  Search,
  ExternalLink,
  Sparkles,
  BookMarked,
  Landmark,
} from 'lucide-react';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  badgeColor?: string;
}

export const Navigation: React.FC = () => {
  const { activeTab, setActiveTab, actors, sources, news, qualityIssues, filterDemo, setFilterDemo } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState<'FR' | 'AR' | 'EN'>('FR');

  const pendingCount = actors.filter((a) => a.validationStatus === 'En attente' || a.validationStatus === 'Nouveau').length;

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'map', label: 'Cartographie', icon: Map, badge: `${actors.filter(a => a.latitude && a.longitude).length} géoloc`, badgeColor: 'bg-teal-500/20 text-teal-300' },
    { id: 'actors', label: 'Acteurs ICC', icon: Building2, badge: actors.length, badgeColor: 'bg-slate-800 text-slate-300' },
    { id: 'collect', label: 'Collecte de données', icon: PlusCircle },
    { id: 'import', label: 'Importation fichiers', icon: FileSpreadsheet },
    { id: 'sources', label: 'Sources Web', icon: Radio, badge: sources.length, badgeColor: 'bg-slate-800 text-slate-300' },
    { id: 'sectors', label: 'Analyse sectorielle', icon: Layers },
    { id: 'strategy', label: 'Assise Stratégique', icon: BookMarked, badge: 'Tfanen', badgeColor: 'bg-teal-500/20 text-teal-300' },
    { id: 'open-budget', label: 'Open Budget', icon: Landmark, badge: 'Mission 21', badgeColor: 'bg-amber-500/20 text-amber-300' },
    { id: 'reports', label: 'Rapports & Synthèses', icon: FileText },
    { id: 'news', label: 'Actualités & Veille', icon: Bell, badge: news.length, badgeColor: 'bg-purple-500/20 text-purple-300' },
    { id: 'ai-assistant', label: 'Assistant IA', icon: Bot, badge: 'Agent', badgeColor: 'bg-cyan-500/20 text-cyan-300' },
    {
      id: 'admin',
      label: 'Administration',
      icon: ShieldCheck,
      badge: pendingCount > 0 ? `${pendingCount} attente` : undefined,
      badgeColor: 'bg-amber-500/20 text-amber-300',
    },
  ];

  return (
    <>
      {/* Top Main Institutional Header */}
      <header className="bg-slate-950 border-b border-slate-800 sticky top-0 z-40 backdrop-blur-md">
        <div className="px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Identity */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 text-slate-400 hover:text-white rounded-lg focus:outline-none"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer select-none group"
            >
              {/* Institutional emblem */}
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-600 via-teal-500 to-cyan-400 flex items-center justify-center text-slate-950 font-black shadow-md shadow-teal-500/20 group-hover:scale-105 transition-transform">
                <Compass className="w-5 h-5 text-slate-950" />
              </div>

              <div>
                <div className="text-sm font-black tracking-wider text-white flex items-center gap-1.5">
                  ICC MAPPING <span className="text-teal-400">INTELLIGENCE</span>
                  <span className="text-[10px] uppercase font-semibold px-1.5 py-0.2 rounded bg-slate-800 text-teal-300 border border-slate-700">
                    Tunisie
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 hidden sm:block truncate max-w-sm">
                  Observatoire des Industries Culturelles & Créatives
                </div>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Demo Toggle & Languages */}
          <div className="flex items-center gap-3">
            {/* Demo vs Real Badge */}
            <div className="hidden md:flex items-center gap-1 text-[11px] bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg">
              <span className="text-slate-400">Filtre :</span>
              <button
                onClick={() => setFilterDemo('all')}
                className={`px-2 py-0.5 rounded font-medium ${filterDemo === 'all' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                Tous ({actors.length})
              </button>
              <button
                onClick={() => setFilterDemo('real-only')}
                className={`px-2 py-0.5 rounded font-medium ${filterDemo === 'real-only' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                Terrain ({actors.filter(a => !a.isDemoData).length})
              </button>
            </div>

            {/* Language Switcher */}
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                onClick={() => setCurrentLang('FR')}
                className={`px-2 py-0.5 rounded transition-colors ${currentLang === 'FR' ? 'bg-slate-800 text-teal-300' : 'text-slate-400 hover:text-slate-200'}`}
              >
                FR
              </button>
              <button
                onClick={() => {
                  setCurrentLang('AR');
                  alert('La localisation en langue Arabe (العربية) avec support RTL complet est préparée dans l\'architecture et sera disponible en version 0.2.');
                }}
                className={`px-2 py-0.5 rounded transition-colors ${currentLang === 'AR' ? 'bg-slate-800 text-teal-300' : 'text-slate-400 hover:text-slate-200'}`}
                title="العربية (قريباً)"
              >
                عربي
              </button>
              <button
                onClick={() => {
                  setCurrentLang('EN');
                  alert('English localization is scheduled for version 0.2.');
                }}
                className={`px-2 py-0.5 rounded transition-colors ${currentLang === 'EN' ? 'bg-slate-800 text-teal-300' : 'text-slate-400 hover:text-slate-200'}`}
              >
                EN
              </button>
            </div>

            {/* Quick Add CTA */}
            <button
              onClick={() => setActiveTab('collect')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Ajouter
            </button>
          </div>
        </div>

        {/* Secondary Navigation Ribbon (Desktop) */}
        <div className="hidden lg:flex px-4 border-t border-slate-800/80 bg-slate-900/60 overflow-x-auto scrollbar-none">
          <nav className="flex space-x-1 py-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-slate-800 text-teal-300 border border-teal-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`ml-1 px-1.5 py-0.2 text-[10px] font-bold rounded-full ${
                        item.badgeColor || 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex">
          <div className="w-72 bg-slate-900 border-r border-slate-800 h-full p-4 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="font-bold text-sm text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-400" />
                  Menu Principal
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="text-slate-400 p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? 'bg-teal-600 text-white shadow'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </div>
                      {item.badge !== undefined && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-950/60 font-mono">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-2">
              <div>ICC Mapping Intelligence — Tunisie</div>
              <div className="text-[10px] text-slate-500">Observatoire des Industries Culturelles & Créatives (0.1)</div>
            </div>
          </div>

          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}
    </>
  );
};
