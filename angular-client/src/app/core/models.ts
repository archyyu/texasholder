/**
 * Shared interfaces mirroring the backend API payloads
 * (com.archy.texasholder entities) and the Vue client's data shapes.
 */

/** Generic wrapper returned by every REST endpoint (entity/ApiResponse.java) */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  code?: string;
}

export interface User {
  uid?: number;
  id?: number;
  name?: string;
  username?: string;
  account?: string;
  email?: string;
  money?: number;
  allMoney?: number;
  [key: string]: any;
}

export interface LoginResult {
  token: string;
  user: User;
}

export interface RoomType {
  id?: number;
  roomid?: number;
  name: string;
  [key: string]: any;
}

export interface Room {
  roomid: number;
  name: string;
  roomTypeId?: number;
  roomTypeName?: string;
  maxPlayers?: number;
  sbet?: number;
  bbet?: number;
  minbuy?: number;
  maxbuy?: number;
  [key: string]: any;
}

export interface Card {
  num: number;   // 1..13 (1 = A, 11 = J, 12 = Q, 13 = K)
  tag: string;  // suit: 'D' spade, 'C' heart, 'B' club, 'A' diamond
}

export interface PlayerState {
  playerId?: number;
  uid?: number;
  playerName?: string;
  name?: string;
  seatId?: number;
  chips?: number;
  currentBet?: number;
  totalBet?: number;
  cards?: Card[];
  status?: string;
  lastAction?: string;
  lastActionTime?: string;
  [key: string]: any;
}

export interface GameState {
  roomId?: number;
  roomName?: string;
  roundNum?: number;
  roundIndex?: number;
  potAmount?: number;
  currentBetAmount?: number;
  maxBet?: number;
  gamePhase?: string;          // LOBBY, PRE_FLOP, FLOP, TURN, RIVER, SHOWDOWN ...
  currentPlayerId?: number;
  currentPlayerSeat?: number;
  countDown?: number;
  publicPukers?: Card[];
  players?: PlayerState[];
  winMap?: Record<string, number>;
  sbet?: number;
  bbet?: number;
  minbuy?: number;
  maxbuy?: number;
  [key: string]: any;
}

export interface GameEventMessage {
  type?: string;       // e.g. 'GAME_STATE_UPDATE'
  eventType?: string; // e.g. 'PLAYER_ACTION_FOLD', 'GAME_STARTED' ...
  data?: any;
  [key: string]: any;
}

export interface ChatMessage {
  id?: number;
  type?: string;
  content?: string;
  timestamp?: string;
  [key: string]: any;
}

/** Game action commands sent to POST /api/v1/game/{roomId}/action/{cmd} */
export const GameCommands = {
  LOOK: '1',
  RAISE: '2',
  CALL: '3',
  FOLD: '4',
  ALL_IN: '5',
  SITDOWN: '6',
  STANDUP: '7',
  CHECK: '8',
  START: 'sbot',
  LEAVE: '106'
} as const;
