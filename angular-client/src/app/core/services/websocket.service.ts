import { Injectable, signal, inject } from '@angular/core';
import { Client, StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * WebSocket (STOMP over SockJS) service — replaces the `useWebSocket`
 * composable from the Vue client. Connects to the Spring Boot `/ws`
 * endpoint and subscribes to game room topics:
 *   /topic/game.{roomId}.events  — player action / game event messages
 *   /topic/game.{roomId}.state   — full game state updates
 */
@Injectable({ providedIn: 'root' })
export class WebSocketService {
  private readonly authService = inject(AuthService);

  private client: Client | null = null;
  private readonly subscriptions = new Map<string, StompSubscription>();
  private subscriptionCounter = 0;

  readonly isConnected = signal(false);
  readonly connectionError = signal<any>(null);

  private get wsUrl(): string {
    return `${environment.apiBaseUrl}${environment.wsEndpoint}`;
  }

  /** Connect to the STOMP endpoint. Resolves true on CONNECTED frame. */
  connect(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      try {
        if (this.client && this.isConnected()) {
          resolve(true);
          return;
        }

        const socket = new SockJS(this.wsUrl);

        const headers: Record<string, string> = {};
        const token = this.authService.getToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        this.client = new Client({
          webSocketFactory: () => socket,
          connectHeaders: headers,
          reconnectDelay: 5000,
          heartbeatIncoming: 4000,
          heartbeatOutgoing: 4000
        });

        this.client.onConnect = (frame) => {
          this.isConnected.set(true);
          this.connectionError.set(null);
          console.log('WebSocket connected successfully:', frame);
          resolve(true);
        };

        this.client.onStompError = (frame) => {
          this.isConnected.set(false);
          this.connectionError.set(frame);
          console.error('WebSocket STOMP error:', frame);
          reject(frame);
        };

        this.client.onWebSocketError = (event) => {
          this.isConnected.set(false);
          this.connectionError.set(event);
          console.error('WebSocket connection error:', event);
          reject(event);
        };

        this.client.activate();
      } catch (error) {
        this.isConnected.set(false);
        this.connectionError.set(error);
        console.error('WebSocket initialization error:', error);
        reject(error);
      }
    });
  }

  /** Disconnect and drop all subscriptions. */
  disconnect(): void {
    this.subscriptions.forEach((sub) => {
      try {
        sub.unsubscribe();
      } catch {
        /* ignore */
      }
    });
    this.subscriptions.clear();

    if (this.client) {
      this.client.deactivate();
      this.client = null;
    }
    this.isConnected.set(false);
    console.log('WebSocket disconnected');
  }

  /**
   * Subscribe to a destination. Returns the subscription id, or null when
   * not connected. The callback receives the parsed JSON body.
   */
  subscribe(destination: string, callback: (message: any) => void): string | null {
    if (!this.client || !this.isConnected()) {
      console.warn('Cannot subscribe: WebSocket is not connected');
      return null;
    }

    try {
      const subscription = this.client.subscribe(destination, (message) => {
        try {
          callback(JSON.parse(message.body));
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      });

      const id = `sub-${destination}-${++this.subscriptionCounter}`;
      this.subscriptions.set(id, subscription);
      console.log(`Subscribed to ${destination}`);
      return id;
    } catch (error) {
      console.error(`Failed to subscribe to ${destination}:`, error);
      return null;
    }
  }

  subscribeToGameRoom(roomId: string | number, callback: (message: any) => void): string | null {
    return this.subscribe(`/topic/game.${roomId}.events`, callback);
  }

  subscribeToGameState(roomId: string | number, callback: (message: any) => void): string | null {
    return this.subscribe(`/topic/game.${roomId}.state`, callback);
  }

  unsubscribe(subscriptionId: string | null): void {
    if (!subscriptionId) return;
    const sub = this.subscriptions.get(subscriptionId);
    if (sub) {
      sub.unsubscribe();
      this.subscriptions.delete(subscriptionId);
      console.log(`Unsubscribed from ${subscriptionId}`);
    }
  }

  /** Publish a message to an application destination (e.g. /app/game.event). */
  send(destination: string, message: any): void {
    if (this.client && this.isConnected()) {
      this.client.publish({ destination, body: JSON.stringify(message) });
    } else {
      console.warn('Cannot send message: WebSocket is not connected');
    }
  }
}
