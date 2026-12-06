const STORAGE_KEYS = {
  SETTINGS: 'chesscoach_live_settings_v1',
  REVIEWED_GAMES: 'chesscoach_live_reviewed_games_v1',
  MISTAKE_BANK: 'chesscoach_live_mistake_bank_v1',
};

export const ALLOWED_GEMINI_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Рекомендуется, Free Tier)',
    description: 'Умный и живой разбор с быстрым thinkingLevel: LOW',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Ультрабыстрая, Free Tier)',
    description: 'Максимальная скорость и повышенные лимиты, также работает как авто-фоллбэк',
  },
];

export const ELEVENLABS_MODELS = [
  {
    id: 'eleven_v4_turbo',
    label: 'Eleven v4 Turbo (По умолчанию)',
    description: '~100 мс, 90+ языков, поддерживает живые теги эмоций',
  },
  {
    id: 'eleven_flash_v2_5',
    label: 'Eleven Flash v2.5 (Экономия ×2)',
    description: 'В 2 раза меньше кредитов на символ (~20 000 символов/мес на Free Tier)',
  },
  {
    id: 'eleven_v4',
    label: 'Eleven v4 (Максимум эмоций)',
    description: 'Самая выразительная актёрская подача тренера',
  },
];

export const GEMINI_TTS_VOICES = [
  { id: 'Charon', name: 'Charon (Спокойный мужской, наставник)' },
  { id: 'Puck', name: 'Puck (Энергичный, харизматичный)' },
  { id: 'Fenrir', name: 'Fenrir (Глубокий баритон)' },
  { id: 'Kore', name: 'Kore (Уверенный женский)' },
  { id: 'Aoede', name: 'Aoede (Тёплый женский)' },
];

export const DEFAULT_SETTINGS = {
  chessComUsername: '',
  lichessUsername: '',
  geminiApiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  elevenLabsApiKey: '',
  ttsProvider: 'elevenlabs', // 'elevenlabs' | 'gemini' | 'webspeech'
  elevenLabsModel: 'eleven_v4_turbo',
  elevenLabsVoiceId: 'JBFqnCBsd6RMkjVDRZzb', // George (premade)
  elevenLabsVoiceName: 'George',
  geminiTtsVoice: 'Charon',
  stockfishDepth: 15, // 12 | 15 | 18
  coachAutoPlaySpeed: 1050, // мс на обычный ход
  soundEffectsEnabled: true,
  voiceAutoSpeak: true,
  retryMistakesInPlayback: true,
  sparringElo: 1400,
};

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Приводит загруженные настройки к безопасному виду (строго Free Tier модели).
 */
export function sanitizeSettings(raw = {}) {
  const merged = { ...DEFAULT_SETTINGS, ...(raw || {}) };

  const allowedGeminiIds = new Set(ALLOWED_GEMINI_MODELS.map((m) => m.id));
  if (!allowedGeminiIds.has(merged.geminiModel)) {
    merged.geminiModel = 'gemini-4-hydrogen';
  }

  const allowedElModels = new Set(ELEVENLABS_MODELS.map((m) => m.id));
  if (!allowedElModels.has(merged.elevenLabsModel)) {
    merged.elevenLabsModel = 'eleven_v4_turbo';
  }

  if (!['elevenlabs', 'gemini', 'webspeech'].includes(merged.ttsProvider)) {
    merged.ttsProvider = 'elevenlabs';
  }

  if (![12, 15, 18].includes(Number(merged.stockfishDepth))) {
    merged.stockfishDepth = 15;
  } else {
    merged.stockfishDepth = Number(merged.stockfishDepth);
  }

  merged.sparringElo = Math.max(400, Math.min(2800, Number(merged.sparringElo) || 1400));
  merged.coachAutoPlaySpeed = Math.max(400, Math.min(2500, Number(merged.coachAutoPlaySpeed) || 1050));

  return merged;
}

export function loadSettings() {
  const stored = safeReadJson(STORAGE_KEYS.SETTINGS, null);
  return sanitizeSettings(stored);
}

