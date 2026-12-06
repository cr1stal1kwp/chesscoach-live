import { Chess } from 'chess.js';

const CHESS_COM_LOSS_RESULTS = new Set([
  'checkmated',
  'timeout',
  'resigned',
  'lose',
  'abandoned',
  'kingofthehill',
  'threecheck',
  'bughousepartnerlose',
]);

const CHESS_COM_DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient',
]);

const TERMINATION_LABELS = {
  checkmated: 'Мат',
  mate: 'Мат',
  resigned: 'Сдача',
  resign: 'Сдача',
  timeout: 'Время истекло',
  outoftime: 'Время истекло',
  abandoned: 'Партия брошена',
  agreed: 'Соглашение на ничью',
  draw: 'Ничья',
  repetition: 'Троекратное повторение',
  stalemate: 'Пат',
  insufficient: 'Недостаточно материала',
  '50move': 'Правило 50 ходов',
  timevsinsufficient: 'Время / недостаточно фигур',
  win: 'Победа',
};

/**
 * Форматирует контроль времени Chess.com ('600', '180+2', '1/86400') в читаемый вид.
 */
function formatChessComTimeControl(tc) {
  if (!tc) return '—';
  if (tc.includes('/')) {
    const parts = tc.split('/');
    const seconds = parseInt(parts[1], 10);
    if (Number.isFinite(seconds) && seconds >= 86400) {
      return `${Math.round(seconds / 86400)} дн`;
    }
    return 'Заочно';
  }
  const [baseStr, incStr] = tc.split('+');
  const baseSec = parseInt(baseStr, 10);
  const incSec = incStr ? parseInt(incStr, 10) : 0;
  if (!Number.isFinite(baseSec)) return tc;
  if (baseSec < 60) {
    return `${baseSec}с${incSec ? `+${incSec}` : ''}`;
  }
  const mins = Math.round((baseSec / 60) * 10) / 10;
  return `${mins}+${incSec}`;
}

/**
 * Подсчитывает количество полных ходов в PGN без падения на некорректных комментариях.
 */
function countMovesFromPgn(pgn) {
  if (!pgn) return 0;
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    return Math.ceil(chess.history().length / 2);
  } catch {
    return 0;
  }
}

/**
 * Извлекает название дебюта из URL Chess.com ECO или PGN-заголовка.
 */
