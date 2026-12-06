import { stripAudioTags } from './aiCoach.js';

const ELEVENLABS_BASE = 'https://api.elevenlabs.io/v1';
const GEMINI_TTS_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent';

export const DEFAULT_PREMADE_ELEVENLABS_VOICES = [
  { voice_id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George', accent: 'Британский, тёплый наставник' },
  { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', accent: 'Глубокий, уверенный' },
  { voice_id: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Liam', accent: 'Энергичный, живой' },
  { voice_id: 'nPczCjzI2devNBz1zQrb', name: 'Brian', accent: 'Спокойный рассказчик' },
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', accent: 'Чёткий, дружелюбный' },
  { voice_id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica', accent: 'Выразительный, бодрый' },
];

// Кэш сгенерированных аудио-Blob (текст + провайдер + голос + модель)
const audioBlobCache = new Map();
const MAX_CACHE_ENTRIES = 100;

function setCachedBlob(key, blob) {
  if (audioBlobCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioBlobCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioBlobCache.delete(oldestKey);
    }
  }
  audioBlobCache.set(key, blob);
}

function base64ToUint8Array(base64) {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Конвертирует 24 kHz PCM16 mono от gemini-3.8-flash-tts в WAV через 44-байтный заголовок.
 */
export function pcm16ToWavBlob(pcmBytes, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const dataLength = pcmBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeAscii = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  new Uint8Array(buffer, 44).set(pcmBytes);
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Оценивает качество русского голоса Web Speech API:
 * 1) Edge Neural Online (Natural) — Дмитрий / Светлана (лучшее качество, безлимит!)
 * 2) Google русский (Chrome)
 * 3) Другие улучшенные голоса
 * 4) Базовые системные голоса Windows (Pavel / Irina)
 */
function scoreRussianBrowserVoice(voice) {
  const name = (voice?.name || '').toLowerCase();
  if (/natural/.test(name) && /dmitry|дмитрий/.test(name)) return 100;
  if (/natural/.test(name) && /svetlana|светлана/.test(name)) return 96;
  if (/natural|online/.test(name)) return 92;
  if (/google/.test(name)) return 80;
  if (/yandex|milena|yuri|katya/.test(name)) return 65;
  return 20;
}

/**
 * Возвращает отсортированный список русских голосов браузера (лучшие нейронные — сверху).
 */
export function getRussianWebSpeechVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  return all
    .filter((v) => v && (v.lang || '').toLowerCase().startsWith('ru'))
    .map((v) => ({
      name: v.name,
      lang: v.lang,
      isNeural: /natural|online|google/i.test(v.name),
      score: scoreRussianBrowserVoice(v),
      raw: v,
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Загружает доступные на Free Tier голоса ElevenLabs строго с фильтром category === 'premade'.
 */
export async function fetchPremadeElevenLabsVoices(apiKey) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Введите API-ключ ElevenLabs, чтобы загрузить список голосов.');
  }

  const resp = await fetch(`${ELEVENLABS_BASE}/voices`, {
    method: 'GET',
    headers: {
      'xi-api-key': cleanKey,
      Accept: 'application/json',
    },
  });

  if (resp.status === 401) {
    throw new Error('Неверный API-ключ ElevenLabs (401).');
  }
  if (!resp.ok) {
    throw new Error(`Не удалось загрузить голоса ElevenLabs (HTTP ${resp.status}).`);
  }

  const data = await resp.json();
  const allVoices = Array.isArray(data.voices) ? data.voices : [];

  const premade = allVoices
    .filter((v) => v && v.category === 'premade')
    .map((v) => ({
      voice_id: v.voice_id,
      name: v.name,
      accent: [v.labels?.accent, v.labels?.description, v.labels?.gender].filter(Boolean).join(', ') || 'Premade',
      preview_url: v.preview_url || null,
    }));

  return premade.length > 0 ? premade : DEFAULT_PREMADE_ELEVENLABS_VOICES;
}

async function synthesizeElevenLabsBlob(text, { apiKey, voiceId, modelId, signal = null }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Не задан ключ ElevenLabs');
  }

  const safeVoiceId = voiceId || 'JBFqnCBsd6RMkjVDRZzb';
  const safeModelId = modelId || 'eleven_v4_turbo';

  const supportsTags = safeModelId === 'eleven_v4_turbo' || safeModelId === 'eleven_v4';
  const preparedText = supportsTags ? text.trim() : stripAudioTags(text);

  const cacheKey = `elevenlabs|${safeVoiceId}|${safeModelId}|${preparedText}`;
  if (audioBlobCache.has(cacheKey)) {
    return { blob: audioBlobCache.get(cacheKey), fromCache: true };
  }

  const resp = await fetch(`${ELEVENLABS_BASE}/text-to-speech/${encodeURIComponent(safeVoiceId)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': cleanKey,
    },
    body: JSON.stringify({
      text: preparedText,
      model_id: safeModelId,
      voice_settings: {
        stability: 0.48,
        similarity_boost: 0.78,
      },
    }),
    signal,
  });

  if (!resp.ok) {
    if (resp.status === 401) throw new Error('Неверный ключ ElevenLabs (401)');
    if (resp.status === 402) throw new Error('Голос недоступен на Free Tier ElevenLabs — выберите premade-голос');
    if (resp.status === 429) throw new Error('Лимит кредитов ElevenLabs исчерпан');
    throw new Error(`Ошибка ElevenLabs (HTTP ${resp.status})`);
  }

  const blob = await resp.blob();
  setCachedBlob(cacheKey, blob);
  return { blob, fromCache: false };
}

async function synthesizeGeminiTtsBlob(text, { apiKey, voiceName = 'Charon', signal = null }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Не задан ключ Gemini');
  }

  const cleanText = stripAudioTags(text);
  const safeVoice = voiceName || 'Charon';

  const cacheKey = `gemini|${safeVoice}|gemini-3.8-flash-tts|${cleanText}`;
  if (audioBlobCache.has(cacheKey)) {
    return { blob: audioBlobCache.get(cacheKey), fromCache: true };
  }

  const resp = await fetch(GEMINI_TTS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': cleanKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: cleanText }],
        },
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: safeVoice,
            },
          },
        },
      },
    }),
    signal,
  });

  if (!resp.ok) {
    if (resp.status === 429) {
      throw new Error('Дневной лимит Gemini 3.8 TTS (10 фраз/день) исчерпан — включён голос браузера');
    }
    if (resp.status === 400 || resp.status === 403) {
      throw new Error('Проверьте Gemini API-ключ для озвучки');
    }
    throw new Error(`Ошибка Gemini TTS (HTTP ${resp.status})`);
  }

  const data = await resp.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data);

  if (!audioPart) {
    throw new Error('Gemini TTS не вернул аудиоданные');
  }

  const mimeType = (audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000').toLowerCase();
  const rawBytes = base64ToUint8Array(audioPart.inlineData.data);

  let blob;
  if (mimeType.includes('wav') || mimeType.includes('mpeg') || mimeType.includes('mp3') || mimeType.includes('ogg')) {
    blob = new Blob([rawBytes], { type: mimeType });
  } else {
    const rateMatch = mimeType.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
    blob = pcm16ToWavBlob(rawBytes, sampleRate, 1, 16);
  }

  setCachedBlob(cacheKey, blob);
  return { blob, fromCache: false };
}

class VoiceService {
  constructor() {
    this.currentAudio = null;
    this.currentObjectUrl = null;
    this.currentAbort = null;
    this.speaking = false;
    this.playbackToken = 0;
  }

  stop() {
    this.playbackToken += 1;
    this.speaking = false;

    if (this.currentAbort) {
      try {
        this.currentAbort.abort();
      } catch {
        // ignore
      }
      this.currentAbort = null;
    }

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.src = '';
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }

    if (this.currentObjectUrl) {
      try {
        URL.revokeObjectURL(this.currentObjectUrl);
      } catch {
        // ignore
      }
      this.currentObjectUrl = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  isSpeaking() {
    return this.speaking;
  }

  clearCache() {
    audioBlobCache.clear();
  }

  getCacheSize() {
    return audioBlobCache.size;
  }

  _playAudioBlob(blob, token, { onStart, onEnd } = {}) {
    return new Promise((resolve, reject) => {
      if (token !== this.playbackToken) {
        resolve({ cancelled: true });
        return;
      }

      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      const audio = new Audio(url);
      this.currentAudio = audio;

      let settled = false;
      const cleanup = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        if (this.currentObjectUrl === url) {
          URL.revokeObjectURL(url);
          this.currentObjectUrl = null;
        }
        this.speaking = false;
      };

      audio.onplay = () => {
        if (token !== this.playbackToken) return;
        this.speaking = true;
        if (typeof onStart === 'function') onStart();
      };

      audio.onended = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (typeof onEnd === 'function') onEnd();
        resolve({ cancelled: false });
      };

      audio.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Браузер не смог воспроизвести аудиопоток.'));
      };

      audio.play().catch((err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      });
    });
  }

  _speakWebSpeech(text, token, settings = {}, { onStart, onEnd } = {}) {
    return new Promise((resolve) => {
      if (token !== this.playbackToken) {
        resolve({ cancelled: true });
        return;
      }

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve({ cancelled: false, unsupported: true });
        return;
      }

      const cleanText = stripAudioTags(text);
      if (!cleanText) {
        resolve({ cancelled: false });
        return;
      }

      // Небольшая пауза 40мс после cancel() устраняет пропуск речи в Chrome/Edge на Windows
      setTimeout(() => {
        if (token !== this.playbackToken) {
          resolve({ cancelled: true });
          return;
        }

        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = 'ru-RU';
        utterance.rate = Number(settings.webSpeechRate) || 1.02;
        utterance.pitch = 1.0;

        const ruVoices = getRussianWebSpeechVoices();
        let chosen = null;
        if (settings.webSpeechVoiceName) {
          chosen = ruVoices.find((v) => v.name === settings.webSpeechVoiceName)?.raw || null;
        }
        if (!chosen && ruVoices.length > 0) {
          chosen = ruVoices[0].raw;
        }
        if (chosen) {
          utterance.voice = chosen;
        }

        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          this.speaking = false;
          if (typeof onEnd === 'function') onEnd();
          resolve({
            cancelled: token !== this.playbackToken,
            voiceName: chosen?.name || 'Системный русский',
          });
        };

        utterance.onstart = () => {
          if (token !== this.playbackToken) return;
          this.speaking = true;
          if (typeof onStart === 'function') onStart();
        };
        utterance.onend = done;
        utterance.onerror = done;

        const safetyMs = Math.max(9000, cleanText.length * 145);
        setTimeout(done, safetyMs);

        window.speechSynthesis.speak(utterance);
      }, 40);
    });
  }

  async speak(text, settings = {}, callbacks = {}) {
    const cleanCheck = stripAudioTags(text);
    if (!cleanCheck) {
      return { ok: false, provider: 'none' };
    }

    this.stop();
    const token = this.playbackToken;
    const abortController = new AbortController();
    this.currentAbort = abortController;

    const preferred = settings.ttsProvider || 'elevenlabs';
    let fallbackReason = null;

    const chain = [];
    if (preferred === 'elevenlabs') {
      if (settings.elevenLabsApiKey) chain.push('elevenlabs');
      else fallbackReason = 'Не задан ключ ElevenLabs — использован резервный голос';
      if (settings.geminiApiKey) chain.push('gemini');
      chain.push('webspeech');
    } else if (preferred === 'gemini') {
      if (settings.geminiApiKey) chain.push('gemini');
      else fallbackReason = 'Не задан ключ Gemini — использован голос браузера';
      chain.push('webspeech');
    } else {
      chain.push('webspeech');
    }

    for (const provider of chain) {
      if (token !== this.playbackToken) {
        return { ok: false, cancelled: true, provider };
      }

      try {
        if (provider === 'elevenlabs') {
          const { blob, fromCache } = await synthesizeElevenLabsBlob(text, {
            apiKey: settings.elevenLabsApiKey,
            voiceId: settings.elevenLabsVoiceId,
            modelId: settings.elevenLabsModel,
            signal: abortController.signal,
          });
          const playRes = await this._playAudioBlob(blob, token, callbacks);
          return {
            ok: !playRes.cancelled,
            cancelled: Boolean(playRes.cancelled),
            provider: 'elevenlabs',
            fromCache,
            fallbackReason,
          };
        }

        if (provider === 'gemini') {
          const { blob, fromCache } = await synthesizeGeminiTtsBlob(text, {
            apiKey: settings.geminiApiKey,
            voiceName: settings.geminiTtsVoice,
            signal: abortController.signal,
          });
          const playRes = await this._playAudioBlob(blob, token, callbacks);
          return {
            ok: !playRes.cancelled,
            cancelled: Boolean(playRes.cancelled),
            provider: 'gemini',
            fromCache,
            fallbackReason,
          };
        }

        if (provider === 'webspeech') {
          const playRes = await this._speakWebSpeech(text, token, settings, callbacks);
          return {
            ok: !playRes.cancelled && !playRes.unsupported,
            cancelled: Boolean(playRes.cancelled),
            provider: 'webspeech',
            voiceName: playRes.voiceName || null,
            fromCache: false,
            fallbackReason,
          };
        }
      } catch (err) {
        if (err.name === 'AbortError' || token !== this.playbackToken) {
          return { ok: false, cancelled: true, provider };
        }
        fallbackReason = err.message;
      }
    }

    return { ok: false, provider: 'none', fallbackReason };
  }

  async testVoice(settings = {}, callbacks = {}) {
    const sampleWithTag =
      settings.ttsProvider === 'elevenlabs' &&
      (settings.elevenLabsModel === 'eleven_v4_turbo' || settings.elevenLabsModel === 'eleven_v4')
        ? '[chuckles] Привет! Я твой персональный шахматный тренер. Загружай партию, и сейчас разберём каждый острый момент!'
        : 'Привет! Я твой персональный шахматный тренер. Загружай партию, и сейчас разберём каждый острый момент!';

    return this.speak(sampleWithTag, settings, callbacks);
  }
}

export const voiceService = new VoiceService();

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createRussianSpeechRecognizer({ onInterim, onFinal, onError, onEnd } = {}) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    throw new Error('Ваш браузер не поддерживает распознавание речи (SpeechRecognition).');
  }

  const recognition = new SpeechRec();
  recognition.lang = 'ru-RU';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      const text = res[0]?.transcript || '';
      if (res.isFinal) {
        finalTranscript += text;
      } else {
        interim += text;
      }
    }
    if (interim && typeof onInterim === 'function') {
      onInterim((finalTranscript + ' ' + interim).trim());
    }
    if (finalTranscript && typeof onFinal === 'function') {
      onFinal(finalTranscript.trim());
    }
  };

  recognition.onerror = (event) => {
    const msgMap = {
      'not-allowed': 'Доступ к микрофону запрещён в браузере.',
      'no-speech': 'Речь не распознана. Попробуйте говорить чуть громче.',
      network: 'Ошибка сети при распознавании речи.',
      aborted: 'Запись остановлена.',
    };
    if (typeof onError === 'function') {
      onError(msgMap[event.error] || `Ошибка микрофона: ${event.error}`);
    }
  };

  recognition.onend = () => {
    if (typeof onEnd === 'function') {
      onEnd(finalTranscript.trim());
    }
  };

  return {
    start() {
      finalTranscript = '';
      recognition.start();
    },
    stop() {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
  };
}