import { Chess } from 'chess.js';
import { CLASSIFICATION_META } from '../engine/stockfishService.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const PRIMARY_FREE_MODEL = 'gemini-4-hydrogen';
const FALLBACK_FREE_MODEL = 'gemini-3.5-flash-lite';

// Кэш объяснений тренера в рамках сессии для экономии квот Gemini Free Tier
const explanationCache = new Map();

const FILE_SPOKEN = {
  a: 'а',
  b: 'бэ',
  c: 'цэ',
  d: 'дэ',
  e: 'е',
  f: 'эф',
  g: 'же',
  h: 'аш',
};

const RANK_SPOKEN = {
  1: 'один',
  2: 'два',
  3: 'три',
  4: 'четыре',
  5: 'пять',
  6: 'шесть',
  7: 'семь',
  8: 'восемь',
};

const PIECE_SPOKEN = {
  K: 'король',
  Q: 'ферзь',
  R: 'ладья',
  B: 'слон',
  N: 'конь',
};

const PROMOTION_SPOKEN = {
  Q: 'ферзя',
  R: 'ладью',
  B: 'слона',
  N: 'коня',
};

/**
 * Удаляет квадратные аудио-теги вроде [sighs] или [laughs] перед показом субтитров.
 */
export function stripAudioTags(text) {
  if (!text) return '';
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
}

/**
 * Переводит клетку вроде 'f6' в разговорный русский ('эф-шесть').
 */
export function squareToSpokenRussian(square) {
  if (!square || square.length !== 2) return square || '';
  const f = FILE_SPOKEN[square[0].toLowerCase()];
  const r = RANK_SPOKEN[square[1]];
  if (!f || !r) return square;
  return `${f}-${r}`;
}

/**
 * Переводит SAN-ход (например 'Nxf6+', 'O-O', 'e8=Q#') в живую разговорную русскую фразу.
 */
