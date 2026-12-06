import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  Lightbulb,
  Loader2,
  RotateCcw,
  Swords,
  Target,
  Trash2,
  Trophy,
  Undo2,
} from 'lucide-react';
import ChessBoard, { getSoundTypeForMove, playChessSound } from './ChessBoard.jsx';
import { CLASSIFICATION_META, stockfishService } from '../engine/stockfishService.js';
import { computeInsights, downloadBackupFile } from '../services/storage.js';
import { sanToSpokenRussian } from '../services/aiCoach.js';
import { voiceService } from '../services/voiceService.js';

const PHASE_LABELS = {
  opening: 'Дебют',
  middlegame: 'Миттельшпиль',
  endgame: 'Эндшпиль',
};

export default function PracticeScreen({
  practiceTasks = [],
  lastAnalysis = null,
  mistakeBank = [],
  reviewedGames = [],
  settings,
  onUpdateSettings,
  onMistakeAttempt,
  onRemoveMistake,
  onReopenReviewedGame,
  onBackToReview,
  hasActiveGame = false,
}) {
  const [subTab, setSubTab] = useState(() => {
    if (practiceTasks.length > 0) return 'sparring';
    if (mistakeBank.length > 0) return 'mistakes';
    return 'insights';
  });

  // ========== СОСТОЯНИЕ СПАРРИНГА ПРОТИВ STOCKFISH 19 ==========
  const [activeTask, setActiveTask] = useState(() => practiceTasks[0] || null);
  const [sparringFen, setSparringFen] = useState(() => practiceTasks[0]?.fen || new Chess().fen());
  const [sparringHistory, setSparringHistory] = useState([]); // [{ fenBefore, fenAfter, from, to, san, color }]
  const [sparringEval, setSparringEval] = useState(null);
  const [sparringHintArrow, setSparringHintArrow] = useState(null);
  const [isEngineThinking, setIsEngineThinking] = useState(false);
  const [sparringOutcome, setSparringOutcome] = useState(null);
  const [sparringElo, setSparringElo] = useState(() => {
    if (lastAnalysis) {
      const est =
        lastAnalysis.userColor === 'w'
          ? lastAnalysis.summary.whiteEstimatedElo
          : lastAnalysis.summary.blackEstimatedElo;
      if (est) return Math.max(600, Math.min(2600, est));
    }
    return settings.sparringElo || 1400;
  });
  const engineAbortRef = useRef(null);

  // ========== СОСТОЯНИЕ БАНКА ОШИБОК (ТРЕНАЖЁР ЗЕВКОВ) ==========
  const [mistakeFilterStatus, setMistakeFilterStatus] = useState('pending'); // 'all' | 'pending' | 'solved'
  const [mistakeFilterPhase, setMistakeFilterPhase] = useState('all'); // 'all' | 'opening' | 'middlegame' | 'endgame'
  const [activeMistake, setActiveMistake] = useState(() => mistakeBank[0] || null);
  const [drillState, setDrillState] = useState({
    fen: mistakeBank[0]?.fen || new Chess().fen(),
    status: 'waiting', // 'waiting' | 'checking' | 'solved' | 'wrong'
    message: '',
    lastMove: null,
    showHint: false,
    shake: false,
  });

  // Синхронизируем активную задачу при приходе новых заданий из разбора партии
  useEffect(() => {
    if (practiceTasks.length > 0 && !activeTask) {
      loadSparringTask(practiceTasks[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceTasks]);

  useEffect(() => {
    return () => {
      if (engineAbortRef.current) engineAbortRef.current.abort();
      voiceService.stop();
    };
  }, []);

  // Запускает новую спарринг-позицию против Stockfish 19
  const loadSparringTask = useCallback((task) => {
    if (!task) return;
    if (engineAbortRef.current) engineAbortRef.current.abort();

    setActiveTask(task);
    setSparringFen(task.fen);
    setSparringHistory([]);
    setSparringHintArrow(null);
    setSparringOutcome(null);
    setIsEngineThinking(false);
    setSparringEval(null);

    // Быстрая начальная оценка позиции для Eval Bar
    stockfishService
      .evaluatePosition(task.fen, { depth: 12 })
      .then((ev) => setSparringEval(ev))
      .catch(() => {});
  }, []);

  // Проверка окончания партии в спарринге
  const checkGameOverBanner = (chessInstance, playerColor) => {
    if (chessInstance.isCheckmate()) {
      const winner = chessInstance.turn() === 'w' ? 'b' : 'w';
      return winner === playerColor
        ? { type: 'win', text: 'Мат! Блестящая победа над Stockfish 19!' }
        : { type: 'loss', text: 'Stockfish 19 поставил мат. Попробуй переиграть эту позицию с начала!' };
    }
    if (chessInstance.isStalemate()) {
      return { type: 'draw', text: 'Пат — партия завершилась вничью.' };
    }
    if (chessInstance.isDraw()) {
      return { type: 'draw', text: 'Ничья (повторение позиции или недостаточно материала).' };
    }
    return null;
  };

  // Ход игрока в спарринге против Stockfish 19
  const handleSparringUserMove = async ({ from, to, promotion }) => {
    if (!activeTask || isEngineThinking || sparringOutcome) return;

    const chess = new Chess(sparringFen);
    let applied;
    try {
      applied = chess.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return;
    }
    if (!applied) return;

    playChessSound(getSoundTypeForMove(applied), settings.soundEffectsEnabled);
    setSparringHintArrow(null);

    const fenAfterUser = chess.fen();
    const userMoveEntry = {
      fenBefore: sparringFen,
      fenAfter: fenAfterUser,
      from: applied.from,
      to: applied.to,
      san: applied.san,
      color: applied.color,
    };

    setSparringFen(fenAfterUser);
    setSparringHistory((prev) => [...prev, userMoveEntry]);

    const overAfterUser = checkGameOverBanner(chess, activeTask.userColor);
    if (overAfterUser) {
      setSparringOutcome(overAfterUser);
      if (overAfterUser.type === 'win') {
        playChessSound('success', settings.soundEffectsEnabled);
      }
      return;
    }

    // Ход Stockfish 19 с выбранным рейтингом
    setIsEngineThinking(true);
    const controller = new AbortController();
    engineAbortRef.current = controller;

    try {
      // Небольшая пауза для естественного темпа игры
      await new Promise((r) => setTimeout(r, 280));
      if (controller.signal.aborted) return;

      const reply = await stockfishService.getEngineMove(fenAfterUser, {
        elo: sparringElo,
        movetime: 550,
        signal: controller.signal,
      });

      if (controller.signal.aborted || !reply) {
        setIsEngineThinking(false);
        return;
      }

      const chessReply = new Chess(fenAfterUser);
      const engineApplied = chessReply.move({
        from: reply.from,
        to: reply.to,
        promotion: reply.promotion || 'q',
      });

      if (engineApplied) {
        playChessSound(getSoundTypeForMove(engineApplied), settings.soundEffectsEnabled);
        const fenAfterEngine = chessReply.fen();
        setSparringFen(fenAfterEngine);
        setSparringHistory((prev) => [
          ...prev,
          {
            fenBefore: fenAfterUser,
            fenAfter: fenAfterEngine,
            from: engineApplied.from,
            to: engineApplied.to,
            san: engineApplied.san,
            color: engineApplied.color,
          },
        ]);

        if (reply.evalAfterEstimate) {
          setSparringEval(reply.evalAfterEstimate);
        }

        const overAfterEngine = checkGameOverBanner(chessReply, activeTask.userColor);
        if (overAfterEngine) {
          setSparringOutcome(overAfterEngine);
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        // ignore minor abort race
      }
    } finally {
      setIsEngineThinking(false);
    }
  };

  // Подсказка Stockfish 19 во время спарринга
  const requestSparringHint = async () => {
    if (isEngineThinking || sparringOutcome) return;
    setIsEngineThinking(true);
    try {
      const ev = await stockfishService.evaluatePosition(sparringFen, { depth: 13 });
      setSparringEval(ev);
      if (ev.bestMoveUci && ev.bestMoveUci.length >= 4) {
        setSparringHintArrow({
          from: ev.bestMoveUci.slice(0, 2),
          to: ev.bestMoveUci.slice(2, 4),
          color: 'green',
        });
      }
    } finally {
      setIsEngineThinking(false);
    }
  };

  // Отмена последнего полухода/пары ходов в спарринге
  const handleSparringTakeback = () => {
    if (isEngineThinking || sparringHistory.length === 0 || !activeTask) return;
    setSparringOutcome(null);
    setSparringHintArrow(null);

    // Откатываем до последнего хода игрока (1 или 2 полухода)
    const stepsBack =
      sparringHistory[sparringHistory.length - 1].color !== activeTask.userColor &&
      sparringHistory.length >= 2
        ? 2
        : 1;

    const trimmed = sparringHistory.slice(0, sparringHistory.length - stepsBack);
    const nextFen = trimmed.length > 0 ? trimmed[trimmed.length - 1].fenAfter : activeTask.fen;
    setSparringHistory(trimmed);
    setSparringFen(nextFen);
  };

  // ========== ЛОГИКА БАНКА ОШИБОК ==========
  const filteredMistakes = useMemo(() => {
    return mistakeBank.filter((m) => {
      if (mistakeFilterStatus === 'pending' && (m.solvedCount || 0) > 0) return false;
      if (mistakeFilterStatus === 'solved' && (m.solvedCount || 0) === 0) return false;
      if (mistakeFilterPhase !== 'all' && m.phase !== mistakeFilterPhase) return false;
      return true;
    });
  }, [mistakeBank, mistakeFilterStatus, mistakeFilterPhase]);

  const selectMistakeForDrill = useCallback((item) => {
    if (!item) return;
    setActiveMistake(item);
    setDrillState({
      fen: item.fen,
      status: 'waiting',
      message: `В партии против ${item.opponent} ты сыграл ${item.playedSan} (${
        CLASSIFICATION_META[item.classification]?.label.toLowerCase() || 'ошибка'
      }). Найди сильнейший ход!`,
      lastMove: null,
      showHint: false,
      shake: false,
    });
  }, []);

  // Если выбранная ошибка была удалена или не инициализирована
  useEffect(() => {
    if (subTab === 'mistakes' && filteredMistakes.length > 0) {
      const stillExists = activeMistake && mistakeBank.some((m) => m.id === activeMistake.id);
      if (!stillExists) {
        selectMistakeForDrill(filteredMistakes[0]);
      }
    }
  }, [subTab, filteredMistakes, activeMistake, mistakeBank, selectMistakeForDrill]);

  const handleDrillMove = async ({ from, to, promotion }) => {
    if (!activeMistake || drillState.status === 'checking' || drillState.status === 'solved') return;

    const temp = new Chess(activeMistake.fen);
    let applied;
    try {
      applied = temp.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return;
    }
    if (!applied) return;

    playChessSound(getSoundTypeForMove(applied), settings.soundEffectsEnabled);

    setDrillState({
      fen: temp.fen(),
      status: 'checking',
      message: 'Stockfish 19 проверяет решение...',
      lastMove: { from, to },
      showHint: false,
      shake: false,
    });

    try {
      const check = await stockfishService.evaluateCandidateMove(
        activeMistake.fen,
        { from, to, promotion: applied.promotion },
        { depth: 14 }
      );

      if (check.isSolved) {
        playChessSound('success', settings.soundEffectsEnabled);
        onMistakeAttempt?.(activeMistake.id, true);
        const praise = `Верно! Ход ${sanToSpokenRussian(check.san)} решает задачу!`;
        setDrillState({
          fen: check.fenAfter,
          status: 'solved',
          message: `Отлично! Ход ${check.san} (${sanToSpokenRussian(check.san)}) — верное решение!`,
          lastMove: { from, to },
          showHint: false,
          shake: false,
        });
        if (settings.voiceAutoSpeak) {
          voiceService.speak(praise, settings);
        }
      } else {
        playChessSound('error', settings.soundEffectsEnabled);
        onMistakeAttempt?.(activeMistake.id, false);
        setDrillState({
          fen: check.fenAfter,
          status: 'wrong',
          message: `Ход ${check.san} не подходит (потеря шансов ${check.winDrop}%). Попробуй другой вариант!`,
          lastMove: { from, to },
          showHint: false,
          shake: true,
        });

        setTimeout(() => {
          setDrillState((prev) =>
            prev.status === 'wrong'
              ? {
                  ...prev,
                  fen: activeMistake.fen,
                  status: 'waiting',
                  lastMove: null,
                  shake: false,
                }
              : prev
          );
        }, 1250);
      }
    } catch (err) {
      setDrillState((prev) => ({
        ...prev,
        fen: activeMistake.fen,
        status: 'waiting',
        message: `Ошибка проверки: ${err.message}`,
      }));
    }
  };

  // Запускает ошибку из банка в режиме доигрывания против Stockfish 19
  const launchMistakeAsSparring = (item) => {
    const task = {
      id: `bank-${item.id}`,
      ply: item.ply,
      moveNumber: item.moveNumber,
      phase: item.phase,
      classification: item.classification,
      fen: item.fen,
      userColor: item.userColor,
      playedSan: item.playedSan,
      bestMoveUci: item.bestMoveUci,
      bestMoveSan: item.bestMoveSan,
      title: `Позиция с ${item.moveNumber}-го хода против ${item.opponent}`,
      goal: `Дебют: ${item.opening}. В партии здесь был ход ${item.playedSan}. Доиграй позицию сильнее против Stockfish 19!`,
    };
    loadSparringTask(task);
    setSubTab('sparring');
  };

  // Все доступные задания для спарринга (из последней партии + запасные из банка ошибок)
  const sparringChoices = useMemo(() => {
    if (practiceTasks.length > 0) return practiceTasks;
    return mistakeBank.slice(0, 6).map((m) => ({
      id: `bank-${m.id}`,
      ply: m.ply,
      moveNumber: m.moveNumber,
      phase: m.phase,
      classification: m.classification,
      fen: m.fen,
      userColor: m.userColor,
      playedSan: m.playedSan,
      bestMoveUci: m.bestMoveUci,
      bestMoveSan: m.bestMoveSan,
      title: `Исправь ${m.moveNumber}-й ход против ${m.opponent}`,
      goal: `${m.opening} · В партии был ход ${m.playedSan}`,
    }));
  }, [practiceTasks, mistakeBank]);

  const insights = useMemo(
    () => computeInsights(reviewedGames, mistakeBank),
    [reviewedGames, mistakeBank]
  );

  // Стрелки для тренажёра ошибок
  const drillArrows = useMemo(() => {
    if (!activeMistake) return [];
    const list = [];
    if (drillState.status === 'waiting' && activeMistake.playedUci?.length >= 4) {
      list.push({
        from: activeMistake.playedUci.slice(0, 2),
        to: activeMistake.playedUci.slice(2, 4),
        color: 'red',
        opacity: 0.42,
      });
    }
    if ((drillState.showHint || drillState.status === 'solved') && activeMistake.bestMoveUci?.length >= 4) {
      list.push({
        from: activeMistake.bestMoveUci.slice(0, 2),
        to: activeMistake.bestMoveUci.slice(2, 4),
        color: 'green',
        opacity: 0.85,
      });
    }
    return list;
  }, [activeMistake, drillState.status, drillState.showHint]);

  return (
    <div className="max-w-[1340px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Заголовок и переключение 3 разделов практики */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {hasActiveGame && (
            <button
              type="button"
              onClick={onBackToReview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161922] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              К разбору партии
            </button>
          )}
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-100">
              Практика и Статистика
            </h2>
            <p className="text-xs text-slate-400">
              Доигрывай критические моменты против Stockfish 19 и закрывай личные пробелы
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#161922] border border-slate-800 rounded-xl p-1">
          {[
            { id: 'sparring', label: 'Против Stockfish 19', icon: Swords, count: sparringChoices.length },
            { id: 'mistakes', label: 'Банк моих ошибок', icon: Target, count: insights.mistakeBankPending },
            { id: 'insights', label: 'Аналитика (Insights)', icon: BarChart3, count: insights.totalGames },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      subTab === tab.id ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== 1. ДОИГРЫВАНИЕ ПРОТИВ STOCKFISH 19 ==================== */}
      {subTab === 'sparring' && (
        <>
          {!activeTask && sparringChoices.length === 0 ? (
            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-10 text-center space-y-3">
              <Swords className="w-10 h-10 text-violet-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-100">Пока нет заданий для спарринга</h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                Разбери любую свою партию с Chess.com, Lichess или из демо — тренер автоматически отберёт 2–4 главных критических момента для отработки против Stockfish 19.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Доска спарринга */}
              <div className="lg:col-span-7 xl:col-span-6 space-y-3">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#161922] border border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
                    <span className="text-sm font-bold text-slate-100">
                      Stockfish 19 ({sparringElo} Elo)
                    </span>
                  </div>
                  {isEngineThinking && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-violet-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Думает...
                    </span>
                  )}
                </div>

                <ChessBoard
                  fen={sparringFen}
                  orientation={activeTask?.userColor || 'w'}
                  interactive={!isEngineThinking && !sparringOutcome}
                  allowedColor={activeTask?.userColor || 'w'}
                  onMove={handleSparringUserMove}
                  lastMove={
                    sparringHistory.length > 0
                      ? {
                          from: sparringHistory[sparringHistory.length - 1].from,
                          to: sparringHistory[sparringHistory.length - 1].to,
                        }
                      : null
                  }
                  arrows={sparringHintArrow ? [sparringHintArrow] : []}
                  evaluation={sparringEval}
                  showEvalBar={true}
                />

                {sparringOutcome && (
                  <div
                    className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                      sparringOutcome.type === 'win'
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                        : sparringOutcome.type === 'loss'
                        ? 'bg-red-500/15 border-red-400/50 text-red-100'
                        : 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                      <Trophy className="w-4 h-4 flex-shrink-0" />
                      <span>{sparringOutcome.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadSparringTask(activeTask)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-xs font-semibold cursor-pointer"
                    >
                      Ещё раз
                    </button>
                  </div>
                )}

                {/* Панель управления спаррингом */}
                <div className="rounded-xl bg-[#161922] border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isEngineThinking || Boolean(sparringOutcome)}
                      onClick={requestSparringHint}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      Подсказка
                    </button>
                    <button
                      type="button"
                      disabled={isEngineThinking || sparringHistory.length === 0}
                      onClick={handleSparringTakeback}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Ход назад
                    </button>
                    <button
                      type="button"
                      onClick={() => loadSparringTask(activeTask)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Заново
                    </button>
                  </div>

                  <span className="font-mono text-xs text-slate-400">
                    Сделано ходов: {Math.ceil(sparringHistory.length / 2)}
                  </span>
                </div>
              </div>

              {/* Правая панель: Настройка силы Stockfish 19 и список заданий */}
              <div className="lg:col-span-5 xl:col-span-6 space-y-3">
                {/* Карточка активного задания */}
                {activeTask && (
                  <div className="rounded-2xl bg-gradient-to-b from-[#1a1f2e] to-[#151822] border border-violet-500/35 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[11px] font-bold">
                        {PHASE_LABELS[activeTask.phase] || 'Практика'} · Ход {activeTask.moveNumber}
                      </span>
                      <span className="text-xs text-slate-400">
                        Вы играете за{' '}
                        <strong className="text-slate-100">
                          {activeTask.userColor === 'w' ? 'белых' : 'чёрных'}
                        </strong>
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-100">{activeTask.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{activeTask.goal}</p>
                    {activeTask.playedSan && (
                      <p className="text-xs text-slate-400">
                        В исходной партии был сыгран ход{' '}
                        <span className="font-mono text-red-300 font-semibold">{activeTask.playedSan}</span>.
                        Попробуй довести позицию до победы или крепкой ничьей!
                      </p>
                    )}
                  </div>
                )}

                {/* Ползунок рейтинга спарринг-бота */}
                <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Сила спарринг-партнёра (Stockfish 19)
                    </span>
                    <span className="font-mono text-sm font-extrabold text-emerald-400">
                      {sparringElo} Elo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={600}
                    max={2600}
                    step={50}
                    value={sparringElo}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSparringElo(val);
                      onUpdateSettings?.({ sparringElo: val });
                    }}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-500">
                    <span>600 (Новичок)</span>
                    <span>1400 (Клуб)</span>
                    <span>2000 (КМС)</span>
                    <span>2600 (ГМ)</span>
                  </div>
                </div>

                {/* Список тренировочных заданий из партии */}
                <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Задания для отработки ({sparringChoices.length})
                  </p>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {sparringChoices.map((task) => {
                      const isCurrent = activeTask?.id === task.id;
                      const meta = CLASSIFICATION_META[task.classification];
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => loadSparringTask(task)}
                          className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-violet-500/15 border-violet-400/50'
                              : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-100">{task.title}</span>
                            {meta && (
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}>
                                {meta.symbol} {meta.label}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{task.goal}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ходы текущего спарринга */}
                {sparringHistory.length > 0 && (
                  <div className="rounded-xl bg-[#161922] border border-slate-800 p-3">
                    <p className="text-[11px] font-semibold text-slate-400 mb-1.5">Ходы спарринга</p>
                    <div className="flex flex-wrap gap-1.5 font-mono text-xs text-slate-200">
                      {sparringHistory.map((h, i) => (
                        <span key={i} className="px-1.5 py-0.5 rounded bg-[#10131b] border border-slate-800">
                          {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
                          {h.san}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ==================== 2. БАНК МОИХ ОШИБОК (ПОВТОРНОЕ РЕШЕНИЕ) ==================== */}
      {subTab === 'mistakes' && (
        <>
          {mistakeBank.length === 0 ? (
            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-10 text-center space-y-3">
              <Target className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-100">Банк ошибок пока пуст</h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                После анализа каждой партии твои зевки, ошибки и упущенные шансы автоматически сохраняются сюда, чтобы ты мог перерешивать их в любой день.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Доска тренажёра */}
              <div className="lg:col-span-7 xl:col-span-6 space-y-3">
                {activeMistake && (
                  <>
                    <ChessBoard
                      fen={drillState.fen}
                      orientation={activeMistake.userColor || 'w'}
                      interactive={drillState.status === 'waiting'}
                      allowedColor={activeMistake.userColor || 'w'}
                      onMove={handleDrillMove}
                      lastMove={drillState.lastMove}
                      arrows={drillArrows}
                      showEvalBar={false}
                      shake={drillState.shake}
                    />

                    <div
                      className={`rounded-xl p-3.5 border space-y-2.5 ${
                        drillState.status === 'solved'
                          ? 'bg-emerald-500/15 border-emerald-400/50'
                          : drillState.status === 'wrong'
                          ? 'bg-red-500/15 border-red-400/50'
                          : 'bg-[#161922] border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed">
                          {drillState.message ||
                            `Найди сильнейший ход за ${
                              activeMistake.userColor === 'w' ? 'белых' : 'чёрных'
                            }!`}
                        </p>
                        {drillState.status === 'solved' && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {drillState.status !== 'solved' && (
                          <button
                            type="button"
                            onClick={() => setDrillState((p) => ({ ...p, showHint: true }))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
                          >
                            <Lightbulb className="w-3.5 h-3.5" />
                            Показать ответ ({activeMistake.bestMoveSan})
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => launchMistakeAsSparring(activeMistake)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 text-xs font-semibold cursor-pointer"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          Доиграть против SF19
                        </button>

                        {filteredMistakes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const idx = filteredMistakes.findIndex((m) => m.id === activeMistake.id);
                              const next = filteredMistakes[(idx + 1) % filteredMistakes.length];
                              selectMistakeForDrill(next);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer ml-auto"
                          >
                            Следующая ошибка →
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Список сохранённых ошибок с фильтрами */}
              <div className="lg:col-span-5 xl:col-span-6 rounded-2xl bg-[#161922] border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'pending', label: `К решению (${insights.mistakeBankPending})` },
                      { id: 'solved', label: `Решено (${insights.mistakeBankSolved})` },
                      { id: 'all', label: `Все (${mistakeBank.length})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMistakeFilterStatus(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          mistakeFilterStatus === f.id
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={mistakeFilterPhase}
                    onChange={(e) => setMistakeFilterPhase(e.target.value)}
                    className="bg-[#10131b] border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 outline-none"
                  >
                    <option value="all">Все фазы</option>
                    <option value="opening">Дебют</option>
                    <option value="middlegame">Миттельшпиль</option>
                    <option value="endgame">Эндшпиль</option>
                  </select>
                </div>

                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {filteredMistakes.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      По выбранным фильтрам ошибок нет — отличная работа!
                    </p>
                  ) : (
                    filteredMistakes.map((item) => {
                      const meta = CLASSIFICATION_META[item.classification];
                      const selected = activeMistake?.id === item.id;
                      const isSolved = (item.solvedCount || 0) > 0;
                      return (
                        <div
                          key={item.id}
                          onClick={() => selectMistakeForDrill(item)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            selected
                              ? 'bg-emerald-500/15 border-emerald-400/50'
                              : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              {meta && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                                >
                                  {meta.symbol} {meta.label}
                                </span>
                              )}
                              <span className="text-xs font-bold text-slate-100 truncate">
                                Ход {item.moveNumber} vs {item.opponent}
                              </span>
                              {isSolved && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {PHASE_LABELS[item.phase]} · {item.opening} · Сыграно:{' '}
                              <span className="font-mono text-red-300">{item.playedSan}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            title="Удалить из банка"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveMistake?.(item.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-red-500/20 text-slate-500 hover:text-red-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ==================== 3. СТАТИСТИКА И СЛАБЫЕ ФАЗЫ (INSIGHTS) ==================== */}
      {subTab === 'insights' && (
        <div className="space-y-4">
          {/* Верхние KPI карточки */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4">
              <p className="text-xs text-slate-400">Разобрано партий</p>
              <p className="text-2xl font-black font-mono text-slate-100 mt-1">{insights.totalGames}</p>
              <p className="text-[11px] text-slate-400 mt-1">
                <span className="text-emerald-400 font-semibold">{insights.wins}В</span> ·{' '}
                <span className="text-slate-300">{insights.draws}Н</span> ·{' '}
                <span className="text-red-400 font-semibold">{insights.losses}П</span>
              </p>
            </div>

            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4">
              <p className="text-xs text-slate-400">Средняя точность</p>
              <p className="text-2xl font-black font-mono text-emerald-400 mt-1">
                {insights.avgAccuracy}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Средний уровень: <span className="font-mono text-slate-200">~{insights.avgEstimatedElo || '—'} Elo</span>
              </p>
            </div>

            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4">
              <p className="text-xs text-slate-400">Ошибки / Сильные удары</p>
              <p className="text-2xl font-black font-mono text-amber-300 mt-1">
                {insights.totalBlunders}{' '}
                <span className="text-xs font-normal text-slate-400">зевков</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {insights.totalMistakes} ошибок · {insights.totalMisses} упущ. ·{' '}
                <span className="text-cyan-300">{insights.totalBrilliants} ярких!</span>
              </p>
            </div>

            <div className="rounded-2xl bg-[#161922] border border-slate-800 p-4">
              <p className="text-xs text-slate-400">Банк моих ошибок</p>
              <p className="text-2xl font-black font-mono text-violet-300 mt-1">
                {insights.mistakeBankSolved}/{insights.mistakeBankTotal}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Ожидают решения: <strong className="text-slate-200">{insights.mistakeBankPending}</strong>
              </p>
            </div>
          </div>

          {/* Разбивка ошибок по фазам игры */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl bg-[#161922] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-orange-400" />
                  Ошибки по фазам партии
                </h3>
                {insights.weakestPhase && (
                  <span className="px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-400/40 text-orange-200 text-xs font-semibold">
                    Зона роста: {insights.weakestPhase}
                  </span>
                )}
              </div>

              <div className="space-y-3.5">
                {['opening', 'middlegame', 'endgame'].map((phaseKey) => {
                  const p = insights.phases[phaseKey];
                  const barPct = Math.min(100, p.errorRate * 3.2);
                  return (
                    <div key={phaseKey} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-200">
                          {p.label}{' '}
                          <span className="font-normal text-slate-500">({p.moves} ваших ходов)</span>
                        </span>
                        <span className="font-mono text-slate-300">
                          индекс ошибок: <strong>{p.errorRate}%</strong>
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            p.errorRate > 16
                              ? 'bg-gradient-to-r from-orange-500 to-red-500'
                              : p.errorRate > 8
                              ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                              : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                          }`}
                          style={{ width: `${Math.max(p.moves > 0 ? 4 : 0, barPct)}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                        <span className="text-red-300">Зевки: {p.blunders}</span>
                        <span className="text-orange-300">Ошибки: {p.mistakes}</span>
                        <span className="text-pink-300">Упущ.: {p.misses}</span>
                        <span className="text-yellow-300">Неточности: {p.inaccuracies}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3.5 flex items-start gap-2.5">
                <Award className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-emerald-300">Рекомендация тренера</p>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{insights.recommendation}</p>
                </div>
              </div>
            </div>

            {/* История разобранных партий и экспорт бэкапа */}
            <div className="lg:col-span-5 rounded-2xl bg-[#161922] border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  История разборов
                </h3>
                <button
                  type="button"
                  onClick={() => downloadBackupFile({ includeApiKeys: false })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON бэкап
                </button>
              </div>

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {reviewedGames.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Здесь появятся все партии, которые вы разобрали со Stockfish 19.
                  </p>
                ) : (
                  reviewedGames.map((rg) => (
                    <button
                      key={rg.id}
                      type="button"
                      onClick={() => onReopenReviewedGame?.(rg)}
                      className="w-full text-left p-3 rounded-xl bg-[#10131b] hover:bg-slate-800/70 border border-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {rg.white?.username} vs {rg.black?.username}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          {rg.userAccuracy}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                        <span className="truncate">{rg.opening}</span>
                        <span className="font-mono flex-shrink-0 ml-2">~{rg.userEstimatedElo} Elo</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}