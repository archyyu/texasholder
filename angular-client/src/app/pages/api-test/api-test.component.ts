import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';

/** API test page — port of vue-client/src/pages/ApiTestPage.vue */
@Component({
  selector: 'app-api-test',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="container mt-5">
      <h2>API Test Page</h2>

      <div class="card mb-4">
        <div class="card-body">
          <h5 class="card-title">Test API Health</h5>
          <button (click)="testHealth()" class="btn btn-primary" [disabled]="loading()">
            Test Health Check
          </button>
          @if (healthResult()) {
            <div class="mt-3 alert alert-success">{{ healthResult() }}</div>
          }
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-body">
          <h5 class="card-title">Test Login</h5>
          <div class="mb-3">
            <label class="form-label">Username</label>
            <input [(ngModel)]="testUsername" name="testUsername" type="text" class="form-control" placeholder="testuser">
          </div>
          <div class="mb-3">
            <label class="form-label">Password</label>
            <input [(ngModel)]="testPassword" name="testPassword" type="password" class="form-control" placeholder="password">
          </div>
          <button (click)="testLoginHandler()" class="btn btn-primary" [disabled]="loading()">
            Test Login
          </button>
          @if (loginResult()) {
            <div class="mt-3 alert alert-success">{{ loginResult() }}</div>
          }
          @if (loginError()) {
            <div class="mt-3 alert alert-danger">{{ loginError() }}</div>
          }
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-body">
          <h5 class="card-title">Test Room Type List</h5>
          <button (click)="testRoomTypes()" class="btn btn-primary" [disabled]="loading()">
            Get Room Types
          </button>
          @if (roomTypesResult()) {
            <div class="mt-3 alert alert-success">{{ roomTypesResult() }}</div>
          }
          @if (roomTypesError()) {
            <div class="mt-3 alert alert-danger">{{ roomTypesError() }}</div>
          }
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-body">
          <h5 class="card-title">Test Rooms by Type</h5>
          <div class="mb-3">
            <label class="form-label">Room Type ID</label>
            <input [(ngModel)]="testRoomTypeId" name="testRoomTypeId" type="number" class="form-control" placeholder="1">
          </div>
          <button (click)="testRoomsByType()" class="btn btn-primary" [disabled]="loading()">
            Get Rooms by Type
          </button>
          @if (roomsByTypeResult()) {
            <div class="mt-3 alert alert-success">{{ roomsByTypeResult() }}</div>
          }
          @if (roomsByTypeError()) {
            <div class="mt-3 alert alert-danger">{{ roomsByTypeError() }}</div>
          }
        </div>
      </div>

      <div class="card">
        <div class="card-body">
          <h5 class="card-title">Test Room List</h5>
          <button (click)="testRooms()" class="btn btn-primary" [disabled]="loading()">
            Get All Rooms
          </button>
          @if (roomsResult()) {
            <div class="mt-3 alert alert-success">{{ roomsResult() }}</div>
          }
          @if (roomsError()) {
            <div class="mt-3 alert alert-danger">{{ roomsError() }}</div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .alert {
      white-space: pre-wrap;
      font-family: monospace;
      font-size: 0.9em;
    }
  `]
})
export class ApiTestComponent {
  private readonly api = inject(ApiService);

  readonly loading = signal(false);
  readonly healthResult = signal('');
  readonly loginResult = signal('');
  readonly loginError = signal('');
  readonly roomTypesResult = signal('');
  readonly roomTypesError = signal('');
  readonly roomsByTypeResult = signal('');
  readonly roomsByTypeError = signal('');
  readonly roomsResult = signal('');
  readonly roomsError = signal('');

  testUsername = 'testuser';
  testPassword = 'password';
  testRoomTypeId = 1;

  testHealth(): void {
    this.loading.set(true);
    this.api.testApiHealth().subscribe({
      next: (body) => {
        this.healthResult.set(typeof body === 'string' ? body : JSON.stringify(body, null, 2));
        this.loading.set(false);
      },
      error: (err) => {
        this.healthResult.set('Error: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  testLoginHandler(): void {
    this.loading.set(true);
    this.loginError.set('');

    this.api.login(this.testUsername, this.testPassword).subscribe({
      next: (response) => {
        this.loginResult.set(JSON.stringify(response, null, 2));
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Login test error:', err);
        let msg = 'Error: ' + this.extractError(err);
        if (err?.error) {
          msg += '\nResponse: ' + JSON.stringify(err.error);
        }
        this.loginError.set(msg);
        this.loading.set(false);
      }
    });
  }

  testRoomTypes(): void {
    this.loading.set(true);
    this.roomTypesError.set('');

    this.api.getRoomTypeList().subscribe({
      next: (response) => {
        this.roomTypesResult.set(JSON.stringify(response, null, 2));
        this.loading.set(false);
      },
      error: (err) => {
        this.roomTypesError.set('Error: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  testRoomsByType(): void {
    this.loading.set(true);
    this.roomsByTypeError.set('');

    this.api.getRoomsByType(this.testRoomTypeId).subscribe({
      next: (response) => {
        this.roomsByTypeResult.set(JSON.stringify(response, null, 2));
        this.loading.set(false);
      },
      error: (err) => {
        this.roomsByTypeError.set('Error: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  testRooms(): void {
    this.loading.set(true);
    this.roomsError.set('');

    this.api.getAllRooms().subscribe({
      next: (response) => {
        this.roomsResult.set(JSON.stringify(response, null, 2));
        this.loading.set(false);
      },
      error: (err) => {
        this.roomsError.set('Error: ' + this.extractError(err));
        this.loading.set(false);
      }
    });
  }

  private extractError(err: any): string {
    return err?.error?.message ?? err?.message ?? String(err);
  }
}
