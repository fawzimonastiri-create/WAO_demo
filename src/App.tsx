import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navigation } from './components/Navigation';
import { DashboardPage } from './pages/DashboardPage';
import { InteractiveMap } from './components/InteractiveMap';
import { ActorsPage } from './pages/ActorsPage';
import { DataCollectionPage } from './pages/DataCollectionPage';
import { DataImportPage } from './pages/DataImportPage';
import { WebSourcesPage } from './pages/WebSourcesPage';
import { SectorAnalysisPage } from './pages/SectorAnalysisPage';
import { NationalStrategyPage } from './pages/NationalStrategyPage';
import { OpenBudgetPage } from './pages/OpenBudgetPage';
import { ReportsPage } from './pages/ReportsPage';
import { NewsPage } from './pages/NewsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AdminPage } from './pages/AdminPage';
import { ActorDetailModal } from './components/ActorDetailModal';
import { Compass, Loader2 } from 'lucide-react';

const AppContent: React.FC = () => {
  const { activeTab, filteredActors, selectedActorForDetail, setSelectedActorForDetail, loading } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 p-6 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-teal-500/10 text-teal-400 flex items-center justify-center border border-teal-500/30 animate-pulse">
          <Compass className="w-8 h-8" />
        </div>
        <div className="text-center space-y-1">
          <div className="text-sm font-bold text-white tracking-wider uppercase">
            ICC Mapping Intelligence — Tunisie
          </div>
          <div className="text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-400" />
            Chargement de la base persistante IndexedDB...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Navigation Header */}
      <Navigation />

      {/* Main Content Area */}
      <main className="flex-1 overflow-x-hidden">
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'map' && (
          <InteractiveMap
            actors={filteredActors}
            onSelectActor={(actor) => setSelectedActorForDetail(actor)}
          />
        )}
        {activeTab === 'actors' && <ActorsPage />}
        {activeTab === 'collect' && <DataCollectionPage />}
        {activeTab === 'import' && <DataImportPage />}
        {activeTab === 'sources' && <WebSourcesPage />}
        {activeTab === 'sectors' && <SectorAnalysisPage />}
        {activeTab === 'strategy' && <NationalStrategyPage />}
        {activeTab === 'open-budget' && <OpenBudgetPage />}
        {activeTab === 'reports' && <ReportsPage />}
        {activeTab === 'news' && <NewsPage />}
        {activeTab === 'ai-assistant' && <AiAssistantPage />}
        {activeTab === 'admin' && <AdminPage />}
      </main>

      {/* Modal Profile / Editor */}
      {selectedActorForDetail && (
        <ActorDetailModal
          actor={selectedActorForDetail}
          onClose={() => setSelectedActorForDetail(null)}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
