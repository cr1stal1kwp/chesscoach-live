import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { CLASSIFICATION_META } from '../engine/stockfishService.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const ARROW_COLOR_MAP = {
  green: '#22c55e',
  red: '#ef4444',
  blue: '#38bdf8',
  amber: '#f59e0b',
  purple: '#a855f7',
};

let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Синтезирует короткие реалистичные шахматные звуки через Web Audio API (без внешних файлов).
 * type: 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'success' | 'error'
 */
export function playChessSound(type = 'move', enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = ({ freqStart, freqEnd, duration, gainPeak, wave = 'triangle', delay = 0 }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + duration);
    }
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  try {
    if (type === 'move') {
      playTone({ freqStart: 220, freqEnd: 95, duration: 0.065, gainPeak: 0.16, wave: 'triangle' });
      playTone({ freqStart: 540, freqEnd: 240, duration: 0.028, gainPeak: 0.07, wave: 'sine' });
    } else if (type === 'capture') {
      playTone({ freqStart: 170, freqEnd: 58, duration: 0.095, gainPeak: 0.24, wave: 'sawtooth' });
      playTone({ freqStart: 420, freqEnd: 130, duration: 0.055, gainPeak: 0.14, wave: 'triangle' });
    } else if (type === 'castle') {
      playTone({ freqStart: 220, freqEnd: 100, duration: 0.055, gainPeak: 0.14, wave: 'triangle', delay: 0 });
      playTone({ freqStart: 260, freqEnd: 115, duration: 0.065, gainPeak: 0.16, wave: 'triangle', delay: 0.085 });
    } else if (type === 'check') {
      playTone({ freqStart: 587, freqEnd: 587, duration: 0.11, gainPeak: 0.14, wave: 'sine', delay: 0 });
      playTone({ freqStart: 880, freqEnd: 880, duration: 0.14, gainPeak: 0.12, wave: 'triangle', delay: 0.06 });
    } else if (type === 'promote') {
      playTone({ freqStart: 440, freqEnd: 440, duration: 0.09, gainPeak: 0.12, wave: 'sine', delay: 0 });
      playTone({ freqStart: 659, freqEnd: 659, duration: 0.15, gainPeak: 0.14, wave: 'sine', delay: 0.07 });
    } else if (type === 'success') {
      playTone({ freqStart: 523.25, freqEnd: 523.25, duration: 0.1, gainPeak: 0.12, wave: 'sine', delay: 0 });
      playTone({ freqStart: 659.25, freqEnd: 659.25, duration: 0.1, gainPeak: 0.12, wave: 'sine', delay: 0.08 });
      playTone({ freqStart: 783.99, freqEnd: 783.99, duration: 0.2, gainPeak: 0.15, wave: 'sine', delay: 0.16 });
    } else if (type === 'error') {
      playTone({ freqStart: 195, freqEnd: 145, duration: 0.16, gainPeak: 0.16, wave: 'sawtooth', delay: 0 });
    }
  } catch {
    // Игнорируем ограничения автозапуска звука до первого клика
  }
}

/**
 * Определяет тип звука по объекту хода chess.js или SAN-строке.
 */
export function getSoundTypeForMove(move) {
  if (!move) return 'move';
  const san = move.san || '';
  if (san.includes('+') || san.includes('#')) return 'check';
  if (move.promotion || san.includes('=')) return 'promote';
  if (san === 'O-O' || san === 'O-O-O' || move.flags?.includes('k') || move.flags?.includes('q')) return 'castle';
  if (move.captured || san.includes('x')) return 'capture';
  return 'move';
}

/**
 * Векторная турнирная фигура Стаунтона (45x45).
 */
