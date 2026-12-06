import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Key,
  Loader2,
  RefreshCw,
  Save,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALLOWED_GEMINI_MODELS,
  downloadBackupFile,
  ELEVENLABS_MODELS,
  GEMINI_TTS_VOICES,
  importBackupJson,
} from '../services/storage.js';
import {
  DEFAULT_PREMADE_ELEVENLABS_VOICES,
  fetchPremadeElevenLabsVoices,
  getRussianWebSpeechVoices,
  voiceService,
} from '../services/voiceService.js';

const PROVIDER_DISPLAY = {
  elevenlabs: 'ElevenLabs API',
  gemini: 'Gemini 3.8 Flash TTS',
  webspeech: 'Голос браузера (Web Speech)',
};

export default function SettingsModal({ isOpen, settings, onSave, onClose, onBackupImported }) {
  const [draft, setDraft] = useState(settings);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showElKey, setShowElKey] = useState(false);

  const [elVoices, setElVoices] = useState(DEFAULT_PREMADE_ELEVENLABS_VOICES);
  const [browserVoices, setBrowserVoices] = useState([]);
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);
  const [voicesStatus, setVoicesStatus] = useState(null);

  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [testVoiceResult, setTestVoiceResult] = useState(null);
  const [cacheCount, setCacheCount] = useState(0);

  const [includeKeysInBackup, setIncludeKeysInBackup] = useState(false);
  const [backupMessage, setBackupMessage] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    setDraft(settings);
    setVoicesStatus(null);
    setTestVoiceResult(null);
    setBackupMessage(null);
    setCacheCount(voiceService.getCacheSize());

    const refreshBrowserVoices = () => {
      setBrowserVoices(getRussianWebSpeechVoices());
    };
    refreshBrowserVoices();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshBrowserVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshBrowserVoices);
      };
    }
    return undefined;
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        voiceService.stop();
        setIsTestingVoice(false);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLoadPremadeVoices = async () => {
    setVoicesStatus(null);
    setIsLoadingVoices(true);
    try {
      const premade = await fetchPremadeElevenLabsVoices(draft.elevenLabsApiKey);
      setElVoices(premade);
      setVoicesStatus({
        ok: true,
        text: `Загружено ${premade.length} стандартных (premade) голосов, доступных на Free Tier.`,
      });
      if (!premade.some((v) => v.voice_id === draft.elevenLabsVoiceId) && premade.length > 0) {
        updateField('elevenLabsVoiceId', premade[0].voice_id);
        updateField('elevenLabsVoiceName', premade[0].name);
      }
    } catch (err) {
      setVoicesStatus({ ok: false, text: err.message });
    } finally {
      setIsLoadingVoices(false);
    }
  };

  const handleTestVoice = async () => {
    if (isTestingVoice) {
      voiceService.stop();
      setIsTestingVoice(false);
      return;
    }

    setTestVoiceResult(null);
    setIsTestingVoice(true);

    try {
      const res = await voiceService.testVoice(draft, {
        onStart: () => setIsTestingVoice(true),
        onEnd: () => setIsTestingVoice(false),
      });
      setIsTestingVoice(false);
      setCacheCount(voiceService.getCacheSize());

      if (res.cancelled) return;
      if (res.ok) {
        const voiceDetail = res.voiceName ? ` (${res.voiceName})` : '';
        setTestVoiceResult({
          ok: true,
          text: `Успешно озвучено через ${PROVIDER_DISPLAY[res.provider] || res.provider}${voiceDetail}${
            res.fromCache ? ' · из кэша' : ''
          }.${res.fallbackReason ? ` Примечание: ${res.fallbackReason}` : ''}`,
        });
      } else {
        setTestVoiceResult({
          ok: false,
          text: res.fallbackReason || 'Не удалось воспроизвести тестовую фразу.',
        });
      }
    } catch (err) {
      setIsTestingVoice(false);
      setTestVoiceResult({ ok: false, text: err.message });
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result || ''));
      if (res.ok) {
        setBackupMessage({
          ok: true,
          text: `Бэкап восстановлен! Добавлено партий: ${res.stats.gamesAdded}, ошибок в банк: ${res.stats.mistakesAdded}.`,
        });
        onBackupImported?.();
      } else {
        setBackupMessage({ ok: false, text: res.error });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    voiceService.stop();
    setIsTestingVoice(false);
    onSave(draft);
  };

  const hasNaturalBrowserVoice = browserVoices.some((v) => /natural|online/i.test(v.name));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={() => {
        voiceService.stop();
        setIsTestingVoice(false);
        onClose();
      }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#161922] border border-slate-700/80 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#1a1f2d]">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-extrabold text-slate-100">Настройки ChessCoach Live</h2>
              <p className="text-[11px] text-slate-400">
                Все ключи и история хранятся только локально в вашем браузере
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              voiceService.stop();
              setIsTestingVoice(false);
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-6 flex-1">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5" />
                1. Мозги тренера — Gemini API (Free Tier)
              </h3>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-sky-400 hover:text-sky-300 underline"
              >
                Получить бесплатный ключ →
              </a>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Gemini API-ключ (анализ ходов + 10 бесплатных озвучек/день Gemini 3.8 TTS)
                </label>
                <div className="relative">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={draft.geminiApiKey}
                    onChange={(e) => updateField('geminiApiKey', e.target.value)}
                    placeholder="AIzaSy..."
                    autoComplete="off"
                    className="w-full bg-[#10131b] border border-slate-700 focus:border-emerald-500 rounded-xl pl-3.5 pr-10 py-2 text-xs sm:text-sm font-mono text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Основная модель анализа (строго Free Tier)
                </label>
                <select
                  value={draft.geminiModel}
                  onChange={(e) => updateField('geminiModel', e.target.value)}
                  className="w-full bg-[#10131b] border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-100 outline-none"
                >
                  {ALLOWED_GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  При перегрузке (429 / 503) автоматически переключается на запасную{' '}
                  <span className="font-mono text-slate-300">gemini-3.5-flash-lite</span>.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                2. Живой голос тренера (3-уровневый TTS)
              </h3>
              <button
                type="button"
                onClick={handleTestVoice}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  isTestingVoice
                    ? 'bg-red-500/20 border border-red-400/50 text-red-200'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                {isTestingVoice ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    Остановить тест
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    Тест голоса
                  </>
                )}
              </button>
            </div>

            {testVoiceResult && (
              <div
                className={`rounded-xl px-3 py-2 text-xs border ${
                  testVoiceResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/35 text-red-200'
                }`}
              >
                {testVoiceResult.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: 'elevenlabs',
                  title: 'ElevenLabs v4',
                  desc: 'Живые эмоции (~20 000 симв/мес на Flash v2.5)',
                },
                {
                  id: 'gemini',
                  title: 'Gemini 3.8 TTS',
                  desc: 'Бесплатный голос на ключе Gemini (10 фраз/день)',
                },
                {
                  id: 'webspeech',
                  title: 'Web Speech (Безлимит)',
                  desc: '0 ₽ без лимитов · В Edge — живые нейронные Dmitry / Svetlana',
                },
              ].map((prov) => (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => updateField('ttsProvider', prov.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    draft.ttsProvider === prov.id
                      ? 'bg-emerald-500/15 border-emerald-400/60'
                      : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-100">{prov.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{prov.desc}</p>
                </button>
              ))}
            </div>

            {draft.ttsProvider === 'elevenlabs' && (
              <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3.5 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    ElevenLabs API-ключ (при исчерпании лимита сработает резерв)
                  </label>
                  <div className="relative">
                    <input
                      type={showElKey ? 'text' : 'password'}
                      value={draft.elevenLabsApiKey}
                      onChange={(e) => updateField('elevenLabsApiKey', e.target.value)}
                      placeholder="sk_..."
                      autoComplete="off"
                      className="w-full bg-[#161922] border border-slate-700 focus:border-emerald-500 rounded-lg pl-3 pr-9 py-2 text-xs font-mono text-slate-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowElKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showElKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Модель ElevenLabs
                    </label>
                    <select
                      value={draft.elevenLabsModel}
                      onChange={(e) => updateField('elevenLabsModel', e.target.value)}
                      className="w-full bg-[#161922] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none"
                    >
                      {ELEVENLABS_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Голос (только premade для Free Tier)
                    </label>
                    <select
                      value={draft.elevenLabsVoiceId}
                      onChange={(e) => {
                        const found = elVoices.find((v) => v.voice_id === e.target.value);
                        updateField('elevenLabsVoiceId', e.target.value);
                        if (found) updateField('elevenLabsVoiceName', found.name);
                      }}
                      className="w-full bg-[#161922] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none"
                    >
                      {elVoices.map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>
                          {v.name} {v.accent ? `— ${v.accent}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isLoadingVoices}
                    onClick={handleLoadPremadeVoices}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    {isLoadingVoices ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Загрузить доступные голоса (premade)
                  </button>
                  <span className="text-[11px] text-slate-500">
                    Дефолт: George (<span className="font-mono">JBFqnCBsd6RMkjVDRZzb</span>)
                  </span>
                </div>

                {voicesStatus && (
                  <p className={`text-[11px] ${voicesStatus.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                    {voicesStatus.text}
                  </p>
                )}
              </div>
            )}

            {draft.ttsProvider === 'gemini' && (
              <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3.5 space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  Голос Gemini 3.8 Flash TTS (24 kHz PCM16 → WAV)
                </label>
                <select
                  value={draft.geminiTtsVoice}
                  onChange={(e) => updateField('geminiTtsVoice', e.target.value)}
                  className="w-full bg-[#161922] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none"
                >
                  {GEMINI_TTS_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  На Free Tier доступно 10 запросов/день. После лимита автоматически включается лучший голос браузера.
                </p>
              </div>
            )}

            {draft.ttsProvider === 'webspeech' && (
              <div className="rounded-xl bg-[#10131b] border border-slate-800 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Русский голос браузера ({browserVoices.length})
                    </label>
                    <select
                      value={draft.webSpeechVoiceName || ''}
                      onChange={(e) => updateField('webSpeechVoiceName', e.target.value)}
                      className="w-full bg-[#161922] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 outline-none"
                    >
                      <option value="">Авто (лучший доступный нейронный голос)</option>
                      {browserVoices.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.isNeural ? '★ ' : ''}
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-300">Скорость речи</label>
                      <span className="font-mono text-xs text-emerald-400">
                        {Number(draft.webSpeechRate || 1.02).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.3}
                      step={0.05}
                      value={Number(draft.webSpeechRate || 1.02)}
                      onChange={(e) => updateField('webSpeechRate', Number(e.target.value))}
                      className="w-full accent-emerald-500 mt-1.5 cursor-pointer"
                    />
                  </div>
                </div>

                {hasNaturalBrowserVoice ? (
                  <div className="flex items-center gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                    <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>
                      Найден бесплатный безлимитный нейронный голос (Online Natural)! Жми «Тест голоса» и слушай.
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-sky-200/90 bg-sky-500/10 border border-sky-400/30 rounded-lg px-3 py-2 leading-relaxed">
                    <strong>Лайфхак для 100% безлимитного живого голоса:</strong> открой ChessCoach Live в{' '}
                    <strong>Microsoft Edge</strong> (уже установлен в Windows 11) — там бесплатно и без лимитов
                    доступны нейронные русские голоса <strong>Microsoft Dmitry Online (Natural)</strong> и{' '}
                    <strong>Svetlana Online (Natural)</strong>!
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Озвучек в памяти (мгновенный повтор без траты квот): {cacheCount}</span>
              {cacheCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    voiceService.clearCache();
                    setCacheCount(0);
                  }}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Очистить кэш
                </button>
              )}
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-slate-800">
            <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              3. Движок Stockfish 19 и поведение тренера
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Глубина анализа по умолчанию
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { d: 12, label: '12 · Быстро' },
                    { d: 15, label: '15 · Баланс' },
                    { d: 18, label: '18 · Глубоко' },
                  ].map((opt) => (
                    <button
                      key={opt.d}
                      type="button"
                      onClick={() => updateField('stockfishDepth', opt.d)}
                      className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        draft.stockfishDepth === opt.d
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-[#10131b] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">Темп показа обычных ходов</label>
                  <span className="font-mono text-xs text-emerald-400">
                    {(draft.coachAutoPlaySpeed / 1000).toFixed(1)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={2000}
                  step={100}
                  value={draft.coachAutoPlaySpeed}
                  onChange={(e) => updateField('coachAutoPlaySpeed', Number(e.target.value))}
                  className="w-full accent-emerald-500 mt-1.5 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { key: 'soundEffectsEnabled', label: 'Звуки ходов и шаха' },
                { key: 'voiceAutoSpeak', label: 'Авто-озвучка моментов' },
                { key: 'retryMistakesInPlayback', label: 'Retry Mistake на ошибках' },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center gap-2 p-2.5 rounded-xl bg-[#10131b] border border-slate-800 text-xs text-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(draft[toggle.key])}
                    onChange={(e) => updateField(toggle.key, e.target.checked)}
                    className="accent-emerald-500 rounded"
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-slate-800">
            <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
              4. Резервная копия (История, банк ошибок и настройки)
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadBackupFile({ includeApiKeys: includeKeysInBackup })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  Скачать JSON-бэкап
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  Импортировать JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeKeysInBackup}
                  onChange={(e) => setIncludeKeysInBackup(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                Включить API-ключи в экспорт
              </label>
            </div>

            {backupMessage && (
              <div
                className={`rounded-xl px-3 py-2 text-xs border flex items-center gap-2 ${
                  backupMessage.ok
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/35 text-red-200'
                }`}
              >
                {backupMessage.ok && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                <span>{backupMessage.text}</span>
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                voiceService.stop();
                setIsTestingVoice(false);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-200 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              <Save className="w-4 h-4" />
              Сохранить настройки
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}