import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, ChatMessage, GameState, LoginResult, Room, RoomType, User } from '../models';

/**
 * REST API service — replaces the axios-based `useApi`/`useTestApi` composables
 * from the Vue client. Every method returns the raw ApiResponse wrapper so
 * pages can inspect `success` / `data` / `message` exactly like before.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  // ---- Authentication -------------------------------------------------

  /** POST /api/v1/user/login — credentials go as query params (backend uses @RequestParam). */
  login(name: string, password: string): Observable<ApiResponse<LoginResult>> {
    const params = new HttpParams().set('name', name).set('password', password);
    return this.http.post<ApiResponse<LoginResult>>(`${this.baseUrl}/api/v1/user/login`, null, { params });
  }

  /** POST /api/v1/user/register — same query-param style as the Vue client. */
  register(userData: Record<string, string>): Observable<ApiResponse<LoginResult>> {
    let params = new HttpParams();
    Object.entries(userData).forEach(([k, v]) => (params = params.set(k, v)));
    return this.http.post<ApiResponse<LoginResult>>(`${this.baseUrl}/api/v1/user/register`, null, { params });
  }

  // ---- User -----------------------------------------------------------

  /** GET /api/v1/user/info?uid=... (backend takes uid as @RequestParam). */
  getUserProfile(uid: string | number): Observable<ApiResponse<User>> {
    const params = new HttpParams().set('uid', String(uid));
    return this.http.get<ApiResponse<User>>(`${this.baseUrl}/api/v1/user/info`, { params });
  }

  updateProfile(profileData: Record<string, string>): Observable<ApiResponse<any>> {
    let params = new HttpParams();
    Object.entries(profileData).forEach(([k, v]) => (params = params.set(k, v)));
    return this.http.put<ApiResponse<any>>(`${this.baseUrl}/api/v1/user/profile`, null, { params });
  }

  // ---- Rooms ----------------------------------------------------------

  getRoomTypeList(): Observable<ApiResponse<RoomType[]>> {
    return this.http.get<ApiResponse<RoomType[]>>(`${this.baseUrl}/api/v1/room/roomTypeList`);
  }

  getRoomsByType(roomTypeId: number | string): Observable<ApiResponse<Room[]>> {
    return this.http.get<ApiResponse<Room[]>>(`${this.baseUrl}/api/v1/room/${roomTypeId}/list`);
  }

  getAllRooms(): Observable<ApiResponse<Room[]>> {
    return this.http.get<ApiResponse<Room[]>>(`${this.baseUrl}/api/v1/room/list`);
  }

  joinRoom(roomId: number | string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/api/v1/room/${roomId}/join`, null);
  }

  leaveRoom(roomId: number | string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/api/v1/room/${roomId}/action/106`, null);
  }

  createRoom(roomTypeId: number | string, roomName: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(
      `${this.baseUrl}/api/v1/room/create/${roomTypeId}/${encodeURIComponent(roomName)}`,
      null
    );
  }

  /** GET /api/v1/room/info/{roomId} — returns the full GameState for the room. */
  getRoomInfo(roomId: number | string): Observable<ApiResponse<GameState>> {
    return this.http.get<ApiResponse<GameState>>(`${this.baseUrl}/api/v1/room/info/${roomId}`);
  }

  // ---- Game actions ---------------------------------------------------

  /** POST /api/v1/game/{roomId}/action/{cmd} with optional JSON body params. */
  gameAction(roomId: number | string, cmd: string, additionalParams: Record<string, any> = {}): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(
      `${this.baseUrl}/api/v1/game/${roomId}/action/${cmd}`,
      additionalParams
    );
  }

  // ---- Messages -------------------------------------------------------

  getMessages(): Observable<ApiResponse<ChatMessage[]>> {
    return this.http.get<ApiResponse<ChatMessage[]>>(`${this.baseUrl}/api/v1/user/messages`);
  }

  sendMessage(message: Partial<ChatMessage>): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/api/v1/user/messages`, message);
  }

  // ---- Test / debug ---------------------------------------------------

  testApiHealth(): Observable<string> {
    return this.http.get(`${this.baseUrl}/health`, { responseType: 'text' });
  }

  /** Generic helpers for the API test page. */
  get(url: string): Observable<any> {
    return this.http.get(`${this.baseUrl}${url}`);
  }

  post(url: string, body: any): Observable<any> {
    return this.http.post(`${this.baseUrl}${url}`, body);
  }
}