export function saveSettings(partialOrFull) {
  const current = loadSettings();
  const next = sanitizeSettings({ ...current, ...partialOrFull });
  safeWriteJson(STORAGE_KEYS.SETTINGS, next);
  return next;
}

/**
 * Загружает историю разобранных партий.
 */
export function loadReviewedGames() {
  const data = safeReadJson(STORAGE_KEYS.REVIEWED_GAMES, []);
  return Array.isArray(data) ? data : [];
}

/**
 * Сохраняет разобранную партию в историю и автоматически пополняет банк ошибок игрока.
 */
export function recordReviewedGame(game, analysis) {
  if (!game || !analysis || !analysis.summary) return { games: loadReviewedGames(), mistakes: loadMistakeBank() };

  const userColor = analysis.userColor || game.userColor || 'w';
  const userAccuracy = userColor === 'w' ? analysis.summary.whiteAccuracy : analysis.summary.blackAccuracy;
  const oppAccuracy = userColor === 'w' ? analysis.summary.blackAccuracy : analysis.summary.whiteAccuracy;
  const userEstimatedElo =
    userColor === 'w' ? analysis.summary.whiteEstimatedElo : analysis.summary.blackEstimatedElo;
  const countsUser = userColor === 'w' ? analysis.summary.countsWhite : analysis.summary.countsBlack;

  const entry = {
    id: game.id,
    reviewedAt: Date.now(),
    source: game.source || 'pgn',
    url: game.url || null,
    pgn: game.pgn,
    white: game.white,
    black: game.black,
    userColor,
    userResult: game.userResult || 'draw',
    resultCode: game.resultCode || '*',
    timeClass: game.timeClass || 'rapid',
    timeControl: game.timeControl || '—',
    opening: analysis.opening?.name || game.openingName || 'Неизвестный дебют',
    eco: analysis.opening?.eco || 'A00',
    userAccuracy,
    oppAccuracy,
    userEstimatedElo,
    countsUser,
    phaseStats: analysis.summary.phaseStats,
    totalPlies: analysis.summary.totalPlies,
    depth: analysis.summary.depth,
  };

  const existingGames = loadReviewedGames().filter((g) => g.id !== entry.id);
  const updatedGames = [entry, ...existingGames].slice(0, 40);
  safeWriteJson(STORAGE_KEYS.REVIEWED_GAMES, updatedGames);

  // Пополняем банк зевков и ключевых ошибок пользователя
  const updatedMistakes = addMistakesFromAnalysis(game, analysis);

  return {
    games: updatedGames,
    mistakes: updatedMistakes,
  };
}

export function deleteReviewedGame(gameId) {
  const updated = loadReviewedGames().filter((g) => g.id !== gameId);
  safeWriteJson(STORAGE_KEYS.REVIEWED_GAMES, updated);
  return updated;
}

/**
 * Работа с банком зевков и ошибок для ежедневной тренировки.
 */
export function loadMistakeBank() {
  const data = safeReadJson(STORAGE_KEYS.MISTAKE_BANK, []);
  return Array.isArray(data) ? data : [];
}

function addMistakesFromAnalysis(game, analysis) {
  const existing = loadMistakeBank();
  const byFenKey = new Map(existing.map((item) => [`${item.fen}|${item.userColor}`, item]));

  const userColor = analysis.userColor || game.userColor || 'w';
  const opponentName = userColor === 'w' ? game.black?.username || 'Соперник' : game.white?.username || 'Соперник';

  const errorMoves = (analysis.moves || []).filter(
    (m) =>
      m.color === userColor &&
      m.bestMoveUci &&
      ['blunder', 'miss', 'mistake'].includes(m.classification)
  );

  for (const m of errorMoves) {
    const dedupeKey = `${m.fenBefore}|${userColor}`;
    if (byFenKey.has(dedupeKey)) continue;

    byFenKey.set(dedupeKey, {
      id: `${game.id}-ply-${m.ply}`,
      gameId: game.id,
      createdAt: Date.now(),
      opponent: opponentName,
      opening: analysis.opening?.name || game.openingName || 'Партия',
      fen: m.fenBefore,
      userColor,
      ply: m.ply,
      moveNumber: m.moveNumber,
      phase: m.phase,
      classification: m.classification,
      playedSan: m.san,
      playedUci: m.uci,
      bestMoveSan: m.bestMoveSan,
      bestMoveUci: m.bestMoveUci,
      bestPvSan: m.bestPvSan || [],
      winDrop: m.winDrop,
      evalBeforeDisplay: m.evalBefore?.display || '0.0',
      solvedCount: 0,
      attemptsCount: 0,
      lastSolvedAt: null,
    });
  }

  // Сохраняем максимум 150 ошибок: в приоритете нерешённые и свежие
  const all = Array.from(byFenKey.values())
    .sort((a, b) => {
      if ((a.solvedCount === 0) !== (b.solvedCount === 0)) {
        return a.solvedCount === 0 ? -1 : 1;
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    })
    .slice(0, 150);

  safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, all);
  return all;
}

