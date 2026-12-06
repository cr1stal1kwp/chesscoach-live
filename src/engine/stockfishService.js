import { Chess } from 'chess.js';

export const CLASSIFICATION_META = {
  brilliant: {
    key: 'brilliant',
    label: 'Блестящий',
    symbol: '!!',
    badgeClass: 'badge-brilliant',
    color: '#22d3ee',
    priority: 10,
  },
  great: {
    key: 'great',
    label: 'Отличный',
    symbol: '!',
    badgeClass: 'badge-great',
    color: '#60a5fa',
    priority: 8,
  },
  best: {
    key: 'best',
    label: 'Лучший',
    symbol: '★',
    badgeClass: 'badge-best',
    color: '#34d399',
    priority: 3,
  },
  good: {
    key: 'good',
    label: 'Хороший',
    symbol: '✓',
    badgeClass: 'badge-good',
    color: '#86efac',
    priority: 1,
  },
  book: {
    key: 'book',
    label: 'Книга',
    symbol: '📖',
    badgeClass: 'badge-book',
    color: '#e2be8d',
    priority: 0,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Неточность',
    symbol: '?!',
    badgeClass: 'badge-inaccuracy',
    color: '#facc15',
    priority: 5,
  },
  mistake: {
    key: 'mistake',
    label: 'Ошибка',
    symbol: '?',
    badgeClass: 'badge-mistake',
    color: '#fb923c',
    priority: 7,
  },
  miss: {
    key: 'miss',
    label: 'Упущенный шанс',
    symbol: '✕',
    badgeClass: 'badge-miss',
    color: '#f472b6',
    priority: 8,
  },
  blunder: {
    key: 'blunder',
    label: 'Зевок',
    symbol: '??',
    badgeClass: 'badge-blunder',
    color: '#f87171',
    priority: 10,
  },
};

const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const MAX_AUTO_KEY_MOMENTS = 6;