export function ChessPieceSvg({ type, color, className = 'w-full h-full' }) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#ffffff' : '#181a20';
  const stroke = isWhite ? '#181a20' : '#0b0c10';
  const innerStroke = isWhite ? '#181a20' : '#e2e8f0';

  if (type === 'p') {
    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {!isWhite && (
          <path
            d="M14.5 36.5h16"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity="0.55"
          />
        )}
      </svg>
    );
  }

  if (type === 'r') {
    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={innerStroke} strokeWidth="1.1" />
          {!isWhite && (
            <>
              <path d="M14 17h17M14 29.5h17M12.5 32h20M12 36h21" fill="none" stroke={innerStroke} strokeWidth="1" opacity="0.7" />
            </>
          )}
        </g>
      </svg>
    );
  }

  if (type === 'n') {
    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <g strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
            fill={fill}
            stroke={stroke}
          />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
            stroke={stroke}
          />
          <circle cx="9.5" cy="25.5" r="0.65" fill={innerStroke} stroke={innerStroke} />
          <ellipse
            cx="14.9"
            cy="15.7"
            rx="0.6"
            ry="1.4"
            transform="rotate(30 14.9 15.7)"
            fill={innerStroke}
            stroke={innerStroke}
          />
          {!isWhite && (
            <path
              d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
              fill={innerStroke}
              stroke="none"
              opacity="0.32"
            />
          )}
        </g>
      </svg>
    );
  }

  if (type === 'b') {
    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path
            d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.35"
          />
        </g>
      </svg>
    );
  }

  if (type === 'q') {
    return (
      <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="14" cy="9" r="2.5" />
          <circle cx="22.5" cy="8" r="2.5" />
          <circle cx="31" cy="9" r="2.5" />
          <circle cx="39" cy="12" r="2.5" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path
            d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.1"
          />
        </g>
      </svg>
    );
  }

  // Король ('k')
  return (
    <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
      <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="1.7" />
        <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
        <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
        <path
          d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"
          fill="none"
          stroke={innerStroke}
          strokeWidth="1.15"
        />
      </g>
    </svg>
  );
}

/**
 * Переводит клетку ('e4') в центр координат SVG (viewBox 0..800).
 */