function extractOpeningFromPgn(pgn) {
  if (!pgn) return null;
  const openingMatch = pgn.match(/\[Opening "([^"]+)"\]/);
  if (openingMatch) return openingMatch[1];

  const ecoUrlMatch = pgn.match(/\[ECOUrl "https?:\/\/[^"]+\/openings\/([^"]+)"\]/);
  if (ecoUrlMatch) {
    return decodeURIComponent(ecoUrlMatch[1]).replace(/-/g, ' ').slice(0, 60);
  }
  return null;
}

/**
 * Определяет исход для пользователя по результатам Chess.com.
 */
function resolveChessComUserResult(userSideResult, oppSideResult) {
  if (userSideResult === 'win') return 'win';
  if (CHESS_COM_DRAW_RESULTS.has(userSideResult) || CHESS_COM_DRAW_RESULTS.has(oppSideResult)) {
    return 'draw';
  }
  if (CHESS_COM_LOSS_RESULTS.has(userSideResult) || oppSideResult === 'win') {
    return 'loss';
  }
  return 'draw';
}

function resolveResultCode(whiteResult, blackResult) {
  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  return '1/2-1/2';
}

/**
 * Загружает последние партии пользователя с Chess.com через публичный API.
 */
export async function fetchChessComGames(username, { limit = 20, signal = null } = {}) {
  const cleanUser = (username || '').trim().toLowerCase();
  if (!cleanUser) {
    throw new Error('Введите никнейм Chess.com.');
  }

  const archivesUrl = `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`;
  let archivesResp;
  try {
    archivesResp = await fetch(archivesUrl, {
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Не удалось подключиться к Chess.com API. Проверьте интернет-соединение.');
  }

  if (archivesResp.status === 404) {
    throw new Error(`Игрок «${username.trim()}» не найден на Chess.com.`);
  }
  if (archivesResp.status === 429) {
    throw new Error('Chess.com временно ограничил запросы (429). Повторите через 10–15 секунд.');
  }
  if (!archivesResp.ok) {
    throw new Error(`Ошибка Chess.com API (HTTP ${archivesResp.status}).`);
  }

  const archivesData = await archivesResp.json();
  const archives = Array.isArray(archivesData.archives) ? archivesData.archives : [];

  if (archives.length === 0) {
    throw new Error(`У игрока «${username.trim()}» пока нет сохранённых партий на Chess.com.`);
  }

  const collected = [];
  // Читаем архивы от самых свежих к более старым (не более 6 месяцев назад)
  const maxMonthsToScan = Math.min(archives.length, 6);

  for (let i = 0; i < maxMonthsToScan && collected.length < limit; i += 1) {
    const monthUrl = archives[archives.length - 1 - i];
    const monthResp = await fetch(monthUrl, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!monthResp.ok) continue;

    const monthData = await monthResp.json();
    const games = Array.isArray(monthData.games) ? monthData.games : [];

    // Идём с конца массива (самые свежие партии в конце месяца)
    for (let j = games.length - 1; j >= 0 && collected.length < limit; j -= 1) {
      const g = games[j];
      if (!g || g.rules !== 'chess' || !g.pgn) continue;

      const moveCount = countMovesFromPgn(g.pgn);
      if (moveCount < 2) continue;

      const whiteName = g.white?.username || 'White';
      const blackName = g.black?.username || 'Black';
      const isWhite = whiteName.toLowerCase() === cleanUser;
      const userColor = isWhite ? 'w' : 'b';
      const userSide = isWhite ? g.white : g.black;
      const oppSide = isWhite ? g.black : g.white;

      const userResult = resolveChessComUserResult(userSide?.result, oppSide?.result);
      const rawTermination = userSide?.result === 'win' ? oppSide?.result : userSide?.result;

      collected.push({
        id: g.uuid || g.url || `chesscom-${g.end_time}-${j}`,
        source: 'chesscom',
        url: g.url || null,
        pgn: g.pgn,
        white: {
          username: whiteName,
          rating: Number.isFinite(g.white?.rating) ? g.white.rating : null,
          result: g.white?.result || '',
        },
        black: {
          username: blackName,
          rating: Number.isFinite(g.black?.rating) ? g.black.rating : null,
          result: g.black?.result || '',
        },
        userColor,
        userResult,
        resultCode: resolveResultCode(g.white?.result, g.black?.result),
        termination: TERMINATION_LABELS[rawTermination] || rawTermination || 'Завершена',
        timeClass: g.time_class || 'other',
        timeControl: formatChessComTimeControl(g.time_control),
        endTime: g.end_time ? g.end_time * 1000 : Date.now(),
        moveCount,
        openingName: extractOpeningFromPgn(g.pgn),
      });
    }
  }

  if (collected.length === 0) {
    throw new Error('Подходящих стандартных партий с ходами за последние месяцы не найдено.');
  }

  return collected;
}

/**
 * Загружает последние партии пользователя с Lichess через публичный NDJSON API.
 */
export async function fetchLichessGames(username, { limit = 20, signal = null } = {}) {
  const cleanUser = (username || '').trim();
  if (!cleanUser) {
    throw new Error('Введите никнейм Lichess.');
  }

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(
    cleanUser
  )}?max=${limit}&pgnInJson=true&opening=true&perfType=bullet,blitz,rapid,classical`;

  let resp;
  try {
    resp = await fetch(url, {
      headers: { Accept: 'application/x-ndjson' },
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Не удалось подключиться к Lichess API. Проверьте интернет-соединение.');
  }

  if (resp.status === 404) {
    throw new Error(`Игрок «${cleanUser}» не найден на Lichess.`);
  }
  if (resp.status === 429) {
    throw new Error('Lichess временно ограничил запросы (429). Попробуйте через минуту.');
  }
  if (!resp.ok) {
    throw new Error(`Ошибка Lichess API (HTTP ${resp.status}).`);
  }

  const ndjsonText = await resp.text();
  const lines = ndjsonText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const lowerUser = cleanUser.toLowerCase();
  const games = [];

  for (const line of lines) {
    let g;
    try {
      g = JSON.parse(line);
    } catch {
      continue;
    }

    if (!g || g.variant !== 'standard' || !g.pgn) continue;
    const moveCount = countMovesFromPgn(g.pgn);
    if (moveCount < 2) continue;

    const whiteName = g.players?.white?.user?.name || (g.players?.white?.aiLevel ? `Stockfish Lv.${g.players.white.aiLevel}` : 'Белые');
    const blackName = g.players?.black?.user?.name || (g.players?.black?.aiLevel ? `Stockfish Lv.${g.players.black.aiLevel}` : 'Чёрные');

    const isWhite = whiteName.toLowerCase() === lowerUser;
    const userColor = isWhite ? 'w' : 'b';

    let userResult = 'draw';
    let resultCode = '1/2-1/2';
    if (g.winner === 'white') {
      resultCode = '1-0';
      userResult = isWhite ? 'win' : 'loss';
    } else if (g.winner === 'black') {
      resultCode = '0-1';
      userResult = isWhite ? 'loss' : 'win';
    }

    const tc = g.clock
      ? `${Math.round((g.clock.initial / 60) * 10) / 10}+${g.clock.increment || 0}`
      : g.speed || '—';

    games.push({
      id: `lichess-${g.id}`,
      source: 'lichess',
      url: `https://lichess.org/${g.id}`,
      pgn: g.pgn,
      white: {
        username: whiteName,
        rating: Number.isFinite(g.players?.white?.rating) ? g.players.white.rating : null,
        result: g.winner === 'white' ? 'win' : g.winner === 'black' ? 'loss' : 'draw',
      },
      black: {
        username: blackName,
        rating: Number.isFinite(g.players?.black?.rating) ? g.players.black.rating : null,
        result: g.winner === 'black' ? 'win' : g.winner === 'white' ? 'loss' : 'draw',
      },
      userColor,
      userResult,
      resultCode,
      termination: TERMINATION_LABELS[g.status] || g.status || 'Завершена',
      timeClass: g.speed === 'classical' ? 'rapid' : g.speed || 'other',
      timeControl: tc,
      endTime: g.lastMoveAt || g.createdAt || Date.now(),
      moveCount,
      openingName: g.opening?.name || null,
    });
  }

  if (games.length === 0) {
    throw new Error('Стандартных партий с ходами у этого пользователя Lichess не найдено.');
  }

  return games;
}

