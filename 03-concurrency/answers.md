# Java Concurrency -- Interview Answers

---

<!-- id: concurrency/thread-vs-runnable-vs-callable -->
## A1. Thread vs Runnable vs Callable ★

**Output:**

```
run
run2
f1 = Callable result
f2 = null
f3 = 99
```

The exact interleaving of pool-thread prints and main-thread prints depends on scheduling, but the `get()` calls block until each task completes, so the `f1`/`f2`/`f3` lines always reflect completed tasks.

**How the three `submit` overloads work:**

| Call | Overload | Lambda resolves to | `get()` returns |
|---|---|---|---|
| A: `submit(() -> "Callable result")` | `submit(Callable<T>)` | `Callable<String>` (returns a value) | The value returned by `call()` |
| B: `submit(() -> System.out.println("run"))` | `submit(Runnable)` | `Runnable` (void body) | `null` (Runnable has no return value) |
| C: `submit(() -> ..., 99)` | `submit(Runnable, T)` | `Runnable` (two-arg overload) | The sentinel value `99` passed as the second argument |

**Why `f2.get()` returns `null`:**
`submit(Runnable)` wraps the `Runnable` in a `FutureTask` with no result. When the task completes, `get()` returns `null` because there is nothing to return.

**Why `f3.get()` returns `99`:**
`submit(Runnable, T)` wraps the `Runnable` in a `FutureTask` with the given result sentinel. The `Runnable` itself never produces the value -- the sentinel is returned unconditionally upon successful completion.

**Why can't you pass a `Callable` to `new Thread()`?**
`Thread` accepts only `Runnable` in its constructor. `Callable` is a separate interface that does not extend `Runnable`. The key differences:

| Feature | Runnable | Callable |
|---|---|---|
| Method | `run()` | `call()` |
| Return value | `void` | Generic `V` |
| Checked exceptions | Cannot throw | Can throw |
| Introduced | Java 1.0 | Java 5 |

**Common misconception:** "Extending `Thread` is equivalent to implementing `Runnable`." It is not -- extending `Thread` wastes your single inheritance slot and tightly couples task logic with threading mechanics. Always prefer `Runnable` or `Callable`.

---

<!-- id: concurrency/synchronized-method-vs-block-class-level -->
## A2. synchronized -- Method vs Block, Class-Level vs Object-Level Locking ★★

**Yes, they CAN run concurrently.**

`methodA()` is a synchronized instance method -- it locks on `this` (the object instance).
`methodB()` synchronizes on `LockQuiz.class` (the Class object).

These are two completely different monitor objects, so the two threads acquire different locks and execute in parallel.

**Output (interleaved):**

```
A start
B start
A end    (or B end first -- order depends on scheduling)
B end
```

**Follow-ups:**

- If both used `synchronized (this)`: They would be mutually exclusive. One thread must wait for the other to release the instance lock.
- If `methodA` were `static synchronized`: It would lock on `LockQuiz.class`, same as `methodB`. They would become mutually exclusive because they compete for the same class-level monitor.

**Key rule:** `synchronized` instance methods lock on `this`. `synchronized` static methods lock on `ClassName.class`. A `synchronized` block locks on whatever object you specify. Two threads can run concurrently if and only if they acquire different lock objects.

**Common misconception:** "If a class has two synchronized methods, only one can run at a time." This is true only for two threads accessing the **same instance**. Two threads accessing **different instances** can run both methods simultaneously because each instance has its own monitor.

---

<!-- id: concurrency/volatile-what-it-guarantees-and-what-it -->
## A3. volatile -- What It Guarantees and What It DOESN'T ★★

**No, `VolatileCounter` is NOT thread-safe.**

`count++` is not atomic. It compiles to three operations:
1. Read `count` from memory
2. Increment the value
3. Write the result back

`volatile` guarantees **visibility** (every thread sees the latest write) and **ordering** (no reordering of reads/writes around the volatile access). It does **NOT** guarantee **atomicity** of compound operations like `count++`.

**Example failure scenario:**
1. Thread A reads `count = 5`
2. Thread B reads `count = 5` (before A writes)
3. Thread A writes `count = 6`
4. Thread B writes `count = 6` (increment lost!)

**What volatile guarantees:**
- **Visibility:** A write to a volatile variable is immediately visible to all threads.
- **Ordering:** Establishes a happens-before relationship. No compiler/CPU reordering across volatile reads/writes.

**What volatile does NOT guarantee:**
- **Atomicity of compound actions.** `count++`, `check-then-act`, read-modify-write are all unsafe even with `volatile`.

**Fix:** Use `AtomicInteger` and its `incrementAndGet()` method, or protect `count++` with `synchronized`.

---

<!-- id: concurrency/wait-notify-notifyall-why-inside -->
## A4. wait()/notify()/notifyAll() -- Why Inside synchronized? ★★

**The code throws `IllegalMonitorStateException` at runtime.**

Both `lock.wait()` and `lock.notify()` are called without the current thread owning the monitor of `lock`. Java mandates that you hold the object's monitor (via `synchronized`) before calling `wait()`, `notify()`, or `notifyAll()` on that object.

**Why Java requires this:**

Without the synchronized block, a classic race condition called the **lost wakeup** problem occurs:

1. Thread A checks a condition, decides it needs to wait.
2. Before Thread A actually calls `wait()`, Thread B changes the condition and calls `notify()`.
3. Thread A now calls `wait()` -- but the `notify()` already happened and is gone forever.
4. Thread A waits indefinitely. The notification is lost.

