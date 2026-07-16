import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { Copy, Crown, Flag, HelpCircle, Home, Hourglass, LogOut, ShieldQuestion, Shuffle, Swords, Volume2, VolumeX } from "lucide-react";
import { legalMovesFor, type Color, type PieceType, type SerializedState, type Square } from "@hidden-chess/game-core";
import { t, type Lang } from "./i18n";
import "./styles.css";

interface RoomView {
  code: string;
  players: { nickname: string; color: Color; connected: boolean; ready: boolean; isBot: boolean }[];
  state: SerializedState;
  drawOfferBy?: Color;
}

const socket = io();
const icons: Record<string, string> = { KING: "\u2654", QUEEN: "\u2655", ROOK: "\u2656", BISHOP: "\u2657", KNIGHT: "\u2658", PAWN: "\u2659" };
const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const allTypes = ["KING", "QUEEN", "ROOK", "BISHOP", "KNIGHT", "PAWN"] as const;
type GuessBook = Record<string, PieceType[]>;

function actionId() {
  return `${Date.now()}-${crypto.randomUUID()}`;
}

function homeSquares(color: Color): Square[] {
  const ranks = color === "WHITE" ? [1, 2] : [7, 8];
  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}` as Square));
}

function App() {
  const [lang, setLang] = useState<Lang>((localStorage.getItem("lang") as Lang) || "mn");
  const [nickname, setNickname] = useState("Player One");
  const [roomCode, setRoomCode] = useState("");
  const [color, setColor] = useState<Color | null>(null);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [declareMode, setDeclareMode] = useState(false);
  const [toast, setToast] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [sound, setSound] = useState(localStorage.getItem("sound") === "on");
  const [selectedGuess, setSelectedGuess] = useState<PieceType | null>(null);
  const [guesses, setGuesses] = useState<GuessBook>({});
  const tr = t[lang];

  useEffect(() => {
    localStorage.removeItem("roomCode");
    localStorage.removeItem("reconnectToken");
    socket.on("room:created", (payload) => {
      setColor(payload.color);
      setRoomCode(payload.roomCode);
      localStorage.setItem("roomCode", payload.roomCode);
      localStorage.setItem("reconnectToken", payload.reconnectToken);
    });
    socket.on("room:joined", (payload) => {
      setColor(payload.color);
      setRoomCode(payload.roomCode);
      localStorage.setItem("roomCode", payload.roomCode);
      localStorage.setItem("reconnectToken", payload.reconnectToken);
    });
    socket.on("room:state", setRoom);
    socket.on("room:error", (payload) => setToast(payload.code));
    return () => {
      socket.off();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("lang", lang);
    localStorage.setItem("sound", sound ? "on" : "off");
  }, [lang, sound]);

  useEffect(() => {
    if (!roomCode || !color) return;
    const stored = localStorage.getItem(`hidden-chess-guesses:${roomCode}:${color}`);
    setGuesses(stored ? (JSON.parse(stored) as GuessBook) : {});
  }, [roomCode, color]);

  useEffect(() => {
    if (!roomCode || !color) return;
    localStorage.setItem(`hidden-chess-guesses:${roomCode}:${color}`, JSON.stringify(guesses));
  }, [guesses, roomCode, color]);

  const state = room?.state;
  const selectedPiece = state?.pieces.find((piece) => piece.id === selected);
  const ownSetupComplete =
    state?.pieces.filter((piece) => piece.color === color && homeSquares(color).includes(piece.square)).length === 16;
  const activePlayer = room?.players.find((player) => player.color === state?.turn);
  const me = room?.players.find((player) => player.color === color);
  const legal = useMemo(() => {
    if (!state || !selected || !color) return [];
    return legalMovesFor(
      state.pieces.map((piece) => ({
        id: piece.id,
        publicId: piece.publicId,
        color: piece.color,
        type: piece.ownType || piece.publicReveal || "PAWN",
        square: piece.square,
        alive: piece.alive,
        moveCount: piece.moveCount
      })),
      selected,
      color
    );
  }, [state, selected, color]);
  function create(bot = false) {
    socket.emit(bot ? "room:create-bot" : "room:create", { nickname });
  }

  function join() {
    socket.emit("room:join", { roomCode: roomCode.toUpperCase(), nickname });
  }

  function ready() {
    socket.emit("setup:ready", { roomCode, actionId: actionId() });
  }

  function randomize() {
    socket.emit("setup:randomize", { roomCode, actionId: actionId() });
  }

  function setupPlace(targetSquare: Square, targetPieceId?: string) {
    if (!state || !color || state.phase !== "SETUP" || !selected) return;
    const selectedPieceForSetup = state.pieces.find((piece) => piece.id === selected);
    if (!selectedPieceForSetup || selectedPieceForSetup.color !== color) return;
    if (!homeSquares(color).includes(targetSquare)) {
      setToast("HOME_ZONE_ONLY");
      return;
    }
    const ownPieces = state.pieces.filter((piece) => piece.color === color);
    const targetPiece = targetPieceId ? ownPieces.find((piece) => piece.id === targetPieceId) : undefined;
    if (targetPieceId && !targetPiece) return;
    const placements = Object.fromEntries(ownPieces.map((piece) => [piece.id, piece.square])) as Record<string, Square>;
    placements[selectedPieceForSetup.id] = targetSquare;
    if (targetPiece && targetPiece.id !== selectedPieceForSetup.id) placements[targetPiece.id] = selectedPieceForSetup.square;
    socket.emit("setup:update", { roomCode, actionId: actionId(), placements });
    setSelected(targetPiece?.id === selectedPieceForSetup.id ? selected : null);
  }

  function move(to: Square) {
    if (!selected || !state || state.phase !== "PLAYING_MOVE") return;
    socket.emit("game:move", { roomCode, actionId: actionId(), pieceId: selected, to });
    setSelected(null);
  }

  function addGuess(pieceId: string, type: PieceType) {
    const piece = state?.pieces.find((entry) => entry.id === pieceId);
    if (!piece || !color || piece.color === color) return;
    setGuesses((current) => {
      const existing = current[piece.publicId] ?? [];
      const next = existing.includes(type) ? existing.filter((entry) => entry !== type) : [...existing, type];
      return { ...current, [piece.publicId]: next };
    });
    setSelected(pieceId);
  }

  function clearGuess(piecePublicId: string) {
    setGuesses((current) => {
      const next = { ...current };
      delete next[piecePublicId];
      return next;
    });
  }

  function returnToLanding() {
    if (roomCode) socket.emit("room:leave", { roomCode, actionId: actionId() });
    localStorage.removeItem("roomCode");
    localStorage.removeItem("reconnectToken");
    setRoom(null);
    setColor(null);
    setRoomCode("");
    setSelected(null);
    setDeclareMode(false);
    setSelectedGuess(null);
    setGuesses({});
  }

  function clickPiece(id: string) {
    const piece = state?.pieces.find((entry) => entry.id === id);
    if (!piece || !color) return;
    if (state?.phase === "SETUP") {
      if (selected && piece.color === color) {
        setupPlace(piece.square, piece.id);
        return;
      }
      if (piece.color === color) setSelected(id);
      return;
    }
    if (declareMode && state?.declare?.eligibleTargetIds.includes(id)) {
      socket.emit("game:declare-check", { roomCode, actionId: actionId(), targetId: id });
      setDeclareMode(false);
      return;
    }
    if (selectedGuess && piece.color !== color) {
      addGuess(id, selectedGuess);
      return;
    }
    if (selected && selectedPiece?.color === color && piece.color !== color && state?.phase === "PLAYING_MOVE") {
      move(piece.square);
      return;
    }
    if (piece.color === color) setSelected(id);
    else setSelected(id);
  }

  if (!room || !state || !color) {
    return (
      <main className="app landing">
        <section className="hero-shell">
          <div className="hero-copy">
            <div className="brandmark"><Crown size={54} /> ?</div>
            <p className="eyebrow">Hidden information chess</p>
            <h1>{tr.title}</h1>
            <p>{tr.subtitle}</p>
            <div className="hero-stats">
              <span><ShieldQuestion size={16} /> Hidden identities</span>
              <span><Swords size={16} /> Declare Check</span>
              <span><Hourglass size={16} /> 12s decision window</span>
            </div>
          </div>
          <div className="panel auth command-panel">
            <label>{tr.nickname}<input value={nickname} onChange={(event) => setNickname(event.target.value)} aria-label={tr.nickname} /></label>
            <button className="primary-action" onClick={() => create(false)}>{tr.create}</button>
            <button className="secondary-action" onClick={() => create(true)}>{tr.practice}</button>
            <div className="joinline">
              <input value={roomCode} onChange={(event) => setRoomCode(event.target.value)} aria-label={tr.roomCode} placeholder={tr.roomCode} />
              <button onClick={join}>{tr.join}</button>
            </div>
            <button className="ghost" onClick={() => setShowRules(true)}>
              <HelpCircle size={18} /> {tr.how}
            </button>
            <select value={lang} onChange={(event) => setLang(event.target.value as Lang)} aria-label="Language">
              <option value="mn">Монгол</option>
              <option value="en">English</option>
            </select>
          </div>
        </section>
        {showRules && <Modal title={tr.how} onClose={() => setShowRules(false)}>{tr.rules}</Modal>}
      </main>
    );
  }

  return (
    <main className="app">
      <header className="topbar">
        <strong><Crown size={20} /> {tr.title}</strong>
        <span className="code">{room.code}</span>
        <button onClick={() => navigator.clipboard.writeText(room.code).then(() => setToast(tr.copied))} aria-label="copy">
          <Copy size={18} />
        </button>
        <button className="ghost compact-action" onClick={returnToLanding} aria-label={tr.backToMenu}>
          <Home size={18} /> {tr.backToMenu}
        </button>
        <button onClick={() => setSound(!sound)} aria-label={tr.sound}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
        <select value={lang} onChange={(event) => setLang(event.target.value as Lang)}><option value="mn">MN</option><option value="en">EN</option></select>
      </header>
      {state.phase === "SETUP" || state.phase === "WAITING_FOR_PLAYERS" ? (
        <section className="setup-layout">
          <aside className="panel">
            <div className="panel-heading">
              <span className="pill">SETUP</span>
              <h2>{state.phase === "WAITING_FOR_PLAYERS" ? tr.waiting : tr.setup}</h2>
              <p>{tr.setupHint}</p>
            </div>
            <PlayerList room={room} />
            <SetupTray state={state} color={color} selected={selected} onPick={setSelected} />
            <div className="actions">
              <button onClick={randomize}><Shuffle size={18} /> {tr.randomize}</button>
              <button className="primary-action" disabled={state.phase !== "SETUP" || !ownSetupComplete || me?.ready} onClick={ready}>{tr.ready}</button>
              <button className="ghost" onClick={returnToLanding}><LogOut size={18} /> {tr.backToMenu}</button>
            </div>
            {selectedPiece && <p className="hint">{tr.selected}: {selectedPiece.publicId} {selectedPiece.ownType}</p>}
          </aside>
          <Board state={state} color={color} selected={selected} legal={[]} declareMode={false} setupMode guesses={guesses} selectedGuess={selectedGuess} onSquare={setupPlace} onPiece={clickPiece} onDropGuess={addGuess} />
        </section>
      ) : (
        <section className="game-layout">
          <aside className="panel side">
            <div className="panel-heading">
              <span className="pill">{state.phase}</span>
              <h2>{activePlayer?.nickname ?? state.turn}</h2>
              <p>{tr.turn}: {state.turn}</p>
            </div>
            <PlayerList room={room} />
            <button className="ghost" onClick={returnToLanding}><Home size={18} /> {tr.backToMenu}</button>
            <button onClick={() => socket.emit("game:resign", { roomCode, actionId: actionId() })}><Flag size={18} /> {tr.resign}</button>
            {state.phase === "DECLARE_WINDOW" && state.declare?.by === color && (
              <div className="declare declare-live">
                <b>{tr.declareReady}</b>
                <p>{tr.declareHint}</p>
                <button onClick={() => setDeclareMode(true)}>{tr.declare}</button>
                <button onClick={() => socket.emit("game:end-declare-window", { roomCode, actionId: actionId() })}>{tr.endTurn}</button>
              </div>
            )}
            {state.phase === "DECLARE_WINDOW" && state.declare?.by !== color && (
              <div className="declare waiting-window">
                <Hourglass size={20} />
                <b>{tr.opponentDeclaring}</b>
              </div>
            )}
          </aside>
          <Board state={state} color={color} selected={selected} legal={legal} declareMode={declareMode} guesses={guesses} selectedGuess={selectedGuess} onSquare={move} onPiece={clickPiece} onDropGuess={addGuess} />
          <aside className="panel side">
            <GuessPanel
              state={state}
              color={color}
              guesses={guesses}
              selected={selectedPiece ?? undefined}
              selectedGuess={selectedGuess}
              onSelectGuess={setSelectedGuess}
              onApplyGuess={addGuess}
              onClearGuess={clearGuess}
              tr={tr}
            />
            <MoveLog state={state} />
          </aside>
        </section>
      )}
      {state.phase === "GAME_OVER" && <Modal title={tr.gameOver} actionLabel={tr.backToMenu} onClose={returnToLanding}>Winner: {state.winner} - {state.winReason}</Modal>}
      {toast && <div className="toast" onAnimationEnd={() => setToast("")}>{toast}</div>}
    </main>
  );
}

function Board(props: {
  state: SerializedState;
  color: Color;
  selected: string | null;
  legal: Square[];
  declareMode: boolean;
  setupMode?: boolean;
  guesses?: GuessBook;
  selectedGuess?: PieceType | null | undefined;
  onSquare: (square: Square) => void;
  onPiece: (id: string) => void;
  onDropGuess?: (pieceId: string, type: PieceType) => void;
}) {
  const ranks = props.color === "WHITE" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const orderedFiles = props.color === "WHITE" ? files : [...files].reverse();
  return (
    <div className="board-wrap" role="grid" aria-label="Hidden chess board">
      {ranks.flatMap((rank) =>
        orderedFiles.map((file) => {
          const square = `${file}${rank}` as Square;
          const piece = props.state.pieces.find((entry) => entry.alive && entry.square === square);
          const isLegal = props.legal.includes(square);
          const eligible = props.declareMode && piece && props.state.declare?.eligibleTargetIds.includes(piece.id);
          const isHome = props.setupMode && homeSquares(props.color).includes(square);
          const pieceGuesses = piece ? props.guesses?.[piece.publicId] ?? [] : [];
          return (
            <button
              key={square}
              className={`square ${(rank + files.indexOf(file)) % 2 ? "dark" : "light"} ${isLegal ? "legal" : ""} ${eligible ? "eligible" : ""} ${isHome ? "home" : ""} ${props.selected === piece?.id ? "selected" : ""}`}
              onClick={() => (piece ? props.onPiece(piece.id) : props.onSquare(square))}
              onDragOver={(event) => {
                if (piece && piece.color !== props.color) event.preventDefault();
              }}
              onDrop={(event) => {
                const type = event.dataTransfer.getData("text/piece-type") as PieceType;
                if (piece && piece.color !== props.color && allTypes.includes(type)) props.onDropGuess?.(piece.id, type);
              }}
              aria-label={`${square} ${piece?.publicId ?? "empty"}`}
            >
              <span className="coord">{square}</span>
              {piece && <Piece piece={piece} own={piece.color === props.color} guesses={pieceGuesses} />}
            </button>
          );
        })
      )}
    </div>
  );
}

function Piece({
  piece,
  own,
  guesses
}: {
  piece: SerializedState["pieces"][number];
  own: boolean;
  guesses?: PieceType[];
}) {
  const label = own || piece.ownType ? icons[piece.ownType || "PAWN"] : piece.publicReveal ? icons[piece.publicReveal] : "?";
  return (
    <span className={`piece ${own ? "own" : "hidden"}`} data-public-id={piece.publicId}>
      <span className="piece-face">{label}</span>
      {!own && guesses && guesses.length > 0 && (
        <span className="guess-stack">
          {guesses.slice(0, 3).map((guess) => (
            <i key={guess}>{icons[guess]}</i>
          ))}
        </span>
      )}
    </span>
  );
}

function SetupTray({
  state,
  color,
  selected,
  onPick
}: {
  state: SerializedState;
  color: Color;
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const own = state.pieces.filter((piece) => piece.color === color);
  return (
    <div className="setup-tray" aria-label="setup pieces">
      {allTypes.map((type) => {
        const pieces = own.filter((piece) => piece.ownType === type);
        return (
          <div className="tray-row" key={type}>
            <span>{icons[type]} {type}</span>
            <div>
              {pieces.map((piece) => (
                <button
                  className={`mini-piece ${selected === piece.id ? "selected-mini" : ""}`}
                  key={piece.id}
                  onClick={() => onPick(piece.id)}
                  aria-label={`${piece.publicId} ${type}`}
                >
                  {piece.publicId}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PlayerList({ room }: { room: RoomView }) {
  return <div className="players">{room.players.map((player) => <div className="player" key={player.color}><b>{player.nickname}</b><span>{player.color} / {player.connected ? "online" : "offline"} / {player.ready ? "ready" : "setup"}</span></div>)}</div>;
}

function MoveLog({ state }: { state: SerializedState }) {
  return <ol className="moves">{state.moves.map((move, index) => <li key={index}>{move.moveNo}. {move.publicId}: {move.from} -&gt; {move.to}{move.capturePublicId ? ` x ${move.capturePublicId}` : ""}{move.promotion ? " = Q" : ""}{move.declaration ? ` / ${move.declaration}` : ""}</li>)}</ol>;
}

function GuessPanel({
  state,
  color,
  guesses,
  selected,
  selectedGuess,
  onSelectGuess,
  onApplyGuess,
  onClearGuess,
  tr
}: {
  state: SerializedState;
  color: Color;
  guesses: GuessBook;
  selected?: SerializedState["pieces"][number] | undefined;
  selectedGuess: PieceType | null;
  onSelectGuess: (type: PieceType | null) => void;
  onApplyGuess: (pieceId: string, type: PieceType) => void;
  onClearGuess: (publicId: string) => void;
  tr: (typeof t)[Lang];
}) {
  const enemyPieces = state.pieces.filter((piece) => piece.color !== color && piece.alive);
  const selectedEnemy = selected?.color !== color ? selected : undefined;
  return (
    <div className="guess-panel">
      <div className="panel-heading">
        <span className="pill">NOTES</span>
        <h2>{tr.manualNotes}</h2>
        <p>{tr.manualNotesHint}</p>
      </div>
      <div className="guess-palette">
        {allTypes.map((type) => (
          <button
            key={type}
            draggable
            className={`guess-tool ${selectedGuess === type ? "guess-tool-active" : ""}`}
            onClick={() => onSelectGuess(selectedGuess === type ? null : type)}
            onDragStart={(event) => event.dataTransfer.setData("text/piece-type", type)}
            aria-label={`${tr.markAs} ${type}`}
          >
            <span>{icons[type]}</span>
            <small>{type}</small>
          </button>
        ))}
      </div>
      {selectedEnemy && (
        <div className="selected-enemy">
          <b>{tr.selectedEnemy}</b>
          <span>{selectedEnemy.square}</span>
          <div className="quick-markers">
            {allTypes.map((type) => (
              <button key={type} onClick={() => onApplyGuess(selectedEnemy.id, type)}>{icons[type]}</button>
            ))}
          </div>
          <button className="ghost" onClick={() => onClearGuess(selectedEnemy.publicId)}>{tr.clearNotes}</button>
        </div>
      )}
      <div className="enemy-note-list">
        {enemyPieces
          .filter((piece) => (guesses[piece.publicId] ?? []).length > 0)
          .map((piece) => (
            <button key={piece.id} className="note-row" onClick={() => onSelectGuess(null)}>
              <span>{piece.square}</span>
              <strong>{(guesses[piece.publicId] ?? []).map((guess) => icons[guess]).join(" ")}</strong>
            </button>
          ))}
      </div>
    </div>
  );
}

function Modal({ title, children, actionLabel = "OK", onClose }: { title: string; children: React.ReactNode; actionLabel?: string; onClose: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal"><h2>{title}</h2><p>{children}</p><button onClick={onClose}>{actionLabel}</button></div></div>;
}

createRoot(document.getElementById("root")!).render(<App />);
