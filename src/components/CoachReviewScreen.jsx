import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Swords,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import ChessBoard, { getSoundTypeForMove, playChessSound } from './ChessBoard.jsx';
import {
  CLASSIFICATION_META,
  stockfishService,
  uciLineToMoves,
} from '../engine/stockfishService.js';
import {
  answerCoachQuestion,
  commentRetryAttempt,
  explainKeyMoment,
  extractCandidateMoveFromQuestion,
  generateGameVerdict,
  sanToSpokenRussian,
  stripAudioTags,
} from '../services/aiCoach.js';
import {
  createRussianSpeechRecognizer,
  isSpeechRecognitionSupported,
  voiceService,
} from '../services/voiceService.js';

const PROVIDER_LABELS = {
  elevenlabs: 'ElevenLabs',
  gemini: 'Gemini 3.8 TTS',
  webspeech: 'Голос браузера',
};

function EvalGraph({ positions, moves, currentPly, onSelectPly }) {
  const svgRef = useRef(null);

  if (!positions || positions.length < 2) {
    return (
      <div className="h-24 rounded-xl bg-[#161922] border border-slate-800 flex items-center justify-center text-xs text-slate-500">
        График перевеса появится после анализа Stockfish 19
      </div>
    );
  }

  const width = 440;
  const height = 96;
  const maxPly = positions.length - 1;

  const points = positions.map((pos, idx) => {
    const x = maxPly > 0 ? (idx / maxPly) * width : 0;
    const winW = pos.eval?.winWhite ?? 50;
    const y = height - (Math.max(0, Math.min(100, winW)) / 100) * height;
    return { x, y, ply: idx, winW };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaWhitePath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const currentPoint = points[Math.min(currentPly, points.length - 1)] || points[0];

  const handleClick = (e) => {
    const el = svgRef.current;
    if (!el || maxPly <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(ratio * maxPly);
    onSelectPly(targetPly);
  };

  return (
    <div className="rounded-xl bg-[#161922] border border-slate-800/90 p-2.5">
      <div className="flex items-center justify-between mb-1.5 px-0.5">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          График перевеса (клик — переход к ходу)
        </span>
        <span className="font-mono text-[11px] text-slate-300">
          Ход {Math.ceil(currentPly / 2)} ·{' '}
          <span className="text-emerald-400 font-semibold">
            {positions[currentPly]?.eval?.display || '0.0'}
          </span>
        </span>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleClick}
        className="w-full h-20 rounded-lg bg-[#1d202b] cursor-pointer overflow-hidden"
        role="img"
        aria-label="График перевеса партии"
      >
        <path d={areaWhitePath} fill="rgba(226, 232, 240, 0.2)" />
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(148, 163, 184, 0.35)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <path d={linePath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" />

        {(moves || [])
          .filter((m) => m.isKeyMoment)
          .map((m) => {
            const pt = points[m.ply];
            if (!pt) return null;
            const color = CLASSIFICATION_META[m.classification]?.color || '#f87171';
            return (
              <circle
                key={m.ply}
                cx={pt.x}
                cy={pt.y}
                r={m.ply === currentPly ? 4.8 : 3.2}
                fill={color}
                stroke="#0f1117"
                strokeWidth="1.2"
              />
            );
          })}

        <line
          x1={currentPoint.x}
          y1="0"
          x2={currentPoint.x}
          y2={height}
          stroke="#10b981"
          strokeWidth="1.8"
          opacity="0.85"
        />
        <circle
          cx={currentPoint.x}
          cy={currentPoint.y}
          r="4"
          fill="#10b981"
          stroke="#0f1117"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

function PlayerStrip({ name, rating, accuracy, estimatedElo, isUser, isTurn }) {
  return (
    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#161922] border border-slate-800/80">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
            isTurn ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-slate-600'
          }`}
        />
        <span className="font-semibold text-sm text-slate-100 truncate">{name}</span>
        {rating && <span className="font-mono text-xs text-slate-400">({rating})</span>}
        {isUser && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Вы
          </span>
        )}
      </div>

      {accuracy !== null && accuracy !== undefined && (
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700 font-mono text-xs font-bold text-slate-100">
            {accuracy}%
          </div>
          {estimatedElo && (
            <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
              ~{estimatedElo} Elo
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default function CoachReviewScreen({
  game,
  settings,
  onUpdateSettings,
  onAnalysisComplete,
  onOpenPractice,
  onBackToImport,
  onOpenSettings,
}) {
  const baseGameData = useMemo(() => {
    const chess = new Chess();
    try {
      chess.loadPgn(game.pgn);
    } catch {
      return { startFen: new Chess().fen(), verboseMoves: [], fens: [new Chess().fen()] };
    }
    const verboseMoves = chess.history({ verbose: true });
    const startFen = verboseMoves[0]?.before || new Chess().fen();
    const fens = [startFen, ...verboseMoves.map((m) => m.after)];
    return { startFen, verboseMoves, fens };
  }, [game.pgn]);

  const userColor = game.userColor || 'w';
  const [orientation, setOrientation] = useState(userColor);
  const [currentPly, setCurrentPly] = useState(0);

  const [analysis, setAnalysis] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ completed: 0, total: 1, percent: 0 });
  const [analysisError, setAnalysisError] = useState(null);
  const [selectedDepth, setSelectedDepth] = useState(settings.stockfishDepth || 15);
  const analysisAbortRef = useRef(null);

  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [coachText, setCoachText] = useState('');
  const [coachRawText, setCoachRawText] = useState('');
  const [coachMeta, setCoachMeta] = useState({
    model: null,
    provider: null,
    voiceName: null,
    fromCache: false,
    fallbackNote: null,
  });
  const [isCoachThinking, setIsCoachThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [gameVerdict, setGameVerdict] = useState('');

  const [linePreview, setLinePreview] = useState(null);
  const lineTimersRef = useRef([]);

  const [retryState, setRetryState] = useState(null);
  const [handledRetryPlies, setHandledRetryPlies] = useState(() => new Set());

  const [activeTab, setActiveTab] = useState('coach');
  const [chatMessages, setChatMessages] = useState([]);
  const [questionInput, setQuestionInput] = useState('');
  const [isAskingCoach, setIsAskingCoach] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micError, setMicError] = useState(null);
  const [questionArrow, setQuestionArrow] = useState(null);
  const recognizerRef = useRef(null);
  const autoplayTimerRef = useRef(null);
  const moveListEndRef = useRef(null);

  const totalPlies = baseGameData.verboseMoves.length;
  const currentMove = currentPly > 0 ? analysis?.moves?.[currentPly - 1] || null : null;
  const rawMove = currentPly > 0 ? baseGameData.verboseMoves[currentPly - 1] || null : null;

  const stopLinePreview = useCallback(() => {
    lineTimersRef.current.forEach((t) => clearTimeout(t));
    lineTimersRef.current = [];
    setLinePreview(null);
  }, []);

  useEffect(() => {
    setOrientation(game.userColor || 'w');
    setCurrentPly(0);
    setAnalysis(null);
    setGameVerdict('');
    setCoachText('');
    setCoachRawText('');
    setCoachMeta({ model: null, provider: null, voiceName: null, fromCache: false, fallbackNote: null });
    setIsAutoPlaying(false);
    setRetryState(null);
    setHandledRetryPlies(new Set());
    setChatMessages([]);
    setQuestionArrow(null);
    stopLinePreview();
    voiceService.stop();
  }, [game.id, game.userColor, stopLinePreview]);

  useEffect(() => {
    return () => {
      if (analysisAbortRef.current) analysisAbortRef.current.abort();
      clearTimeout(autoplayTimerRef.current);
      lineTimersRef.current.forEach((t) => clearTimeout(t));
      if (recognizerRef.current) recognizerRef.current.stop();
      voiceService.stop();
    };
  }, []);

  const runFullAnalysis = useCallback(
    async (depthToUse) => {
      if (analysisAbortRef.current) {
        analysisAbortRef.current.abort();
      }
      const controller = new AbortController();
      analysisAbortRef.current = controller;

      setIsAnalyzing(true);
      setAnalysisError(null);
      setAnalysisProgress({ completed: 0, total: totalPlies + 1, percent: 0 });

      try {
        const result = await stockfishService.analyzeGame(game.pgn, {
          depth: depthToUse,
          userColor: game.userColor || 'w',
          whiteElo: game.white?.rating || null,
          blackElo: game.black?.rating || null,
          signal: controller.signal,
          onProgress: (prog) => {
            setAnalysisProgress(prog);
          },
        });

        if (controller.signal.aborted) return;

        setAnalysis(result);
        setIsAnalyzing(false);

        if (typeof onAnalysisComplete === 'function') {
          onAnalysisComplete(game, result);
        }

        generateGameVerdict(result, game, { settings, signal: controller.signal })
          .then((verdict) => {
            if (!controller.signal.aborted && verdict?.cleanText) {
              setGameVerdict(verdict.cleanText);
              setCurrentPly((plyNow) => {
                if (plyNow === 0) {
                  setCoachText(verdict.cleanText);
                  setCoachRawText(verdict.rawText);
                }
                return plyNow;
              });
            }
          })
          .catch(() => {});
      } catch (err) {
        if (err.name === 'AbortError') return;
        setIsAnalyzing(false);
        setAnalysisError(err.message || 'Ошибка анализа Stockfish 19.');
      }
    },
    [game, totalPlies, onAnalysisComplete, settings]
  );

  useEffect(() => {
    runFullAnalysis(selectedDepth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, selectedDepth]);

  const speakCoach = useCallback(
    async (rawText, { forceSpeak = false } = {}) => {
      if (!rawText) return;
      if (!forceSpeak && !settings.voiceAutoSpeak) return;

      setCoachMeta((prev) => ({ ...prev, fallbackNote: null }));

      const res = await voiceService.speak(rawText, settings, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });

      setIsSpeaking(false);
      if (res && !res.cancelled) {
        setCoachMeta((prev) => ({
          ...prev,
          provider: res.provider,
          voiceName: res.voiceName || null,
          fromCache: Boolean(res.fromCache),
          fallbackNote: res.fallbackReason || null,
        }));
      }
    },
    [settings]
  );

  const explainMoveNow = useCallback(
    async (moveObj, { autoSpeak = true } = {}) => {
      if (!moveObj) return;
      setIsCoachThinking(true);
      setCoachText('Тренер анализирует позицию...');
      setCoachRawText('');
      setCoachMeta((prev) => ({ ...prev, fallbackNote: null }));

      try {
        const res = await explainKeyMoment(moveObj, {
          openingName: analysis?.opening?.name || game.openingName || '',
          settings,
        });
        setCoachText(res.cleanText);
        setCoachRawText(res.rawText);
        setCoachMeta((prev) => ({
          ...prev,
          model: res.modelUsed,
          fallbackNote: res.error || null,
        }));
        setIsCoachThinking(false);

        if (autoSpeak && res.rawText) {
          await speakCoach(res.rawText);
        }
      } catch (err) {
        setIsCoachThinking(false);
        setCoachText(`Не удалось получить объяснение: ${err.message}`);
      }
    },
    [analysis?.opening?.name, game.openingName, settings, speakCoach]
  );

  const goToPly = useCallback(
    (targetPly, { stopAutoplay = true, playMoveSfx = true, triggerRetry = false } = {}) => {
      const clamped = Math.max(0, Math.min(totalPlies, targetPly));
      if (stopAutoplay) {
        setIsAutoPlaying(false);
        clearTimeout(autoplayTimerRef.current);
      }
      stopLinePreview();
      setQuestionArrow(null);
      voiceService.stop();
      setIsSpeaking(false);
      setCurrentPly(clamped);

      if (playMoveSfx && clamped > 0) {
        const mv = baseGameData.verboseMoves[clamped - 1];
        playChessSound(getSoundTypeForMove(mv), settings.soundEffectsEnabled);
      }

      const analyzedMove = clamped > 0 ? analysis?.moves?.[clamped - 1] : null;

      const shouldOfferRetry =
        triggerRetry &&
        settings.retryMistakesInPlayback &&
        analyzedMove &&
        analyzedMove.isUserMove &&
        ['blunder', 'miss', 'mistake'].includes(analyzedMove.classification) &&
        !handledRetryPlies.has(clamped);

      if (shouldOfferRetry) {
        const promptText = `На ${analyzedMove.moveNumber}-м ходу в партии случилась ${
          CLASSIFICATION_META[analyzedMove.classification]?.label.toLowerCase() || 'ошибка'
        }. Попробуй сначала сам найти сильнейший ответ прямо на доске — Stockfish 19 проверит попытку!`;

        setRetryState({
          ply: clamped,
          fen: analyzedMove.fenBefore,
          status: 'waiting',
          feedback: promptText,
          attemptMove: null,
          shake: false,
        });
        setCoachText(promptText);
        setCoachRawText('');
        setCoachMeta((prev) => ({ ...prev, fallbackNote: null }));
        return;
      }

      setRetryState(null);

      if (analyzedMove?.isKeyMoment && triggerRetry) {
        explainMoveNow(analyzedMove, { autoSpeak: true });
      } else if (clamped === 0) {
        setCoachText(gameVerdict || '');
        setCoachRawText(gameVerdict || '');
      } else if (analyzedMove) {
        const clsLabel = CLASSIFICATION_META[analyzedMove.classification]?.label || '';
        const spokenMove = sanToSpokenRussian(analyzedMove.san);
        const sideRu = analyzedMove.color === 'w' ? 'белые' : 'чёрные';
        const bestHint =
          analyzedMove.bestMoveSan &&
          analyzedMove.bestMoveSan !== analyzedMove.san &&
          ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(analyzedMove.classification)
            ? ` Сильнее было: ${sanToSpokenRussian(analyzedMove.bestMoveSan)}.`
            : '';

        setCoachText(
          `Ход ${analyzedMove.moveNumber} (${sideRu}): ${spokenMove} — ${clsLabel}.${bestHint} Нажми «Объяснить этот ход», если нужен голосовой комментарий тренера.`
        );
        setCoachRawText('');
        setCoachMeta((prev) => ({ ...prev, fallbackNote: null }));
      }
    },
    [
      totalPlies,
      stopLinePreview,
      baseGameData.verboseMoves,
      settings.soundEffectsEnabled,
      settings.retryMistakesInPlayback,
      analysis,
      handledRetryPlies,
      explainMoveNow,
      gameVerdict,
    ]
  );

  useEffect(() => {
    if (!isAutoPlaying || !analysis) return undefined;
    if (currentPly >= totalPlies) {
      setIsAutoPlaying(false);
      return undefined;
    }

    const nextPly = currentPly + 1;
    const nextMove = analysis.moves[nextPly - 1];
    const delay = currentPly === 0 ? 450 : settings.coachAutoPlaySpeed || 1050;

    autoplayTimerRef.current = setTimeout(() => {
      if (nextMove?.isKeyMoment) {
        setIsAutoPlaying(false);
        goToPly(nextPly, { stopAutoplay: true, playMoveSfx: true, triggerRetry: true });
      } else {
        goToPly(nextPly, { stopAutoplay: false, playMoveSfx: true, triggerRetry: false });
      }
    }, delay);

    return () => clearTimeout(autoplayTimerRef.current);
  }, [isAutoPlaying, analysis, currentPly, totalPlies, settings.coachAutoPlaySpeed, goToPly]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToPly(currentPly + 1);
      } else if (e.key === ' ' && analysis) {
        e.preventDefault();
        toggleAutoPlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, analysis, isAutoPlaying]);

  const toggleAutoPlay = () => {
    if (!analysis) return;
    stopLinePreview();
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      clearTimeout(autoplayTimerRef.current);
      return;
    }
    if (currentPly >= totalPlies) {
      goToPly(0, { stopAutoplay: false, playMoveSfx: false });
    }
    setRetryState(null);
    voiceService.stop();
    setIsAutoPlaying(true);
  };

  const jumpToKeyMoment = (direction) => {
    if (!analysis || !analysis.keyMoments?.length) return;
    const keyPlies = analysis.keyMoments.map((m) => m.ply);
    let target = null;
    if (direction === 'next') {
      target = keyPlies.find((p) => p > currentPly) ?? keyPlies[0];
    } else {
      const prevs = keyPlies.filter((p) => p < currentPly);
      target = prevs.length > 0 ? prevs[prevs.length - 1] : keyPlies[keyPlies.length - 1];
    }
    if (target !== null) {
      goToPly(target, { stopAutoplay: true, playMoveSfx: true, triggerRetry: true });
    }
  };

  const startManualRetry = () => {
    if (!currentMove) return;
    stopLinePreview();
    voiceService.stop();
    setIsAutoPlaying(false);
    setRetryState({
      ply: currentMove.ply,
      fen: currentMove.fenBefore,
      status: 'waiting',
      feedback: `Попробуй найти сильнейший ход за ${
        currentMove.color === 'w' ? 'белых' : 'чёрных'
      } на ${currentMove.moveNumber}-м ходу!`,
      attemptMove: null,
      shake: false,
    });
  };

  const skipRetryAndExplain = () => {
    if (!currentMove) return;
    setHandledRetryPlies((prev) => new Set(prev).add(currentMove.ply));
    setRetryState(null);
    explainMoveNow(currentMove, { autoSpeak: true });
  };

  const handleRetryBoardMove = async ({ from, to, promotion }) => {
    if (!retryState || retryState.status === 'checking' || !currentMove) return;

    const tempChess = new Chess(retryState.fen);
    let applied;
    try {
      applied = tempChess.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return;
    }
    if (!applied) return;

    playChessSound(getSoundTypeForMove(applied), settings.soundEffectsEnabled);

    setRetryState((prev) => ({
      ...prev,
      fen: tempChess.fen(),
      status: 'checking',
      attemptMove: { from, to },
      feedback: 'Stockfish 19 проверяет твой ход...',
      shake: false,
    }));

    try {
      const checkRes = await stockfishService.evaluateCandidateMove(
        currentMove.fenBefore,
        { from, to, promotion: applied.promotion },
        { depth: Math.min(14, selectedDepth) }
      );

      if (!checkRes.valid) return;

      const coachReaction = await commentRetryAttempt(checkRes, currentMove, { settings });
      setCoachText(coachReaction.cleanText);
      setCoachRawText(coachReaction.rawText);

      if (checkRes.isSolved) {
        playChessSound('success', settings.soundEffectsEnabled);
        setHandledRetryPlies((prev) => new Set(prev).add(currentMove.ply));
        setRetryState({
          ply: currentMove.ply,
          fen: checkRes.fenAfter,
          status: 'solved',
          attemptMove: { from, to },
          feedback: `Отлично! Ход ${checkRes.san} (${sanToSpokenRussian(checkRes.san)}) — сильное решение!`,
          shake: false,
        });
        speakCoach(coachReaction.rawText);
      } else {
        playChessSound('error', settings.soundEffectsEnabled);
        setRetryState({
          ply: currentMove.ply,
          fen: checkRes.fenAfter,
          status: 'wrong',
          attemptMove: { from, to },
          feedback: `${checkRes.san} не решает проблему (потеря шансов ${checkRes.winDrop}%). Попробуй ещё раз!`,
          shake: true,
        });
        speakCoach(coachReaction.rawText);

        setTimeout(() => {
          setRetryState((prev) =>
            prev && prev.status === 'wrong' && prev.ply === currentMove.ply
              ? {
                  ...prev,
                  fen: currentMove.fenBefore,
                  status: 'waiting',
                  attemptMove: null,
                  shake: false,
                }
              : prev
          );
        }, 1350);
      }
    } catch (err) {
      setRetryState((prev) =>
        prev
          ? {
              ...prev,
              fen: currentMove.fenBefore,
              status: 'waiting',
              feedback: `Ошибка проверки: ${err.message}`,
            }
          : null
      );
    }
  };

  const playPvLineOnBoard = (mode = 'best') => {
    if (!currentMove) return;
    stopLinePreview();
    setIsAutoPlaying(false);
    setRetryState(null);

    const isRefutation = mode === 'refutation';
    const startFen = isRefutation ? currentMove.fenAfter : currentMove.fenBefore;
    const uciList = isRefutation ? currentMove.afterPvUci : currentMove.bestPvUci;
    const moves = uciLineToMoves(startFen, uciList, 5);

    if (moves.length === 0) return;

    const sim = new Chess(startFen);
    const labelPrefix = isRefutation ? 'Угроза соперника' : 'Лучшая линия Stockfish 19';

    setLinePreview({
      fen: startFen,
      lastMove: null,
      arrow: { from: moves[0].from, to: moves[0].to, color: isRefutation ? 'red' : 'blue' },
      banner: `${labelPrefix}: старт...`,
    });

    const timers = [];
    moves.forEach((step, idx) => {
      const t = setTimeout(() => {
        try {
          sim.move({ from: step.from, to: step.to, promotion: step.promotion });
        } catch {
          return;
        }
        playChessSound(getSoundTypeForMove(step), settings.soundEffectsEnabled);
        const nextStep = moves[idx + 1];
        setLinePreview({
          fen: sim.fen(),
          lastMove: { from: step.from, to: step.to },
          arrow: nextStep
            ? { from: nextStep.from, to: nextStep.to, color: isRefutation ? 'red' : 'blue', opacity: 0.7 }
            : null,
          banner: `${labelPrefix}: ход ${idx + 1}/${moves.length} (${step.san})`,
        });
      }, (idx + 1) * 850);
      timers.push(t);
    });

    const finishTimer = setTimeout(() => {
      setLinePreview(null);
    }, (moves.length + 1) * 850 + 650);
    timers.push(finishTimer);

    lineTimersRef.current = timers;
  };

  const handleAskCoach = async (explicitText = null) => {
    const text = (explicitText ?? questionInput).trim();
    if (!text || isAskingCoach) return;

    setQuestionInput('');
    setActiveTab('chat');
    setIsAskingCoach(true);
    setQuestionArrow(null);
    setIsAutoPlaying(false);
    voiceService.stop();

    const userMsgId = `u-${Date.now()}`;
    setChatMessages((prev) => [...prev, { id: userMsgId, role: 'user', text }]);

    try {
      const boardFenNow = retryState ? retryState.fen : baseGameData.fens[currentPly];
      let targetFen = boardFenNow;
      let extracted = { move: null, illegalHint: null };

      if (currentMove && !retryState) {
        const tryBefore = extractCandidateMoveFromQuestion(text, currentMove.fenBefore);
        if (tryBefore.move) {
          extracted = tryBefore;
          targetFen = currentMove.fenBefore;
        } else {
          const tryCurrent = extractCandidateMoveFromQuestion(text, boardFenNow);
          if (tryCurrent.move) {
            extracted = tryCurrent;
            targetFen = boardFenNow;
          } else {
            extracted = tryBefore.illegalHint ? tryBefore : tryCurrent;
          }
        }
      } else {
        extracted = extractCandidateMoveFromQuestion(text, boardFenNow);
      }

      let candidateEval = null;
      let positionEval = null;

      if (extracted.move) {
        setQuestionArrow({ from: extracted.move.from, to: extracted.move.to, color: 'blue' });
        candidateEval = await stockfishService.evaluateCandidateMove(targetFen, extracted.move, {
          depth: Math.min(14, selectedDepth),
        });
      } else {
        positionEval = await stockfishService.evaluatePosition(boardFenNow, {
          depth: Math.min(14, selectedDepth),
        });
      }

      const reply = await answerCoachQuestion({
        question: text,
        fen: targetFen,
        moveContext: currentMove,
        positionEval,
        candidateEval,
        illegalCandidateHint: extracted.illegalHint,
        settings,
      });

      const badgeInfo = candidateEval?.valid
        ? `Stockfish 19 проверил ${candidateEval.san}: ${candidateEval.evalAfter.display}`
        : null;

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'coach',
          text: reply.cleanText,
          rawText: reply.rawText,
          badge: badgeInfo,
        },
      ]);

      setCoachText(reply.cleanText);
      setCoachRawText(reply.rawText);
      setIsAskingCoach(false);

      if (reply.rawText) {
        speakCoach(reply.rawText, { forceSpeak: true });
      }
    } catch (err) {
      setIsAskingCoach(false);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: err.message || 'Не удалось получить ответ тренера.',
        },
      ]);
    }
  };

  const toggleMicrophone = () => {
    setMicError(null);
    if (isRecordingMic) {
      recognizerRef.current?.stop();
      setIsRecordingMic(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setMicError('Распознавание речи не поддерживается в этом браузере (используйте Chrome/Edge).');
      return;
    }

    voiceService.stop();
    setIsRecordingMic(true);

    try {
      const rec = createRussianSpeechRecognizer({
        onInterim: (interim) => {
          setQuestionInput(interim);
        },
        onFinal: (finalText) => {
          setQuestionInput(finalText);
        },
        onError: (msg) => {
          setMicError(msg);
          setIsRecordingMic(false);
        },
        onEnd: (finalText) => {
          setIsRecordingMic(false);
          if (finalText && finalText.trim().length > 1) {
            handleAskCoach(finalText.trim());
          }
        },
      });
      recognizerRef.current = rec;
      rec.start();
    } catch (err) {
      setMicError(err.message);
      setIsRecordingMic(false);
    }
  };

  const displayedFen = linePreview
    ? linePreview.fen
    : retryState
    ? retryState.fen
    : baseGameData.fens[currentPly] || baseGameData.startFen;

  const displayedEval = useMemo(() => {
    if (!analysis) return null;
    if (retryState) {
      return analysis.positions[Math.max(0, retryState.ply - 1)]?.eval || null;
    }
    return analysis.positions[currentPly]?.eval || null;
  }, [analysis, currentPly, retryState]);

  const displayedLastMove = useMemo(() => {
    if (linePreview) return linePreview.lastMove;
    if (retryState) return retryState.attemptMove;
    if (rawMove) return { from: rawMove.from, to: rawMove.to };
    return null;
  }, [linePreview, retryState, rawMove]);

  const displayedArrows = useMemo(() => {
    if (linePreview) {
      return linePreview.arrow ? [linePreview.arrow] : [];
    }
    if (retryState) {
      if (retryState.status === 'waiting' && currentMove) {
        return [{ from: currentMove.from, to: currentMove.to, color: 'red', opacity: 0.48 }];
      }
      if (retryState.status === 'solved' && currentMove?.bestMoveFrom && currentMove?.bestMoveTo) {
        return [{ from: currentMove.bestMoveFrom, to: currentMove.bestMoveTo, color: 'green', opacity: 0.85 }];
      }
      return [];
    }

    const list = [];
    if (currentMove) {
      const badTypes = ['blunder', 'mistake', 'miss', 'inaccuracy'];
      if (badTypes.includes(currentMove.classification)) {
        list.push({ from: currentMove.from, to: currentMove.to, color: 'red', opacity: 0.78 });
        if (currentMove.bestMoveFrom && currentMove.bestMoveTo) {
          list.push({
            from: currentMove.bestMoveFrom,
            to: currentMove.bestMoveTo,
            color: 'green',
            opacity: 0.86,
          });
        }
      } else if (['brilliant', 'great'].includes(currentMove.classification)) {
        list.push({ from: currentMove.from, to: currentMove.to, color: 'green', opacity: 0.85 });
      }
    }

    if (questionArrow) {
      list.push(questionArrow);
    }
    return list;
  }, [linePreview, retryState, currentMove, questionArrow]);

  const displayedBadge = useMemo(() => {
    if (linePreview || retryState || !currentMove) return null;
    return {
      square: currentMove.to,
      classification: currentMove.classification,
    };
  }, [linePreview, retryState, currentMove]);

  const movePairs = useMemo(() => {
    const pairs = [];
    for (let i = 0; i < totalPlies; i += 2) {
      pairs.push({
        moveNumber: i / 2 + 1,
        white: analysis?.moves?.[i] || {
          ply: i + 1,
          san: baseGameData.verboseMoves[i]?.san,
          classification: null,
        },
        black:
          i + 1 < totalPlies
            ? analysis?.moves?.[i + 1] || {
                ply: i + 2,
                san: baseGameData.verboseMoves[i + 1]?.san,
                classification: null,
              }
            : null,
      });
    }
    return pairs;
  }, [analysis, baseGameData.verboseMoves, totalPlies]);

  const topPlayer = orientation === 'w' ? game.black : game.white;
  const bottomPlayer = orientation === 'w' ? game.white : game.black;
  const topColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor = orientation === 'w' ? 'w' : 'b';
  const activeTurn = displayedFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const userCounts = analysis
    ? userColor === 'w'
      ? analysis.summary.countsWhite
      : analysis.summary.countsBlack
    : null;

  const canRetryCurrentMove =
    Boolean(currentMove) &&
    currentMove.isUserMove &&
    ['blunder', 'miss', 'mistake', 'inaccuracy'].includes(currentMove.classification) &&
    !retryState;

  return (
    <div className="max-w-[1380px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161922] hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            К партиям
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-100 truncate">
              {analysis?.opening?.name || game.openingName || 'Разбор партии'}
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {game.white.username} vs {game.black.username} · {game.timeControl} · {game.termination}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-[#161922] border border-slate-800 rounded-lg p-1">
            <span className="text-[11px] text-slate-400 px-1.5">Глубина SF19:</span>
            {[12, 15, 18].map((d) => (
              <button
                key={d}
                type="button"
                disabled={isAnalyzing && selectedDepth === d}
                onClick={() => {
                  setSelectedDepth(d);
                  onUpdateSettings?.({ stockfishDepth: d });
                }}
                className={`px-2 py-0.5 rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer ${
                  selectedDepth === d
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {analysis?.practiceTasks?.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenPractice(analysis.practiceTasks, analysis)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              Практика ({analysis.practiceTasks.length})
            </button>
          )}
        </div>
      </div>

      {isAnalyzing && (
        <div className="rounded-xl bg-[#161922] border border-emerald-500/30 p-3 shadow-lg">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <div className="flex items-center gap-2 text-emerald-300 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                Stockfish 19 разбирает партию (глубина {selectedDepth}): позиция {analysisProgress.completed} из{' '}
                {analysisProgress.total}
              </span>
            </div>
            <span className="font-mono font-bold text-emerald-400">{analysisProgress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-200"
              style={{ width: `${analysisProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {analysisError && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/40 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span>{analysisError}</span>
          </div>
          <button
            type="button"
            onClick={() => runFullAnalysis(selectedDepth)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Повторить
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 xl:col-span-6 space-y-2.5">
          <PlayerStrip
            name={topPlayer.username}
            rating={topPlayer.rating}
            accuracy={
              analysis
                ? topColor === 'w'
                  ? analysis.summary.whiteAccuracy
                  : analysis.summary.blackAccuracy
                : null
            }
            estimatedElo={
              analysis
                ? topColor === 'w'
                  ? analysis.summary.whiteEstimatedElo
                  : analysis.summary.blackEstimatedElo
                : null
            }
            isUser={topColor === userColor}
            isTurn={activeTurn === topColor}
          />

          <ChessBoard
            fen={displayedFen}
            orientation={orientation}
            interactive={Boolean(retryState && retryState.status === 'waiting')}
            allowedColor={retryState ? currentMove?.color || userColor : 'both'}
            onMove={handleRetryBoardMove}
            lastMove={displayedLastMove}
            arrows={displayedArrows}
            moveBadge={displayedBadge}
            evaluation={displayedEval}
            showEvalBar={true}
            shake={Boolean(retryState?.shake)}
            previewBanner={linePreview?.banner || null}
            onStopPreview={stopLinePreview}
          />

          <PlayerStrip
            name={bottomPlayer.username}
            rating={bottomPlayer.rating}
            accuracy={
              analysis
                ? bottomColor === 'w'
                  ? analysis.summary.whiteAccuracy
                  : analysis.summary.blackAccuracy
                : null
            }
            estimatedElo={
              analysis
                ? bottomColor === 'w'
                  ? analysis.summary.whiteEstimatedElo
                  : analysis.summary.blackEstimatedElo
                : null
            }
            isUser={bottomColor === userColor}
            isTurn={activeTurn === bottomColor}
          />

          <div className="rounded-xl bg-[#161922] border border-slate-800/90 p-2.5 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!analysis}
              onClick={toggleAutoPlay}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isAutoPlaying
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20'
              }`}
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  Пауза
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Смотреть разбор с тренером
                </>
              )}
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!analysis?.keyMoments?.length}
                onClick={() => jumpToKeyMoment('prev')}
                title="Предыдущий ключевой момент"
                className="px-2 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-amber-300 transition-colors cursor-pointer"
              >
                ← Момент
              </button>
              <button
                type="button"
                disabled={!analysis?.keyMoments?.length}
                onClick={() => jumpToKeyMoment('next')}
                title="Следующий ключевой момент"
                className="px-2 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-amber-300 transition-colors cursor-pointer"
              >
                Момент →
              </button>

              <div className="w-px h-5 bg-slate-700 mx-1" />

              <button
                type="button"
                onClick={() => goToPly(0)}
                disabled={currentPly === 0}
                title="В начало"
                className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-35 text-slate-300 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => goToPly(currentPly - 1)}
                disabled={currentPly === 0}
                title="Назад (←)"
                className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-35 text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => goToPly(currentPly + 1)}
                disabled={currentPly >= totalPlies}
                title="Вперёд (→)"
                className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-35 text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => goToPly(totalPlies)}
                disabled={currentPly >= totalPlies}
                title="В конец"
                className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-35 text-slate-300 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                title="Перевернуть доску"
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <EvalGraph
            positions={analysis?.positions}
            moves={analysis?.moves}
            currentPly={currentPly}
            onSelectPly={(ply) => goToPly(ply, { stopAutoplay: true, playMoveSfx: false })}
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-6 space-y-3">
          <div className="rounded-2xl bg-gradient-to-b from-[#1a1f2e] to-[#151822] border border-slate-700/80 p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center text-slate-950 font-black shadow-lg flex-shrink-0">
                  <Sparkles className="w-5 h-5" />
                  {isSpeaking && (
                    <span className="absolute -bottom-1 -right-1 flex items-end gap-[2px] h-3.5 px-1 rounded bg-slate-950 border border-emerald-400/60">
                      <span className="w-[2px] h-2.5 bg-emerald-400 voice-bar" />
                      <span className="w-[2px] h-2.5 bg-emerald-400 voice-bar" />
                      <span className="w-[2px] h-2.5 bg-emerald-400 voice-bar" />
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-100">Тренер ChessCoach</span>
                    {coachMeta.provider && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-medium text-slate-300 truncate max-w-[180px]">
                        {PROVIDER_LABELS[coachMeta.provider] || coachMeta.provider}
                        {coachMeta.fromCache ? ' · кэш' : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {isSpeaking
                      ? 'Говорит в прямом эфире...'
                      : isCoachThinking
                      ? 'Готовит объяснение по Stockfish 19...'
                      : currentMove
                      ? `Ход ${currentMove.moveNumber} (${currentMove.color === 'w' ? 'белые' : 'чёрные'}): ${
                          CLASSIFICATION_META[currentMove.classification]?.label || ''
                        }`
                      : 'Готов к живому разбору партии'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                {isSpeaking ? (
                  <button
                    type="button"
                    onClick={() => {
                      voiceService.stop();
                      setIsSpeaking(false);
                    }}
                    title="Остановить озвучку"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 text-xs font-semibold cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Стоп
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!coachRawText && !coachText}
                    onClick={() => speakCoach(coachRawText || coachText, { forceSpeak: true })}
                    title="Озвучить комментарий"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    Озвучить
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onUpdateSettings?.({ voiceAutoSpeak: !settings.voiceAutoSpeak })}
                  title={settings.voiceAutoSpeak ? 'Авто-озвучка включена' : 'Авто-озвучка выключена'}
                  className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                    settings.voiceAutoSpeak
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-500'
                  }`}
                >
                  {settings.voiceAutoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {retryState && (
              <div
                className={`rounded-xl p-3 border coach-fade-in ${
                  retryState.status === 'solved'
                    ? 'bg-emerald-500/15 border-emerald-400/50'
                    : retryState.status === 'wrong'
                    ? 'bg-red-500/15 border-red-400/50'
                    : 'bg-amber-500/15 border-amber-400/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {retryState.status === 'solved' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    ) : (
                      <Target className="w-4 h-4 text-amber-300 mt-0.5 flex-shrink-0" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-100">
                        {retryState.status === 'solved'
                          ? 'Ошибка исправлена!'
                          : retryState.status === 'checking'
                          ? 'Проверка через Stockfish 19...'
                          : 'Исправь ошибку на доске (Retry Mistake)'}
                      </p>
                      <p className="text-xs text-slate-200 mt-0.5">{retryState.feedback}</p>
                    </div>
                  </div>

                  {retryState.status !== 'solved' ? (
                    <button
                      type="button"
                      onClick={skipRetryAndExplain}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-slate-600 text-[11px] font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                    >
                      Показать решение
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setRetryState(null);
                        setIsAutoPlaying(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[11px] font-bold text-slate-950 whitespace-nowrap cursor-pointer"
                    >
                      Дальше →
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="min-h-[82px] rounded-xl bg-[#10131b] border border-slate-800/90 p-3.5 coach-fade-in">
              {coachText ? (
                <p className="text-sm leading-relaxed text-slate-100">{stripAudioTags(coachText)}</p>
              ) : (
                <p className="text-sm leading-relaxed text-slate-400">
                  {analysis
                    ? 'Нажми «Смотреть разбор с тренером» или кликни на любой ключевой момент, чтобы услышать живое объяснение.'
                    : 'Дождись окончания анализа Stockfish 19 — после этого станет доступен полный голосовой разбор.'}
                </p>
              )}

              {coachMeta.fallbackNote && (
                <p className="mt-2 text-[11px] text-amber-300/90">{coachMeta.fallbackNote}</p>
              )}

              {!settings.geminiApiKey && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  <Settings className="w-3 h-3" />
                  Добавь бесплатный ключ Gemini API в Настройках для глубокого AI-анализа
                </button>
              )}
            </div>

            {currentMove && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isCoachThinking}
                  onClick={() => explainMoveNow(currentMove, { autoSpeak: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Объяснить этот ход
                </button>

                {currentMove.bestPvUci?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => playPvLineOnBoard('best')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Показать линию
                  </button>
                )}

                {['blunder', 'mistake', 'miss'].includes(currentMove.classification) &&
                  currentMove.afterPvUci?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => playPvLineOnBoard('refutation')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/35 text-red-200 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Угроза соперника
                    </button>
                  )}

                {canRetryCurrentMove && (
                  <button
                    type="button"
                    onClick={startManualRetry}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Target className="w-3.5 h-3.5" />
                    Исправить ход
                  </button>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskCoach();
            }}
            className="rounded-xl bg-[#161922] border border-slate-800/90 p-2.5 space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMicrophone}
                title={isRecordingMic ? 'Остановить запись' : 'Задать вопрос голосом (русский)'}
                className={`p-2 rounded-lg border transition-all cursor-pointer flex-shrink-0 ${
                  isRecordingMic
                    ? 'bg-red-500 border-red-400 text-white mic-recording'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
              >
                {isRecordingMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Спроси тренера: «а почему нельзя пойти слоном на c4?»"
                className="flex-1 bg-[#10131b] border border-slate-700/80 focus:border-emerald-500/70 rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
              />

              <button
                type="submit"
                disabled={isAskingCoach || !questionInput.trim()}
                className="inline-flex items-center justify-center p-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 transition-colors cursor-pointer flex-shrink-0"
                title="Спросить тренера"
              >
                {isAskingCoach ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
            {micError && <p className="text-[11px] text-red-400 px-1">{micError}</p>}
          </form>

          <div className="rounded-2xl bg-[#161922] border border-slate-800/90 overflow-hidden">
            <div className="grid grid-cols-3 border-b border-slate-800 text-xs font-semibold">
              {[
                { id: 'coach', label: 'Итоги и моменты' },
                { id: 'moves', label: `Ходы (${Math.ceil(totalPlies / 2)})` },
                { id: 'chat', label: `Вопросы (${chatMessages.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 text-center transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-slate-800/70 text-emerald-300 border-b-2 border-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-3.5 max-h-[380px] overflow-y-auto">
              {activeTab === 'coach' && (
                <div className="space-y-4">
                  {analysis && userCounts ? (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3 text-center">
                          <p className="text-[11px] text-slate-400">Белые · {game.white.username}</p>
                          <p className="text-2xl font-black font-mono text-slate-100 mt-0.5">
                            {analysis.summary.whiteAccuracy}%
                          </p>
                          <p className="text-[11px] font-mono text-emerald-400">
                            ~{analysis.summary.whiteEstimatedElo} Elo
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3 text-center">
                          <p className="text-[11px] text-slate-400">Чёрные · {game.black.username}</p>
                          <p className="text-2xl font-black font-mono text-slate-100 mt-0.5">
                            {analysis.summary.blackAccuracy}%
                          </p>
                          <p className="text-[11px] font-mono text-emerald-400">
                            ~{analysis.summary.blackEstimatedElo} Elo
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                          Ваши ходы по категориям
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {[
                            'brilliant',
                            'great',
                            'best',
                            'book',
                            'inaccuracy',
                            'mistake',
                            'miss',
                            'blunder',
                          ].map((clsKey) => {
                            const meta = CLASSIFICATION_META[clsKey];
                            const count = userCounts[clsKey] || 0;
                            return (
                              <div
                                key={clsKey}
                                className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs ${meta.badgeClass}`}
                              >
                                <span className="truncate flex items-center gap-1">
                                  <span className="font-bold">{meta.symbol}</span>
                                  <span className="text-[11px]">{meta.label}</span>
                                </span>
                                <span className="font-mono font-bold ml-1">{count}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                            Главные моменты ({analysis.keyMoments.length})
                          </p>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(settings.retryMistakesInPlayback)}
                              onChange={(e) =>
                                onUpdateSettings?.({ retryMistakesInPlayback: e.target.checked })
                              }
                              className="accent-emerald-500 rounded"
                            />
                            Сначала решать самому
                          </label>
                        </div>

                        {analysis.keyMoments.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            Очень ровная партия — грубых переломов не обнаружено!
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {analysis.keyMoments.map((km) => {
                              const meta = CLASSIFICATION_META[km.classification];
                              const active = km.ply === currentPly;
                              return (
                                <button
                                  key={km.ply}
                                  type="button"
                                  onClick={() =>
                                    goToPly(km.ply, {
                                      stopAutoplay: true,
                                      playMoveSfx: true,
                                      triggerRetry: true,
                                    })
                                  }
                                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                                    active
                                      ? 'bg-emerald-500/15 border-emerald-400/50'
                                      : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}
                                    >
                                      {meta.symbol}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-slate-100 truncate">
                                        Ход {km.moveNumber} ({km.color === 'w' ? 'Б' : 'Ч'}):{' '}
                                        <span className="font-mono">{km.san}</span>
                                        {km.bestMoveSan && km.bestMoveSan !== km.san && (
                                          <span className="text-emerald-400 font-normal">
                                            {' '}
                                            → лучше <span className="font-mono">{km.bestMoveSan}</span>
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-[11px] text-slate-400 truncate">
                                        {km.keyMomentReason} ·{' '}
                                        {km.phase === 'opening'
                                          ? 'Дебют'
                                          : km.phase === 'endgame'
                                          ? 'Эндшпиль'
                                          : 'Миттельшпиль'}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="font-mono text-xs text-slate-400 flex-shrink-0">
                                    {km.evalAfter.display}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {analysis.practiceTasks?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenPractice(analysis.practiceTasks, analysis)}
                          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                        >
                          <Swords className="w-4 h-4" />
                          Отработать {analysis.practiceTasks.length} критических момента против Stockfish 19
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Идёт анализ партии Stockfish 19... Вы уже можете листать ходы на доске.
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'moves' && (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.moveNumber}
                      className="grid grid-cols-12 items-center gap-1 text-xs py-0.5 border-b border-slate-800/50 last:border-0"
                    >
                      <span className="col-span-2 font-mono text-slate-500 text-right pr-2">
                        {pair.moveNumber}.
                      </span>
                      {[pair.white, pair.black].map((mv, idx) => {
                        if (!mv) return <div key={idx} className="col-span-5" />;
                        const meta = mv.classification ? CLASSIFICATION_META[mv.classification] : null;
                        const active = mv.ply === currentPly;
                        return (
                          <button
                            key={mv.ply}
                            type="button"
                            onClick={() =>
                              goToPly(mv.ply, {
                                stopAutoplay: true,
                                playMoveSfx: true,
                                triggerRetry: false,
                              })
                            }
                            className={`col-span-5 flex items-center justify-between px-2 py-1 rounded-md font-mono transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-500/25 text-emerald-200 font-bold ring-1 ring-emerald-500/50'
                                : 'hover:bg-slate-800 text-slate-200'
                            }`}
                          >
                            <span>{mv.san}</span>
                            {meta && (
                              <span
                                className="text-[10px] font-bold px-1 rounded"
                                style={{ color: meta.color }}
                                title={meta.label}
                              >
                                {meta.symbol}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                  <div ref={moveListEndRef} />
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="space-y-2.5">
                  {chatMessages.length === 0 ? (
                    <div className="py-6 text-center space-y-2">
                      <MessageSquare className="w-7 h-7 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400 max-w-xs mx-auto">
                        Спроси голосом или текстом про любой ход или идею в позиции — Stockfish 19 проверит вариант, а тренер ответит голосом.
                      </p>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {[
                          'Какой здесь главный план?',
                          'Почему мой ход был плохим?',
                          'Что грозит соперник?',
                        ].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => handleAskCoach(q)}
                            className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 transition-colors cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl p-3 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-100 ml-8'
                            : msg.role === 'error'
                            ? 'bg-red-500/15 border border-red-500/30 text-red-200'
                            : 'bg-[#10131b] border border-slate-800 text-slate-200 mr-4'
                        }`}
                      >
                        {msg.badge && (
                          <div className="mb-1.5 inline-block px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 font-mono text-[10px] text-sky-300">
                            {msg.badge}
                          </div>
                        )}
                        <p>{msg.text}</p>
                        {msg.role === 'coach' && msg.rawText && (
                          <button
                            type="button"
                            onClick={() => speakCoach(msg.rawText, { forceSpeak: true })}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            Повторить голосом
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}