By requiring both the condition check and the `wait()` call to happen inside the same `synchronized` block, Java ensures that no other thread can call `notify()` between the check and the wait. The `wait()` method atomically releases the lock and suspends the thread, so there is no window for a lost notification.

**Common misconception:** "`wait()` and `notify()` are just thread methods." They are not -- they are methods on `Object`, and they operate on the object's intrinsic monitor. You must `synchronize` on **the same object** you call `wait()`/`notify()` on.

---

<!-- id: concurrency/thread-lifecycle-and-states -->
## A5. Thread Lifecycle and States ★

**Output:**

```
P1: NEW
P2: WAITING
P3: BLOCKED
P4: TERMINATED
```

**States at each point:**

| Point | State | Reason |
|---|---|---|
| P1 | `NEW` | Thread is created but `start()` has not been called |
| P2 | `WAITING` | Thread called `lock.wait()`, which releases the monitor and parks the thread |
| P3 | `BLOCKED` | Thread was notified (moved out of WAITING) but cannot proceed because main still holds the monitor inside the `synchronized` block |
| P4 | `TERMINATED` | Thread has finished execution, `join()` has returned |

The `CountDownLatch` ensures t has entered the `synchronized` block and is about to call `wait()`. The `Thread.sleep(100)` gives t time to actually enter `wait()`. At P2, t is likely in `WAITING`, but note that this sleep-based approach is **illustrative, not fully reliable** -- thread scheduling is non-deterministic, and the expected state is not guaranteed at the exact sampling moment. In production, use `jstack` or `ThreadMXBean` for reliable thread state inspection.

**Thread state transition diagram:**

```mermaid
stateDiagram-v2
    [*] --> NEW : Thread created
    NEW --> RUNNABLE : start()
    RUNNABLE --> BLOCKED : waiting for monitor lock
    RUNNABLE --> WAITING : wait(), join(), park()
    RUNNABLE --> TIMED_WAITING : sleep(ms), wait(ms), join(ms)
    BLOCKED --> RUNNABLE : lock acquired
    WAITING --> RUNNABLE : notify()/unpark() [LockSupport]
    WAITING --> BLOCKED : notify() [Object.wait → reacquire monitor]
    TIMED_WAITING --> RUNNABLE : timeout / notify / unpark
    TIMED_WAITING --> BLOCKED : timeout [was in wait(ms) → reacquire monitor]
    RUNNABLE --> TERMINATED : run() completes / exception
    TERMINATED --> [*]
```

> **Key insight:** WAITING->RUNNABLE is direct for `LockSupport.park()`. For `Object.wait()`, the thread must reacquire the monitor: WAITING->BLOCKED->RUNNABLE.

After `lock.notify()`, t is moved from the wait set to the entry set. But main still holds the lock (it is inside `synchronized (lock)` and sleeps 100ms). At P3, t is `BLOCKED` -- it has been notified and wants to re-acquire the monitor, but main has not released it yet.

**Can a thread move directly from WAITING to RUNNABLE?**

It depends on the mechanism. For `Object.wait()`, no -- the thread must reacquire the monitor first, so the transition is `WAITING` -> `BLOCKED` -> `RUNNABLE`. But for `LockSupport.park()`, yes -- the transition is direct (`WAITING` -> `RUNNABLE`) since no monitor is involved. When another thread calls `LockSupport.unpark(t)`, the parked thread moves straight to `RUNNABLE` without passing through `BLOCKED`.

**Full thread state machine:**

```
NEW -> RUNNABLE -> { BLOCKED | WAITING | TIMED_WAITING } -> RUNNABLE -> TERMINATED
```

**Key distinction:**
- **BLOCKED:** The thread is trying to enter a `synchronized` block but another thread holds the monitor. Involuntary wait.
- **WAITING:** The thread voluntarily parked itself by calling `wait()`, `join()`, or `LockSupport.park()`. Waiting for an explicit signal.

---

<!-- id: concurrency/deadlock-livelock-starvation -->
## A6. Deadlock, Livelock, Starvation ★★★

**Yes, this code WILL deadlock -- deterministically, every time.**

The `CountDownLatch` eliminates timing uncertainty. Here is the exact sequence:

1. Thread-1 calls `method1()`, acquires `lockA`, prints "holds lockA", calls `bothLocked.countDown()`.
2. Thread-2 calls `method2()`, acquires `lockB`, prints "holds lockB", calls `bothLocked.countDown()`.
3. Both threads now pass `bothLocked.await()` -- the latch reaches zero, so both proceed.
4. Thread-1 tries to acquire `lockB` -- **blocked** (Thread-2 holds it).
5. Thread-2 tries to acquire `lockA` -- **blocked** (Thread-1 holds it).

Both threads are now waiting for a lock the other holds. Neither can proceed. Unlike the `Thread.sleep()`-based version (which only deadlocks with "high probability" depending on scheduling), the `CountDownLatch` guarantees that both threads hold their first lock before either attempts the second. All four Coffman conditions are met: mutual exclusion, hold-and-wait, no preemption, circular wait.

**How to detect programmatically:**

```java
ThreadMXBean bean = ManagementFactory.getThreadMXBean();
long[] deadlockedThreads = bean.findDeadlockedThreads();
if (deadlockedThreads != null) {
    ThreadInfo[] infos = bean.getThreadInfo(deadlockedThreads, true, true);
    for (ThreadInfo info : infos) {
        System.out.println(info);
    }
}
```

You can also use `jstack <pid>` or `jconsole` to detect deadlocks at runtime.

