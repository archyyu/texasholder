# 🔴 TexasHolder Poker - Critical Memory Leak & Thread Safety Issues

**Document Version:** 3.0  
**Last Updated:** 2025-01-15  
**Author:** Code Analysis  
**Status:** 🟢 MOSTLY RESOLVED - Few Low-Severity Items Remain

---

## 📋 EXECUTIVE SUMMARY

This document tracks **13 critical issues** originally identified in the TexasHolder Poker codebase.

### ✅ Fix Progress Summary (v3.0)

| Category | Total | Fixed | Mitigated | Remaining |
|----------|-------|-------|-----------|-----------|
| Memory Leaks | 5 | 4 | 1 | 0 |
| Thread Safety | 8 | 3 | 4 | 1 |
| **TOTAL** | **13** | **7** | **5** | **1** |

**Current Risk Assessment:**
- **Memory Leaks:** 🟢 LOW - Cleanup infrastructure in place, rooms/users cleaned periodically
- **Thread Safety:** 🟢 LOW - Room-level locking serializes all game state mutations
- **Remaining:** 🟡 1 medium issue (live-reference escapes in snapshots) + minor nits

---

## 🏗️ RESOLUTION STRATEGY: Room-Level Locking

Instead of sprinkling `synchronized` across a dozen `PukerGame` methods, the fix locks on the **`PukerGame` instance** at every entry point. All paths that mutate game state now share the same lock:

```java
// HTTP path — GameService.exec()
synchronized (room) {
    result = gameCommand.execute(room, player, additionalParams);
    player.updateLastActionTime();
    room.updateLastUpdatetime();
}

// Heartbeat path — RoomService.tickAllRoom() (same lock object!)
for (PukerGame room : this.roomsMap.values()) {
    synchronized (room) {
        room.beatHeart(now);
    }
}

// Join/Leave — RoomApiController (sequential, never nested)
synchronized (oldRoom) { oldRoom.playerLeave(user); }   // leave old room first
synchronized (room)     { ret = room.userJoin(player); } // then join new room
```

Because `PukerKit`, `HeartTimer`, and all `PukerGame` collections are only ever reached **through** these locked entry points, they are transitively protected — no changes needed inside those classes.

**Entry points now locked:**

| Entry Point | File | Lock |
|---|---|---|
| Game actions (HTTP) | `GameService.exec()` | ✅ `synchronized (room)` |
| Heartbeat (scheduled) | `RoomService.tickAllRoom()` | ✅ `synchronized (room)` |
| Join room (new) | `RoomApiController.joinRoom()` | ✅ `synchronized (room)` |
| Join room (old leave) | `RoomApiController.joinRoom()` | ✅ `synchronized (oldRoom)` |
| Leave room | `RoomApiController.leaveRoom()` | ✅ `synchronized (room)` |
| State snapshot (action) | `GameApiController.handleGameAction()` | ✅ `synchronized (room)` |
| State snapshot (GET) | `GameApiController.getGameState()` | ✅ `synchronized (room)` |
| State snapshot (info) | `RoomApiController.getRoomDetails()` | ✅ `synchronized (room)` |
| Room cleanup | `RoomService.cleanRooms()` | ✅ `synchronized (room)` + double-check |

---

## ✅ RESOLVED ISSUES (7)

### 1. ~~`UserService.java` — Unbounded Player Cache~~ → 🟡 Mitigated
- `ConcurrentHashMap` + `cleanUsers()` + `logoutUser()` + scheduled cleanup via `CleanService` (every 5 min)
- **Remaining nit:** no maximum size limit (grows with active users, but stale users are evicted)

### 2. ~~`RoomService.java` — Unbounded Room Cache~~ → ✅ Fixed
- `cleanRooms()` now correctly guards with `!room.isActive() && room.isEmpty()` inside `synchronized (room)`
- Double-checked locking pattern: filter outside, re-verify inside lock
- Occupied rooms are no longer destroyed

### 3. ~~`CleanService.java` — Scheduled Cleanup~~ → ✅ Fixed (v2.0)
- Runs every 5 minutes, cleans both users and rooms

### 4. ~~Activity Tracking Infrastructure~~ → ✅ Fixed (v2.0)
- `Player.lastActionTime` / `PukerGame.lastUpdatetime` with `isStillActive()` / `isActive()`

### 5. ~~HTTP vs. Heartbeat Race~~ → ✅ Fixed (v3.0)
- Both paths lock on the same `PukerGame` instance — mutually exclusive

### 6. ~~Join/Leave Races~~ → ✅ Fixed (v3.0)
- Old-room leave and new-room join both locked, sequentially (no nested locks → no deadlock)

### 7. ~~`cleanRooms()` Double-Destroy Bug~~ → ✅ Fixed (v3.0)
- Stray unconditional `destroyRoom()` removed; empty-room guard restored

---

## 🟡 MITIGATED ISSUES (5)

These classes still contain technically non-thread-safe code, but are **now protected transitively** because every access path goes through a room-locked entry point:

| Issue | Class | Why It's Now Safe |
|---|---|---|
| Non-thread-safe collections (`winMap`, `fiveSharePk`, `roundPoolBet`, `playerList`) | `PukerGame` | All mutations occur under `synchronized (room)` |
| `currentPlayer` race condition | `PukerGame` | Read/write only under room lock |
| Non-thread-safe card lists (`pkType`, `fivePk`) | `Player` | Mutated only during locked game actions |
| `HeartTimer` non-atomic fields | `HeartTimer` | Accessed only via `beatHeart()` under room lock |
| `PukerKit` seed list / `Random` | `PukerKit` | `generateRandomNumArray()` only reached via locked paths |

> ⚠️ **Caveat:** This protection holds **only as long as every new entry point remembers to lock on the room**. Future code that touches `PukerGame` state without `synchronized (room)` reopens these races. Consider adding a code-review checklist item or encapsulating locking inside `PukerGame` itself long-term.

---

## ❌ REMAINING ISSUES (1 Medium + Minor Nits)

### 🔶 1. Live-Reference Escapes in Snapshots (MEDIUM)

Locking during `GameState` construction only helps if the snapshot **detaches** from live state. Three fields still hold live references, and Jackson serializes them **after** the lock is released:

| Field | File | Problem |
|---|---|---|
| `publicPukers` | `GameState.java` | `game.getPublicPukes()` returns the live `fiveSharePk` list |
| `winMap` | `GameState.java` | `game.getWinMap()` returns the live map |
| `cards` | `PlayerState.java` | `player.getOwnPukers()` returns `pkType.subList(0,2)` — a live **view** |

**Risk:** `ConcurrentModificationException` or torn JSON if the heartbeat/another action mutates these collections during response serialization.

**Fix — defensive copies inside the constructors** (constructors now run under the room lock, so copies are consistent):

```java
// GameState constructor
this.publicPukers = new ArrayList<>(game.getPublicPukes());
this.winMap = new HashMap<>(game.getWinMap());

// PlayerState constructor
this.cards = new ArrayList<>(player.getOwnPukers());
```

(`Puke` objects are mutable but never modified after creation in practice — sharing those references is fine.)

### Minor Nits (Low Severity)

- `player.clearDropCardNum()` in `GameApiController.handleGameAction()` runs outside the lock
- `getPlayerGameStatus` endpoint reads player state without locking
- `PukerKit`: `new Random(seed.size() * 10)` creates a predictable Random — security concern for card shuffling, independent of threading. Consider `ThreadLocalRandom` or `SecureRandom` when convenient
- `PukerHelp`: lazy-init race on `randomPuke` at startup (benign in practice — equivalent maps, last write wins)
- `UserService`: no max-size bound on `playersMap` (mitigated by periodic cleanup)

---

## 🎯 UPDATED PRIORITY MATRIX

### 🟡 **P1 — MEDIUM (Fix Within 1 Week)**
1. **Defensive copies in `GameState` / `PlayerState`** — prevents CME during serialization

### 🟢 **P2 — LOW (When Convenient)**
2. Move `clearDropCardNum()` inside the locked section
3. Lock `getPlayerGameStatus` reads
4. Replace predictable `Random` in `PukerKit` with `ThreadLocalRandom`
5. Initialize `PukerHelp.randomPuke` in constructor instead of lazily
6. Consider Caffeine cache with max size for `UserService.playersMap`

### ✅ **P0 — CRITICAL: ALL RESOLVED** 🎉

---

## 📈 VERIFICATION CHECKLIST

### Completed
- [x] Room-level locking on all entry points (HTTP + heartbeat + join/leave)
- [x] Same lock object (`PukerGame` instance) on all paths
- [x] No nested room locks (deadlock avoidance)
- [x] State snapshots taken under lock
- [x] `cleanRooms()` guards with `isActive() && isEmpty()` under lock
- [x] Scheduled cleanup for users and rooms

### Remaining
- [ ] Add defensive copies in `GameState` / `PlayerState` constructors
- [ ] Run load test: 2+ players acting concurrently + heartbeat, 1 hour
- [ ] Monitor logs for `ConcurrentModificationException`
- [ ] Verify pot consistency under concurrent load
- [ ] Verify memory stability over time (`kubectl top pods -w`)

### Test Commands

```bash
# Run load test
k6 run load-testing/scripts/load.js --vus 100 --duration 1h

# Monitor memory
kubectl top pods -n texasholder --watch

# Check logs for exceptions
kubectl logs -l app=backend -n texasholder | grep -i "exception\|error\|concurrent"
```

---

## 🔄 CHANGE LOG

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2025-01-15 | Code Analysis | Initial critical issues documentation (13 issues) |
| 2.0 | 2025-01-15 | Code Analysis | Fix status: CleanService + activity tracking added; 2 fixed, 2 partial, 9 open |
| 3.0 | 2025-01-15 | Code Analysis | Room-level locking implemented across all entry points; 7 resolved, 5 mitigated, 1 medium remaining (live-reference escapes) + minor nits |

---

## 📚 REFERENCES

- [Java Concurrency in Practice](https://jcip.net/)
- [Oracle Java Tutorials: Concurrency](https://docs.oracle.com/javase/tutorial/essential/concurrency/)
- [Spring Boot Scheduling](https://docs.spring.io/spring-framework/docs/current/reference/html/integration.html#scheduling)
- [Caffeine Cache](https://github.com/ben-manes/caffeine)

---

**✅ Status: The critical production-blocking issues are resolved. One medium-severity fix (defensive copies) and minor nits remain.**
