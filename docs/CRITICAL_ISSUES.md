# 🔴 TexasHolder Poker - Critical Memory Leak & Thread Safety Issues

**Document Version:** 2.0  
**Last Updated:** 2025-01-15  
**Author:** Code Analysis  
**Status:** ⚠️ PARTIALLY FIXED - Critical Issues Remain

---

## 📋 EXECUTIVE SUMMARY

This document tracks **13 critical issues** in the TexasHolder Poker codebase.

### ✅ Fix Progress Summary

| Category | Total | Fixed | Partial | Not Fixed |
|----------|-------|-------|---------|-----------|
| Memory Leaks | 5 | 2 | 2 | 1 |
| Thread Safety | 8 | 0 | 0 | 8 |
| **TOTAL** | **13** | **2** | **2** | **9** |

**Current Risk Assessment:**
- **Memory Leaks:** 🟡 MEDIUM - Cleanup infrastructure added, but PukerKit leak remains
- **Thread Safety:** 🔴 CRITICAL - All 8 thread safety issues still present

---

## ✅ FIXED ISSUES (2)

### ✅ 1. CleanService.java - Scheduled Cleanup Created

**Status:** ✅ FIXED
**Location:** `src/main/java/com/archy/texasholder/service/CleanService.java`

**What was done:**
- Created new scheduled cleanup service
- Runs every 5 minutes (`@Scheduled(cron = "0 0/5 * * * ?")`)
- Calls `userService.cleanUsers()` and `roomService.cleanRooms()`

**Code:**
```java
@Service
@EnableScheduling
public class CleanService {
    @Resource
    private RoomService roomService;
    
    @Resource
    private UserService userService;

    @Scheduled(cron = "0 0/5 * * * ?")
    public void cleanUsers() {
        userService.cleanUsers();
    }

    @Scheduled(cron = "0 0/5 * * * ?")
    public void cleanRooms() {
        roomService.cleanRooms();
    }
}
```

---

### ✅ 2. Activity Tracking Infrastructure Added

**Status:** ✅ FIXED
**Location:** `Player.java`, `PukerGame.java`, `GameService.java`

**What was done:**
- Added `lastActionTime` field to `Player`
- Added `isStillActive()` method to `Player`
- Added `updateLastActionTime()` method to `Player`
- Added `lastUpdatetime` field to `PukerGame`
- Added `isActive()` method to `PukerGame`
- Added `updateLastUpdatetime()` method to `PukerGame`
- Updated `GameService.exec()` to call both update methods

**Code:**
```java
// Player.java
private long lastActionTime = System.currentTimeMillis() / 1000;

public boolean isStillActive() {
    long now = System.currentTimeMillis() / 1000;
    return (now - this.lastActionTime) < 5 * 60;
}

public void updateLastActionTime() {
    this.lastActionTime = System.currentTimeMillis() / 1000;
}

// PukerGame.java
private long lastUpdatetime = System.currentTimeMillis()/1000;

public boolean isActive() {
    long now = System.currentTimeMillis()/1000;
    return (now - this.lastUpdatetime) < 5 * 60;
}

public void updateLastUpdatetime() {
    this.lastUpdatetime = System.currentTimeMillis()/1000;
}

// GameService.java
public boolean exec(String cmd, PukerGame room, Player player, Map<String, String> additionalParams) {
    // ...
    player.updateLastActionTime();
    room.updateLastUpdatetime();
    // ...
}
```

---

## 🟡 PARTIALLY FIXED ISSUES (2)

### 🟡 3. UserService.java - Unbounded Player Cache

**Status:** 🟡 PARTIALLY FIXED
**Location:** `src/main/java/com/archy/texasholder/service/UserService.java`

**What was fixed:**
- ✅ Changed `HashMap` → `ConcurrentHashMap`
- ✅ Added `cleanUsers()` method
- ✅ Added `logoutUser()` method
- ✅ Cleanup scheduled via `CleanService`