**How to fix (without removing synchronization):**

1. **Consistent lock ordering:** Always acquire `lockA` before `lockB` in every method.
2. **Use `tryLock()` with timeout** via `ReentrantLock` -- back off if the second lock is unavailable.
3. **Use a single coarser lock** if the fine-grained locking is not needed for performance.

**Livelock vs Deadlock vs Starvation:**

- **Deadlock:** Threads are permanently blocked waiting for each other.
- **Livelock:** Threads are not blocked but keep changing state in response to each other, making no progress (like two people in a hallway stepping aside in the same direction repeatedly).
- **Starvation:** A thread is perpetually denied access to a resource because other threads with higher priority keep getting it.

---

<!-- id: concurrency/threadlocal-use-cases-and-memory-leak -->
## A7. ThreadLocal -- Use Cases and Memory Leak Risks ★★

**Output (typical):**

```
Task1 [pool-1-thread-1] user=Alice
Task2 [pool-1-thread-2] user=Bob
Task3 [pool-1-thread-1] user=Alice (expected null!)
Task4 [pool-1-thread-2] user=Bob (expected null!)
```

The exact thread assignment depends on scheduling, but the critical observation is: **Tasks 3 and 4 never set `USER_CONTEXT`, yet they see "Alice" or "Bob"** because they run on pool threads that still carry the `ThreadLocal` values from previous tasks. This is the leak in action.

**The hidden danger: stale data leaking across unrelated tasks.**

In a real application (e.g., a web server), this means one user's request could see another user's security context, database connection, or transaction state. This is not just a memory leak -- it is a correctness and security bug.

**Why ThreadLocal leaks specifically in thread pools:**

- Each `Thread` has a `ThreadLocalMap` field.
- In a normal thread, when the thread dies, its `ThreadLocalMap` is garbage-collected.
- In a thread pool, **threads are reused and never die.** The `ThreadLocalMap` entries persist for the lifetime of the pool thread.
- `ThreadLocalMap` uses the `ThreadLocal` instance as a key via `WeakReference`. If the `ThreadLocal` itself is garbage-collected, the key becomes `null`, but the **value** is still strongly referenced by the map entry.
- These stale entries are only cleaned up lazily (during `set()`/`get()`/`remove()` calls), so they can accumulate.

**The fix:** Always call `remove()` in a `finally` block after use, especially in thread pool tasks.

```java
pool.submit(() -> {
    try {
        USER_CONTEXT.set("Alice");
        // use it
    } finally {
        USER_CONTEXT.remove();
    }
});
```

**Use cases for ThreadLocal:**
- Per-thread `SimpleDateFormat` (pre-Java 8, since `SimpleDateFormat` is not thread-safe)
- Per-thread database connections or transactions
- Per-request user context in web frameworks (e.g., `SecurityContextHolder` in Spring Security)
- Per-thread `Random` instances to avoid contention (see `ThreadLocalRandom`)

---

<!-- id: concurrency/completablefuture-thread-ambiguity-and -->
## A8. CompletableFuture Thread Ambiguity and Future Exception Handling ★★

**Output (typical):**

```
Caught: ExecutionException
B thread: main
C thread: ForkJoinPool.commonPool-worker-1
```

**The program does NOT terminate** because `es.shutdown()` is never called. The `ExecutorService` created by `newFixedThreadPool(2)` uses non-daemon threads that remain alive waiting for new tasks, preventing JVM shutdown.

**Part A -- exception wrapping:**

When the submitted `Runnable` throws `RuntimeException("Boom!")`, `f1.get()` wraps it in an `ExecutionException`. That is why the catch block prints `ExecutionException`, not `RuntimeException`.

**Part B vs Part C -- the thread ambiguity of `thenApply`:**

This is the key insight. For non-async methods (`thenApply`, `thenAccept`, `thenRun`), the JVM makes no guarantee about which thread executes the stage:

- **Part B** (`fast`): The `supplyAsync` completes before `thenApply` is registered (thanks to the 200ms sleep). When a stage is already complete at the time `thenApply` is called, the calling thread (`main`) typically executes the function inline. That is why it prints `main`.

- **Part C** (`slow`): The `supplyAsync` completes after `thenApply` is registered (the supplier sleeps 500ms). When a stage completes after `thenApply` has been registered, the completing thread (a `ForkJoinPool.commonPool` worker) executes the dependent stage. That is why it prints a ForkJoinPool worker name.

**The rule:** A non-async `thenApply(fn)` can execute `fn` on:
1. The thread that completed the previous stage (if it finishes after `thenApply` is registered).
2. The thread that calls `thenApply` (if the previous stage already completed).
3. Any other thread in certain race conditions during registration.

**If you need a specific thread pool, use `thenApplyAsync(fn, executor)`.**

**`Future.get()` vs `CompletableFuture.join()`:**

| Feature | `Future.get()` | `CompletableFuture.join()` |
|---|---|---|
| Checked exceptions | Throws `InterruptedException`, `ExecutionException` | Throws unchecked `CompletionException` |
| Exception wrapping | Wraps task exception in `ExecutionException` | Wraps in `CompletionException` |
| Use in lambdas | Awkward (must catch checked exceptions) | Clean (unchecked only) |

**Common misconception:** "The common ForkJoinPool always runs `CompletableFuture` stages." Only `*Async` methods without an explicit executor use the common ForkJoinPool. Non-async methods (`thenApply`, `thenAccept`) can run on any involved thread.

---

<!-- id: concurrency/reentrantlock-vs-synchronized -->
## A9. ReentrantLock vs synchronized ★★

