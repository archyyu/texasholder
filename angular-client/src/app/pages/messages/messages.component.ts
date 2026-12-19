import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ChatMessage } from '../../core/models';

/** Messages page — port of vue-client/src/pages/MessagesPage.vue */
@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="messages-page container mt-4">
      <h2 class="mb-4">Messages</h2>

      <div class="card">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center mb-4">
            <h5 class="card-title mb-0">Your Messages</h5>
            <button (click)="refreshMessages()" class="btn btn-outline-primary" [disabled]="loading()">
              &#8635; Refresh
            </button>
          </div>

          @if (loading()) {
            <div class="text-center my-4">
              <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
              </div>
            </div>
          }

          @if (error()) {
            <div class="alert alert-danger">{{ error() }}</div>
          }

          @if (!loading() && messages().length === 0) {
            <div class="alert alert-info">No messages found.</div>
          }

          <div class="message-list">
            @for (message of messages(); track message.id) {
              <div class="card mb-3 message-card">
                <div class="card-body">
                  <div class="d-flex justify-content-between">
                    <div>
                      <h6 class="card-subtitle mb-2 text-muted">{{ formatDate(message.timestamp) }}</h6>
                      <p class="card-text">{{ message.content }}</p>
                    </div>
                    <div class="text-end">
                      <span class="badge bg-primary">{{ message.type }}</span>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>

      <div class="card mt-4">
        <div class="card-body">
          <h5 class="card-title">Send Message</h5>

          <div class="mb-3">
            <label class="form-label">Message Type</label>
            <select [(ngModel)]="newMessage.type" name="type" class="form-select">
              <option value="GENERAL">General</option>
              <option value="GAME">Game Related</option>
              <option value="SUPPORT">Support</option>
            </select>
          </div>

          <div class="mb-3">
            <label class="form-label">Content</label>
            <textarea
              [(ngModel)]="newMessage.content"
              name="content"
              class="form-control"
              rows="3"
              placeholder="Enter your message..."
            ></textarea>
          </div>

          <button
            (click)="sendMessageNow()"
            class="btn btn-primary"
            [disabled]="loading() || !newMessage.content.trim()"
          >
            Send Message
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .messages-page {
      max-width: 1200px;
      margin: 0 auto;
    }
    .message-card {
      transition: transform 0.2s, box-shadow 0.2s;
      cursor: pointer;
    }
    .message-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
    }
    .message-list {
      max-height: 500px;
      overflow-y: auto;
    }
  `]
})
export class MessagesComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly messages = signal<ChatMessage[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  newMessage = { type: 'GENERAL', content: '' };

  ngOnInit(): void {
    this.loadMessages();
  }

  loadMessages(): void {
    this.loading.set(true);
    this.error.set('');

    this.api.getMessages().subscribe({
      next: (response) => {
        // The Vue client used response.data directly; support both shapes.
        const body: any = response;
        this.messages.set(Array.isArray(body) ? body : (body?.data ?? []));
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load messages: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  refreshMessages(): void {
    this.loadMessages();
  }

  sendMessageNow(): void {
    this.loading.set(true);
    this.error.set('');

    this.api.sendMessage({
      type: this.newMessage.type,
      content: this.newMessage.content
    }).subscribe({
      next: () => {
        this.newMessage.content = '';
        this.loadMessages();
      },
      error: (err) => {
        this.error.set('Failed to send message: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  formatDate(timestamp?: string): string {
    if (!timestamp) return 'Unknown time';
    return new Date(timestamp).toLocaleString();
  }

  private extractError(err: any): string {
    return err?.error?.message ?? err?.message ?? String(err);
  }
}