**What still needs fixing:**
- ⚠️ No maximum size limit on cache (can still grow with many active users)
- ⚠️ `isStillActive()` only checks `lastActionTime` which is updated on game actions only
- ⚠️ Players who login but don't play games will be cleaned up after 5 minutes

**Current Code:**
```java
private Map<Integer, Player> playersMap = new ConcurrentHashMap<Integer, Player>();

public void cleanUsers() {
    List<Player> usersToLogout = this.playersMap.values().stream()
        .filter(player -> !player.isStillActive())
        .collect(Collectors.toList());
    usersToLogout.forEach(player -> this.logoutUser(player.getUid()));
}

public void logoutUser(int userId) {
    playersMap.remove(userId);
}
```

**Recommended Additional Fix:**
```java
// Add max size limit using Caffeine cache
@Bean
public Cache<Integer, Player> playerCache() {
    return Caffeine.newBuilder()
        .maximumSize(10000)
        .expireAfterAccess(30, TimeUnit.MINUTES)
        .build();
}
```

---

### 🟡 4. RoomService.java - Unbounded Room Cache

**Status:** 🟡 PARTIALLY FIXED
**Location:** `src/main/java/com/archy/texasholder/service/RoomService.java`

**What was fixed:**
- ✅ Added `cleanRooms()` method
- ✅ Cleanup scheduled via `CleanService`

**What still needs fixing:**
- ⚠️ `isActive()` only checks `lastUpdatetime` which is updated on game actions only
- ⚠️ No check for empty rooms (playerCount == 0 && spectatorCount == 0)
- ⚠️ Rooms with spectators but no game actions won't be cleaned up

**Current Code:**
```java
public void cleanRooms() {
    List<GameRoom> roomsToDestroy = this.roomsMap.values().stream()
        .filter(item -> !item.isActive())
        .collect(Collectors.toList());
    for (GameRoom room : roomsToDestroy) {
        this.destroyRoom(room);
    }
}
```

**Recommended Additional Fix:**
```java
public void cleanRooms() {
    long now = System.currentTimeMillis();
    roomsMap.entrySet().removeIf(entry -> {
        PukerGame room = entry.getValue();
        // Remove if room is empty AND inactive for > 30 minutes
        return room.getPlayerCount() == 0 &&
               room.getSpectatorCount() == 0 &&
               (now - room.getLastUpdatetime() * 1000) > 1800000;
    });
}
```

---

## ❌ NOT FIXED ISSUES (9)

### ❌ 5. PukerKit.java - Card Seed List Leak + Thread Safety

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/puker/PukerKit.java`

**Problems:**
- ❌ `seed` list is depleted with every call (items removed)
- ❌ `Random` is non-thread-safe
- ❌ After 52 calls, `seed` will be empty
- ❌ Cards can be dealt multiple times
- ❌ Race condition on `Collections.shuffle(this.seed)`

**Current Code (UNCHANGED):**
```java
private List<Integer> seed = new ArrayList<Integer>();

public List<Integer> generateRandomNumArray(int size) {
    Collections.shuffle(this.seed);  // ❌ Not thread-safe
    Random ran = new Random(seed.size() * 10);  // ❌ Not thread-safe
    while(true) {
        Integer item = this.seed.get(ran.nextInt(seed.size() * 10) % seed.size());
        set.add(item);
        this.seed.remove(item);  // ❌ Depletes the list!
        if(set.size() >= size) {
            break;
        }
    }
    return set;
}
```

**Required Fix:**
```java
public List<Integer> generateRandomNumArray(int size) {
    List<Integer> allCards = IntStream.range(0, 52).boxed().collect(Collectors.toList());
    Collections.shuffle(allCards, ThreadLocalRandom.current());
    return new ArrayList<>(allCards.subList(0, Math.min(size, allCards.size())));
}
```

**Severity:** 🔴 CRITICAL
**Impact:** Memory leak + race condition + predictable cards

---

### ❌ 6. PukerHelp.java - Non-Thread-Safe HashMap

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/puker/PukerHelp.java` (Line 19)

