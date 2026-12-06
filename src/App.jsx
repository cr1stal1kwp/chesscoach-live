import { useCallback, useMemo, useState } from 'react';
import { Crown, FolderOpen, PlayCircle, Settings, Swords } from 'lucide-react';
import ImportScreen from './components/ImportScreen.jsx';
import CoachReviewScreen from './components/CoachReviewScreen.jsx';
import PracticeScreen from './components/PracticeScreen.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import {
  deleteReviewedGame,
  loadMistakeBank,
  loadReviewedGames,
  loadSettings,
  markMistakeAttempt,
  recordReviewedGame,
  removeMistakeFromBank,
  saveSettings,
} from './services/storage.js';
import { voiceService } from './services/voiceService.js';

export default function App() {
  const [activeView, setActiveView] = useState('import'); // 'import' | 'review' | 'practice'
  const [settings, setSettings] = useState(() => loadSettings());
  const [reviewedGames, setReviewedGames] = useState(() => loadReviewedGames());
  const [mistakeBank, setMistakeBank] = useState(() => loadMistakeBank());

  const [activeGame, setActiveGame] = useState(null);
  const [lastAnalysis, setLastAnalysis] = useState(null);
  const [practiceTasks, setPracticeTasks] = useState([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleUpdateSettings = useCallback((partial) => {
    setSettings((prev) => {
      const next = saveSettings({ ...prev, ...partial });
      return next;
    });
  }, []);

  const handleSelectGame = useCallback((game) => {
    voiceService.stop();
    setActiveGame(game);
    setActiveView('review');
  }, []);

  const handleAnalysisComplete = useCallback((game, analysis) => {
    setLastAnalysis(analysis);
    if (Array.isArray(analysis?.practiceTasks)) {
      setPracticeTasks(analysis.practiceTasks);
    }
    const { games, mistakes } = recordReviewedGame(game, analysis);
    setReviewedGames(games);
    setMistakeBank(mistakes);
  }, []);

  const handleOpenPractice = useCallback((tasks, analysis) => {
    voiceService.stop();
    if (Array.isArray(tasks)) setPracticeTasks(tasks);
    if (analysis) setLastAnalysis(analysis);
    setActiveView('practice');
  }, []);

  const handleMistakeAttempt = useCallback((mistakeId, solved) => {
    const updated = markMistakeAttempt(mistakeId, solved);
    setMistakeBank(updated);
  }, []);

  const handleRemoveMistake = useCallback((mistakeId) => {
    const updated = removeMistakeFromBank(mistakeId);
    setMistakeBank(updated);
  }, []);

  const handleDeleteReviewedGame = useCallback((gameId) => {
    const updated = deleteReviewedGame(gameId);
    setReviewedGames(updated);
  }, []);

  const handleReopenReviewedGame = useCallback((rg) => {
    voiceService.stop();
    setActiveGame({
      id: rg.id,
      source: rg.source || 'pgn',
      url: rg.url || null,
      pgn: rg.pgn,
      white: rg.white,
      black: rg.black,
      userColor: rg.userColor,
      userResult: rg.userResult,
      resultCode: rg.resultCode,
      termination: rg.opening,
      timeClass: rg.timeClass,
      timeControl: rg.timeControl,
      endTime: rg.reviewedAt,
      moveCount: Math.ceil((rg.totalPlies || 0) / 2),
      openingName: rg.opening,
    });
    setActiveView('review');
  }, []);

  const handleBackupImported = useCallback(() => {
    setSettings(loadSettings());
    setReviewedGames(loadReviewedGames());
    setMistakeBank(loadMistakeBank());
  }, []);

  const pendingMistakesCount = useMemo(
    () => mistakeBank.filter((m) => (m.solvedCount || 0) === 0).length,
    [mistakeBank]
  );

  const aiVoiceBadge = useMemo(() => {
    const hasGemini = Boolean(settings.geminiApiKey);
    const hasEl = Boolean(settings.elevenLabsApiKey);
    if (hasGemini && settings.ttsProvider === 'elevenlabs' && hasEl) {
      return { ok: true, label: 'Gemini + ElevenLabs' };
    }
    if (hasGemini) {
      return {
        ok: true,
        label: settings.ttsProvider === 'webspeech' ? 'Gemini + Браузер' : 'Gemini + 3.8 TTS',
      };
    }
    return { ok: false, label: 'Настроить ключи' };
  }, [settings.geminiApiKey, settings.elevenLabsApiKey, settings.ttsProvider]);

  const switchView = (nextView) => {
    if (nextView === 'review' && !activeGame) return;
    voiceService.stop();
    setActiveView(nextView);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0f1117] text-slate-100">
      {/* Верхняя навигация */}
      <header className="sticky top-0 z-40 bg-[#0f1117]/90 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          {/* Логотип */}
          <button
            type="button"
            onClick={() => switchView('import')}
            className="flex items-center gap-2.5 group cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/20">
              <Crown className="w-5 h-5" />
            </div>
            <div className="text-left leading-tight">
              <span className="font-black text-sm sm:text-base tracking-tight text-slate-50 group-hover:text-emerald-300 transition-colors">
                ChessCoach <span className="text-emerald-400">Live</span>
              </span>
              <span className="hidden md:block text-[10px] text-slate-400 font-medium">
                Stockfish 19 · Персональный AI-тренер
              </span>
            </div>
          </button>

          {/* Навигационные вкладки */}
          <nav className="flex items-center gap-1 bg-[#161922] border border-slate-800 rounded-xl p-1">
            <button
              type="button"
              onClick={() => switchView('import')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeView === 'import'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Партии</span>
            </button>

            <button
              type="button"
              disabled={!activeGame}
              onClick={() => switchView('review')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                activeView === 'review'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>Разбор</span>
            </button>

            <button
              type="button"
              onClick={() => switchView('practice')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeView === 'practice'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Практика</span>
              {pendingMistakesCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    activeView === 'practice'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {pendingMistakesCount}
                </span>
              )}
            </button>
          </nav>

          {/* Статус AI + Настройки */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                aiVoiceBadge.ok
                  ? 'bg-[#161922] hover:bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/45 text-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  aiVoiceBadge.ok ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span className="hidden sm:inline">{aiVoiceBadge.label}</span>
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Основной экран */}
      <main className="flex-1">
        {activeView === 'import' && (
          <ImportScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onSelectGame={handleSelectGame}
            reviewedGames={reviewedGames}
            onDeleteReviewedGame={handleDeleteReviewedGame}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {activeView === 'review' && activeGame && (
          <CoachReviewScreen
            game={activeGame}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onAnalysisComplete={handleAnalysisComplete}
            onOpenPractice={handleOpenPractice}
            onBackToImport={() => switchView('import')}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {activeView === 'practice' && (
          <PracticeScreen
            practiceTasks={practiceTasks}
            lastAnalysis={lastAnalysis}
            mistakeBank={mistakeBank}
            reviewedGames={reviewedGames}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onMistakeAttempt={handleMistakeAttempt}
            onRemoveMistake={handleRemoveMistake}
            onReopenReviewedGame={handleReopenReviewedGame}
            onBackToReview={() => switchView('review')}
            hasActiveGame={Boolean(activeGame)}
          />
        )}
      </main>

      {/* Подвал */}
      <footer className="border-t border-slate-800/70 py-3 px-4 text-center text-[11px] text-slate-500">
        ChessCoach Live · Stockfish 19 WASM (однопоточный, локально в браузере) · Gemini 4 Hydrogen Free Tier · ElevenLabs v4 &amp; Gemini 3.8 Flash TTS
      </footer>

      {/* Модальное окно настроек */}
      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onSave={(next) => {
          handleUpdateSettings(next);
          setIsSettingsOpen(false);
        }}
        onClose={() => setIsSettingsOpen(false)}
        onBackupImported={handleBackupImported}
      />
    </div>
  );
}