function squareToSvgCenter(square, orientation) {
  if (!square || square.length !== 2) return null;
  const fileIdx = square.charCodeAt(0) - 97;
  const rankNum = parseInt(square[1], 10);
  if (fileIdx < 0 || fileIdx > 7 || !Number.isFinite(rankNum) || rankNum < 1 || rankNum > 8) {
    return null;
  }
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

/**
 * Полоса оценки (Eval Bar) слева от доски.
 */
function EvalBar({ evaluation, orientation }) {
  const winWhite = evaluation?.winWhite ?? 50;
  // Зажимаем визуально между 4% и 96% (кроме явного мата), чтобы обе стороны оставались видны
  const isMate = evaluation?.isMateOnBoard || (evaluation?.mateWhite !== null && evaluation?.mateWhite !== undefined);
  const clampedWhitePct = isMate ? winWhite : Math.max(4, Math.min(96, winWhite));
  const label = evaluation?.display || '0.0';
  const whiteAhead = (evaluation?.cpWhite ?? 0) >= 0;

  // Когда orientation === 'w', белые внизу; когда 'b', белые сверху
  const whiteHeight = `${clampedWhitePct}%`;

  return (
    <div
      className="relative flex-shrink-0 w-7 sm:w-8 rounded-lg overflow-hidden border border-slate-700/80 bg-[#262933] shadow-inner select-none"
      title={`Оценка Stockfish 19: ${label}`}
    >
      {/* Заливка белых */}
      <div
        className={`absolute left-0 right-0 bg-[#eceff4] transition-all duration-500 ease-out ${
          orientation === 'w' ? 'bottom-0' : 'top-0'
        }`}
        style={{ height: whiteHeight }}
      />

      {/* Центральная риска равенства 0.0 */}
      <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-emerald-500/45 pointer-events-none" />

      {/* Текстовая оценка на стороне лидирующего игрока */}
      <span
        className={`absolute left-0 right-0 text-center font-mono text-[9px] sm:text-[10px] font-bold leading-none px-0.5 pointer-events-none ${
          whiteAhead
            ? orientation === 'w'
              ? 'bottom-1.5 text-slate-900'
              : 'top-1.5 text-slate-900'
            : orientation === 'w'
            ? 'top-1.5 text-slate-100'
            : 'bottom-1.5 text-slate-100'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

export default function ChessBoard({
  fen,
  orientation = 'w',
  interactive = false,
  allowedColor = 'both', // 'w' | 'b' | 'both'
  onMove = null,
  lastMove = null, // { from, to }
  arrows = [], // [{ from, to, color: 'green'|'red'|'blue'|'amber', opacity? }]
  moveBadge = null, // { square, classification }
  evaluation = null,
  showEvalBar = true,
  shake = false,
  previewBanner = null,
  onStopPreview = null,
}) {
  const boardRef = useRef(null);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [dragState, setDragState] = useState(null);
  const [pendingPromotion, setPendingPromotion] = useState(null);

  // Разбираем позицию FEN через chess.js
  const { chess, boardMap, checkedKingSquare, turn } = useMemo(() => {
    const instance = new Chess();
    try {
      if (fen) instance.load(fen);
    } catch {
      // Фоллбэк на стартовую позицию при некорректном FEN
    }

    const map = new Map();
    const grid = instance.board();
    let kingCheckSq = null;
    const isCheck = instance.isCheck();
    const activeTurn = instance.turn();

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const sq = grid[r][c];
        if (!sq) continue;
        map.set(sq.square, { type: sq.type, color: sq.color });
        if (isCheck && sq.type === 'k' && sq.color === activeTurn) {
          kingCheckSq = sq.square;
        }
      }
    }

    return {
      chess: instance,
      boardMap: map,
      checkedKingSquare: kingCheckSq,
      turn: activeTurn,
    };
  }, [fen]);

  // При смене позиции сбрасываем выделение и перетаскивание
  useEffect(() => {
    setSelectedSquare(null);
    setDragState(null);
    setPendingPromotion(null);
  }, [fen]);

  // Легальные ходы для выбранной фигуры
  const legalMovesForSelected = useMemo(() => {
    if (!interactive || !selectedSquare) return new Map();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const byTarget = new Map();
    for (const m of moves) {
      if (!byTarget.has(m.to)) {
        byTarget.set(m.to, []);
      }
      byTarget.get(m.to).push(m);
    }
    return byTarget;
  }, [chess, interactive, selectedSquare]);

  const canMovePiece = (piece) => {
    if (!interactive || !piece) return false;
    if (piece.color !== turn) return false;
    if (allowedColor !== 'both' && piece.color !== allowedColor) return false;
    return true;
  };

  const getSquareFromPoint = (clientX, clientY) => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
    const rank = orientation === 'w' ? 8 - row : row + 1;
    return `${file}${rank}`;
  };

  const attemptMove = (from, to) => {
    const candidates = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (candidates.length === 0) return false;

    const hasPromotion = candidates.some((m) => Boolean(m.promotion));
    if (hasPromotion) {
      const piece = boardMap.get(from);
      setPendingPromotion({ from, to, color: piece?.color || turn });
      setSelectedSquare(null);
      return true;
    }

    setSelectedSquare(null);
    if (typeof onMove === 'function') {
      onMove({ from, to });
    }
    return true;
  };

  // Глобальные слушатели перетаскивания (Pointer Events)
  useEffect(() => {
    if (!dragState) return undefined;

    const handlePointerMove = (e) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const movedEnough = dragState.isDragging || Math.hypot(dx, dy) > 5;
      const hoverSquare = getSquareFromPoint(e.clientX, e.clientY);

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              currentX: e.clientX,
              currentY: e.clientY,
              isDragging: movedEnough,
              hoverSquare,
            }
          : null
      );
    };

    const handlePointerUp = (e) => {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      if (dragState.isDragging) {
        if (targetSq && targetSq !== dragState.from) {
          attemptMove(dragState.from, targetSq);
        }
      } else if (dragState.wasAlreadySelected) {
        setSelectedSquare(null);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, orientation, chess]);

  const handleSquarePointerDown = (e, square) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!interactive || pendingPromotion) return;

    // Если уже выбрана фигура и пользователь кликнул на легальную целевую клетку — сразу делаем ход
    if (selectedSquare && legalMovesForSelected.has(square)) {
      e.preventDefault();
      attemptMove(selectedSquare, square);
      return;
    }

    const piece = boardMap.get(square);
    if (canMovePiece(piece)) {
      e.preventDefault();
      const wasAlreadySelected = selectedSquare === square;
      setSelectedSquare(square);
      setDragState({
        from: square,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        isDragging: false,
        hoverSquare: square,
        wasAlreadySelected,
      });
    } else {
      setSelectedSquare(null);
    }
  };

  // Генерируем 64 клетки в порядке отрисовки (сверху вниз, слева направо)
  const squares = useMemo(() => {
    const list = [];
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const fileIdx = orientation === 'w' ? col : 7 - col;
        const rankNum = orientation === 'w' ? 8 - row : row + 1;
        const file = FILES[fileIdx];
        const square = `${file}${rankNum}`;
        const isLight = (fileIdx + rankNum) % 2 !== 0;
        list.push({
          square,
          row,
          col,
          file,
          rank: rankNum,
          isLight,
          showRankLabel: col === 0,
          showFileLabel: row === 7,
        });
      }
    }
    return list;
  }, [orientation]);

  const badgeMeta = moveBadge?.classification ? CLASSIFICATION_META[moveBadge.classification] : null;

  return (
    <div className={`flex items-stretch gap-2 sm:gap-2.5 w-full select-none chess-no-select ${shake ? 'board-shake' : ''}`}>
      {showEvalBar && <EvalBar evaluation={evaluation} orientation={orientation} />}

      <div className="relative flex-1 aspect-square rounded-xl overflow-hidden shadow-2xl border border-slate-700/80 bg-[#1a1d26]">
        {/* Основная сетка 8x8 */}
        <div
          ref={boardRef}
          className="grid grid-cols-8 grid-rows-8 w-full h-full touch-none"
        >
          {squares.map((sq) => {
            const piece = boardMap.get(sq.square);
            const isSelected = selectedSquare === sq.square;
            const isLastFrom = lastMove?.from === sq.square;
            const isLastTo = lastMove?.to === sq.square;
            const isLegalTarget = legalMovesForSelected.has(sq.square);
            const isCheckedKing = checkedKingSquare === sq.square;
            const isBeingDraggedOrigin = dragState?.isDragging && dragState.from === sq.square;
            const isDragHover = dragState?.isDragging && dragState.hoverSquare === sq.square && isLegalTarget;
            const hasBadgeHere = badgeMeta && moveBadge?.square === sq.square;
            const movable = canMovePiece(piece);

            return (
              <div
                key={sq.square}
                onPointerDown={(e) => handleSquarePointerDown(e, sq.square)}
                style={{
                  backgroundColor: sq.isLight ? 'var(--board-light)' : 'var(--board-dark)',
                }}
                className={`relative flex items-center justify-center ${
                  movable || isLegalTarget ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {/* Подсветка последнего хода */}
                {(isLastFrom || isLastTo) && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: isLastTo
                        ? 'var(--board-highlight-to)'
                        : 'var(--board-highlight-from)',
                    }}
                  />
                )}

                {/* Подсветка выбранной клетки */}
                {isSelected && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: 'var(--board-selected)' }}
                  />
                )}

                {/* Подсветка цели при перетаскивании */}
                {isDragHover && (
                  <div className="absolute inset-0 ring-4 ring-inset ring-sky-300/85 pointer-events-none" />
                )}

                {/* Красное свечение под королём под шахом */}
                {isCheckedKing && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ background: 'var(--board-check)' }}
                  />
                )}

                {/* Подписи горизонталей и вертикалей */}
                {sq.showRankLabel && (
                  <span
                    className={`absolute top-0.5 left-1 font-mono text-[9px] sm:text-[11px] font-bold leading-none pointer-events-none ${
                      sq.isLight ? 'text-[#5b7a3d]' : 'text-[#e8ecd7]'
                    }`}
                  >
                    {sq.rank}
                  </span>
                )}
                {sq.showFileLabel && (
                  <span
                    className={`absolute bottom-0.5 right-1 font-mono text-[9px] sm:text-[11px] font-bold leading-none pointer-events-none ${
                      sq.isLight ? 'text-[#5b7a3d]' : 'text-[#e8ecd7]'
                    }`}
                  >
                    {sq.file}
                  </span>
                )}

                {/* Индикатор легального хода */}
                {isLegalTarget && !piece && (
                  <div className="w-[30%] h-[30%] rounded-full bg-slate-900/28 pointer-events-none z-10" />
                )}
                {isLegalTarget && piece && (
                  <div className="absolute inset-[4%] rounded-full border-[5px] sm:border-[6px] border-slate-900/28 pointer-events-none z-10" />
                )}

                {/* Шахматная фигура */}
                {piece && (
                  <div
                    className={`relative z-10 w-[88%] h-[88%] transition-transform duration-100 ${
                      isBeingDraggedOrigin ? 'opacity-20 scale-90' : 'opacity-100'
                    }`}
                  >
                    <ChessPieceSvg type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Бейдж классификации хода (!!, !, ?, ??, ★ и др.) */}
                {hasBadgeHere && (
                  <div
                    className="absolute -top-0.5 -right-0.5 z-20 min-w-[20px] h-[20px] sm:min-w-[24px] sm:h-[24px] px-1 rounded-full flex items-center justify-center text-[10px] sm:text-[11px] font-extrabold text-slate-950 shadow-lg border-2 border-[#0f1117] pointer-events-none"
                    style={{ backgroundColor: badgeMeta.color }}
                    title={badgeMeta.label}
                  >
                    {badgeMeta.symbol}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SVG-слой цветных стрелок Stockfish 19 / тренера */}
        {Array.isArray(arrows) && arrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
            aria-hidden="true"
          >
            {arrows.map((arrow, idx) => {
              const start = squareToSvgCenter(arrow.from, orientation);
              const end = squareToSvgCenter(arrow.to, orientation);
              if (!start || !end || (start.x === end.x && start.y === end.y)) return null;

              const dx = end.x - start.x;
              const dy = end.y - start.y;
              const len = Math.hypot(dx, dy);
              const ux = dx / len;
              const uy = dy / len;

              // Сдвигаем начало слегка от центра исходной клетки и укорачиваем ствол под наконечник
              const startOffset = 18;
              const headLen = 34;
              const headHalfWidth = 22;
              const shaftWidth = 17;

              const sx = start.x + ux * startOffset;
              const sy = start.y + uy * startOffset;
              const tipX = end.x - ux * 10;
              const tipY = end.y - uy * 10;
              const baseX = tipX - ux * headLen;
              const baseY = tipY - uy * headLen;

              // Перпендикуляр для треугольного наконечника
              const px = -uy;
              const py = ux;

              const p1x = baseX + px * headHalfWidth;
              const p1y = baseY + py * headHalfWidth;
              const p2x = baseX - px * headHalfWidth;
              const p2y = baseY - py * headHalfWidth;

              const hexColor = ARROW_COLOR_MAP[arrow.color] || arrow.color || '#22c55e';
              const opacity = arrow.opacity ?? 0.82;

              return (
                <g key={`${arrow.from}-${arrow.to}-${idx}`} opacity={opacity}>
                  <line
                    x1={sx}
                    y1={sy}
                    x2={baseX + ux * 2}
                    y2={baseY + uy * 2}
                    stroke={hexColor}
                    strokeWidth={shaftWidth}
                    strokeLinecap="round"
                  />
                  <polygon points={`${tipX},${tipY} ${p1x},${p1y} ${p2x},${p2y}`} fill={hexColor} />
                </g>
              );
            })}
          </svg>
        )}

        {/* Баннер анимации PV-линии Stockfish 19 */}
        {previewBanner && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/90 border border-sky-400/50 text-sky-200 text-xs font-medium shadow-xl backdrop-blur-sm whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
            <span>{previewBanner}</span>
            {typeof onStopPreview === 'function' && (
              <button
                type="button"
                onClick={onStopPreview}
                className="ml-1 px-2 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-100 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Вернуть
              </button>
            )}
          </div>
        )}

        {/* Модальный выбор фигуры при превращении пешки */}
        {pendingPromotion && (
          <div
            className="absolute inset-0 z-40 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center"
            onClick={() => setPendingPromotion(null)}
          >
            <div
              className="bg-[#1b1f2c] border border-slate-600/80 rounded-2xl p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-xs font-semibold text-slate-300 text-center mb-3">
                Выберите фигуру для превращения
              </p>
              <div className="flex items-center gap-2.5">
                {['q', 'r', 'b', 'n'].map((promoType) => (
                  <button
                    key={promoType}
                    type="button"
                    onClick={() => {
                      const { from, to } = pendingPromotion;
                      setPendingPromotion(null);
                      if (typeof onMove === 'function') {
                        onMove({ from, to, promotion: promoType });
                      }
                    }}
                    className="w-14 h-14 p-1.5 rounded-xl bg-slate-800/90 hover:bg-emerald-500/25 border border-slate-600 hover:border-emerald-400 transition-all cursor-pointer"
                  >
                    <ChessPieceSvg type={promoType} color={pendingPromotion.color} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Плавающая фигура под курсором во время перетаскивания */}
      {dragState?.isDragging && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            left: dragState.currentX,
            top: dragState.currentY,
            width: boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 64,
            height: boardRef.current ? boardRef.current.getBoundingClientRect().height / 8 : 64,
            transform: 'translate(-50%, -50%) scale(1.12)',
          }}
        >
          <ChessPieceSvg type={dragState.piece.type} color={dragState.piece.color} />
        </div>
      )}
    </div>
  );
}