**Problems:**
- ❌ Still uses `HashMap` (not thread-safe)
- ❌ Race condition in `getPuke()` when map is empty
- ❌ Multiple threads can call `Puke()` simultaneously

**Current Code (UNCHANGED):**
```java
private Map<Integer,Puke> randomPuke = new HashMap<Integer,Puke>();

public Puke getPuke(int index) {
    if(randomPuke.isEmpty()) {
        randomPuke = Puke();  // ❌ Race condition
    }
    return randomPuke.get(index);
}
```

**Required Fix:**
```java
private final Map<Integer, Puke> randomPuke = new ConcurrentHashMap<>();

public PukerHelp() {
    this.randomPuke.putAll(Puke());
}
```

**Severity:** 🔴 CRITICAL
**Impact:** Data corruption, incorrect card values

---

### ❌ 7. PukerGame.java - Non-Thread-Safe Collections

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/room/PukerGame.java` (Lines 59, 62, 65, 67)

**Problems:**
- ❌ `winMap` still uses `HashMap`
- ❌ `playerList` still uses `LinkedList`
- ❌ `fiveSharePk` still uses `ArrayList`
- ❌ `roundPoolBet` still uses `HashMap`
- ❌ `currentPlayer` still just `volatile` (not atomic)

**Current Code (UNCHANGED):**
```java
private Map<Integer,Integer> winMap = new HashMap<Integer,Integer>();
private Queue<Player> playerList = new LinkedList<Player>();
List<Puke> fiveSharePk = new ArrayList<Puke>();
Map<Integer,Integer> roundPoolBet = new HashMap<Integer,Integer>();
private volatile Player currentPlayer = null;
```

**Required Fix:**
```java
private final Map<Integer, Integer> winMap = new ConcurrentHashMap<>();
private final Queue<Player> playerList = new ConcurrentLinkedQueue<>();
private final List<Puke> fiveSharePk = Collections.synchronizedList(new ArrayList<>());
private final Map<Integer, Integer> roundPoolBet = new ConcurrentHashMap<>();
private final AtomicReference<Player> currentPlayer = new AtomicReference<>();
```

**Severity:** 🔴 CRITICAL
**Impact:** ConcurrentModificationException, data corruption, server crash

---

### ❌ 8. PukerGame.java - Missing playerList.clear() in gameStartHandle()

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/room/PukerGame.java` (Line ~181)

**Problems:**
- ❌ `playerList.clear()` is NOT called in `gameStartHandle()`
- ❌ Queue grows with every game start

**Current Code (UNCHANGED):**
```java
public void gameStartHandle() {
    this.fiveSharePk.clear();
    this.winMap.clear();
    // this.playerList.clear();  // ❌ STILL MISSING!
    this.maxBet = this.getBbet();
    // ...
}
```

**Required Fix:**
```java
public void gameStartHandle() {
    this.fiveSharePk.clear();
    this.winMap.clear();
    this.playerList.clear();  // ✅ ADD THIS LINE
    this.roundPoolBet.clear();
    // ...
}
```

**Severity:** 🔴 CRITICAL
**Impact:** Memory leak with repeated game starts

---

### ❌ 9. PukerGame.java - Current Player Race Condition

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/room/PukerGame.java` (Line 72)

**Problems:**
- ❌ `currentPlayer` is `volatile` but not atomic
- ❌ Multiple threads can check and modify simultaneously

**Current Code (UNCHANGED):**
```java
private volatile Player currentPlayer = null;

public void checkTheCurrentPlayer(long now) {
    if(this.currentPlayer == null) return;
    if(this.currentPlayer.isDropCardExpired(now)) {
        Player tempPlayer = this.currentPlayer;
        this.currentPlayer.addDropCardNum();  // ❌ Race condition
        this.playerDropCard(this.currentPlayer);
    }
}
```

**Required Fix:**
```java
private final AtomicReference<Player> currentPlayer = new AtomicReference<>();