**Output:**

```
Count: 4
```

Each thread increments `count` twice (once for each `lock.lock()` call inside `increment()`). Two threads run, so `4` total. The lock is reentrant -- the same thread can acquire it multiple times without deadlocking. Each `lock()` must have a matching `unlock()`.

**If you remove the `finally` blocks:**

If an exception occurs between `lock()` and `unlock()`, the lock is never released. All other threads waiting for that lock are permanently blocked. With `synchronized`, the JVM automatically releases the monitor when exiting the block (even via exception). With `ReentrantLock`, **you** are responsible for releasing it -- hence the `finally` block is mandatory.

**Three capabilities `ReentrantLock` provides that `synchronized` does not:**

1. **`tryLock()` with timeout:** Attempt to acquire the lock without blocking indefinitely. Useful for deadlock avoidance.
   ```java
   if (lock.tryLock(1, TimeUnit.SECONDS)) {
       try { /* critical section */ } finally { lock.unlock(); }
   } else { /* could not acquire */ }
   ```

2. **Fairness policy:** `new ReentrantLock(true)` creates a fair lock that grants access to the longest-waiting thread. `synchronized` makes no fairness guarantees.

3. **Multiple condition variables:** `lock.newCondition()` creates independent wait-sets. With `synchronized`, you have only one wait-set per object (one `wait()`/`notify()` channel). With `ReentrantLock`, you can have separate `Condition` objects for separate conditions (e.g., "not full" and "not empty" in a bounded buffer).

**Bonus:**
4. **`lockInterruptibly()`:** A thread waiting to acquire the lock can be interrupted, unlike `synchronized` where a thread blocked on monitor entry cannot be interrupted.

---

<!-- id: concurrency/countdownlatch-cyclicbarrier-semaphore -->
## A10. CountDownLatch, CyclicBarrier, Semaphore ★★

**Output (first half):**

```
Worker 1 done      (order of 1,2,3 is nondeterministic)
Worker 3 done
Worker 2 done
All workers finished
```

`latch.await()` blocks main until all three workers call `countDown()`. The order of "Worker N done" depends on thread scheduling, but "All workers finished" is always last in this group.

**Output (second half):**

```
Phase1 Worker 1
Phase1 Worker 3
Phase1 Worker 2
Barrier action by Thread-5     (whichever thread arrives last)
Phase2 Worker 2
Phase2 Worker 1
Phase2 Worker 3
```

All three threads must reach `barrier.await()` before any can proceed. The barrier action (the `Runnable` passed to the constructor) is executed by the **last thread to arrive**. After that, all threads are released and print their Phase2 messages.

**Fundamental differences:**

| Feature | CountDownLatch | CyclicBarrier |
|---|---|---|
| Reusable | No, single-use | Yes, can be reset/reused |
| Who waits | Any thread calls `await()` | The participating threads themselves call `await()` |
| Countdown | External threads call `countDown()` | Each thread implicitly counts down by calling `await()` |
| Action on completion | None built-in | Optional `Runnable` barrier action |
| Reset | Cannot be reset | Automatically resets after all threads pass, or manually via `reset()` |

**Can a CountDownLatch be reset?** No. Once the count reaches zero, it stays at zero permanently. If you need a resettable latch, use `CyclicBarrier` or `Phaser`.

**Can CyclicBarrier replace CountDownLatch here?** For the first part, not cleanly. `CountDownLatch` decouples the waiting thread (main) from the counting threads (workers). With `CyclicBarrier`, the main thread would need to be one of the barrier parties, changing the design. They serve different coordination patterns.

---

<!-- id: concurrency/atomic-classes-and-cas -->
## A11. Atomic Classes and CAS ★★★

**`SafeSequence` IS thread-safe.** `getAndIncrement()` is a single atomic operation implemented via CAS. No two threads can get the same sequence number.

**`UnsafeCheck` is NOT thread-safe.** Even though each individual operation (`get()` and `incrementAndGet()`) is atomic, the **compound check-then-act** operation is not atomic:

1. Thread A calls `value.get()` and sees `0`.
2. Thread B calls `value.get()` and sees `0`.
3. Both threads enter the `if` block.
4. Both call `incrementAndGet()`.
5. `value` ends up as `2` instead of `1`.

**The fix:** Use `compareAndSet()`:

```java
public void checkAndAct() {
    value.compareAndSet(0, 1);  // atomic check-then-act
}
```

**What is CAS (Compare-And-Swap)?**

CAS is a CPU-level atomic instruction. It takes three operands: a memory location, an expected old value, and a new value. It atomically:
1. Reads the current value at the memory location.
2. If it equals the expected old value, writes the new value.
3. Returns whether the swap succeeded.

Java's `AtomicInteger.compareAndSet(expect, update)` maps to this instruction. `Unsafe.compareAndSwapInt()` is the low-level mechanism.

**The ABA Problem:**

1. Thread A reads value `A`.
2. Thread B changes `A` to `B`, then back to `A`.
3. Thread A performs CAS, sees `A`, succeeds -- but the value has been modified in between. Thread A is unaware of the intermediate state change.

This matters when the value represents a pointer (e.g., in lock-free data structures where the node at that address may have been recycled).

**Java's solution:** `AtomicStampedReference` pairs the reference with an integer stamp (version number). CAS checks both the reference and the stamp, detecting the ABA change.

---

<!-- id: concurrency/happens-before-relationship -->
## A12. Happens-Before Relationship ★★★

**No, the assertion CANNOT fail (assuming `flag` is `volatile`).**

