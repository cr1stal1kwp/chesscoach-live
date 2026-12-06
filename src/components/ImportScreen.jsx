import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  FileText,
  History,
  Loader2,
  PlayCircle,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  fetchChessComGames,
  fetchLichessGames,
  getDemoGames,
  parsePgnGame,
} from '../services/chessImport.js';

const TIME_CLASS_LABELS = {
  bullet: 'Пуля',
  blitz: 'Блиц',
  rapid: 'Рапид',
  daily: 'Заочно',
  classical: 'Классика',
  other: 'Другое',
};

function formatDateRu(timestampMs) {
  if (!timestampMs) return '';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return '';
  }
}

export default function ImportScreen({
  settings,
  onUpdateSettings,
  onSelectGame,
  reviewedGames = [],
  onDeleteReviewedGame,
  onOpenSettings,
}) {
  const [sourceTab, setSourceTab] = useState('chesscom'); // 'chesscom' | 'lichess' | 'pgn'
  const [chessComUser, setChessComUser] = useState(settings.chessComUsername || '');
  const [lichessUser, setLichessUser] = useState(settings.lichessUsername || '');
  const [pgnText, setPgnText] = useState('');
  const [pgnColorChoice, setPgnColorChoice] = useState('auto'); // 'auto' | 'w' | 'b'

  const [games, setGames] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Фильтры списка партий
  const [timeFilter, setTimeFilter] = useState('all'); // 'all' | 'rapid' | 'blitz' | 'bullet'
  const [resultFilter, setResultFilter] = useState('all'); // 'all' | 'win' | 'loss' | 'draw'

  const demoGames = useMemo(() => getDemoGames(), []);

  const handleLoadChessCom = async (e) => {
    e?.preventDefault();
    const clean = chessComUser.trim();
    if (!clean) {
      setErrorMsg('Введите ваш ник на Chess.com.');
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);
    onUpdateSettings?.({ chessComUsername: clean });

    try {
      const fetched = await fetchChessComGames(clean, { limit: 20 });
      setGames(fetched);
      setTimeFilter('all');
      setResultFilter('all');
    } catch (err) {
      setErrorMsg(err.message || 'Не удалось загрузить партии с Chess.com.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadLichess = async (e) => {
    e?.preventDefault();
    const clean = lichessUser.trim();
    if (!clean) {
      setErrorMsg('Введите ваш ник на Lichess.');
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);
    onUpdateSettings?.({ lichessUsername: clean });

    try {
      const fetched = await fetchLichessGames(clean, { limit: 20 });
      setGames(fetched);
      setTimeFilter('all');
      setResultFilter('all');
    } catch (err) {
      setErrorMsg(err.message || 'Не удалось загрузить партии с Lichess.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleParseManualPgn = (e) => {
    e?.preventDefault();
    setErrorMsg(null);
    try {
      const parsed = parsePgnGame(pgnText, {
        preferredUsername: settings.chessComUsername || settings.lichessUsername || '',
        preferredColor: pgnColorChoice === 'auto' ? null : pgnColorChoice,
      });
      onSelectGame(parsed);
    } catch (err) {
      setErrorMsg(err.message || 'Ошибка чтения PGN.');
    }
  };

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (timeFilter !== 'all' && g.timeClass !== timeFilter) return false;
      if (resultFilter !== 'all' && g.userResult !== resultFilter) return false;
      return true;
    });
  }, [games, timeFilter, resultFilter]);

  const missingGeminiKey = !settings.geminiApiKey;

  return (
    <div className="max-w-[1160px] mx-auto px-3 sm:px-5 py-6 space-y-6">
      {/* Приветственный баннер */}
      <div className="rounded-2xl bg-gradient-to-br from-[#192030] via-[#151a26] to-[#111820] border border-slate-700/70 p-5 sm:p-6 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              Stockfish 19 WASM · Gemini 4 Hydrogen · ElevenLabs v4 / Gemini 3.8 TTS
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-50 tracking-tight">
              Загрузи свою партию для живого разбора с тренером
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Доска автоматически повернётся твоим цветом вниз. Stockfish 19 просчитает точность и ошибки, а голосовой тренер объяснит каждый поворотный момент на живом русском языке.
            </p>
          </div>

          {missingGeminiKey && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 text-xs font-bold transition-colors cursor-pointer flex-shrink-0"
            >
              <Settings className="w-4 h-4" />
              Подключить бесплатные API-ключи
            </button>
          )}
        </div>
      </div>

      {/* Выбор источника импорта */}
      <div className="rounded-2xl bg-[#161922] border border-slate-800/90 overflow-hidden shadow-xl">
        <div className="grid grid-cols-3 border-b border-slate-800 text-xs sm:text-sm font-bold">
          {[
            { id: 'chesscom', label: 'Chess.com' },
            { id: 'lichess', label: 'Lichess' },
            { id: 'pgn', label: 'Вставить PGN' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSourceTab(tab.id);
                setErrorMsg(null);
              }}
              className={`py-3 text-center transition-colors cursor-pointer ${
                sourceTab === tab.id
                  ? 'bg-emerald-500/15 text-emerald-300 border-b-2 border-emerald-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Форма Chess.com */}
          {sourceTab === 'chesscom' && (
            <form onSubmit={handleLoadChessCom} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={chessComUser}
                  onChange={(e) => setChessComUser(e.target.value)}
                  placeholder="Ваш ник на Chess.com (например: Hikaru или ваш логин)"
                  className="w-full bg-[#10131b] border border-slate-700 focus:border-emerald-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Загрузить 20 партий
              </button>
            </form>
          )}

          {/* Форма Lichess */}
          {sourceTab === 'lichess' && (
            <form onSubmit={handleLoadLichess} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lichessUser}
                  onChange={(e) => setLichessUser(e.target.value)}
                  placeholder="Ваш ник на Lichess (например: DrNykterstein)"
                  className="w-full bg-[#10131b] border border-slate-700 focus:border-emerald-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Загрузить с Lichess
              </button>
            </form>
          )}

          {/* Форма PGN */}
          {sourceTab === 'pgn' && (
            <form onSubmit={handleParseManualPgn} className="space-y-3">
              <textarea
                rows={6}
                value={pgnText}
                onChange={(e) => setPgnText(e.target.value)}
                placeholder={'Вставьте PGN партии или просто список ходов:\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 ...'}
                className="w-full bg-[#10131b] border border-slate-700 focus:border-emerald-500 rounded-xl p-3.5 font-mono text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Мой цвет на доске:</span>
                  {[
                    { id: 'auto', label: 'Авто' },
                    { id: 'w', label: 'Белые' },
                    { id: 'b', label: 'Чёрные' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPgnColorChoice(opt.id)}
                      className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                        pgnColorChoice === opt.id
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Разобрать PGN
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/40 p-3 flex items-center gap-2 text-xs sm:text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Фильтры и список загруженных партий */}
          {games.length > 0 && sourceTab !== 'pgn' && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Фильтр по контролю */}
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'all', label: 'Все контроли' },
                    { id: 'rapid', label: 'Рапид' },
                    { id: 'blitz', label: 'Блиц' },
                    { id: 'bullet', label: 'Пуля' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTimeFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        timeFilter === f.id
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Фильтр по исходу */}
                <div className="flex items-center gap-1">
                  {[
                    { id: 'all', label: 'Все' },
                    { id: 'win', label: 'Победы' },
                    { id: 'loss', label: 'Поражения' },
                    { id: 'draw', label: 'Ничьи' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setResultFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        resultFilter === f.id
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredGames.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  По выбранным фильтрам партий не найдено.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredGames.map((g) => {
                    const resultStyle =
                      g.userResult === 'win'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : g.userResult === 'loss'
                        ? 'bg-red-500/15 text-red-300 border-red-500/35'
                        : 'bg-slate-700/40 text-slate-300 border-slate-600/50';
                    const resultLabel =
                      g.userResult === 'win' ? 'Победа' : g.userResult === 'loss' ? 'Поражение' : 'Ничья';

                    return (
                      <div
                        key={g.id}
                        onClick={() => onSelectGame(g)}
                        className="group p-3.5 rounded-xl bg-[#10131b] hover:bg-[#191f2d] border border-slate-800 hover:border-emerald-500/45 transition-all cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${resultStyle}`}>
                              {resultLabel}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                              <Clock className="w-3 h-3" />
                              {TIME_CLASS_LABELS[g.timeClass] || g.timeClass} {g.timeControl}
                            </span>
                            <span className="text-[10px] text-slate-500">{formatDateRu(g.endTime)}</span>
                          </div>

                          <div className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                            <span className={g.userColor === 'w' ? 'text-emerald-300' : ''}>
                              ♔ {g.white.username}
                            </span>
                            {g.white.rating ? (
                              <span className="font-mono text-[11px] text-slate-500"> ({g.white.rating})</span>
                            ) : null}
                            <span className="text-slate-600 mx-1.5">vs</span>
                            <span className={g.userColor === 'b' ? 'text-emerald-300' : ''}>
                              ♚ {g.black.username}
                            </span>
                            {g.black.rating ? (
                              <span className="font-mono text-[11px] text-slate-500"> ({g.black.rating})</span>
                            ) : null}
                          </div>

                          <p className="text-[11px] text-slate-400 truncate">
                            {g.moveCount} ходов · {g.termination}
                            {g.openingName ? ` · ${g.openingName}` : ''}
                          </p>
                        </div>

                        <div className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 group-hover:bg-emerald-500 text-emerald-300 group-hover:text-slate-950 text-xs font-bold transition-colors">
                          <PlayCircle className="w-4 h-4" />
                          <span className="hidden sm:inline">Разбор</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Нижняя сетка: Учебные демо-партии + История недавних разборов */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Демо-партии в 1 клик */}
        <div className="rounded-2xl bg-[#161922] border border-slate-800/90 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-100">Быстрый тест (учебные партии)</h3>
          </div>
          <p className="text-xs text-slate-400">
            Хотите сразу проверить Stockfish 19, голос тренера и Retry Mistake без ввода логина? Откройте одну из учебных партий:
          </p>
          <div className="space-y-2">
            {demoGames.map((dg) => (
              <button
                key={dg.id}
                type="button"
                onClick={() => onSelectGame(dg)}
                className="w-full text-left p-3 rounded-xl bg-[#10131b] hover:bg-slate-800/70 border border-slate-800 hover:border-emerald-500/40 transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                    {dg.white.username} vs {dg.black.username}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {dg.termination} · {dg.moveCount} ходов · Вы за{' '}
                    {dg.userColor === 'w' ? 'белых' : 'чёрных'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-bold flex-shrink-0">
                  Открыть →
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* История ранее разобранных партий */}
        <div className="rounded-2xl bg-[#161922] border border-slate-800/90 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Недавние разборы ({reviewedGames.length})
              </h3>
            </div>
          </div>

          {reviewedGames.length === 0 ? (
            <div className="py-7 text-center text-xs text-slate-500">
              После первого разбора партии здесь сохранится история с точностью и рейтингом.
            </div>
          ) : (
            <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
              {reviewedGames.slice(0, 8).map((rg) => (
                <div
                  key={rg.id}
                  onClick={() =>
                    onSelectGame({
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
                    })
                  }
                  className="p-3 rounded-xl bg-[#10131b] hover:bg-slate-800/70 border border-slate-800 transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-100 truncate">
                      {rg.white?.username} vs {rg.black?.username}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {rg.opening} · Точность{' '}
                      <span className="font-mono text-emerald-400 font-bold">{rg.userAccuracy}%</span> ·{' '}
                      <span className="font-mono">~{rg.userEstimatedElo} Elo</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    title="Удалить из истории"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteReviewedGame?.(rg.id);
                    }}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-slate-500 hover:text-red-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}