public void checkTheCurrentPlayer(long now) {
    Player player = currentPlayer.get();
    if(player == null) return;
    if(player.isDropCardExpired(now)) {
        if(currentPlayer.compareAndSet(player, player)) {
            player.addDropCardNum();
            this.playerDropCard(player);
        }
    }
}
```

**Severity:** 🔴 CRITICAL
**Impact:** Inconsistent game state, lost updates

---

### ❌ 10. Player.java - Non-Thread-Safe Card Lists

**Status:** ❌ NOT FIXED - **CRITICAL**
**Location:** `src/main/java/com/archy/texasholder/entity/Player.java` (Lines 274, 276)

**Problems:**
- ❌ `pkType` still uses `ArrayList`
- ❌ `fivePk` still uses `ArrayList`

**Current Code (UNCHANGED):**
```java
private List<Puke> pkType = new ArrayList<Puke>();
private List<Puke> fivePk = new ArrayList<Puke>();
```

**Required Fix:**
```java
private final List<Puke> pkType = Collections.synchronizedList(new ArrayList<>());
private final List<Puke> fivePk = Collections.synchronizedList(new ArrayList<>());
```

**Severity:** 🔴 CRITICAL
**Impact:** Lost/duplicated cards, ConcurrentModificationException

---

### ❌ 11. PukerGame.java - List Modification During Iteration

**Status:** ❌ NOT FIXED - **HIGH**
**Location:** `src/main/java/com/archy/texasholder/entity/room/PukerGame.java` (Line 387)

**Problems:**
- ❌ Modifying list while iterating in `balanceBet()`

**Current Code (UNCHANGED):**
```java
public void balanceBet() {
    List<Player> players = this.pukerHelp.sortPlayerByPukeMap(this.getPlayers());
    
    for(Iterator<Player> player = players.iterator(); player.hasNext();) {
        if(player.next().getGameState() == GAME_STATE_DROP_CARD) {
            player.remove();  // ❌ Modifying while iterating
        }
    }
}
```

**Required Fix:**
```java
public void balanceBet() {
    List<Player> players = new ArrayList<>(this.getPlayers());
    
    List<Player> activePlayers = players.stream()
        .filter(p -> p.getGameState() != GAME_STATE_DROP_CARD)
        .filter(p -> p.getGameState() != GAME_STATE_STANDUP)
        .filter(p -> p.getTotalGambleBet() > 0)
        .collect(Collectors.toList());
    
    // Work with filtered copy
}
```

**Severity:** 🟡 HIGH
**Impact:** ConcurrentModificationException

---

### ❌ 12. GameRoom.java - Inconsistent Synchronization

**Status:** ❌ NOT FIXED - **HIGH**
**Location:** `src/main/java/com/archy/texasholder/entity/room/GameRoom.java` (Lines 46, 67)

**Problems:**
- ❌ `spectatorList` uses `Collections.synchronizedSet`
- ❌ `playerMap` uses `Hashtable` (slow, inconsistent)

**Current Code (UNCHANGED):**
```java
private Set<Player> spectatorList = Collections.synchronizedSet(new HashSet<Player>());
private Map<Integer,Player> playerMap = new Hashtable<Integer,Player>();
```

**Required Fix:**
```java
private final Map<Integer, Player> playerMap = new ConcurrentHashMap<>();
private final Set<Player> spectatorList = ConcurrentHashMap.newKeySet();
```

**Severity:** 🟡 HIGH
**Impact:** Deadlock risk, performance issues

---

### ❌ 13. HeartTimer.java - Non-Thread-Safe Timer

**Status:** ❌ NOT FIXED - **HIGH**
**Location:** `src/main/java/com/archy/texasholder/entity/HeartTimer.java`

**Problems:**
- ❌ `DestTick` is not volatile/synchronized
- ❌ `Interval` is not volatile/synchronized
- ❌ Race condition on read-modify-write

**Current Code (UNCHANGED):**
```java
private long DestTick = 0;
private int Interval = 0;

public boolean Check(final long nowTick) {
    return nowTick >= DestTick;  // ❌ Race condition
}