export function markMistakeAttempt(mistakeId, solved) {
  const bank = loadMistakeBank();
  const updated = bank.map((item) => {
    if (item.id !== mistakeId) return item;
    return {
      ...item,
      attemptsCount: (item.attemptsCount || 0) + 1,
      solvedCount: solved ? (item.solvedCount || 0) + 1 : item.solvedCount || 0,
      lastSolvedAt: solved ? Date.now() : item.lastSolvedAt,
    };
  });
  safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, updated);
  return updated;
}

export function removeMistakeFromBank(mistakeId) {
  const updated = loadMistakeBank().filter((item) => item.id !== mistakeId);
  safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, updated);
  return updated;
}

/**
 * Считает сводную аналитику (Insights): точность, фазы игры, главную зону роста.
 */
export function computeInsights(reviewedGames = null, mistakeBank = null) {
  const games = reviewedGames || loadReviewedGames();
  const bank = mistakeBank || loadMistakeBank();

  const phases = {
    opening: { label: 'Дебют', moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0, errorRate: 0 },
    middlegame: { label: 'Миттельшпиль', moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0, errorRate: 0 },
    endgame: { label: 'Эндшпиль', moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0, errorRate: 0 },
  };

  let accSum = 0;
  let eloSum = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalBlunders = 0;
  let totalMistakes = 0;
  let totalMisses = 0;
  let totalBrilliants = 0;

  for (const g of games) {
    accSum += Number(g.userAccuracy) || 0;
    eloSum += Number(g.userEstimatedElo) || 1200;
    if (g.userResult === 'win') wins += 1;
    else if (g.userResult === 'loss') losses += 1;
    else draws += 1;

    totalBlunders += g.countsUser?.blunder || 0;
    totalMistakes += g.countsUser?.mistake || 0;
    totalMisses += g.countsUser?.miss || 0;
    totalBrilliants += (g.countsUser?.brilliant || 0) + (g.countsUser?.great || 0);

    for (const key of ['opening', 'middlegame', 'endgame']) {
      const p = g.phaseStats?.[key];
      if (!p) continue;
      phases[key].moves += p.moves || 0;
      phases[key].inaccuracies += p.inaccuracies || 0;
      phases[key].mistakes += p.mistakes || 0;
      phases[key].misses += p.misses || 0;
      phases[key].blunders += p.blunders || 0;
    }
  }

  let weakestPhaseKey = null;
  let maxSevereRate = -1;

  for (const key of ['opening', 'middlegame', 'endgame']) {
    const p = phases[key];
    const severeErrors = p.mistakes + p.misses + p.blunders * 1.5;
    p.errorRate = p.moves > 0 ? Number(((severeErrors / p.moves) * 100).toFixed(1)) : 0;
    if (p.moves >= 5 && p.errorRate > maxSevereRate) {
      maxSevereRate = p.errorRate;
      weakestPhaseKey = key;
    }
  }

  const recommendations = {
    opening:
      'Основные потери происходят уже в дебюте. Повторите типовые ловушки первых 8–10 ходов и раньше обеспечивайте безопасность короля.',
    middlegame:
      'Больше всего ошибок случается в миттельшпиле. Перед каждым ходом проверяйте все шахи, взятия и висящие фигуры соперника.',
    endgame:
      'Главный резерв роста — эндшпиль. Потренируйте активность короля, оппозицию и реализацию лишних пешек в режиме практики против Stockfish 19.',
  };

  const solvedMistakes = bank.filter((m) => (m.solvedCount || 0) > 0).length;

  return {
    totalGames: games.length,
    avgAccuracy: games.length > 0 ? Number((accSum / games.length).toFixed(1)) : 0,
    avgEstimatedElo: games.length > 0 ? Math.round(eloSum / games.length / 10) * 10 : 0,
    wins,
    losses,
    draws,
    totalBlunders,
    totalMistakes,
    totalMisses,
    totalBrilliants,
    phases,
    weakestPhase: weakestPhaseKey ? phases[weakestPhaseKey].label : null,
    recommendation: weakestPhaseKey
      ? recommendations[weakestPhaseKey]
      : 'Разберите 1–2 партии, чтобы тренер собрал персональную статистику по дебюту, миттельшпилю и эндшпилю.',
    mistakeBankTotal: bank.length,
    mistakeBankSolved: solvedMistakes,
    mistakeBankPending: bank.length - solvedMistakes,
  };
}