export function sanToSpokenRussian(san) {
  if (!san || typeof san !== 'string') return 'ход';
  const raw = san.trim();

  const isMate = raw.endsWith('#');
  const isCheck = !isMate && raw.endsWith('+');
  const core = raw.replace(/[+#?!]+$/g, '');

  if (core === 'O-O-O' || core === '0-0-0') {
    return `длинная рокировка${isMate ? ' с матом' : isCheck ? ' с шахом' : ''}`;
  }
  if (core === 'O-O' || core === '0-0') {
    return `короткая рокировка${isMate ? ' с матом' : isCheck ? ' с шахом' : ''}`;
  }

  let promoSuffix = '';
  let working = core;
  const promoMatch = working.match(/=([QRBN])$/);
  if (promoMatch) {
    promoSuffix = ` с превращением в ${PROMOTION_SPOKEN[promoMatch[1]] || 'ферзя'}`;
    working = working.slice(0, -2);
  }

  const isCapture = working.includes('x');
  const cleanNoX = working.replace('x', '');
  const destMatch = cleanNoX.match(/([a-h][1-8])$/);
  if (!destMatch) return raw;

  const destSq = squareToSpokenRussian(destMatch[1]);
  const prefix = cleanNoX.slice(0, -2);

  let actor = 'пешка';
  let disambig = '';

  if (prefix.length > 0 && PIECE_SPOKEN[prefix[0]]) {
    actor = PIECE_SPOKEN[prefix[0]];
    const rest = prefix.slice(1);
    if (rest.length === 1) {
      if (FILE_SPOKEN[rest]) disambig = ` с линии ${FILE_SPOKEN[rest]}`;
      else if (RANK_SPOKEN[rest]) disambig = ` с ${RANK_SPOKEN[rest]}-й горизонтали`;
    }
  } else if (prefix.length === 1 && FILE_SPOKEN[prefix]) {
    actor = 'пешка';
    if (isCapture) {
      disambig = ` с линии ${FILE_SPOKEN[prefix]}`;
    }
  }

  const verb = isCapture ? 'бьёт на' : 'идёт на';
  const suffix = `${promoSuffix}${isMate ? ' с матом' : isCheck ? ' с шахом' : ''}`;
  return `${actor}${disambig} ${verb} ${destSq}${suffix}`.trim();
}

/**
 * Переводит последовательность SAN-ходов в разговорное описание для промпта.
 */
function pvSanToSpokenList(pvSan = [], maxMoves = 5) {
  if (!Array.isArray(pvSan) || pvSan.length === 0) return 'нет явного продолжения';
  return pvSan
    .slice(0, maxMoves)
    .map((san, idx) => `${idx + 1}) ${sanToSpokenRussian(san)}`)
    .join('; ');
}

/**
 * Страховочный фильтр на случай, если модель всё-таки вставит сырую нотацию или числовую оценку.
 */
function sanitizeCoachSpeech(text) {
  if (!text) return '';
  let out = text.replace(/\*\*/g, '').replace(/`/g, '').trim();

  // Рокировки
  out = out.replace(/\bO-O-O\b/g, 'длинная рокировка');
  out = out.replace(/\bO-O\b/g, 'короткая рокировка');

  // Явные ходы фигур вроде Nxf6+, Qh5#, Raxd1, Bb5
  out = out.replace(/\b([KQRBN][a-h1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)\b/g, (match) =>
    sanToSpokenRussian(match)
  );

  // Пешечные взятия вроде exd5, fxg6+
  out = out.replace(/\b([a-h]x[a-h][1-8](?:=[QRBN])?[+#]?)\b/g, (match) => sanToSpokenRussian(match));

  // Одиночные клетки латиницей вроде c4, f6 (кроме слов внутри квадратных тегов [...])
  out = out.replace(/(?<!\[)\b([a-h])([1-8])\b(?!\])/g, (_, f, r) => `${FILE_SPOKEN[f]}-${RANK_SPOKEN[r]}`);

  // Сырые десятичные оценки вроде +2.45 или -3.40
  out = out.replace(/[+-]\d+\.\d+/g, 'серьёзное изменение перевеса');

  return out.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Пытается извлечь конкретный шахматный ход из русского вопроса игрока
 * (например: «почему нельзя пойти слоном на c4?» или «а если конём на эф шесть?»).
 */
export function extractCandidateMoveFromQuestion(question, fen) {
  if (!question || !fen) return { move: null, illegalHint: null };

  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { move: null, illegalHint: null };
  }

  const legalMoves = chess.moves({ verbose: true });
  const lower = question.toLowerCase();

  // 1. Проверка рокировки
  if (/длинн\w*\s+рокиров|0-0-0|o-o-o|рокиров\w*\s+в\s+длин/.test(lower)) {
    const castle = legalMoves.find((m) => m.san === 'O-O-O');
    if (castle) return { move: castle, illegalHint: null };
    return { move: null, illegalHint: 'длинная рокировка невозможна по правилам в текущей позиции' };
  }
  if (/коротк\w*\s+рокиров|0-0|o-o|рокиров\w*\s+в\s+корот|сделать\s+рокиров|рокирнуть/.test(lower)) {
    const castle = legalMoves.find((m) => m.san === 'O-O' || m.san === 'O-O-O');
    if (castle) return { move: castle, illegalHint: null };
    return { move: null, illegalHint: 'рокировка невозможна по правилам в текущей позиции' };
  }

  // 2. Прямое упоминание SAN или UCI в тексте (например Bc4, Nxf6, e5, g1f3)
  const tokens = question.match(/\b[KQRBN]?[a-h]?x?[a-h][1-8](?:=[QRBN])?[+#]?\b/g) || [];
  for (const tok of tokens) {
    const exact = legalMoves.find((m) => m.san.replace(/[+#]/g, '') === tok.replace(/[+#]/g, ''));
    if (exact) return { move: exact, illegalHint: null };
  }

  const uciTokens = question.match(/\b[a-h][1-8][a-h][1-8][qrbn]?\b/gi) || [];
  for (const uci of uciTokens) {
    const lowUci = uci.toLowerCase();
    const match = legalMoves.find((m) => `${m.from}${m.to}${m.promotion || ''}` === lowUci);
    if (match) return { move: match, illegalHint: null };
  }

  // 3. Распознавание русской речи: фигура + клетка (например «слоном на цэ четыре», «конь на ф6»)
  let pieceType = null;
  if (/ферз/.test(lower)) pieceType = 'q';
  else if (/лад[ьяейю]/.test(lower)) pieceType = 'r';
  else if (/слон/.test(lower)) pieceType = 'b';
  else if (/кон[ьяеёмю]/.test(lower)) pieceType = 'n';
  else if (/корол/.test(lower)) pieceType = 'k';
  else if (/пешк/.test(lower)) pieceType = 'p';

  const normalizedForSquares = lower
    .replace(/единиц\w*|один/g, '1')
    .replace(/двойк\w*|два/g, '2')
    .replace(/тройк\w*|три/g, '3')
    .replace(/четвёрк\w*|четыре/g, '4')
    .replace(/пятёрк\w*|пять/g, '5')
    .replace(/шестёрк\w*|шесть/g, '6')
    .replace(/семёрк\w*|семь/g, '7')
    .replace(/восьмёрк\w*|восемь/g, '8');

  const fileMap = [
    ['аш', 'h'],
    ['эф', 'f'],
    ['бэ', 'b'],
    ['цэ', 'c'],
    ['си', 'c'],
    ['дэ', 'd'],
    ['же', 'g'],
    ['гэ', 'g'],
    ['a', 'a'],
    ['а', 'a'],
    ['b', 'b'],
    ['б', 'b'],
    ['c', 'c'],
    ['ц', 'c'],
    ['с', 'c'],
    ['d', 'd'],
    ['д', 'd'],
    ['e', 'e'],
    ['е', 'e'],
    ['f', 'f'],
    ['ф', 'f'],
    ['g', 'g'],
    ['ж', 'g'],
    ['г', 'g'],
    ['h', 'h'],
    ['х', 'h'],
  ];

  let targetSquare = null;
  for (const [alias, latinFile] of fileMap) {
    const regex = new RegExp(`(?:^|[\\s«"(,-])${alias}[\\s-]?([1-8])(?=$|[\\s.,?!»")-])`, 'i');
    const m = normalizedForSquares.match(regex);
    if (m) {
      targetSquare = `${latinFile}${m[1]}`;
      break;
    }
  }

  if (!targetSquare) {
    return { move: null, illegalHint: null };
  }

  const byTarget = legalMoves.filter((m) => m.to === targetSquare);
  if (pieceType) {
    const byPieceAndTarget = byTarget.filter((m) => m.piece === pieceType);
    if (byPieceAndTarget.length > 0) {
      return { move: byPieceAndTarget[0], illegalHint: null };
    }
    const pieceNamesRu = { p: 'пешкой', n: 'конём', b: 'слоном', r: 'ладьёй', q: 'ферзём', k: 'королём' };
    return {
      move: null,
      illegalHint: `ход ${pieceNamesRu[pieceType]} на ${squareToSpokenRussian(
        targetSquare
      )} невозможен по правилам в этой позиции (путь закрыт, фигура связана или клетка недосягаема)`,
    };
  }

  if (byTarget.length === 1) {
    return { move: byTarget[0], illegalHint: null };
  }
  if (byTarget.length > 1) {
    // Приоритет ходу пешкой, если фигура не названа
    const pawnMove = byTarget.find((m) => m.piece === 'p');
    return { move: pawnMove || byTarget[0], illegalHint: null };
  }

  return {
    move: null,
    illegalHint: `на клетку ${squareToSpokenRussian(targetSquare)} сейчас нет легального хода`,
  };
}

/**
 * Прямой REST-вызов Gemini API (строго модели Free Tier: gemini-4-hydrogen + авто-фоллбэк gemini-3.5-flash-lite).
 */
async function callGeminiFreeTier({ apiKey, preferredModel, systemInstruction, userPrompt, signal = null }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('NO_GEMINI_KEY');
  }

  const primary =
    preferredModel === FALLBACK_FREE_MODEL ? FALLBACK_FREE_MODEL : PRIMARY_FREE_MODEL;
  const modelsToTry =
    primary === PRIMARY_FREE_MODEL ? [PRIMARY_FREE_MODEL, FALLBACK_FREE_MODEL] : [FALLBACK_FREE_MODEL];

  let lastError = null;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    const url = `${GEMINI_API_BASE}/${model}:generateContent`;

    const generationConfig = {
      temperature: 0.7,
      maxOutputTokens: 320,
    };

    // Для gemini-4-hydrogen включаем быстрый thinkingLevel: LOW для живого ответа
    if (model === PRIMARY_FREE_MODEL) {
      generationConfig.thinkingConfig = {
        thinkingLevel: 'LOW',
      };
    }

    const body = {
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig,
    };

    let resp;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      lastError = new Error('Сетевая ошибка при обращении к Gemini API.');
      continue;
    }

    // Автоматический фоллбэк на gemini-3.5-flash-lite при HTTP 429 или 503
    if ((resp.status === 429 || resp.status === 503) && i < modelsToTry.length - 1) {
      lastError = new Error(`Модель ${model} временно перегружена (${resp.status}), переключение на запасную.`);
      continue;
    }

    if (!resp.ok) {
      let detail = '';
      try {
        const errJson = await resp.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      if (resp.status === 400 || resp.status === 403) {
        throw new Error(`Проверьте Gemini API-ключ (HTTP ${resp.status}${detail ? `: ${detail}` : ''}).`);
      }
      if (resp.status === 429) {
        throw new Error('Исчерпан бесплатный минутный лимит Gemini API (429). Подождите 15–30 секунд.');
      }
      throw new Error(`Ошибка Gemini API (${resp.status})${detail ? `: ${detail}` : ''}`);
    }

    const data = await resp.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join(' ')
      .trim();

    if (!text) {
      lastError = new Error('Gemini вернул пустой ответ.');
      continue;
    }

    return {
      text: sanitizeCoachSpeech(text),
      modelUsed: model,
      usedFallback: i > 0,
    };
  }

  throw lastError || new Error('Не удалось получить ответ от Gemini API.');
}

function buildCoachSystemPrompt({ allowEmotionTags = false } = {}) {
  const emotionRule = allowEmotionTags
    ? 'Можешь максимум один раз в самом начале уместно вставить короткий эмоциональный тег в квадратных скобках, например [sighs] при обидном зевке или [chuckles] при красивом ударе, но не злоупотребляй.'
    : 'Не используй никаких тегов в квадратных скобках, звёздочек, списков и разметки Markdown.';

  return [
    'Ты — харизматичный, доброжелательный и проницательный персональный шахматный тренер ChessCoach Live.',
    'Говори на живом, естественном разговорном русском языке, обращаясь к ученику на «ты».',
    'Отвечай строго в 2–4 ёмких предложениях — без воды, чётко по делу, как живой комментатор у доски.',
    'СТРОГИЙ ЗАПРЕТ НА СЫРУЮ НОТАЦИЮ: никогда не пиши латинские сокращения вроде Nxf6+, O-O, Bc4, Qd7, e4, -3.40 или +2.10.',
    'Вместо нотации всегда называй ходы живыми словами по-русски: например «конь бьёт на эф-шесть с шахом», «короткая рокировка», «слон выходит на цэ-четыре», «теряешь качество», «отдаёшь пешку».',
    'Опирайся СТРОГО на факты и варианты Stockfish 19 из запроса. Запрещено придумывать ходы или угрозы, которых нет в переданных данных.',
    emotionRule,
  ].join(' ');
}

function describeEvalShift(evalBefore, evalAfter, color) {
  const winBefore = color === 'w' ? evalBefore.winWhite : 100 - evalBefore.winWhite;
  const winAfter = color === 'w' ? evalAfter.winWhite : 100 - evalAfter.winWhite;
  const drop = Math.round(winBefore - winAfter);

  const afterMateAgainst =
    (color === 'w' && evalAfter.mateWhite !== null && evalAfter.mateWhite < 0) ||
    (color === 'b' && evalAfter.mateWhite !== null && evalAfter.mateWhite > 0);

  if (afterMateAgainst) {
    return `позиция стала проигранной с форсированным матом в ${Math.abs(evalAfter.mateWhite)} хода`;
  }

  if (drop >= 25) return 'огромная потеря перевеса (решающий перелом не в пользу игрока)';
  if (drop >= 14) return 'серьёзное ухудшение позиции';
  if (drop >= 7) return 'заметная потеря инициативы или материала';
  if (drop <= 1) return 'позиция удержана или усилена';
  return 'небольшая неточность';
}

/**
 * Офлайн-шаблон объяснения, если ключ Gemini не указан.
 */
function buildOfflineMomentExplanation(moveAnalysis) {
  const playedRu = sanToSpokenRussian(moveAnalysis.san);
  const bestRu = moveAnalysis.bestMoveSan ? sanToSpokenRussian(moveAnalysis.bestMoveSan) : null;
  const refutationRu = moveAnalysis.afterPvSan?.[0] ? sanToSpokenRussian(moveAnalysis.afterPvSan[0]) : null;
  const cls = moveAnalysis.classification;

  if (!moveAnalysis.isUserMove && cls === 'blunder') {
    return `Ого, соперник ошибся ходом ${playedRu}! Здесь у тебя появился отличный шанс перехватить инициативу${
      refutationRu ? ` — движок сразу советует отвечать ${refutationRu}` : ''
    }. Нажми «Показать линию», чтобы увидеть наказание на доске.`;
  }

  if (cls === 'brilliant' || cls === 'great') {
    return `Браво! Ход ${playedRu} — настоящий удар в точку. Ты нашёл сильнейшую идею позиции и создал сопернику серьёзные проблемы.`;
  }

  if (cls === 'blunder') {
    return `Обидный зевок: ход ${playedRu} резко ухудшает позицию${
      refutationRu ? `, потому что соперник жёстко отвечает ${refutationRu}` : ''
    }. Гораздо надёжнее было сыграть ${bestRu || 'точнее по центру'}, удерживая контроль над позицией.`;
  }

  if (cls === 'miss') {
    return `Здесь был упущенный шанс! После ${playedRu} инициатива ускользнула, хотя ход ${
      bestRu || 'по первой линии движка'
    } давал мощнейшее давление. Посмотри продолжение по кнопке «Показать линию».`;
  }

  return `Ход ${playedRu} оказался не самым точным${
    refutationRu ? ` — соперник получает удобную контригру через ${refutationRu}` : ''
  }. Сильнее смотрелся ход ${bestRu || 'по рекомендации движка'}, который сохранял лучшие шансы.`;
}

/**
 * Генерирует живое объяснение ключевого момента партии.
 */
export async function explainKeyMoment(moveAnalysis, { openingName = '', settings = {}, signal = null } = {}) {
  if (!moveAnalysis) return { rawText: '', cleanText: '', modelUsed: 'offline' };

  const allowEmotionTags =
    settings.ttsProvider === 'elevenlabs' &&
    Boolean(settings.elevenLabsApiKey) &&
    (settings.elevenLabsModel === 'eleven_v4_turbo' || settings.elevenLabsModel === 'eleven_v4');

  const cacheKey = `${moveAnalysis.fenBefore}|${moveAnalysis.uci}|${settings.geminiModel}|${allowEmotionTags ? 'tags' : 'plain'}`;
  if (explanationCache.has(cacheKey)) {
    return explanationCache.get(cacheKey);
  }

  if (!settings.geminiApiKey) {
    const offline = buildOfflineMomentExplanation(moveAnalysis);
    return { rawText: offline, cleanText: stripAudioTags(offline), modelUsed: 'offline' };
  }

  const clsLabel = CLASSIFICATION_META[moveAnalysis.classification]?.label || moveAnalysis.classification;
  const sideRu = moveAnalysis.color === 'w' ? 'белые' : 'чёрные';
  const actorNote = moveAnalysis.isUserMove ? 'Это ход ученика.' : 'Это грубая ошибка соперника.';
  const evalShiftRu = describeEvalShift(moveAnalysis.evalBefore, moveAnalysis.evalAfter, moveAnalysis.color);

  const userPrompt = [
    `Дебют: ${openingName || 'не определён'}. Фаза: ${moveAnalysis.phase}. Ход №${moveAnalysis.moveNumber} (${sideRu}). ${actorNote}`,
    `Оценка хода по Stockfish 19: ${clsLabel}. Эффект: ${evalShiftRu}.`,
    `FEN до хода: ${moveAnalysis.fenBefore}`,
    `FEN после хода: ${moveAnalysis.fenAfter}`,
    `Сыгранный ход: ${moveAnalysis.san} (по-русски: ${sanToSpokenRussian(moveAnalysis.san)}).`,
    `Лучший ход Stockfish 19: ${moveAnalysis.bestMoveSan || 'нет'} (по-русски: ${
      moveAnalysis.bestMoveSan ? sanToSpokenRussian(moveAnalysis.bestMoveSan) : 'нет'
    }).`,
    `Лучшая линия Stockfish 19 (4–5 ходов): ${pvSanToSpokenList(moveAnalysis.bestPvSan, 5)}.`,
    `Опровержение / лучший ответ соперника после сыгранного хода: ${pvSanToSpokenList(moveAnalysis.afterPvSan, 5)}.`,
    `Оценка до хода (со стороны белых, для контекста, не называй цифры): ${moveAnalysis.evalBefore.display}. После хода: ${moveAnalysis.evalAfter.display}.`,
    'Объясни ученику в 2–4 живых предложениях: 1) в чём главная проблема (или красота) сыгранного хода и какую угрозу он создал/допустил; 2) в чём идея лучшего ответа.',
  ].join('\n');

  try {
    const res = await callGeminiFreeTier({
      apiKey: settings.geminiApiKey,
      preferredModel: settings.geminiModel,
      systemInstruction: buildCoachSystemPrompt({ allowEmotionTags }),
      userPrompt,
      signal,
    });

    const result = {
      rawText: res.text,
      cleanText: stripAudioTags(res.text),
      modelUsed: res.modelUsed,
      usedFallback: res.usedFallback,
    };
    explanationCache.set(cacheKey, result);
    return result;
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    const fallback = buildOfflineMomentExplanation(moveAnalysis);
    return {
      rawText: fallback,
      cleanText: stripAudioTags(fallback),
      modelUsed: 'offline-fallback',
      error: err.message,
    };
  }
}

/**
 * Короткий живой комментарий тренера на попытку ученика в режиме Retry Mistake.
 */
export async function commentRetryAttempt(attemptResult, originalMove, { settings = {}, signal = null } = {}) {
  const playedRu = sanToSpokenRussian(attemptResult.san);
  const bestRu = attemptResult.bestMoveSan ? sanToSpokenRussian(attemptResult.bestMoveSan) : 'лучший ход';

  const offlineReply = attemptResult.isSolved
    ? `Отлично! Ход ${playedRu} — именно то, что нужно. Ты нашёл сильное решение и исправил ошибку из партии!`
    : `Пока не совсем: после ${playedRu} соперник перехватывает инициативу${
        attemptResult.refutationPvSan?.[0]
          ? ` ходом ${sanToSpokenRussian(attemptResult.refutationPvSan[0])}`
          : ''
      }. Попробуй ещё раз — присмотрись к активным фигурам!`;

  if (!settings.geminiApiKey) {
    return { rawText: offlineReply, cleanText: stripAudioTags(offlineReply), modelUsed: 'offline' };
  }

  const allowEmotionTags =
    settings.ttsProvider === 'elevenlabs' &&
    Boolean(settings.elevenLabsApiKey) &&
    (settings.elevenLabsModel === 'eleven_v4_turbo' || settings.elevenLabsModel === 'eleven_v4');

  const userPrompt = [
    `Ученик в режиме тренировки исправляет свою ошибку (в партии он сыграл ${sanToSpokenRussian(
      originalMove.san
    )}).`,
    `FEN позиции: ${attemptResult.fenBefore}`,
    `Попытка ученика: ${attemptResult.san} (по-русски: ${playedRu}).`,
    `Вердикт Stockfish 19: ${
      attemptResult.isSolved
        ? 'УСПЕХ — сильный ход!'
        : `ОШИБКА (${attemptResult.quality}), падение шансов ${attemptResult.winDrop}%.`
    }`,
    `Лучший ход движка: ${attemptResult.bestMoveSan} (${bestRu}).`,
    `Ответ соперника на попытку ученика: ${pvSanToSpokenList(attemptResult.refutationPvSan, 3)}.`,
    attemptResult.isSolved
      ? 'Похвали ученика в 1–2 энергичных предложениях и коротко подчеркни идею этого сильного хода.'
      : 'В 2 живых предложениях объясни, почему эта попытка не работает (опираясь на ответ соперника), и дай лёгкий намёк без прямого спойлера лучшего хода.',
  ].join('\n');

  try {
    const res = await callGeminiFreeTier({
      apiKey: settings.geminiApiKey,
      preferredModel: settings.geminiModel,
      systemInstruction: buildCoachSystemPrompt({ allowEmotionTags }),
      userPrompt,
      signal,
    });
    return {
      rawText: res.text,
      cleanText: stripAudioTags(res.text),
      modelUsed: res.modelUsed,
    };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return { rawText: offlineReply, cleanText: stripAudioTags(offlineReply), modelUsed: 'offline-fallback' };
  }
}

/**
 * Отвечает на свободный вопрос ученика (из чата или микрофона), опираясь на проверку Stockfish 19.
 */
export async function answerCoachQuestion({
  question,
  fen,
  moveContext = null,
  positionEval = null,
  candidateEval = null,
  illegalCandidateHint = null,
  settings = {},
  signal = null,
}) {
  if (!settings.geminiApiKey) {
    let offline = 'Для свободных ответов на вопросы добавь бесплатный Gemini API-ключ в Настройках.';
    if (illegalCandidateHint) {
      offline = `Смотри: ${illegalCandidateHint}. ${offline}`;
    } else if (candidateEval?.valid) {
      const moveRu = sanToSpokenRussian(candidateEval.san);
      const replyRu = candidateEval.refutationPvSan?.[0]
        ? sanToSpokenRussian(candidateEval.refutationPvSan[0])
        : null;
      offline = candidateEval.isSolved
        ? `Stockfish 19 одобряет ход ${moveRu}! Это вполне боевое продолжение.`
        : `Stockfish 19 считает ход ${moveRu} неудачным${
            replyRu ? `, потому что соперник сразу отвечает ${replyRu}` : ''
          }. Сильнее здесь ${sanToSpokenRussian(candidateEval.bestMoveSan || '')}.`;
    }
    return { rawText: offline, cleanText: stripAudioTags(offline), modelUsed: 'offline' };
  }

  const allowEmotionTags =
    settings.ttsProvider === 'elevenlabs' &&
    Boolean(settings.elevenLabsApiKey) &&
    (settings.elevenLabsModel === 'eleven_v4_turbo' || settings.elevenLabsModel === 'eleven_v4');

  const lines = [
    `Вопрос ученика: «${question}»`,
    `Текущая позиция (FEN): ${fen}`,
  ];

  if (moveContext) {
    lines.push(
      `Контекст партии: ход №${moveContext.moveNumber}, сыграно ${sanToSpokenRussian(
        moveContext.san
      )}, лучший ход Stockfish 19 был ${sanToSpokenRussian(moveContext.bestMoveSan || '')}.`
    );
  }

  if (positionEval) {
    lines.push(
      `Объективная оценка текущей позиции (Stockfish 19, цифры вслух не называй): ${positionEval.display}. Сильнейшая линия сейчас: ${pvSanToSpokenList(
        positionEval.pvSan,
        4
      )}.`
    );
  }

  if (illegalCandidateHint) {
    lines.push(`ВАЖНЫЙ ФАКТ ПРАВИЛ: ${illegalCandidateHint}. Объясни это ученику доброжелательно и понятно.`);
  } else if (candidateEval && candidateEval.valid) {
    lines.push(
      `Движок Stockfish 19 проверил спрошенный ход ${candidateEval.san} (${sanToSpokenRussian(
        candidateEval.san
      )}):`,
      `- Качество хода: ${candidateEval.quality} (падение шансов ${candidateEval.winDrop}%).`,
      `- Оценка до: ${candidateEval.evalBefore.display}, после этого хода: ${candidateEval.evalAfter.display}.`,
      `- Опровержение / ответ соперника (4 хода): ${pvSanToSpokenList(candidateEval.refutationPvSan, 4)}.`,
      `- Лучший ход в этой позиции: ${candidateEval.bestMoveSan} (${sanToSpokenRussian(
        candidateEval.bestMoveSan
      )}), линия: ${pvSanToSpokenList(candidateEval.bestPvSan, 4)}.`
    );
  }

  lines.push('Ответь на вопрос ученика живо, по делу, в 2–4 предложениях, без сырой шахматной нотации.');

  const res = await callGeminiFreeTier({
    apiKey: settings.geminiApiKey,
    preferredModel: settings.geminiModel,
    systemInstruction: buildCoachSystemPrompt({ allowEmotionTags }),
    userPrompt: lines.join('\n'),
    signal,
  });

  return {
    rawText: res.text,
    cleanText: stripAudioTags(res.text),
    modelUsed: res.modelUsed,
    usedFallback: res.usedFallback,
  };
}

/**
 * Короткий итоговый вердикт тренера после анализа партии.
 */
export async function generateGameVerdict(analysis, game, { settings = {}, signal = null } = {}) {
  const userColor = analysis.userColor || game.userColor || 'w';
  const userAcc = userColor === 'w' ? analysis.summary.whiteAccuracy : analysis.summary.blackAccuracy;
  const userElo = userColor === 'w' ? analysis.summary.whiteEstimatedElo : analysis.summary.blackEstimatedElo;
  const counts = userColor === 'w' ? analysis.summary.countsWhite : analysis.summary.countsBlack;

  const offlineVerdict = `Точность твоей игры составила ${userAcc} процентов — это примерно уровень ${userElo}. В партии было ${counts.blunder} зевков и ${counts.mistake} ошибок, зато ${
    counts.best + counts.great + counts.brilliant
  } сильных ходов. Запускай живой разбор, и мы разберём каждый поворотный момент!`;

  if (!settings.geminiApiKey) {
    return { rawText: offlineVerdict, cleanText: offlineVerdict, modelUsed: 'offline' };
  }

  const userPrompt = [
    `Итог разбора партии в дебюте «${analysis.opening?.name || 'Неизвестный дебют'}».`,
    `Ученик играл за ${userColor === 'w' ? 'белых' : 'чёрных'}, результат: ${game.userResult}.`,
    `Точность ученика: ${userAcc}% (примерный уровень ${userElo}).`,
    `Статистика ходов: блестящих ${counts.brilliant}, отличных ${counts.great}, лучших ${counts.best}, неточностей ${counts.inaccuracy}, ошибок ${counts.mistake}, упущенных шансов ${counts.miss}, зевков ${counts.blunder}.`,
    `Ошибки по фазам: дебют (зевков ${analysis.summary.phaseStats.opening.blunders}, ошибок ${analysis.summary.phaseStats.opening.mistakes}), миттельшпиль (зевков ${analysis.summary.phaseStats.middlegame.blunders}, ошибок ${analysis.summary.phaseStats.middlegame.mistakes}), эндшпиль (зевков ${analysis.summary.phaseStats.endgame.blunders}, ошибок ${analysis.summary.phaseStats.endgame.mistakes}).`,
    'Дай короткое вдохновляющее резюме тренера в 2–3 предложениях: за что похвалить и на чём сосредоточиться прямо сейчас.',
  ].join('\n');

  try {
    const res = await callGeminiFreeTier({
      apiKey: settings.geminiApiKey,
      preferredModel: settings.geminiModel,
      systemInstruction: buildCoachSystemPrompt({ allowEmotionTags: false }),
      userPrompt,
      signal,
    });
    return {
      rawText: res.text,
      cleanText: stripAudioTags(res.text),
      modelUsed: res.modelUsed,
    };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return { rawText: offlineVerdict, cleanText: offlineVerdict, modelUsed: 'offline-fallback' };
  }
}