**Reasoning using happens-before rules:**

1. **Program order rule:** `x = 42` (S1) happens-before `flag = true` (S2) within Thread 1.
2. **Volatile variable rule:** A write to a volatile variable happens-before every subsequent read of that variable. So `flag = true` (S2) happens-before the read of `flag` (S3) in Thread 2.
3. **Transitivity:** S1 happens-before S2, and S2 happens-before S3, therefore S1 happens-before S3. This means the write `x = 42` is visible to Thread 2 when it reads `flag == true`.

So if Thread 2 enters the `if` block (meaning it sees `flag == true`), it is guaranteed to see `x == 42`. The assertion holds.

**What if `flag` were NOT volatile?**

The assertion **COULD fail.** Without `volatile`:
- There is no happens-before relationship between the write in Thread 1 and the read in Thread 2.
- The JVM and CPU are free to reorder S1 and S2 within Thread 1 (since there is no data dependency between them from Thread 1's perspective).
- Thread 2 might see `flag == true` but `x == 0` due to reordering or caching.

**"Happens-before" is NOT "happens before in time."**

The happens-before relationship is a formal guarantee in the Java Memory Model (JMM). It means: if action A happens-before action B, then A's effects are **visible** to B. Two actions can happen-before each other even if they execute in the opposite chronological order on different CPUs. Conversely, one action can execute before another in wall-clock time without any happens-before relationship (and thus no visibility guarantee).

**Key happens-before rules:**
1. Program order within a single thread
2. Monitor unlock happens-before subsequent lock of the same monitor
3. Volatile write happens-before subsequent volatile read of the same variable
4. `Thread.start()` happens-before any action in the started thread
5. All actions in a thread happen-before `Thread.join()` returns
6. Transitivity

---

<!-- id: concurrency/producer-consumer-problem -->
## A13. Producer-Consumer Problem ★★

**The bug: `if` should be `while` on lines X and Y.**

```java
// BROKEN
if (buffer.size() == MAX) {
    wait();
}

// FIXED
while (buffer.size() == MAX) {
    wait();
}
```

**Why this is broken:**

With multiple producers and consumers and `notify()` (not `notifyAll()`), this scenario occurs:

1. Consumer C1 finds buffer empty, calls `wait()`.
2. Consumer C2 finds buffer empty, calls `wait()`.
3. Producer P1 adds an item, calls `notify()`. Suppose C1 is woken.
4. Before C1 acquires the lock, Consumer C3 acquires it, consumes the item.
5. C1 finally acquires the lock and proceeds past the `if` -- but the buffer is empty again.
6. `buffer.removeFirst()` throws `NoSuchElementException`.

With `while`, C1 would re-check the condition after waking and go back to `wait()`.

**What is a spurious wakeup?**

The JVM specification allows threads to wake from `wait()` without being notified, interrupted, or timed out. This is a "spurious wakeup." It is rare but permitted by the spec because it simplifies the implementation on certain operating systems (POSIX allows `pthread_cond_wait` to return spuriously). The `while` loop guard handles this case automatically.

**What to use from `java.util.concurrent`:**

`BlockingQueue` (e.g., `ArrayBlockingQueue`, `LinkedBlockingQueue`):

```java
BlockingQueue<Integer> queue = new ArrayBlockingQueue<>(5);
// Producer
queue.put(val);       // blocks if full
// Consumer
int val = queue.take(); // blocks if empty
```

No manual synchronization, no `wait()`/`notify()`, no spurious wakeup bugs.

---

<!-- id: concurrency/thread-safety-of-collections -->
## A14. Thread Safety of Collections ★★

**The code can throw `ConcurrentModificationException` at line A.**

`Collections.synchronizedList()` synchronizes individual method calls (`add`, `remove`, `get`), but iteration is **not** automatically synchronized. The iterator takes a snapshot of the expected modification count. When Thread 2 calls `remove(0)` during Thread 1's iteration, the modification count changes and the iterator detects this, throwing `ConcurrentModificationException`.

**Fix:** Manually synchronize iteration:

```java
synchronized (syncList) {
    for (Integer val : syncList) {
        System.out.println(val);
    }
}
```

**`ConcurrentHashMap` vs `Collections.synchronizedMap()`:**

| Feature | `synchronizedMap` | `ConcurrentHashMap` |
|---|---|---|
| Locking | Single lock for entire map | Segment/bucket-level locking (Java 8+: CAS + synchronized per bucket) |
| Iteration | Fails fast (throws CME) | Weakly consistent (never throws CME, may or may not reflect concurrent changes) |
| Null keys/values | Allowed (if underlying map allows) | NOT allowed |
| Compound operations | Not atomic (check-then-act needs external sync) | Provides atomic `putIfAbsent`, `compute`, `merge` |
| Performance under contention | Poor (all threads compete for one lock) | High (fine-grained locking, concurrent reads without locking) |

**Copy-on-write collections:**

`CopyOnWriteArrayList` and `CopyOnWriteArraySet` make a fresh copy of the underlying array on every mutation (add, set, remove). Reads operate on the existing snapshot with no synchronization.

- Reads: extremely fast, no locking.
- Writes: expensive (full array copy).
- Iteration: safe -- iterates over the snapshot that existed when the iterator was created.
- Best for: read-heavy, write-rare scenarios (e.g., listener lists, configuration).

---

<!-- id: concurrency/fork-join-framework -->
## A15. Fork/Join Framework ★★★

**Output (thread names vary):**

```
ForkJoinPool-1-worker-1 sums [0..1] = 3
ForkJoinPool-1-worker-2 sums [2..3] = 7
ForkJoinPool-1-worker-1 sums [4..5] = 11
ForkJoinPool-1-worker-2 sums [6..7] = 15
Total: 36
```

The array `{1,2,3,4,5,6,7,8}` is recursively split until each chunk has at most 3 elements (THRESHOLD). The pool has 2 worker threads that process the chunks.

**Split breakdown:**

- `[0,8)` -> split at mid=4: `[0,4)` and `[4,8)`
- `[0,4)` -> split at mid=2: `[0,2)` and `[2,4)`
  - `[0,2)`: size 2 <= 3, sum = 1+2 = 3
  - `[2,4)`: size 2 <= 3, sum = 3+4 = 7
- `[4,8)` -> split at mid=6: `[4,6)` and `[6,8)`
  - `[4,6)`: size 2 <= 3, sum = 5+6 = 11
  - `[6,8)`: size 2 <= 3, sum = 7+8 = 15

Total: 3 + 7 + 11 + 15 = 36. Correct.

**What is work-stealing?**

Each worker thread has its own double-ended queue (deque) of tasks. When a thread has no more tasks in its own deque, it **steals** tasks from the tail of another thread's deque. This provides automatic load balancing without central coordination.

**Why `fork()` + `compute()` + `join()` is preferred over `fork()` + `fork()` + `join()` + `join()`:**

```java
// PREFERRED
left.fork();          // push left to deque for another thread to steal
long rightResult = right.compute();  // compute right in CURRENT thread
long leftResult  = left.join();      // wait for left

// SUBOPTIMAL
left.fork();
right.fork();         // both pushed to deque
long leftResult  = left.join();   // current thread sits idle waiting!
long rightResult = right.join();
```

In the preferred pattern, the current thread stays busy computing the right subtask while the left subtask may be stolen by another thread. In the suboptimal pattern, the current thread forks both tasks and then blocks on `join()`, wasting CPU time. Even with work-stealing the current thread might end up stealing its own task back, adding unnecessary overhead.

**`invokeAll(left, right)` (used in the question) is equivalent to the preferred pattern internally.** It forks all but the last task, computes the last one in the current thread, then joins the forked ones.

**Common misconception:** "Fork/Join is always faster than a plain thread pool." Fork/Join excels at recursive divide-and-conquer problems with uneven workloads where work-stealing shines. For uniform independent tasks, a simple `ExecutorService` with a fixed thread pool is simpler and equally fast.

---

<!-- id: concurrency/virtual-threads-java-21 -->
## A16. Virtual Threads (Java 21) ★★

**Part A output (approximate):**

```
Virtual: ~1100ms
```

100,000 virtual threads, each sleeping 1 second, complete in roughly 1 second total. This would be impossible with platform threads -- creating 100,000 OS threads would exhaust memory or hit OS limits. Virtual threads are **not** mapped 1:1 to OS threads. The JVM schedules them onto a small pool of **carrier threads** (platform threads, typically equal to `Runtime.availableProcessors()`). When a virtual thread blocks (sleep, I/O, lock), it **unmounts** from its carrier thread, freeing it for other virtual threads.

**Part B output:**

```
Counter (synchronized): 100
```

This produces the correct result, but it runs much slower than expected. With 100 virtual threads each sleeping 10ms inside `synchronized`, the total time is approximately 100 x 10ms = 1 second (sequential). The slowness is due to **mutual exclusion**: the `synchronized` block serializes all 100 virtual threads, so only one can hold the lock at a time, and each sleeps 10ms while holding it. Pinning is a separate, additional problem -- when a virtual thread performs a blocking operation (such as `Thread.sleep()`, I/O, or `wait()`) while holding a monitor (i.e., inside a `synchronized` block), it is pinned to its carrier thread, meaning the carrier cannot run other virtual threads. Simply entering and exiting a `synchronized` block without blocking does **not** cause pinning. This wastes carrier threads but is not the primary cause of the sequential execution here; even with `ReentrantLock` (which avoids pinning), the lock still serializes access.

**Part C output:**

```
Counter (ReentrantLock): 100
```

This also produces the correct result. `ReentrantLock` avoids pinning, so virtual threads can unmount from their carrier threads during `Thread.sleep()` even while holding the lock -- freeing carrier threads to run other virtual threads. However, since all 100 virtual threads contend on the same lock, they are still serialized, and the wall-clock time is similar to Part B (approximately 100 x 10ms = 1 second). The real benefit of avoiding pinning shows when other non-contending virtual threads exist: with `synchronized`, pinned threads would monopolize carrier threads and starve unrelated work, whereas with `ReentrantLock`, the carriers are freed during blocking and can service other virtual threads.

**What is "pinning"?**

A virtual thread becomes **pinned** to its carrier thread when it performs a blocking operation (such as `Thread.sleep()`, I/O, or `Object.wait()`) while holding a monitor (i.e., inside a `synchronized` block or method). While pinned, the virtual thread cannot unmount -- the blocking operation blocks the carrier thread directly. This reduces the effective concurrency to the number of carrier threads. Note that simply entering and exiting a `synchronized` block without performing a blocking operation does **not** pin the virtual thread.

**Why `synchronized` causes pinning but `ReentrantLock` does not:**

`synchronized` uses the JVM's native monitor mechanism, which is tied to the OS thread. The JVM cannot unmount a virtual thread while it holds a native monitor because the monitor is associated with the carrier thread. If the virtual thread blocks while holding that monitor, the carrier thread is blocked too. `ReentrantLock` is implemented in pure Java using `LockSupport.park()`, which the virtual thread scheduler understands and can intercept to unmount the virtual thread, even while the lock is held.

**When NOT to use virtual threads:**

- **CPU-bound tasks:** Virtual threads provide no benefit when threads are not blocking. They add scheduling overhead for pure computation.
- **Code that relies on `ThreadLocal` for pooling:** Virtual threads are created in vast numbers; storing a database connection per virtual thread via `ThreadLocal` would exhaust connection pools. Use scoped values (`ScopedValue`, preview in Java 21) instead.
- **Code heavy with `synchronized` blocks that contain blocking operations:** Pinning eliminates the benefit of virtual threads. Migrate to `ReentrantLock` first.

---

<!-- id: concurrency/stampedlock-optimistic-read-pattern -->
## A17. StampedLock -- Optimistic Read Pattern ★★★

**What can go wrong without `validate()`:**

Without the `validate()` check, a concurrent write could modify `x` and `y` between the two reads, producing an inconsistent snapshot. For example:

1. Reader reads `x = 3.0`.
2. Writer changes `x = 5.0` and `y = 5.0`.
3. Reader reads `y = 5.0` (new value).
4. Reader computes `sqrt(3^2 + 5^2) = sqrt(34)` -- a distance that never existed.

The `validate(stamp)` call detects that a write occurred since `tryOptimisticRead()` and falls back to a pessimistic read lock that guarantees a consistent snapshot.

**How the optimistic read pattern works:**

1. `tryOptimisticRead()` returns a stamp without acquiring any lock. This is essentially free -- no contention, no blocking.
2. Read the fields into local variables.
3. `validate(stamp)` checks whether any write lock was acquired since the stamp was obtained. If no writes occurred, the read is valid. If a write occurred, the stamp is invalid.
4. On invalid stamp, fall back to `readLock()` for a guaranteed consistent read.

**Why optimistic reading is faster than a traditional read lock:**

`ReentrantReadWriteLock.readLock()` requires atomic CAS operations to increment a reader count, even when no writers are present. Under heavy read contention, these CAS operations create cache-line bouncing across CPU cores. `tryOptimisticRead()` does a single volatile read of the stamp -- no CAS, no contention between readers.

**Can `StampedLock` be used reentrantly?**

**No.** `StampedLock` is NOT reentrant. The `nestedWrite()` method in the question will **deadlock**. The second `sl.writeLock()` call blocks forever because the same thread already holds the write lock and `StampedLock` does not track ownership.

**When to choose StampedLock over ReentrantReadWriteLock:**

| Feature | `ReentrantReadWriteLock` | `StampedLock` |
|---|---|---|
| Reentrant | Yes | **No** |
| Optimistic reads | No | Yes |
| Condition variables | Yes (`readLock().newCondition()`) | No |
| Read throughput | Good (but CAS contention under heavy reads) | Excellent (optimistic reads are almost free) |
| Complexity | Moderate | High (must handle validation failures) |

Use `StampedLock` when: reads vastly outnumber writes, you need maximum read throughput, and you do not need reentrancy or conditions. Use `ReentrantReadWriteLock` when you need reentrancy, condition variables, or simpler code.

---

<!-- id: concurrency/completablefuture-composition-thencompose -->
## A18. CompletableFuture Composition -- thenCompose vs thenApply ★★

**Chain 1 output:**

```
result1: Orders for User-1
result2: Orders for User-1
```

Both produce the same final value, but their types are different:

- `result1` is `CompletableFuture<String>` -- `thenCompose` flattens the nested future.
- `result2` is `CompletableFuture<CompletableFuture<String>>` -- `thenApply` does not flatten, so you get a nested future. You must call `.join().join()` to extract the value.

**The analogy:** `thenCompose` is `flatMap` (or `>>=` in Haskell). `thenApply` is `map`. Just as `Stream.flatMap` flattens `Stream<Stream<T>>` to `Stream<T>`, `thenCompose` flattens `CompletableFuture<CompletableFuture<T>>` to `CompletableFuture<T>`.

**When to use which:**
- `thenApply(fn)`: When `fn` returns a plain value. `String -> String`.
- `thenCompose(fn)`: When `fn` returns a `CompletableFuture`. `String -> CompletableFuture<String>`. This is the case when chaining async operations.

**Chain 2 output:**

```
Fallback: Invalid id: -1
```

`fetchUser(-1)` throws `IllegalArgumentException`. The `thenCompose` stage is skipped (the future is already completed exceptionally). `exceptionally` catches the exception and returns the fallback string. Note that `exceptionally` receives a `CompletionException` that wraps the original exception, hence `ex.getCause().getMessage()`.

**Chain 3 output:**

```
Handled: Invalid id: -1
```

`handle` is called regardless of success or failure. When the future completes exceptionally, `result` is `null` and `ex` is the `CompletionException`. When it completes normally, `ex` is `null` and `result` holds the value.

**`exceptionally` vs `handle`:**

| Feature | `exceptionally` | `handle` |
|---|---|---|
| Called on success | No | Yes (with `ex == null`) |
| Called on failure | Yes | Yes (with `result == null`) |
| Can transform success | No | Yes |
| Return type | Same as input future's type | Can change the type |

**Can `handle` transform a success result?** Yes. This is a key difference from `exceptionally`. You can use `handle` to map a success value to something else or to transform both success and failure into a unified result type.

---

<!-- id: concurrency/safe-publication -->
## A19. Safe Publication ★★

**Case A: UNSAFE.**

`holderA` is not `volatile` and `Holder.value` is not `final`. Thread 2 can observe a **partially constructed object**: it may see `holderA != null` (the reference was published) but `holderA.value == 0` (the field assignment `this.value = v` has not yet been flushed from Thread 1's cache or was reordered after the reference publication). This is a classic safe publication failure.

**Case B: SAFE (for the value), with a caveat.**

If Thread 2 sees `holderB != null`, it is **guaranteed** to see `holderB.value == 42`. The JMM's final field semantics guarantee that: once a constructor finishes writing a `final` field, any thread that obtains a reference to that object (even through a data race) will see the correctly initialized `final` field.

**Caveat:** The reference `holderB` itself is not `volatile`, so Thread 2 might never see the write to `holderB` (it may remain `null` in Thread 2's view indefinitely). But **if** it sees a non-null reference, the `final` value is correct.

**Case C: SAFE.**

`arrayC` is `volatile`. The volatile write in Thread 1 establishes a happens-before relationship with the volatile read in Thread 2. If Thread 2 reads a non-null `arrayC`, all writes that happened before the volatile store (including the array element initialization `{1, 2, 3}`) are visible. `arr[0]` is guaranteed to be `1`.

**Case D: Publication is SAFE, but mutation is UNSAFE.**

`AtomicReference.set()` establishes a happens-before relationship, so if Thread 2 reads a non-null array, it sees `{1, 2, 3}`. However, the subsequent mutation `d[0] = 99` has **no happens-before relationship** with other threads reading `d[0]`. Two threads mutating the array concurrently via `refD.get()` can race. To safely mutate shared array elements, use `AtomicIntegerArray` or external synchronization.

**The four safe publication idioms** (per Goetz et al., *Java Concurrency in Practice*, Section 3.5.3):

1. **Static initializer:** `static Holder h = new Holder(42);` -- the JVM guarantees class initialization safety (the class initialization lock ensures visibility).
2. **Volatile field or AtomicReference:** `volatile Holder h;` or `AtomicReference<Holder> ref;` -- both provide the same happens-before guarantee (volatile write happens-before volatile read). `AtomicReference` uses a volatile field internally, so these are a single idiom.
3. **Final field:** If the object's fields are `final`, the JMM guarantees they are visible to any thread that obtains a reference to the object, even without synchronization (provided `this` does not escape during construction).
4. **Properly locked field:** A field written under a lock is visible to any thread that subsequently acquires the same lock.

**Why does the final field guarantee work?**

The JVM inserts a **store-store barrier** after the constructor of an object with `final` fields. This barrier ensures that the `final` field writes are flushed to main memory before the object reference can be published. The barrier prevents the compiler and CPU from reordering the reference publication before the `final` field initialization.

---

<!-- id: concurrency/structured-concurrency-java-21-preview -->
## A20. Structured Concurrency (Java 21 Preview) ★★★

**What can go wrong in `fetchUnstructured()`:**

Three failure modes:

1. **Leaked tasks:** If `fetchUser()` throws, `userFuture.get()` propagates the exception. But `fetchOrder()` is still running in the background -- nobody cancels it, nobody waits for it. The `ExecutorService` and its thread are leaked.

2. **Lost exceptions:** If `fetchOrder()` throws but `fetchUser()` succeeds, the exception from `fetchOrder()` surfaces when `orderFuture.get()` is called. But if `fetchUser()` throws first, the code never reaches `orderFuture.get()`, and the `fetchOrder()` exception is silently lost.

3. **No cancellation on failure:** Even if you add a `finally` block to cancel the other future, `Future.cancel()` is best-effort and does not guarantee the task stops. The interrupted task may ignore the interrupt.

**How `fetchStructured()` fixes it:**

```java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    Subtask<User> userTask = scope.fork(() -> fetchUser());
    Subtask<Order> orderTask = scope.fork(() -> fetchOrder());
    scope.join();            // wait for all subtasks
    scope.throwIfFailed();   // propagate first failure
    // both succeeded -- safe to get results
}
```

**Key guarantees of `StructuredTaskScope`:**

1. **Lifetime containment:** All forked subtasks are guaranteed to complete before the `try-with-resources` block exits. No leaked threads.
2. **Cancellation on failure (`ShutdownOnFailure`):** If any subtask fails, the scope cancels (interrupts) all remaining subtasks. No wasted work.
3. **Exception propagation:** `throwIfFailed()` throws the first exception. No lost exceptions.
4. **Thread dump clarity:** The forked subtasks appear as children of the parent in thread dumps, making debugging straightforward.

**`ShutdownOnFailure` vs `ShutdownOnSuccess`:**

| Policy | Behavior | Use case |
|---|---|---|
| `ShutdownOnFailure` | Cancels all remaining subtasks when any subtask **fails** | "All must succeed" -- fetch user AND orders |
| `ShutdownOnSuccess` | Cancels all remaining subtasks when any subtask **succeeds** | "First result wins" -- query multiple mirrors, take the fastest response |

**How structured concurrency relates to virtual threads:**

Structured concurrency is designed to work with virtual threads. Since virtual threads are cheap (a few hundred bytes of stack), creating one per `scope.fork()` is efficient. With platform threads, the cost of creating a thread per subtask would make structured concurrency impractical for fine-grained parallelism.

**What happens if you call `scope.fork()` after `scope.join()`?**

It throws `IllegalStateException`. Once `join()` has been called, the scope does not accept new subtasks. This enforces the structured discipline: all subtasks must be forked before the join point.