const OPENING_BOOK = [
  { eco: 'C65', name: 'Испанская партия (Берлинская защита)', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { eco: 'C78', name: 'Испанская партия (Защита Морфи)', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'] },
  { eco: 'C60', name: 'Испанская партия', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C55', name: 'Защита двух коней', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C53', name: 'Итальянская партия (Тишайшая игра)', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'] },
  { eco: 'C51', name: 'Гамбит Эванса', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'] },
  { eco: 'C50', name: 'Итальянская партия', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C45', name: 'Шотландская партия', line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { eco: 'C44', name: 'Шотландский дебют', line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
  { eco: 'C47', name: 'Дебют четырёх коней', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { eco: 'C42', name: 'Русская партия', line: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { eco: 'C41', name: 'Защита Филидора', line: ['e4', 'e5', 'Nf3', 'd6'] },
  { eco: 'C25', name: 'Венская партия', line: ['e4', 'e5', 'Nc3'] },
  { eco: 'C30', name: 'Королевский гамбит', line: ['e4', 'e5', 'f4'] },
  { eco: 'C23', name: 'Дебют слона', line: ['e4', 'e5', 'Bc4'] },
  { eco: 'B90', name: 'Сицилианская защита (Вариант Найдорфа)', line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { eco: 'B70', name: 'Сицилианская защита (Вариант Дракона)', line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B33', name: 'Сицилианская защита (Вариант Свешникова)', line: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'] },
  { eco: 'B22', name: 'Сицилианская защита (Вариант Алапина)', line: ['e4', 'c5', 'c3'] },
  { eco: 'B23', name: 'Сицилианская защита (Закрытый вариант)', line: ['e4', 'c5', 'Nc3'] },
  { eco: 'B21', name: 'Сицилианская защита (Гамбит Смита-Морра)', line: ['e4', 'c5', 'd4', 'cxd4', 'c3'] },
  { eco: 'B20', name: 'Сицилианская защита', line: ['e4', 'c5'] },
  { eco: 'C02', name: 'Французская защита (Закрытый вариант)', line: ['e4', 'e6', 'd4', 'd5', 'e5'] },
  { eco: 'C01', name: 'Французская защита (Разменный вариант)', line: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'] },
  { eco: 'C11', name: 'Французская защита (Классический вариант)', line: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
  { eco: 'C00', name: 'Французская защита', line: ['e4', 'e6'] },
  { eco: 'B12', name: 'Защита Каро-Канн (Закрытый вариант)', line: ['e4', 'c6', 'd4', 'd5', 'e5'] },
  { eco: 'B13', name: 'Защита Каро-Канн (Разменный вариант)', line: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'] },
  { eco: 'B10', name: 'Защита Каро-Канн', line: ['e4', 'c6'] },
  { eco: 'B01', name: 'Скандинавская защита', line: ['e4', 'd5'] },
  { eco: 'B07', name: 'Защита Пирца-Уфимцева', line: ['e4', 'd6', 'd4', 'Nf6', 'Nc3'] },
  { eco: 'B06', name: 'Современная защита', line: ['e4', 'g6'] },
  { eco: 'B02', name: 'Защита Алехина', line: ['e4', 'Nf6'] },
  { eco: 'D30', name: 'Отказанный ферзевый гамбит', line: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D20', name: 'Принятый ферзевый гамбит', line: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D10', name: 'Славянская защита', line: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'D06', name: 'Ферзевый гамбит', line: ['d4', 'd5', 'c4'] },
  { eco: 'D02', name: 'Лондонская система', line: ['d4', 'd5', 'Bf4'] },
  { eco: 'D02', name: 'Лондонская система', line: ['d4', 'Nf6', 'Bf4'] },
  { eco: 'D02', name: 'Лондонская система', line: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  { eco: 'D00', name: 'Ускоренная лондонская система', line: ['d4', 'd5', 'Bf4', 'e6', 'e3'] },
  { eco: 'E20', name: 'Защита Нимцовича', line: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'E12', name: 'Новоиндийская защита', line: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { eco: 'E00', name: 'Каталонское начало', line: ['d4', 'Nf6', 'c4', 'e6', 'g3'] },
  { eco: 'D80', name: 'Защита Грюнфельда', line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'E60', name: 'Староиндийская защита', line: ['d4', 'Nf6', 'c4', 'g6'] },
  { eco: 'A56', name: 'Защита Бенони', line: ['d4', 'Nf6', 'c4', 'c5'] },
  { eco: 'A80', name: 'Голландская защита', line: ['d4', 'f5'] },
  { eco: 'A45', name: 'Атака Тромповского', line: ['d4', 'Nf6', 'Bg5'] },
  { eco: 'A20', name: 'Английское начало', line: ['c4', 'e5'] },
  { eco: 'A10', name: 'Английское начало', line: ['c4'] },
  { eco: 'A04', name: 'Дебют Рети', line: ['Nf3', 'd5'] },
  { eco: 'A04', name: 'Дебют Рети', line: ['Nf3'] },
  { eco: 'A02', name: 'Дебют Берда', line: ['f4'] },
  { eco: 'C20', name: 'Открытый дебют', line: ['e4', 'e5'] },
  { eco: 'D00', name: 'Дебют ферзевых пешек', line: ['d4', 'd5'] },
  { eco: 'A45', name: 'Индийская защита', line: ['d4', 'Nf6'] },
].sort((a, b) => b.line.length - a.line.length);

export function detectOpening(sanMoves) {
  if (!Array.isArray(sanMoves) || sanMoves.length === 0) {
    return { eco: 'A00', name: 'Неизвестный дебют', bookPlies: 0 };
  }

  for (const entry of OPENING_BOOK) {
    if (sanMoves.length >= entry.line.length) {
      let matched = true;
      for (let i = 0; i < entry.line.length; i += 1) {
        if (sanMoves[i] !== entry.line[i]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        return {
          eco: entry.eco,
          name: entry.name,
          bookPlies: entry.line.length,
        };
      }
    }
  }

  return {
    eco: 'A00',
    name: sanMoves[0] === 'e4' ? 'Полуоткрытый дебют' : sanMoves[0] === 'd4' ? 'Закрытый дебют' : 'Фланговый дебют',
    bookPlies: Math.min(2, sanMoves.length),
  };
}

export function cpToWinChanceWhite(cpWhite, mateWhite = null, isMateOnBoard = false, mateWinner = null) {
  if (isMateOnBoard) {
    return mateWinner === 'w' ? 100 : 0;
  }
  if (mateWhite !== null && mateWhite !== undefined) {
    return mateWhite > 0 ? 100 : 0;
  }
  const clampedCp = Math.max(-2500, Math.min(2500, cpWhite ?? 0));
  const raw = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clampedCp)) - 1);
  return Math.max(0, Math.min(100, raw));
}

export function formatEval(evalObj) {
  if (!evalObj) return '0.0';
  if (evalObj.isMateOnBoard) {
    return evalObj.mateWinner === 'w' ? '1-0' : '0-1';
  }
  if (evalObj.mateWhite !== null && evalObj.mateWhite !== undefined) {
    const sign = evalObj.mateWhite > 0 ? '+' : '-';
    return `${sign}M${Math.abs(evalObj.mateWhite)}`;
  }
  const pawns = (evalObj.cpWhite ?? 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function calcMoveAccuracy(winDrop, isBestMove) {
  if (isBestMove || winDrop <= 0.15) return 100;
  const acc = 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

export function estimateGameElo(accuracy, playerElo = null, opponentElo = null) {
  const acc = Math.max(0, Math.min(100, Number(accuracy) || 0));

  let performanceElo;
  if (acc < 45) {
    performanceElo = 350 + acc * 6;
  } else if (acc < 70) {
    performanceElo = 620 + (acc - 45) * 24;
  } else if (acc < 85) {
    performanceElo = 1220 + (acc - 70) * 42;
  } else if (acc < 95) {
    performanceElo = 1850 + (acc - 85) * 65;
  } else {
    performanceElo = 2500 + (acc - 95) * 80;
  }

  const validRatings = [playerElo, opponentElo].filter((r) => Number.isFinite(r) && r >= 200 && r <= 3400);
  if (validRatings.length > 0) {
    const avgBase = validRatings.reduce((sum, r) => sum + r, 0) / validRatings.length;
    performanceElo = performanceElo * 0.68 + avgBase * 0.32;
  }

  const clamped = Math.max(300, Math.min(3000, performanceElo));
  return Math.round(clamped / 50) * 50;
}

export function detectPhase(fen, ply) {
  const boardPart = (fen || '').split(' ')[0] || '';
  let nonPawnMaterial = 0;
  let queens = 0;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    if (lower === 'q') {
      nonPawnMaterial += 9;
      queens += 1;
    } else if (lower === 'r') {
      nonPawnMaterial += 5;
    } else if (lower === 'b' || lower === 'n') {
      nonPawnMaterial += 3;
    }
  }

  if (nonPawnMaterial <= 22 || (queens === 0 && nonPawnMaterial <= 26)) {
    return 'endgame';
  }
  if (ply <= 20 && nonPawnMaterial >= 52) {
    return 'opening';
  }
  return 'middlegame';
}

/**
 * Строгая проверка настоящей тактической жертвы (исключает обычные равноценные размены).
 */
function isRealTacticalSacrifice(fenBefore, moveObj) {
  if (!moveObj || moveObj.piece === 'p' || moveObj.piece === 'k') return false;
  const movedValue = PIECE_VALUES[moveObj.piece] || 0;
  const capturedValue = moveObj.captured ? PIECE_VALUES[moveObj.captured] || 0 : 0;

  // Обычный размен или взятие равной/более дорогой фигуры — не жертва
  if (movedValue - capturedValue < 2) return false;

  try {
    const sim = new Chess(fenBefore);
    const applied = sim.move({
      from: moveObj.from,
      to: moveObj.to,
      promotion: moveObj.promotion,
    });
    if (!applied) return false;

    const oppCaptures = sim
      .moves({ verbose: true })
      .filter((m) => m.to === moveObj.to)
      .sort((a, b) => (PIECE_VALUES[a.piece] || 9) - (PIECE_VALUES[b.piece] || 9));

    if (oppCaptures.length === 0) return false;

    // Моделируем взятие нашей фигуры самым дешёвым атакующим соперника
    const cheapestOppCap = oppCaptures[0];
    const oppAttackerVal = PIECE_VALUES[cheapestOppCap.piece] || 0;
    sim.move({
      from: cheapestOppCap.from,
      to: cheapestOppCap.to,
      promotion: cheapestOppCap.promotion || 'q',
    });

    // Может ли игрок сразу отыграть взявшую фигуру?
    const playerRecaptures = sim.moves({ verbose: true }).filter((m) => m.to === moveObj.to);
    const netLossIfRecaptured =
      playerRecaptures.length > 0 ? movedValue - capturedValue - oppAttackerVal : movedValue - capturedValue;

    // Реальная жертва: даже после ответного взятия игрок остаётся без >= 2 пешек материала (качество/фигура/ферзь)
    return netLossIfRecaptured >= 2;
  } catch {
    return false;
  }
}

export function uciLineToMoves(fen, uciMoves, maxMoves = 5) {
  if (!fen || !Array.isArray(uciMoves) || uciMoves.length === 0) return [];
  const result = [];
  try {
    const sim = new Chess(fen);
    const limit = Math.min(uciMoves.length, maxMoves);
    for (let i = 0; i < limit; i += 1) {
      const uci = uciMoves[i];
      if (!uci || uci.length < 4 || uci === '(none)') break;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      let move = null;
      try {
        move = sim.move({ from, to, promotion });
      } catch {
        break;
      }
      if (!move) break;
      result.push({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        san: move.san,
        uci,
        color: move.color,
        piece: move.piece,
        captured: move.captured,
      });
    }
  } catch {
    return result;
  }
  return result;
}

function parseUciInfoLine(line, sideToMove) {
  if (!line.startsWith('info ') || !line.includes(' score ')) return null;

  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!cpMatch && !mateMatch) return null;

  const isBound = line.includes(' upperbound') || line.includes(' lowerbound');
  const depth = depthMatch ? parseInt(depthMatch[1], 10) : 0;
  const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;

  let cpWhite = 0;
  let mateWhite = null;

  if (mateMatch) {
    const rawMate = parseInt(mateMatch[1], 10);
    mateWhite = sideToMove === 'w' ? rawMate : -rawMate;
    cpWhite =
      mateWhite > 0
        ? 10000 - Math.min(99, Math.abs(mateWhite)) * 10
        : -10000 + Math.min(99, Math.abs(mateWhite)) * 10;
  } else if (cpMatch) {
    const rawCp = parseInt(cpMatch[1], 10);
    cpWhite = sideToMove === 'w' ? rawCp : -rawCp;
  }

  const pvUci = pvMatch ? pvMatch[1].trim().split(/\s+/).filter(Boolean) : [];
  const winWhite = cpToWinChanceWhite(cpWhite, mateWhite, false, null);

  return {
    depth,
    multipv,
    cpWhite,
    mateWhite,
    winWhite,
    isBound,
    pvUci,
    bestMoveUci: pvUci[0] || null,
    isMateOnBoard: false,
    mateWinner: null,
  };
}

function evaluateTerminalPosition(fen) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    const mateWinner = chess.turn() === 'w' ? 'b' : 'w';
    const cpWhite = mateWinner === 'w' ? 10000 : -10000;
    const winWhite = mateWinner === 'w' ? 100 : 0;
    const evalObj = {
      depth: 0,
      cpWhite,
      mateWhite: null,
      winWhite,
      isMateOnBoard: true,
      mateWinner,
      bestMoveUci: null,
      bestMoveSan: null,
      pvUci: [],
      pvSan: [],
      pvMoves: [],
      lines: [],
    };
    evalObj.display = formatEval(evalObj);
    return evalObj;
  }

  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
    const evalObj = {
      depth: 0,
      cpWhite: 0,
      mateWhite: null,
      winWhite: 50,
      isMateOnBoard: false,
      mateWinner: null,
      bestMoveUci: null,
      bestMoveSan: null,
      pvUci: [],
      pvSan: [],
      pvMoves: [],
      lines: [],
    };
    evalObj.display = '0.0';
    return evalObj;
  }

  return null;
}

function classifyMove({
  ply,
  bookPlies,
  playedUci,
  bestMoveUci,
  fenBefore,
  moveObj,
  evalBefore,
  evalAfter,
  color,
  winBeforePlayer,
  winAfterPlayer,
  winDrop,
  prevPlyWasOppBlunder,
}) {
  const isBest = playedUci === bestMoveUci;

  if (ply <= bookPlies && winDrop < 4.5) {
    return 'book';
  }

  const hadMateForPlayer =
    (color === 'w' && evalBefore.mateWhite !== null && evalBefore.mateWhite > 0) ||
    (color === 'b' && evalBefore.mateWhite !== null && evalBefore.mateWhite < 0);

  const hasMateForPlayerAfter =
    (color === 'w' &&
      ((evalAfter.mateWhite !== null && evalAfter.mateWhite > 0) ||
        (evalAfter.isMateOnBoard && evalAfter.mateWinner === 'w'))) ||
    (color === 'b' &&
      ((evalAfter.mateWhite !== null && evalAfter.mateWhite < 0) ||
        (evalAfter.isMateOnBoard && evalAfter.mateWinner === 'b')));

  const allowedMateAgainst =
    (color === 'w' && evalAfter.mateWhite !== null && evalAfter.mateWhite < 0) ||
    (color === 'b' && evalAfter.mateWhite !== null && evalAfter.mateWhite > 0);

  const wasAlreadyMatedBefore =
    (color === 'w' && evalBefore.mateWhite !== null && evalBefore.mateWhite < 0) ||
    (color === 'b' && evalBefore.mateWhite !== null && evalBefore.mateWhite > 0);

  if (allowedMateAgainst && !wasAlreadyMatedBefore) {
    return 'blunder';
  }

  if (hadMateForPlayer && !hasMateForPlayerAfter) {
    return winAfterPlayer < 55 ? 'blunder' : 'miss';
  }

  if (winDrop >= 20) {
    if (winBeforePlayer >= 78 && winAfterPlayer >= 45 && winDrop < 32) {
      return 'miss';
    }
    return 'blunder';
  }

  if (
    (prevPlyWasOppBlunder && winDrop >= 10 && winAfterPlayer >= 42) ||
    (winBeforePlayer >= 74 && winDrop >= 12 && winAfterPlayer >= 44)
  ) {
    return 'miss';
  }

  if (winDrop >= 10) {
    return 'mistake';
  }

  if (winDrop >= 5) {
    return 'inaccuracy';
  }

  // Настоящий блестящий ход: строго лучший ход с реальной жертвой материала (не простой размен)
  if (
    isBest &&
    ply > Math.max(10, bookPlies) &&
    winDrop <= 0.6 &&
    winAfterPlayer >= 60 &&
    winBeforePlayer <= 88 &&
    isRealTacticalSacrifice(fenBefore, moveObj)
  ) {
    return 'brilliant';
  }

  // Отличный ход: точное наказание соперника за грубую ошибку
  if (isBest && ply > Math.max(8, bookPlies) && prevPlyWasOppBlunder && winBeforePlayer >= 40 && winBeforePlayer <= 82) {
    return 'great';
  }

  if (isBest || winDrop <= 1.2) {
    return 'best';
  }

  return 'good';
}

/**
 * Отбирает не более MAX_AUTO_KEY_MOMENTS (6) самых значимых поворотных моментов для авто-разбора.
 * Это делает разбор динамичным и в ~3 раза экономит квоты Gemini и TTS.
 */
function selectTopKeyMoments(analyzedMoves) {
  const candidates = [];

  for (const m of analyzedMoves) {
    if (m.isUserMove && ['blunder', 'miss', 'mistake', 'brilliant', 'great'].includes(m.classification)) {
      const basePrio = CLASSIFICATION_META[m.classification]?.priority || 5;
      const impactScore = basePrio * 12 + m.winDrop;
      candidates.push({
        move: m,
        impactScore,
        reason: CLASSIFICATION_META[m.classification].label,
      });
    } else if (!m.isUserMove && m.classification === 'blunder' && m.winDrop >= 28) {
      candidates.push({
        move: m,
        impactScore: 65 + m.winDrop * 0.5,
        reason: 'Зевок соперника',
      });
    }
  }

  // Если партия была очень чистой (< 2 моментов), добавим до 2 главных неточностей пользователя
  if (candidates.length < 2) {
    const topInacc = analyzedMoves
      .filter((m) => m.isUserMove && m.classification === 'inaccuracy')
      .sort((a, b) => b.winDrop - a.winDrop)
      .slice(0, 2 - candidates.length);

    for (const m of topInacc) {
      candidates.push({
        move: m,
        impactScore: 40 + m.winDrop,
        reason: CLASSIFICATION_META.inaccuracy.label,
      });
    }
  }

  // Сортируем по важности и выбираем до 6 хорошо разнесённых по партии моментов
  candidates.sort((a, b) => b.impactScore - a.impactScore);

  const chosen = [];
  for (const item of candidates) {
    if (chosen.length >= MAX_AUTO_KEY_MOMENTS) break;
    const tooClose = chosen.some(
      (c) => Math.abs(c.move.ply - item.move.ply) <= 3 && item.move.classification !== 'blunder'
    );
    if (!tooClose) {
      chosen.push(item);
    }
  }

  // Помечаем выбранные моменты
  const chosenPlies = new Map(chosen.map((c) => [c.move.ply, c.reason]));
  for (const m of analyzedMoves) {
    if (chosenPlies.has(m.ply)) {
      m.isKeyMoment = true;
      m.keyMomentReason = chosenPlies.get(m.ply);
    } else {
      m.isKeyMoment = false;
      m.keyMomentReason = null;
    }
  }

  return analyzedMoves.filter((m) => m.isKeyMoment);
}

export function extractPracticeTasks(analysis, userColor = 'w') {
  if (!analysis || !Array.isArray(analysis.moves) || analysis.moves.length === 0) {
    return [];
  }

  const candidates = analysis.moves.filter((m) => {
    if (m.color !== userColor) return false;
    if (!m.bestMoveUci) return false;
    return ['blunder', 'miss', 'mistake', 'inaccuracy'].includes(m.classification);
  });

  if (candidates.length === 0) {
    const sharpMoves = analysis.moves
      .filter((m) => m.color === userColor && m.ply >= 14 && m.bestMoveUci)
      .sort((a, b) => Math.abs(50 - a.evalBefore.winWhite) - Math.abs(50 - b.evalBefore.winWhite))
      .slice(0, 2);

    return sharpMoves.map((m, idx) => buildPracticeTaskFromMove(m, userColor, idx));
  }

  const sorted = [...candidates].sort((a, b) => {
    const prioDiff =
      (CLASSIFICATION_META[b.classification]?.priority || 0) -
      (CLASSIFICATION_META[a.classification]?.priority || 0);
    if (prioDiff !== 0) return prioDiff;
    return b.winDrop - a.winDrop;
  });

  const selected = [];
  for (const move of sorted) {
    if (selected.length >= 4) break;
    const tooClose = selected.some((s) => Math.abs(s.ply - move.ply) < 6);
    if (!tooClose) {
      selected.push(move);
    }
  }

  if (selected.length < 2) {
    for (const move of sorted) {
      if (selected.length >= 2) break;
      if (!selected.includes(move)) {
        selected.push(move);
      }
    }
  }

  return selected
    .sort((a, b) => a.ply - b.ply)
    .map((m, idx) => buildPracticeTaskFromMove(m, userColor, idx));
}

function buildPracticeTaskFromMove(move, userColor, idx) {
  const winBeforePlayer = userColor === 'w' ? move.evalBefore.winWhite : 100 - move.evalBefore.winWhite;
  const phaseRu =
    move.phase === 'opening' ? 'в дебюте' : move.phase === 'endgame' ? 'в эндшпиле' : 'в миттельшпиле';

  let title;
  let goal;
  if (move.classification === 'miss' || winBeforePlayer >= 68) {
    title = `Реализуй перевес с ${move.moveNumber}-го хода`;
    goal = `Найди сильнейшее продолжение ${phaseRu} и доведи атаку до победы против Stockfish 19.`;
  } else if (winBeforePlayer <= 42) {
    title = `Защити сложную позицию с ${move.moveNumber}-го хода`;
    goal = `Удержи оборону ${phaseRu} и не дай движку развить атаку.`;
  } else {
    title = `Исправь ключевой момент на ${move.moveNumber}-м ходу`;
    goal = `В партии здесь случилась ${
      CLASSIFICATION_META[move.classification]?.label.toLowerCase() || 'ошибка'
    }. Переиграй позицию сильнее!`;
  }

  return {
    id: `task-${move.ply}-${idx}`,
    ply: move.ply,
    moveNumber: move.moveNumber,
    phase: move.phase,
    classification: move.classification,
    fen: move.fenBefore,
    userColor,
    playedSan: move.san,
    playedUci: move.uci,
    bestMoveUci: move.bestMoveUci,
    bestMoveSan: move.bestMoveSan,
    bestPvSan: move.bestPvSan,
    winDrop: move.winDrop,
    evalDisplay: move.evalBefore.display,
    title,
    goal,
  };
}

export class StockfishService {
  constructor() {
    this.worker = null;
    this.readyPromise = null;
    this.isReady = false;
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.activeAbortFn = null;
    this.currentStrengthLimited = false;
  }

  init() {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve, reject) => {
      try {
        const workerUrl = `${import.meta.env.BASE_URL}stockfish-19-lite-single.js`;
        this.worker = new Worker(workerUrl);
      } catch (err) {
        this.readyPromise = null;
        reject(
          new Error(
            `Не удалось создать Web Worker для Stockfish 19 (${err.message}). Убедитесь, что public/stockfish-19-lite-single.js и .wasm на месте.`
          )
        );
        return;
      }

      let gotUciOk = false;
      const startupTimeout = setTimeout(() => {
        if (!this.isReady) {
          this.terminate();
          reject(
            new Error(
              'Stockfish 19 не ответил за 15 секунд. Проверьте наличие public/stockfish-19-lite-single.js и public/stockfish-19-lite-single.wasm.'
            )
          );
        }
      }, 15000);

      this.worker.onerror = (event) => {
        clearTimeout(startupTimeout);
        const msg = event?.message || 'Ошибка загрузки WASM-движка Stockfish 19';
        if (!this.isReady) {
          this.terminate();
          reject(
            new Error(
              `${msg}. Проверьте файлы public/stockfish-19-lite-single.js и public/stockfish-19-lite-single.wasm.`
            )
          );
        }
      };

      const onInitMessage = (line) => {
        if (line === 'uciok' && !gotUciOk) {
          gotUciOk = true;
          this._post('setoption name Threads value 1');
          this._post('setoption name Hash value 32');
          this._post('setoption name UCI_LimitStrength value false');
          this._post('setoption name Skill Level value 20');
          this._post('isready');
        } else if (line === 'readyok' && gotUciOk) {
          clearTimeout(startupTimeout);
          this.listeners.delete(onInitMessage);
          this.isReady = true;
          resolve(true);
        }
      };

      this.listeners.add(onInitMessage);

      this.worker.onmessage = (event) => {
        const raw = typeof event.data === 'string' ? event.data : String(event.data || '');
        const lines = raw.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          for (const listener of Array.from(this.listeners)) {
            try {
              listener(trimmed);
            } catch {
              // ignore
            }
          }
        }
      };

      this._post('uci');
    });

    return this.readyPromise;
  }

  _post(command) {
    if (this.worker) {
      this.worker.postMessage(command);
    }
  }

  _enqueue(taskFn) {
    const run = this.queue.then(() => taskFn(), () => taskFn());
    this.queue = run.catch(() => {});
    return run;
  }

  _waitReady(timeoutMs = 3000) {
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve();
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.listeners.delete(onMsg);
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);
      const onMsg = (line) => {
        if (line === 'readyok') finish();
      };
      this.listeners.add(onMsg);
      this._post('isready');
    });
  }

  cancelCurrent() {
    if (typeof this.activeAbortFn === 'function') {
      this.activeAbortFn();
    }
  }

  terminate() {
    this.cancelCurrent();
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
    }
    this.worker = null;
    this.readyPromise = null;
    this.isReady = false;
    this.listeners.clear();
  }

  async _ensureFullStrength() {
    if (this.currentStrengthLimited) {
      this._post('setoption name UCI_LimitStrength value false');
      this._post('setoption name Skill Level value 20');
      this._post('setoption name MultiPV value 1');
      this.currentStrengthLimited = false;
      await this._waitReady();
    }
  }

  evaluatePosition(fen, { depth = 15, multiPv = 1, movetime = null, signal = null } = {}) {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Анализ отменён', 'AbortError'));
    }

    const terminal = evaluateTerminalPosition(fen);
    if (terminal) {
      return Promise.resolve(terminal);
    }

    return this._enqueue(async () => {
      if (signal?.aborted) {
        throw new DOMException('Анализ отменён', 'AbortError');
      }

      await this.init();
      await this._ensureFullStrength();

      const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
      const safeMultiPv = Math.max(1, Math.min(5, multiPv));

      this._post(`setoption name MultiPV value ${safeMultiPv}`);
      this._post(`position fen ${fen}`);

      const linesMap = new Map();

      const rawResult = await new Promise((resolve, reject) => {
        let settled = false;
        let wasAborted = false;

        const cleanup = () => {
          this.listeners.delete(onMessage);
          this.activeAbortFn = null;
          if (signal) {
            signal.removeEventListener('abort', onAbort);
          }
        };

        const onAbort = () => {
          if (settled || wasAborted) return;
          wasAborted = true;
          this._post('stop');
          setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              reject(new DOMException('Анализ отменён', 'AbortError'));
            }
          }, 700);
        };

        this.activeAbortFn = onAbort;
        if (signal) {
          signal.addEventListener('abort', onAbort, { once: true });
        }

        const onMessage = (line) => {
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, sideToMove);
            if (parsed) {
              const existing = linesMap.get(parsed.multipv);
              if (
                !existing ||
                parsed.depth > existing.depth ||
                (parsed.depth === existing.depth && (!parsed.isBound || existing.isBound))
              ) {
                linesMap.set(parsed.multipv, parsed);
              }
            }
          } else if (line.startsWith('bestmove ')) {
            if (settled) return;
            settled = true;
            cleanup();
            if (wasAborted) {
              reject(new DOMException('Анализ отменён', 'AbortError'));
              return;
            }
            const parts = line.split(/\s+/);
            const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
            resolve({ bestMoveUci, linesMap });
          }
        };

        this.listeners.add(onMessage);
        if (movetime) {
          this._post(`go movetime ${Math.max(100, movetime)}`);
        } else {
          this._post(`go depth ${Math.max(6, Math.min(24, depth))}`);
        }
      });

      if (safeMultiPv > 1) {
        this._post('setoption name MultiPV value 1');
      }
      await this._waitReady();

      const sortedLines = Array.from(rawResult.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
      const top = sortedLines[0] || {
        depth: 0,
        cpWhite: 0,
        mateWhite: null,
        winWhite: 50,
        pvUci: rawResult.bestMoveUci ? [rawResult.bestMoveUci] : [],
        bestMoveUci: rawResult.bestMoveUci,
        isMateOnBoard: false,
        mateWinner: null,
      };

      const bestMoveUci = rawResult.bestMoveUci || top.bestMoveUci;
      const pvUci = top.pvUci.length > 0 ? top.pvUci : bestMoveUci ? [bestMoveUci] : [];
      const pvMoves = uciLineToMoves(fen, pvUci, 6);
      const pvSan = pvMoves.map((m) => m.san);
      const bestMoveSan =
        pvSan[0] || (bestMoveUci ? uciLineToMoves(fen, [bestMoveUci], 1)[0]?.san || null : null);

      const formattedLines = sortedLines.map((l) => {
        const moves = uciLineToMoves(fen, l.pvUci, 5);
        return {
          multipv: l.multipv,
          depth: l.depth,
          cpWhite: l.cpWhite,
          mateWhite: l.mateWhite,
          winWhite: l.winWhite,
          display: formatEval(l),
          bestMoveUci: l.bestMoveUci,
          bestMoveSan: moves[0]?.san || null,
          pvUci: l.pvUci.slice(0, 5),
          pvSan: moves.map((m) => m.san),
        };
      });

      const result = {
        depth: top.depth,
        cpWhite: top.cpWhite,
        mateWhite: top.mateWhite,
        winWhite: top.winWhite,
        isMateOnBoard: false,
        mateWinner: null,
        bestMoveUci,
        bestMoveSan,
        pvUci: pvUci.slice(0, 6),
        pvSan,
        pvMoves,
        lines: formattedLines,
      };
      result.display = formatEval(result);
      return result;
    });
  }

  async analyzeGame(
    pgn,
    { depth = 15, userColor = 'w', whiteElo = null, blackElo = null, onProgress = null, signal = null } = {}
  ) {
    const chess = new Chess();
    try {
      chess.loadPgn(pgn);
    } catch (err) {
      throw new Error(`Не удалось разобрать PGN партии: ${err.message}`);
    }

    const verboseHistory = chess.history({ verbose: true });
    if (verboseHistory.length === 0) {
      throw new Error('В партии нет ходов для анализа.');
    }

    await this.init();
    this._post('ucinewgame');
    await this._waitReady();

    const startFen = verboseHistory[0].before;
    const fens = [startFen, ...verboseHistory.map((m) => m.after)];
    const sanList = verboseHistory.map((m) => m.san);
    const opening = detectOpening(sanList);

    const totalPositions = fens.length;
    const evals = new Array(totalPositions);

    for (let i = 0; i < totalPositions; i += 1) {
      if (signal?.aborted) {
        throw new DOMException('Анализ партии отменён', 'AbortError');
      }

      const posDepth = i === 0 ? Math.min(12, depth) : depth;
      evals[i] = await this.evaluatePosition(fens[i], { depth: posDepth, multiPv: 1, signal });

      if (typeof onProgress === 'function') {
        onProgress({
          completed: i + 1,
          total: totalPositions,
          percent: Math.round(((i + 1) / totalPositions) * 100),
          ply: i,
        });
      }
    }

    const analyzedMoves = [];
    const countsWhite = createEmptyCounts();
    const countsBlack = createEmptyCounts();
    const accuraciesWhite = [];
    const accuraciesBlack = [];
    const phaseStats = {
      opening: { moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0 },
      middlegame: { moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0 },
      endgame: { moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0 },
    };

    let prevPlyWasOppBlunder = false;

    for (let i = 0; i < verboseHistory.length; i += 1) {
      const m = verboseHistory[i];
      const ply = i + 1;
      const moveNumber = Math.floor(i / 2) + 1;
      const color = m.color;
      const evalBefore = evals[i];
      const evalAfter = evals[i + 1];

      const playedUci = `${m.from}${m.to}${m.promotion || ''}`;
      const bestMoveUci = evalBefore.bestMoveUci;
      const bestMoveSan = evalBefore.bestMoveSan;

      const winBeforePlayer = color === 'w' ? evalBefore.winWhite : 100 - evalBefore.winWhite;
      const winAfterPlayer = color === 'w' ? evalAfter.winWhite : 100 - evalAfter.winWhite;
      const winDrop = Math.max(0, winBeforePlayer - winAfterPlayer);

      const cpBeforePlayer = color === 'w' ? evalBefore.cpWhite : -evalBefore.cpWhite;
      const cpAfterPlayer = color === 'w' ? evalAfter.cpWhite : -evalAfter.cpWhite;
      const cpLoss = Math.max(0, cpBeforePlayer - cpAfterPlayer);

      const classification = classifyMove({
        ply,
        bookPlies: opening.bookPlies,
        playedUci,
        bestMoveUci,
        fenBefore: m.before,
        moveObj: m,
        evalBefore,
        evalAfter,
        color,
        winBeforePlayer,
        winAfterPlayer,
        winDrop,
        prevPlyWasOppBlunder,
      });

      const accuracy = calcMoveAccuracy(winDrop, playedUci === bestMoveUci || classification === 'book');
      const phase = detectPhase(m.before, ply);
      const isUserMove = color === userColor;

      if (color === 'w') {
        countsWhite[classification] += 1;
        accuraciesWhite.push(accuracy);
      } else {
        countsBlack[classification] += 1;
        accuraciesBlack.push(accuracy);
      }

      if (isUserMove) {
        phaseStats[phase].moves += 1;
        if (classification === 'inaccuracy') phaseStats[phase].inaccuracies += 1;
        if (classification === 'mistake') phaseStats[phase].mistakes += 1;
        if (classification === 'miss') phaseStats[phase].misses += 1;
        if (classification === 'blunder') phaseStats[phase].blunders += 1;
      }

      analyzedMoves.push({
        ply,
        moveNumber,
        color,
        san: m.san,
        uci: playedUci,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        flags: m.flags,
        fenBefore: m.before,
        fenAfter: m.after,
        evalBefore: {
          cpWhite: evalBefore.cpWhite,
          mateWhite: evalBefore.mateWhite,
          winWhite: evalBefore.winWhite,
          isMateOnBoard: evalBefore.isMateOnBoard,
          mateWinner: evalBefore.mateWinner,
          display: evalBefore.display,
        },
        evalAfter: {
          cpWhite: evalAfter.cpWhite,
          mateWhite: evalAfter.mateWhite,
          winWhite: evalAfter.winWhite,
          isMateOnBoard: evalAfter.isMateOnBoard,
          mateWinner: evalAfter.mateWinner,
          display: evalAfter.display,
        },
        cpLoss: Math.round(cpLoss),
        winDrop: Number(winDrop.toFixed(1)),
        accuracy: Number(accuracy.toFixed(1)),
        bestMoveUci,
        bestMoveSan,
        bestMoveFrom: bestMoveUci ? bestMoveUci.slice(0, 2) : null,
        bestMoveTo: bestMoveUci ? bestMoveUci.slice(2, 4) : null,
        bestPvUci: evalBefore.pvUci.slice(0, 5),
        bestPvSan: evalBefore.pvSan.slice(0, 5),
        afterPvUci: evalAfter.pvUci.slice(0, 5),
        afterPvSan: evalAfter.pvSan.slice(0, 5),
        classification,
        phase,
        isUserMove,
        isKeyMoment: false,
        keyMomentReason: null,
      });

      prevPlyWasOppBlunder = classification === 'blunder' || classification === 'mistake';
    }

    const keyMoments = selectTopKeyMoments(analyzedMoves);

    const whiteAccuracy = computeOverallAccuracy(accuraciesWhite);
    const blackAccuracy = computeOverallAccuracy(accuraciesBlack);

    const summary = {
      whiteAccuracy,
      blackAccuracy,
      whiteEstimatedElo: estimateGameElo(whiteAccuracy, whiteElo, blackElo),
      blackEstimatedElo: estimateGameElo(blackAccuracy, blackElo, whiteElo),
      countsWhite,
      countsBlack,
      phaseStats,
      depth,
      totalPlies: analyzedMoves.length,
    };

    const positions = fens.map((fen, idx) => ({
      ply: idx,
      fen,
      eval: {
        cpWhite: evals[idx].cpWhite,
        mateWhite: evals[idx].mateWhite,
        winWhite: evals[idx].winWhite,
        isMateOnBoard: evals[idx].isMateOnBoard,
        mateWinner: evals[idx].mateWinner,
        display: evals[idx].display,
      },
    }));

    const analysisResult = {
      startFen,
      opening,
      moves: analyzedMoves,
      positions,
      keyMoments,
      summary,
      userColor,
    };

    analysisResult.practiceTasks = extractPracticeTasks(analysisResult, userColor);
    return analysisResult;
  }

  async evaluateCandidateMove(fen, moveInput, { depth = 14, knownBeforeEval = null, signal = null } = {}) {
    const chess = new Chess(fen);
    const color = chess.turn();

    let applied = null;
    try {
      if (typeof moveInput === 'string') {
        const cleaned = moveInput.trim();
        try {
          applied = chess.move(cleaned);
        } catch {
          if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(cleaned)) {
            applied = chess.move({
              from: cleaned.slice(0, 2).toLowerCase(),
              to: cleaned.slice(2, 4).toLowerCase(),
              promotion: cleaned[4] ? cleaned[4].toLowerCase() : undefined,
            });
          }
        }
      } else if (moveInput && moveInput.from && moveInput.to) {
        applied = chess.move({
          from: moveInput.from,
          to: moveInput.to,
          promotion: moveInput.promotion || 'q',
        });
      }
    } catch {
      applied = null;
    }

    if (!applied) {
      return {
        valid: false,
        error: 'Этот ход невозможен по правилам в текущей позиции.',
      };
    }

    const fenAfter = chess.fen();
    const uci = `${applied.from}${applied.to}${applied.promotion || ''}`;

    const evalBefore = knownBeforeEval || (await this.evaluatePosition(fen, { depth, multiPv: 1, signal }));
    const evalAfter = await this.evaluatePosition(fenAfter, { depth, multiPv: 1, signal });

    const winBeforePlayer = color === 'w' ? evalBefore.winWhite : 100 - evalBefore.winWhite;
    const winAfterPlayer = color === 'w' ? evalAfter.winWhite : 100 - evalAfter.winWhite;
    const winDrop = Math.max(0, winBeforePlayer - winAfterPlayer);

    const isBest = uci === evalBefore.bestMoveUci;
    let quality = 'good';
    if (isBest || winDrop <= 2) {
      quality = 'best';
    } else if (winDrop <= 5.5) {
      quality = 'good';
    } else if (winDrop <= 11) {
      quality = 'inaccuracy';
    } else if (winDrop <= 20) {
      quality = 'mistake';
    } else {
      quality = 'blunder';
    }

    return {
      valid: true,
      color,
      san: applied.san,
      uci,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion,
      fenBefore: fen,
      fenAfter,
      evalBefore,
      evalAfter,
      winDrop: Number(winDrop.toFixed(1)),
      bestMoveUci: evalBefore.bestMoveUci,
      bestMoveSan: evalBefore.bestMoveSan,
      bestPvUci: evalBefore.pvUci || [],
      bestPvSan: evalBefore.pvSan || [],
      refutationPvUci: evalAfter.pvUci || [],
      refutationPvSan: evalAfter.pvSan || [],
      quality,
      isSolved: quality === 'best' || quality === 'good',
    };
  }

  getEngineMove(fen, { elo = 1500, movetime = 550, signal = null } = {}) {
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      return Promise.resolve(null);
    }

    return this._enqueue(async () => {
      if (signal?.aborted) {
        throw new DOMException('Ход движка отменён', 'AbortError');
      }

      await this.init();

      const targetElo = Math.max(400, Math.min(3000, Math.round(elo)));
      const isLowElo = targetElo < 1320;
      const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';

      this.currentStrengthLimited = true;

      let searchCommand;
      let multiPv = 1;

      if (isLowElo) {
        const skill = Math.max(0, Math.min(5, Math.round(((targetElo - 400) / 920) * 5)));
        const maxDepth = targetElo < 800 ? 2 : targetElo < 1050 ? 3 : 5;
        multiPv = targetElo < 1050 ? 3 : 2;

        this._post('setoption name UCI_LimitStrength value false');
        this._post(`setoption name Skill Level value ${skill}`);
        this._post(`setoption name MultiPV value ${multiPv}`);
        searchCommand = `go depth ${maxDepth}`;
      } else {
        this._post('setoption name UCI_LimitStrength value true');
        this._post(`setoption name UCI_Elo value ${targetElo}`);
        this._post('setoption name MultiPV value 1');
        searchCommand = `go movetime ${Math.max(200, Math.min(2000, movetime))}`;
      }

      await this._waitReady();
      this._post(`position fen ${fen}`);

      const linesMap = new Map();

      const bestUci = await new Promise((resolve, reject) => {
        let settled = false;
        let wasAborted = false;

        const cleanup = () => {
          this.listeners.delete(onMessage);
          this.activeAbortFn = null;
          if (signal) signal.removeEventListener('abort', onAbort);
        };

        const onAbort = () => {
          if (settled || wasAborted) return;
          wasAborted = true;
          this._post('stop');
          setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              reject(new DOMException('Ход движка отменён', 'AbortError'));
            }
          }, 600);
        };

        this.activeAbortFn = onAbort;
        if (signal) signal.addEventListener('abort', onAbort, { once: true });

        const onMessage = (line) => {
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, sideToMove);
            if (parsed) {
              linesMap.set(parsed.multipv, parsed);
            }
          } else if (line.startsWith('bestmove ')) {
            if (settled) return;
            settled = true;
            cleanup();
            if (wasAborted) {
              reject(new DOMException('Ход движка отменён', 'AbortError'));
              return;
            }
            const parts = line.split(/\s+/);
            resolve(parts[1] && parts[1] !== '(none)' ? parts[1] : null);
          }
        };

        this.listeners.add(onMessage);
        this._post(searchCommand);
      });

      await this._waitReady();

      let chosenUci = bestUci;
      if (isLowElo && multiPv > 1 && linesMap.size > 1) {
        const candidates = Array.from(linesMap.values())
          .sort((a, b) => a.multipv - b.multipv)
          .map((l) => l.bestMoveUci)
          .filter(Boolean);

        if (candidates.length > 1) {
          const roll = Math.random();
          const blunderChance = targetElo < 750 ? 0.45 : 0.28;
          if (roll < blunderChance) {
            const altIdx = Math.min(candidates.length - 1, Math.random() < 0.65 ? 1 : 2);
            chosenUci = candidates[altIdx];
          }
        }
      }

      if (!chosenUci || chosenUci.length < 4) return null;

      const from = chosenUci.slice(0, 2);
      const to = chosenUci.slice(2, 4);
      const promotion = chosenUci.length > 4 ? chosenUci[4] : undefined;
      const topEval = linesMap.get(1);

      return {
        uci: chosenUci,
        from,
        to,
        promotion,
        evalAfterEstimate: topEval
          ? {
              cpWhite: topEval.cpWhite,
              mateWhite: topEval.mateWhite,
              winWhite: topEval.winWhite,
              display: formatEval(topEval),
            }
          : null,
      };
    });
  }
}

function createEmptyCounts() {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function computeOverallAccuracy(moveAccuracies) {
  if (!moveAccuracies || moveAccuracies.length === 0) return 0;
  const mean = moveAccuracies.reduce((sum, val) => sum + val, 0) / moveAccuracies.length;
  const harmonicDenom = moveAccuracies.reduce((sum, val) => sum + 1 / Math.max(8, val), 0);
  const harmonic = moveAccuracies.length / harmonicDenom;
  const blended = mean * 0.7 + harmonic * 0.3;
  return Number(Math.max(0, Math.min(100, blended)).toFixed(1));
}

export const stockfishService = new StockfishService();