import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { Room, RoomType } from '../../core/models';

/**
 * Rooms page — port of vue-client/src/pages/RoomsPage.vue.
 * The create-room modal is rendered with Angular conditional rendering
 * instead of the Bootstrap JS modal used by the Vue client.
 */
@Component({
  selector: 'app-rooms',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="rooms-page container mt-4">
      <h2 class="mb-4">Game Rooms</h2>

      <!-- Room Type Filter -->
      <div class="card mb-4">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h5 class="card-title mb-0">Room Types</h5>
            <button (click)="createRoomNow()" class="btn btn-success" [disabled]="loading()">
              Create Room
            </button>
          </div>

          <div class="room-types mb-3">
            @for (roomType of roomTypes(); track roomTypeIdOf(roomType)) {
              <button
                (click)="selectRoomType(roomTypeIdOf(roomType))"
                class="btn me-2 mb-2"
                [class.btn-primary]="selectedRoomType() === roomTypeIdOf(roomType)"
                [class.btn-outline-primary]="selectedRoomType() !== roomTypeIdOf(roomType)"
              >
                {{ roomType.name }} ({{ roomTypeCount()[roomTypeIdOf(roomType)] || 0 }})
              </button>
            }
          </div>

          @if (loadingRoomTypes()) {
            <div class="text-center">
              <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Room List -->
      <div class="card">
        <div class="card-body">
          <h5 class="card-title">Available Rooms</h5>

          @if (loadingRooms()) {
            <div class="text-center my-4">
              <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
              </div>
            </div>
          }

          @if (error()) {
            <div class="alert alert-danger">{{ error() }}</div>
          }

          @if (!loadingRooms() && rooms().length === 0) {
            <div class="alert alert-info">No rooms available for this type. Create one!</div>
          }

          <div class="room-list">
            @for (room of rooms(); track room.roomid) {
              <div class="card mb-3 room-card">
                <div class="card-body">
                  <div class="d-flex justify-content-between align-items-center">
                    <div>
                      <h5 class="card-title mb-1">{{ room.name }}</h5>
                      <p class="card-text mb-1">
                        <span class="badge bg-secondary me-2">{{ room.roomTypeName }}</span>
                        <span class="text-muted">Players: 1 / {{ room.maxPlayers }}</span>
                      </p>
                    </div>
                    <div>
                      <button
                        (click)="joinRoomNow(room.roomid)"
                        class="btn btn-primary btn-sm"
                        [disabled]="loading() || 1 >= (room.maxPlayers ?? 0)"
                      >
                        {{ 1 >= (room.maxPlayers ?? 0) ? 'Full' : 'Join' }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>

      <!-- Create Room Modal (Angular-rendered, Bootstrap-styled) -->
      @if (showCreateModal()) {
        <div class="modal fade show d-block" tabindex="-1" role="dialog" (click)="closeCreateModal()">
          <div class="modal-dialog" role="document" (click)="$event.stopPropagation()">
            <div class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">Create New Room</h5>
                <button type="button" class="btn-close" aria-label="Close" (click)="closeCreateModal()"></button>
              </div>
              <div class="modal-body">
                <div class="mb-3">
                  <label class="form-label">Room Type</label>
                  <select [(ngModel)]="newRoomTypeId" name="newRoomTypeId" class="form-select">
                    @for (roomType of roomTypes(); track roomTypeIdOf(roomType)) {
                      <option [ngValue]="roomTypeIdOf(roomType)">{{ roomType.name }}</option>
                    }
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label">Room Name</label>
                  <input [(ngModel)]="newRoomName" name="newRoomName" type="text" class="form-control" placeholder="My Poker Room">
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-secondary" (click)="closeCreateModal()">Cancel</button>
                <button type="button" class="btn btn-primary" (click)="confirmCreateRoom()" [disabled]="loading()">
                  Create Room
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-backdrop fade show"></div>
      }
    </div>
  `,
  styles: [`
    .rooms-page {
      max-width: 1200px;
      margin: 0 auto;
    }
    .room-card {
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .room-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
    }
    .room-types {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    /* Responsive card grid: one column on phones, several on desktop */
    .room-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
      gap: 16px;
    }
    .room-list .room-card {
      margin-bottom: 0;
    }
  `]
})
export class RoomsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly roomTypes = signal<RoomType[]>([]);
  readonly rooms = signal<Room[]>([]);
  readonly selectedRoomType = signal<number | null>(null);
  readonly loadingRoomTypes = signal(false);
  readonly loadingRooms = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  // Create room modal state
  readonly showCreateModal = signal(false);
  newRoomTypeId: number | null = null;
  newRoomName = '';

  /** Room type -> number of rooms currently loaded (same computed as the Vue client). */
  readonly roomTypeCount = computed(() => {
    const counts: Record<number, number> = {};
    this.rooms().forEach((room) => {
      const typeId = room.roomTypeId ?? 0;
      counts[typeId] = (counts[typeId] || 0) + 1;
    });
    return counts;
  });

  ngOnInit(): void {
    this.loadRoomTypes();
  }

  /** Room types carry their id in either `roomid` or `id` (backend-dependent). */
  roomTypeIdOf(roomType: RoomType): number {
    return roomType.roomid ?? roomType.id ?? 0;
  }

  loadRoomTypes(): void {
    this.loadingRoomTypes.set(true);
    this.error.set('');

    this.api.getRoomTypeList().subscribe({
      next: (response) => {
        this.roomTypes.set(response?.data ?? []);
        const first = this.roomTypes()[0];
        if (first) {
          this.selectRoomType(this.roomTypeIdOf(first));
        }
        this.loadingRoomTypes.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load room types: ' + this.extractError(err));
        this.loadingRoomTypes.set(false);
      }
    });
  }

  selectRoomType(roomTypeId: number | null): void {
    this.selectedRoomType.set(roomTypeId);
    if (roomTypeId !== null) {
      this.loadRoomsForType(roomTypeId);
    }
  }

  loadRoomsForType(roomTypeId: number): void {
    this.loadingRooms.set(true);
    this.error.set('');
    this.rooms.set([]);

    this.api.getRoomsByType(roomTypeId).subscribe({
      next: (response) => {
        this.rooms.set(response?.data ?? []);
        this.loadingRooms.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load rooms: ' + this.extractError(err));
        this.loadingRooms.set(false);
      }
    });
  }

  createRoomNow(): void {
    const types = this.roomTypes();
    if (types.length > 0) {
      this.newRoomTypeId = this.roomTypeIdOf(types[0]);
      this.newRoomName = `Room ${Math.floor(Math.random() * 1000)}`;
      this.showCreateModal.set(true);
    }
  }

  closeCreateModal(): void {
    this.showCreateModal.set(false);
  }

  confirmCreateRoom(): void {
    if (this.newRoomTypeId === null) return;

    this.loading.set(true);
    this.error.set('');

    this.api.createRoom(this.newRoomTypeId, this.newRoomName).subscribe({
      next: () => {
        this.loading.set(false);
        this.showCreateModal.set(false);
        const selected = this.selectedRoomType();
        if (selected !== null) {
          this.loadRoomsForType(selected);
        }
      },
      error: (err) => {
        this.error.set('Failed to create room: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  joinRoomNow(roomId: number): void {
    this.loading.set(true);
    this.error.set('');

    this.api.joinRoom(roomId).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/game', roomId]);
      },
      error: (err) => {
        this.error.set('Failed to join room: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  private extractError(err: any): string {
    return err?.error?.message ?? err?.message ?? String(err);
  }
}
