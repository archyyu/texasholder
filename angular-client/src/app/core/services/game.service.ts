import { Injectable, signal, computed } from '@angular/core';
import { GameState, PlayerState, Room, User } from '../models';

/**
 * Game state store — replaces the Pinia `gameStore` from the Vue client.
 * Holds the current user/room plus blind & buy-in settings used by the
 * game page's buy-in dialog.
 */
@Injectable({ providedIn: 'root' })
export class GameService {
  readonly currentUser = signal<User | null>(null);
  readonly currentRoom = signal<Room | null>(null);
  readonly gameState = signal<string>('LOBBY'); // LOBBY, PLAYING, FINISHED
  readonly players = signal<PlayerState[]>([]);

  readonly smallBlind = signal(0);
  readonly bigBlind = signal(0);
  readonly minBuyIn = signal(0);
  readonly maxBuyIn = signal(0);

  readonly isInRoom = computed(() => this.currentRoom() !== null);
  readonly isGameInProgress = computed(() => this.gameState() === 'PLAYING');

  setUser(user: User | null): void {
    this.currentUser.set(user);
  }

  clearUser(): void {
    this.currentUser.set(null);
  }

  setRoom(room: Room): void {
    this.currentRoom.set(room);
    this.smallBlind.set(room.sbet ?? 0);
    this.bigBlind.set(room.bbet ?? 0);
    this.minBuyIn.set(room.minbuy ?? 0);
    this.maxBuyIn.set(room.maxbuy ?? 0);
  }

  /** Convenience overload used by the game page when only a GameState is at hand. */
  setRoomFromGameState(state: GameState): void {
    this.setRoom({
      roomid: state.roomId ?? 0,
      name: state.roomName ?? '',
      sbet: state.sbet ?? 5,
      bbet: state.bbet ?? 10,
      minbuy: state.minbuy ?? 1000,
      maxbuy: state.maxbuy ?? 5000
    });
  }

  clearRoom(): void {
    this.currentRoom.set(null);
    this.players.set([]);
  }

  setGameState(state: string): void {
    this.gameState.set(state);
  }

  resetGame(): void {
    this.gameState.set('LOBBY');
    this.players.set([]);
  }
}
