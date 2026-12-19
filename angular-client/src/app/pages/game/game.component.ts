import { Component, OnDestroy, OnInit, inject, signal, computed, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { GameService } from '../../core/services/game.service';
import { WebSocketService } from '../../core/services/websocket.service';
import { GameEventMessage, GameState, PlayerState, User } from '../../core/models';

interface Seat {
  id: number;
  top: string;
  left: string;
}

type PlayerStatus = 'spectator' | 'sitting' | 'playing';

/**
 * Game page — port of vue-client/src/pages/GamePage.vue.
 *
 * Shows the poker table with 8 seats, community cards, the player's hand,
 * action buttons (fold/check/call/raise/all-in/look/sit-down/stand-up/start),
 * a game log, and turn countdown. State comes from REST polling every 10s
 * plus real-time STOMP/WebSocket updates on /topic/game.{roomId}.events and
 * /topic/game.{roomId}.state.
 */
@Component({
  selector: 'app-game',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './game.component.html',
  styleUrl: './game.component.css'
})
export class GameComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly authService = inject(AuthService);
  readonly gameService = inject(GameService);
  private readonly ws = inject(WebSocketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  @ViewChild('logContainer') private logContainer?: ElementRef<HTMLDivElement>;

  readonly loading = signal(false);
  readonly error = signal('');
  readonly gameState = signal<GameState | null>(null);
  readonly player = signal<(User & PlayerState) | null>(null);
  readonly showRaiseInput = signal(false);
  readonly gameLog = signal<string[]>([]);
  readonly playerSeatId = signal<number | null>(null);
  readonly playerStatus = signal<PlayerStatus>('spectator');
  readonly showBuyInModal = signal(false);
  readonly showSeatSelection = signal(false);
  readonly localCountDown = signal(0);
  /** seatId -> player state (replaces the Vue `seatPlayerMap` reactive Map) */
  readonly seatPlayerMap = signal<Record<number, PlayerState>>({});

  raiseAmount = 0;
  buyInAmount = 1000;

  readonly isConnected = this.ws.isConnected;

  /** The 8 seats and their positions around the table (12 o'clock first, clockwise). */
  readonly seats: Seat[] = [
    { id: 1, top: '10%', left: '50%' },
    { id: 2, top: '20%', left: '75%' },
    { id: 3, top: '50%', left: '90%' },
    { id: 4, top: '75%', left: '75%' },
    { id: 5, top: '90%', left: '50%' },
    { id: 6, top: '75%', left: '25%' },
    { id: 7, top: '50%', left: '10%' },
    { id: 8, top: '20%', left: '25%' }
  ];

  private roomId = '';
  private gameStateInterval: ReturnType<typeof setInterval> | null = null;
  private localTimerInterval: ReturnType<typeof setInterval> | null = null;
  private wsEventsSubId: string | null = null;
  private wsStateSubId: string | null = null;

  // ---- Computed state (replaces the Vue computed() properties) ----------

  readonly isPlayerTurn = computed(() => {
    const gs = this.gameState();
    const p = this.player();
    return !!gs && !!p && gs.currentPlayerId === this.userId(p);
  });

  readonly currentPlayer = computed<PlayerState | null>(() => {
    const gs = this.gameState();
    const p = this.player();
    if (!gs || !p) return null;
    const uid = this.userId(p);
    return gs.players?.find((pl) => pl.playerId === uid) ?? null;
  });

  readonly callAmount = computed(() => {
    const gs = this.gameState();
    const cp = this.currentPlayer();
    if (!gs || !cp) return 0;
    // maxBet is the current bet to match, currentBet is the player's bet this round
    return Math.max(0, (gs.maxBet ?? 0) - (cp.currentBet ?? 0));
  });

  readonly isGameInProgress = computed(() => {
    const gs = this.gameState();
    return !!gs && !!gs.gamePhase && gs.gamePhase !== 'LOBBY';
  });

  readonly winners = computed(() => {
    const gs = this.gameState();
    if (!gs || !gs.winMap) return [];
    return Object.entries(gs.winMap)
      .filter(([, amount]) => amount > 0)
      .map(([seatId, winAmount]) => {
        const sId = parseInt(seatId, 10);
        const pl = gs.players?.find((p) => p.seatId === sId);
        return {
          seatId: sId,
          winAmount,
          playerName: pl?.playerName ?? `Seat ${sId}`
        };
      })
      .sort((a, b) => b.winAmount - a.winAmount);
  });

  readonly canSitDown = computed(() => true);

  readonly canStandUp = computed(
    () => this.playerStatus() === 'sitting' && !this.isGameInProgress()
  );

  readonly canJoinGame = computed(
    () => this.playerStatus() === 'sitting' && !this.isGameInProgress()
  );

  /** Empty community-card slots needed to always render 5 cards. */
  readonly emptyCardSlots = computed(() => {
    const count = this.gameState()?.publicPukers?.length ?? 0;
    return Array.from({ length: Math.max(0, 5 - count) }, (_, i) => i);
  });

  /** Community cards (never undefined, for template iteration). */
  readonly communityCards = computed(() => this.gameState()?.publicPukers ?? []);

  /** The current player's hole cards (never undefined, for template iteration). */
  readonly playerCards = computed(() => this.currentPlayer()?.cards ?? []);

  // ---- Lifecycle ---------------------------------------------------------

  ngOnInit(): void {
    this.roomId = this.route.snapshot.paramMap.get('roomId') ?? '';
    this.loadGameState();
    this.gameStateInterval = setInterval(() => this.loadGameState(), 10000);
    void this.setupWebSocket();
  }

  ngOnDestroy(): void {
    if (this.gameStateInterval) {
      clearInterval(this.gameStateInterval);
      this.gameStateInterval = null;
    }
    this.stopLocalTimer();
    this.cleanupWebSocket();
  }

  // ---- State loading ------------------------------------------------------

  loadGameState(): void {
    if (this.loading()) return;

    if (!this.gameState()) {
      this.loading.set(true);
    }
    this.error.set('');

    const user = this.authService.user();
    if (!user) {
      // The backend's /api/v1/user/info requires a uid param, and without a
      // cached user we have none — same effective behavior as the Vue client.
      this.error.set('Not authenticated - please login first');
      this.loading.set(false);
      this.router.navigate(['/login']);
      return;
    }

    this.player.set(user);
    this.gameService.setUser(user);

    this.api.getRoomInfo(this.roomId).subscribe({
      next: (response) => {
        if (response?.success && response.data) {
          const state = response.data;
          this.gameState.set(state);
          this.updateSeatPlayerMap();

          this.gameService.setRoomFromGameState(state);

          const cp = state.players?.find((p) => p.playerId === this.userId(user));
          if (cp) {
            this.player.set({ ...user, ...cp });
            this.playerSeatId.set(cp.seatId ?? null);
            this.playerStatus.set((cp.seatId ?? -1) >= 0 ? 'sitting' : 'spectator');
            if (this.playerStatus() === 'sitting' && this.isGameInProgress()) {
              this.playerStatus.set('playing');
            }
          } else {
            this.playerStatus.set('spectator');
          }

          this.addGameLog(`Game state updated - ${state.gamePhase || 'LOBBY'} phase`);

          if (state.currentPlayerId) {
            this.startLocalTimer(state.countDown ?? 0);
          }
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load game state: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  private userId(user: User | (User & PlayerState)): number | undefined {
    return user.uid ?? user.id ?? user.playerId;
  }

  private updateSeatPlayerMap(): void {
    const map: Record<number, PlayerState> = {};
    this.gameState()?.players?.forEach((p) => {
      if (p.seatId !== undefined && p.seatId !== null) {
        map[p.seatId] = { ...p };
      }
    });
    this.seatPlayerMap.set(map);
  }

  // ---- Game log ------------------------------------------------------------

  addGameLog(message: string): void {
    this.gameLog.update((log) => {
      const next = [...log, message];
      return next.length > 50 ? next.slice(-50) : next;
    });

    // Scroll to bottom after the DOM updates
    setTimeout(() => {
      const el = this.logContainer?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }

  // ---- WebSocket -----------------------------------------------------------

  private async setupWebSocket(): Promise<void> {
    if (!this.authService.user()) {
      console.log('WebSocket: User not authenticated, skipping connection');
      return;
    }

    try {
      await this.ws.connect();

      this.wsEventsSubId = this.ws.subscribeToGameRoom(this.roomId, (msg) =>
        this.handleWebSocketMessage(msg)
      );
      this.wsStateSubId = this.ws.subscribeToGameState(this.roomId, (msg) =>
        this.handleWebSocketStateUpdate(msg)
      );

      this.addGameLog('WebSocket connected - real-time updates enabled');
    } catch (error) {
      console.error('WebSocket setup failed:', error);
      this.addGameLog('WebSocket connection failed - using polling only');
    }
  }

  private cleanupWebSocket(): void {
    this.ws.unsubscribe(this.wsEventsSubId);
    this.ws.unsubscribe(this.wsStateSubId);
    this.wsEventsSubId = null;
    this.wsStateSubId = null;
    this.ws.disconnect();
  }

  private handleWebSocketMessage(message: GameEventMessage): void {
    try {
      console.log('WebSocket event received:', message);

      if (message.type === 'GAME_STATE_UPDATE') {
        this.handleWebSocketStateUpdate(message);
        return;
      }

      switch (message.eventType) {
        case 'PLAYER_ACTION_FOLD':
        case 'PLAYER_ACTION_CHECK':
        case 'PLAYER_ACTION_CALL':
        case 'PLAYER_ACTION_RAISE':
        case 'PLAYER_ACTION_ALL_IN':
        case 'PLAYER_ACTION_LOOK':
        case 'PLAYER_ACTION_SITDOWN':
        case 'PLAYER_ACTION_STANDUP':
        case 'PLAYER_ACTION_START':
          this.handlePlayerActionMessage(message);
          break;

        case 'GAME_STARTED':
        case 'GAME_ENDED':
        case 'ROUND_STARTED':
        case 'ROUND_ENDED':
          this.handleGameStateMessage(message);
          break;

        default:
          console.log('Unknown WebSocket message type:', message.eventType);
          if (message.eventType) {
            this.addGameLog(`Game event: ${message.eventType}`);
          }
      }
    } catch (error) {
      console.error('Error handling WebSocket message:', error);
    }
  }

  private handleWebSocketStateUpdate(message: GameEventMessage): void {
    try {
      if (message && message.type === 'GAME_STATE_UPDATE' && message.data) {
        console.log('Direct Game State Update received');

        const state = message.data as GameState;
        this.gameState.set(state);
        this.updateSeatPlayerMap();

        const user = this.player();
        const cp = state.players?.find((p) => p.playerId === this.userId(user ?? {}));
        if (cp && user) {
          this.player.set({ ...user, ...cp });
          this.playerSeatId.set(cp.seatId ?? null);
          this.playerStatus.set((cp.seatId ?? -1) >= 0 ? 'sitting' : 'spectator');
          if (this.playerStatus() === 'sitting' && this.isGameInProgress()) {
            this.playerStatus.set('playing');
          }
        }

        this.addGameLog(`Game state updated via WebSocket - ${state.gamePhase || 'LOBBY'} phase`);

        if (state.currentPlayerId) {
          this.startLocalTimer(state.countDown ?? 0);
        }
      }
    } catch (error) {
      console.error('Error updating game state from WebSocket:', error);
    }
  }

  private handlePlayerActionMessage(message: GameEventMessage): void {
    try {
      if (!message || !message.data) {
        console.error('Invalid WebSocket message format:', message);
        return;
      }

      const data = message.data;
      const seatId: number | undefined = data.seatId;
      const playerName: string = data.playerName ?? `Player ${seatId ?? 'unknown'}`;
      const actionType = (message.eventType ?? '').replace('PLAYER_ACTION_', '').toLowerCase();

      if (seatId) {
        const stateUpdates: Partial<PlayerState> = {
          name: data.playerName,
          chips: data.chips,
          lastAction: actionType,
          lastActionTime: new Date().toISOString()
        };

        // For betting actions, deduct the amount from the known chips
        if (['call', 'raise', 'all_in'].includes(actionType) && data.amount) {
          const pState = this.getPlayerState(seatId);
          if (pState) {
            stateUpdates.chips = (pState.chips ?? 0) - data.amount;
          }
        }

        this.updatePlayerState(seatId, stateUpdates);
      }

      let actionText = '';
      switch (actionType) {
        case 'fold':
          actionText = 'folded';
          break;
        case 'check':
          actionText = 'checked';
          break;
        case 'call':
          actionText = `called (${data.amount ?? this.gameState()?.currentBetAmount ?? 0} chips)`;
          break;
        case 'raise':
          actionText = `raised to ${data.amount ?? 0} chips`;
          break;
        case 'all_in':
          actionText = 'went all-in';
          break;
        case 'look':
          actionText = 'looked at cards';
          break;
        case 'sitdown':
          actionText = `sat down at seat ${seatId ?? 'unknown'}`;
          if (seatId && data.playerId) {
            this.updatePlayerState(seatId, {
              playerId: data.playerId,
              playerName: data.playerName,
              chips: data.chips ?? this.buyInAmount,
              seatId,
              status: 'sitting'
            });
          }
          break;
        case 'standup':
          actionText = 'stood up from the table';
          if (seatId) {
            this.seatPlayerMap.update((map) => {
              const next = { ...map };
              delete next[seatId];
              return next;
            });
          }
          break;
        case 'start':
          actionText = 'started the game';
          break;
        default:
          actionText = `performed action: ${actionType}`;
      }

      this.addGameLog(`${playerName} ${actionText}`);
    } catch (error) {
      console.error('Error handling player action message:', error);
      this.addGameLog('Received a game event');
    }
  }

  private handleGameStateMessage(message: GameEventMessage): void {
    try {
      if (!message) {
        console.error('Invalid game state message:', message);
        return;
      }

      switch (message.eventType) {
        case 'GAME_STARTED':
          this.addGameLog('Game started!');
          break;
        case 'GAME_ENDED':
          this.addGameLog('Game ended!');
          break;
        case 'ROUND_STARTED':
          this.addGameLog(`Round ${message.data?.roundNumber ?? 'new'} started`);
          break;
        case 'ROUND_ENDED':
          this.addGameLog(`Round ${message.data?.roundNumber ?? 'current'} ended`);
          break;
        default:
          this.addGameLog(`Game state event: ${message.eventType}`);
      }
    } catch (error) {
      console.error('Error handling game state message:', error);
    }
  }

  // ---- Turn countdown timer -------------------------------------------------

  private startLocalTimer(initialSeconds: number): void {
    this.stopLocalTimer();
    this.localCountDown.set(initialSeconds);

    this.localTimerInterval = setInterval(() => {
      const current = this.localCountDown();
      if (current > 0) {
        this.localCountDown.set(current - 1);
      } else {
        this.stopLocalTimer();
      }
    }, 1000);
  }

  private stopLocalTimer(): void {
    if (this.localTimerInterval) {
      clearInterval(this.localTimerInterval);
      this.localTimerInterval = null;
    }
  }

  // ---- Player actions --------------------------------------------------------

  performAction(action: string, onSuccess?: () => void): void {
    this.loading.set(true);
    this.error.set('');

    if (action === 'RAISE') {
      this.showRaiseInput.set(true);
      this.loading.set(false);
      return;
    }

    const commandMap: Record<string, string> = {
      FOLD: '4',
      CHECK: '8',
      CALL: '3',
      RAISE: '2',
      ALL_IN: '5',
      LOOK: '1',
      SITDOWN: '6',
      STANDUP: '7',
      START: 'sbot',
      LEAVE: '106'
    };

    const cmd = commandMap[action];
    const params: Record<string, any> = {};

    if (action === 'SITDOWN') {
      params['sid'] = this.playerSeatId();
      params['cb'] = this.buyInAmount;
    }

    this.api.gameAction(this.roomId, cmd, params).subscribe({
      next: (response) => {
        if (response?.success) {
          const actionTextMap: Record<string, string> = {
            FOLD: 'folded',
            CHECK: 'checked',
            CALL: `called (${this.gameState()?.currentBetAmount ?? 0} chips)`,
            ALL_IN: 'went all-in',
            LOOK: 'looked at cards',
            SITDOWN: `sat down at seat ${this.playerSeatId()} with ${this.buyInAmount} chips`,
            STANDUP: 'stood up from the table',
            START: 'started the game'
          };

          this.addGameLog(`You ${actionTextMap[action] ?? action}`);

          if (action === 'SITDOWN') {
            this.playerStatus.set('sitting');
            this.showBuyInModal.set(false);
          } else if (action === 'STANDUP') {
            this.playerStatus.set('spectator');
            this.playerSeatId.set(null);
          } else if (action === 'START') {
            this.playerStatus.set('playing');
          }

          // Stop the turn timer after an action (the turn is over)
          if (['FOLD', 'CHECK', 'CALL', 'RAISE', 'ALL_IN', 'LOOK'].includes(action)) {
            this.stopLocalTimer();
            this.localCountDown.set(0);
          }

          this.loading.set(false);
          onSuccess?.();
          this.loadGameState();
        } else {
          this.error.set('Failed to perform action: ' + (response?.message || 'Unknown error'));
          this.loading.set(false);
        }
      },
      error: (err) => {
        this.error.set('Failed to perform action: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  startGame(): void {
    this.performAction('START');
  }

  leaveRoomNow(): void {
    this.performAction('LEAVE', () => {
      this.gameService.clearRoom();
      this.router.navigate(['/rooms']);
    });
  }

  confirmRaise(): void {
    const amount = parseInt(String(this.raiseAmount), 10);
    if (isNaN(amount) || amount <= 0) {
      this.error.set('Please enter a valid raise amount');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.api.gameAction(this.roomId, '2', { cb: amount.toString() }).subscribe({
      next: (response) => {
        if (response?.success) {
          this.addGameLog(`You raised to ${amount} chips`);
          this.showRaiseInput.set(false);
          this.raiseAmount = 0;

          this.stopLocalTimer();
          this.localCountDown.set(0);

          this.loading.set(false);
          this.loadGameState();
        } else {
          this.error.set('Failed to raise: ' + (response?.message || 'Unknown error'));
          this.loading.set(false);
        }
      },
      error: (err) => {
        this.error.set('Failed to raise: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  cancelRaise(): void {
    this.showRaiseInput.set(false);
    this.raiseAmount = 0;
  }

  // ---- Seat helpers -----------------------------------------------------------

  onSeatClick(seatId: number): void {
    if (!this.isSeatOccupied(seatId)) {
      this.selectSeat(seatId);
    }
  }

  selectSeat(seatId: number): void {
    if (!this.isSeatOccupied(seatId) && this.canSitDown()) {
      this.playerSeatId.set(seatId);
      this.showSeatSelection.set(true);
    }
  }

  confirmSeatSelection(): void {
    const seatId = this.playerSeatId();
    if (seatId && seatId > 0) {
      this.showSeatSelection.set(false);
      this.showBuyInModal.set(true);
    }
  }

  /** A seat counts as occupied only when held by someone else (same as Vue). */
  isSeatOccupied(seatId: number): boolean {
    const p = this.seatPlayerMap()[seatId];
    const myId = this.userId(this.authService.user() ?? {});
    return p !== undefined && p !== null && p.playerId !== myId;
  }

  getPlayerName(seatId: number): string {
    return this.seatPlayerMap()[seatId]?.playerName ?? '';
  }

  getPlayerChips(seatId: number): number {
    return this.seatPlayerMap()[seatId]?.chips ?? 0;
  }

  getPlayerCurrentBet(seatId: number): number {
    return this.seatPlayerMap()[seatId]?.currentBet ?? 0;
  }

  getPlayerTotalBet(seatId: number): number {
    return this.seatPlayerMap()[seatId]?.totalBet ?? 0;
  }

  getPlayerState(seatId: number): PlayerState | null {
    return this.seatPlayerMap()[seatId] ?? null;
  }

  private updatePlayerState(seatId: number, stateUpdates: Partial<PlayerState>): void {
    this.seatPlayerMap.update((map) => {
      const existing = map[seatId];
      if (!existing) return map;
      return { ...map, [seatId]: { ...existing, ...stateUpdates } };
    });
  }

  getWinAmount(seatId: number): number {
    const winMap = this.gameState()?.winMap;
    if (!winMap) return 0;
    // Jackson serializes map keys as strings in JSON
    return winMap[seatId.toString()] ?? winMap[seatId as any] ?? 0;
  }

  // ---- Formatting helpers -------------------------------------------------------

  gamePhaseText(phase: string): string {
    const phaseMap: Record<string, string> = {
      PRE_FLOP: 'Pre-Flop',
      FLOP: 'Flop',
      TURN: 'Turn',
      RIVER: 'River',
      SHOWDOWN: 'Showdown',
      LOBBY: 'Lobby',
      BETTING: 'Betting'
    };
    return phaseMap[phase] ?? phase;
  }

  roundIndexName(index: number | undefined): string {
    const roundMap: Record<number, string> = {
      1: 'Pre-Flop',
      2: 'Flop',
      3: 'Turn',
      4: 'River'
    };
    return (index !== undefined && roundMap[index]) || 'Lobby';
  }

  formatCardSuit(tag: string): string {
    const suitMap: Record<string, string> = {
      D: '♠', // spade
      C: '♥', // heart
      B: '♣', // club
      A: '♦'  // diamond
    };
    return suitMap[tag] ?? tag;
  }

  isRedSuit(tag: string): boolean {
    return tag === 'C' || tag === 'A';
  }

  formatCardRank(num: number): string | number {
    if (num === 1) return 'A';
    if (num === 11) return 'J';
    if (num === 12) return 'Q';
    if (num === 13) return 'K';
    return num;
  }

  private extractError(err: any): string {
    return err?.error?.message ?? err?.message ?? String(err);
  }
}