public void setNextTick() {
    DestTick += Interval;  // ❌ Race condition
}
```

**Required Fix:**
```java
public class HeartTimer {
    private final AtomicLong destTick = new AtomicLong();
    private final int interval;

    public HeartTimer(final int interval) {
        this.interval = interval;
        this.destTick.set(System.currentTimeMillis() + interval);
    }

    public boolean check(final long nowTick) {
        return nowTick >= destTick.get();
    }

    public void setNextTick() {
        destTick.addAndGet(interval);
    }
}
```

**Severity:** 🟡 HIGH
**Impact:** Incorrect timing, race conditions

---

## 📊 UPDATED IMPACT ASSESSMENT

### Memory Leaks Status

| Issue | Status | Risk Level |
|-------|--------|------------|
| UserService player cache | 🟡 Partial | Medium |
| RoomService room cache | 🟡 Partial | Medium |
| CleanService created | ✅ Fixed | - |
| Activity tracking | ✅ Fixed | - |
| **PukerKit seed list** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |

### Thread Safety Status

| Issue | Status | Risk Level |
|-------|--------|------------|
| **PukerHelp HashMap** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |
| **PukerGame collections** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |
| **Player card lists** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |
| **Current player race** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |
| **PukerKit Random** | ❌ **NOT FIXED** | 🔴 **CRITICAL** |
| List modification | ❌ NOT FIXED | 🟡 HIGH |
| Inconsistent sync | ❌ NOT FIXED | 🟡 HIGH |
| HeartTimer | ❌ NOT FIXED | 🟡 HIGH |

---

## 🎯 UPDATED PRIORITY MATRIX

### 🔴 **P0 - CRITICAL (Fix Immediately - Within 24 Hours)**

**Memory Leaks:**
1. ~~UserService player cache~~ → 🟡 Partial (needs max size limit)
2. ~~RoomService room cache~~ → 🟡 Partial (needs empty room check)
3. **PukerKit seed list leak** → ❌ NOT FIXED

**Thread Safety:**
4. **PukerHelp HashMap** → ❌ NOT FIXED
5. **PukerGame collections** → ❌ NOT FIXED
6. **Player card lists** → ❌ NOT FIXED
7. **Current player race condition** → ❌ NOT FIXED
8. **PukerKit Random** → ❌ NOT FIXED
9. **PukerGame playerList.clear() missing** → ❌ NOT FIXED

### 🟡 **P1 - HIGH (Fix Within 1 Week)**

10. **PukerGame list modification during iteration** → ❌ NOT FIXED
11. **GameRoom inconsistent synchronization** → ❌ NOT FIXED
12. **HeartTimer non-thread-safe** → ❌ NOT FIXED

---

## 🛠️ REMAINING QUICK WINS (< 1 Hour Each)

### Fix 1: Fix PukerKit (CRITICAL - 15 minutes)

```java
// Replace entire generateRandomNumArray method in PukerKit.java
public List<Integer> generateRandomNumArray(int size) {
    List<Integer> allCards = IntStream.range(0, 52).boxed().collect(Collectors.toList());
    Collections.shuffle(allCards, ThreadLocalRandom.current());
    return new ArrayList<>(allCards.subList(0, Math.min(size, allCards.size())));
}
```

### Fix 2: Fix PukerHelp HashMap (CRITICAL - 10 minutes)

```java
// In PukerHelp.java - Change line 19:
private final Map<Integer, Puke> randomPuke = new ConcurrentHashMap<>();

// Add constructor:
public PukerHelp() {
    this.randomPuke.putAll(Puke());
}