/**
 * Разбирает вставленный вручную PGN в единый формат партии.
 */
export function parsePgnGame(pgnText, { preferredUsername = '', preferredColor = null } = {}) {
  const trimmed = (pgnText || '').trim();
  if (!trimmed) {
    throw new Error('Вставьте текст PGN или список ходов.');
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
  } catch (err) {
    throw new Error(`Некорректный формат PGN: ${err.message}`);
  }

  const history = chess.history();
  if (history.length < 2) {
    throw new Error('В PGN должно быть хотя бы 2 полухода.');
  }

  const headers = chess.header();
  const whiteName = headers.White || 'Белые';
  const blackName = headers.Black || 'Чёрные';
  const whiteElo = parseInt(headers.WhiteElo, 10);
  const blackElo = parseInt(headers.BlackElo, 10);
  const resultCode = headers.Result || '*';

  let userColor = 'w';
  if (preferredColor === 'w' || preferredColor === 'b') {
    userColor = preferredColor;
  } else if (preferredUsername) {
    const low = preferredUsername.trim().toLowerCase();
    if (blackName.toLowerCase() === low) {
      userColor = 'b';
    } else if (whiteName.toLowerCase() === low) {
      userColor = 'w';
    }
  }

  let userResult = 'draw';
  if (resultCode === '1-0') {
    userResult = userColor === 'w' ? 'win' : 'loss';
  } else if (resultCode === '0-1') {
    userResult = userColor === 'b' ? 'win' : 'loss';
  }

  const timeControlRaw = headers.TimeControl || '';
  const timeControl = timeControlRaw ? formatChessComTimeControl(timeControlRaw) : 'PGN';

  return {
    id: `pgn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source: 'pgn',
    url: headers.Link || headers.Site?.startsWith('http') ? headers.Site : null,
    pgn: trimmed,
    white: {
      username: whiteName,
      rating: Number.isFinite(whiteElo) ? whiteElo : null,
      result: resultCode === '1-0' ? 'win' : resultCode === '0-1' ? 'loss' : 'draw',
    },
    black: {
      username: blackName,
      rating: Number.isFinite(blackElo) ? blackElo : null,
      result: resultCode === '0-1' ? 'win' : resultCode === '1-0' ? 'loss' : 'draw',
    },
    userColor,
    userResult,
    resultCode,
    termination: headers.Termination || 'Импорт PGN',
    timeClass: 'rapid',
    timeControl,
    endTime: Date.now(),
    moveCount: Math.ceil(history.length / 2),
    openingName: headers.Opening || extractOpeningFromPgn(trimmed),
  };
}

/**
 * Возвращает 2 встроенные учебные партии, чтобы можно было сразу протестировать разбор,
 * голос тренера, Retry Mistake и практику без ввода логина.
 */
export function getDemoGames() {
  const italianTacticsPgn = `[Event "Учебный рапид: Итальянская партия"]
[Site "ChessCoach Live"]
[Date "2025.02.14"]
[White "Вы (Ученик)"]
[Black "Клубный соперник"]
[WhiteElo "1350"]
[BlackElo "1380"]
[TimeControl "600"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Nc3 Nxe4 8. O-O Bxc3 9. bxc3 d5 10. Bb5 O-O 11. Qc2 Bf5 12. Bd3 Re8 13. Bf4 Qf6 14. Rfe1 Bg4 15. Ne5 Qxf4 16. Nxc6 bxc6 17. f3 Bxf3 18. gxf3 Qxf3 19. Bxe4 Rxe4 20. Rxe4 dxe4 21. Re1 Re8 22. Rf1 Qe3+ 23. Qf2 Qxf2+ 24. Rxf2 e3 25. Re2 f5 26. Kg2 g5 27. Kf3 f4 0-1`;

  const sicilianAttackPgn = `[Event "Учебный блиц: Сицилианская защита"]
[Site "ChessCoach Live"]
[Date "2025.02.18"]
[White "Соперник 1500"]
[Black "Вы (Ученик)"]
[WhiteElo "1510"]
[BlackElo "1480"]
[TimeControl "180+2"]
[Result "1-0"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 7. f4 Be7 8. Qf3 Qc7 9. O-O-O Nbd7 10. g4 b5 11. Bxf6 Nxf6 12. g5 Nd7 13. f5 Bxg5+ 14. Kb1 Ne5 15. Qh5 Bf6 16. Nxe6 Bxe6 17. fxe6 O-O 18. Nd5 Qd8 19. e7 Bxe7 20. Rg1 Rc8 21. Bh3 Rc5 22. Qh6 Ng6 23. Nxe7+ Qxe7 24. Qe3 Re5 25. Bf5 d5 26. Qd4 dxe4 27. Bxg6 hxg6 28. Rge1 e3 29. Rd3 e2 30. Rd2 Re8 31. Qd7 Qh4 1-0`;

  return [
    parsePgnGame(italianTacticsPgn, { preferredColor: 'w' }),
    parsePgnGame(sicilianAttackPgn, { preferredColor: 'b' }),
  ].map((game, idx) => ({
    ...game,
    id: `demo-game-${idx + 1}`,
    timeClass: idx === 0 ? 'rapid' : 'blitz',
    termination: idx === 0 ? 'Сдача (демо для разбора ошибок)' : 'Острая атака (демо за чёрных)',
  }));
}