/**
 * Экспорт всех данных приложения в JSON-файл.
 */
export function exportBackupJson({ includeApiKeys = false } = {}) {
  const settings = loadSettings();
  const exportedSettings = { ...settings };
  if (!includeApiKeys) {
    exportedSettings.geminiApiKey = '';
    exportedSettings.elevenLabsApiKey = '';
  }

  const payload = {
    app: 'ChessCoach Live',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: exportedSettings,
    reviewedGames: loadReviewedGames(),
    mistakeBank: loadMistakeBank(),
  };

  return JSON.stringify(payload, null, 2);
}

export function downloadBackupFile({ includeApiKeys = false } = {}) {
  const json = exportBackupJson({ includeApiKeys });
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chesscoach-live-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Импорт JSON-бэкапа с бережным объединением данных и защитой текущих API-ключей.
 */
export function importBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Файл повреждён или не является корректным JSON.' };
  }

  if (!parsed || parsed.app !== 'ChessCoach Live') {
    return { ok: false, error: 'Этот файл не похож на резервную копию ChessCoach Live.' };
  }

  const currentSettings = loadSettings();
  if (parsed.settings && typeof parsed.settings === 'object') {
    const mergedSettings = {
      ...currentSettings,
      ...parsed.settings,
      // Не затираем действующие ключи пустыми строками из безопасного бэкапа
      geminiApiKey: parsed.settings.geminiApiKey || currentSettings.geminiApiKey,
      elevenLabsApiKey: parsed.settings.elevenLabsApiKey || currentSettings.elevenLabsApiKey,
    };
    saveSettings(mergedSettings);
  }

  let gamesAdded = 0;
  if (Array.isArray(parsed.reviewedGames)) {
    const currentGames = loadReviewedGames();
    const map = new Map(currentGames.map((g) => [g.id, g]));
    for (const g of parsed.reviewedGames) {
      if (g && g.id && g.pgn && !map.has(g.id)) {
        map.set(g.id, g);
        gamesAdded += 1;
      }
    }
    const mergedGames = Array.from(map.values())
      .sort((a, b) => (b.reviewedAt || 0) - (a.reviewedAt || 0))
      .slice(0, 40);
    safeWriteJson(STORAGE_KEYS.REVIEWED_GAMES, mergedGames);
  }

  let mistakesAdded = 0;
  if (Array.isArray(parsed.mistakeBank)) {
    const currentBank = loadMistakeBank();
    const map = new Map(currentBank.map((m) => [`${m.fen}|${m.userColor}`, m]));
    for (const m of parsed.mistakeBank) {
      if (m && m.fen && m.bestMoveUci) {
        const key = `${m.fen}|${m.userColor || 'w'}`;
        if (!map.has(key)) {
          map.set(key, m);
          mistakesAdded += 1;
        }
      }
    }
    const mergedBank = Array.from(map.values()).slice(0, 150);
    safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, mergedBank);
  }

  return {
    ok: true,
    stats: { gamesAdded, mistakesAdded },
  };
}