// Simplify getPuke():
public Puke getPuke(int index) {
    return randomPuke.get(index);
}
```

### Fix 3: Fix PukerGame Collections (CRITICAL - 20 minutes)

```java
// In PukerGame.java - Change lines 59-72:
private final Map<Integer, Integer> winMap = new ConcurrentHashMap<>();
private final Queue<Player> playerList = new ConcurrentLinkedQueue<>();
private final List<Puke> fiveSharePk = Collections.synchronizedList(new ArrayList<>());
private final Map<Integer, Integer> roundPoolBet = new ConcurrentHashMap<>();
private final AtomicReference<Player> currentPlayer = new AtomicReference<>();
```

### Fix 4: Add playerList.clear() (CRITICAL - 2 minutes)

```java
// In PukerGame.java - In gameStartHandle() method, add:
public void gameStartHandle() {
    this.fiveSharePk.clear();
    this.winMap.clear();
    this.playerList.clear();  // ✅ ADD THIS LINE
    this.roundPoolBet.clear();
    // ...
}
```

### Fix 5: Fix Player Card Lists (CRITICAL - 10 minutes)

```java
// In Player.java - Change lines 274, 276:
private final List<Puke> pkType = Collections.synchronizedList(new ArrayList<>());
private final List<Puke> fivePk = Collections.synchronizedList(new ArrayList<>());
```

### Fix 6: Fix GameRoom Collections (HIGH - 10 minutes)

```java
// In GameRoom.java - Change lines 46, 67:
private final Map<Integer, Player> playerMap = new ConcurrentHashMap<>();
private final Set<Player> spectatorList = ConcurrentHashMap.newKeySet();
```

### Fix 7: Fix HeartTimer (HIGH - 15 minutes)

```java
// Replace HeartTimer.java with AtomicLong version (see issue #13 above)
```

---

## 📈 VERIFICATION CHECKLIST

### After Applying Remaining Fixes

- [ ] Fix PukerKit seed list leak
- [ ] Fix PukerHelp HashMap → ConcurrentHashMap
- [ ] Fix PukerGame all collections → thread-safe versions
- [ ] Add playerList.clear() to gameStartHandle()
- [ ] Fix currentPlayer → AtomicReference
- [ ] Fix Player card lists → synchronized lists
- [ ] Fix GameRoom collections → ConcurrentHashMap
- [ ] Fix HeartTimer → AtomicLong
- [ ] Run load test with 100+ concurrent users for 1 hour
- [ ] Monitor memory usage (should be stable, not growing)
- [ ] Verify no ConcurrentModificationException in logs
- [ ] Verify game state consistency under concurrent access
- [ ] Verify no race conditions in card dealing

### Test Commands

```bash
# Run load test
k6 run load-testing/scripts/load.js --vus 100 --duration 1h

# Monitor memory
kubectl top pods -n texasholder --watch

# Check logs for exceptions
kubectl logs -l app=backend -n texasholder | grep -i "exception\|error\|concurrent"

# Check memory usage over time
kubectl exec -it backend-pod -n texasholder -- jstat -gc <pid> 1000
```

---

## 📚 REFERENCES

- [Java Concurrency in Practice](https://jcip.net/)
- [Oracle Java Tutorials: Concurrency](https://docs.oracle.com/javase/tutorial/essential/concurrency/)
- [Effective Java: Item 81 - Prefer concurrent collections](https://www.oracle.com/technical-resources/articles/java/effective-java.html)
- [Spring Boot Scheduling](https://docs.spring.io/spring-framework/docs/current/reference/html/integration.html#scheduling)
- [Caffeine Cache](https://github.com/ben-manes/caffeine)

---

## 🔄 CHANGE LOG

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2025-01-15 | Code Analysis | Initial critical issues documentation |
| 2.0 | 2025-01-15 | Code Analysis | Updated with fix status: 2 fixed, 2 partial, 9 not fixed |

---

## ⚠️ CURRENT STATUS WARNING

**9 out of 13 critical issues remain unfixed.**

The most critical remaining issues are:
1. **PukerKit** - Memory leak + race condition + predictable cards
2. **PukerGame collections** - All non-thread-safe, will crash under load
3. **Player card lists** - Non-thread-safe, data corruption risk
4. **PukerHelp HashMap** - Race condition on card access

**These issues will cause production outages under concurrent load. Please address them immediately.**
