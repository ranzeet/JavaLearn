# Java Concurrency -- Interview Questions

---

<!-- id: concurrency/thread-vs-runnable-vs-callable -->
## Q1. Thread vs Runnable vs Callable ★

What does the following code print? Pay close attention to each `submit` overload and the return value of `get()`.

```java
import java.util.concurrent.*;

public class CallableVsRunnable {
    public static void main(String[] args) throws Exception {
        ExecutorService es = Executors.newSingleThreadExecutor();

        // Three submit overloads — what does each get() return?
        Future<String>  f1 = es.submit(() -> "Callable result");          // A
        Future<?>       f2 = es.submit(() -> System.out.println("run"));  // B
        Future<Integer> f3 = es.submit(() -> System.out.println("run2"), 99); // C

        System.out.println("f1 = " + f1.get());
        System.out.println("f2 = " + f2.get());
        System.out.println("f3 = " + f3.get());
        es.shutdown();
    }
}
```

Follow-up: Why does `f2.get()` return `null`? Why does `f3.get()` return `99` even though the `Runnable` never produces that value? Why can't you pass a `Callable` to `new Thread()`?

---

<!-- id: concurrency/synchronized-method-vs-block-class-level -->
## Q2. synchronized -- Method vs Block, Class-Level vs Object-Level Locking ★★

Two threads call `methodA()` and `methodB()` simultaneously on the **same** instance. Can they run concurrently?

```java
public class LockQuiz {
    public synchronized void methodA() {
        System.out.println("A start");
        try { Thread.sleep(2000); } catch (InterruptedException e) {}
        System.out.println("A end");
    }

    public void methodB() {
        synchronized (LockQuiz.class) {
            System.out.println("B start");
            try { Thread.sleep(2000); } catch (InterruptedException e) {}
            System.out.println("B end");
        }
    }
}
```

Follow-up: What if both methods used `synchronized (this)`? What if `methodA` were `static synchronized`?

---

<!-- id: concurrency/volatile-what-it-guarantees-and-what-it -->
## Q3. volatile -- What It Guarantees and What It DOESN'T ★★

Is the following class thread-safe? Explain.

```java
public class VolatileCounter {
    private volatile int count = 0;

    public void increment() {
        count++;   // is this atomic?
    }

    public int getCount() {
        return count;
    }
}
```

Follow-up: What exactly does `volatile` guarantee? Name one thing it guarantees and one thing it does NOT.

---

<!-- id: concurrency/wait-notify-notifyall-why-inside -->
## Q4. wait()/notify()/notifyAll() -- Why Inside synchronized? ★★

What exception does this code throw at runtime, and why?

```java
public class WaitNotifyBug {
    private final Object lock = new Object();

    public void doWait() throws InterruptedException {
        lock.wait();  // no synchronized block
    }

    public void doNotify() {
        lock.notify(); // no synchronized block
    }
}
```

Follow-up: Why did Java designers mandate calling `wait()`/`notify()` only inside a `synchronized` block? What race condition would exist without it?

---

<!-- id: concurrency/thread-lifecycle-and-states -->
## Q5. Thread Lifecycle and States ★

What does this code print for each state? Be precise about the difference between `WAITING` and `BLOCKED`.

```java
import java.util.concurrent.*;

public class StateQuiz {
    public static void main(String[] args) throws Exception {
        Object lock = new Object();
        CountDownLatch entered = new CountDownLatch(1);

        Thread t = new Thread(() -> {
            synchronized (lock) {
                entered.countDown();
                try { lock.wait(); } catch (InterruptedException e) {}
            }
        });

        System.out.println("P1: " + t.getState());   // point 1
        t.start();
        entered.await();         // ensure t entered synchronized block
        Thread.sleep(100);       // let t call wait()
        System.out.println("P2: " + t.getState());   // point 2
        synchronized (lock) {
            lock.notify();
            Thread.sleep(100);   // t is notified but we still hold the lock
            System.out.println("P3: " + t.getState());   // point 3
        }
        t.join();
        System.out.println("P4: " + t.getState());   // point 4
    }
}
```

Follow-up: Can a thread move directly from `WAITING` to `RUNNABLE`? What is the full thread state machine?

---

<!-- id: concurrency/deadlock-livelock-starvation -->
## Q6. Deadlock, Livelock, Starvation ★★★

Will this code deadlock? If yes, describe the exact sequence. The `CountDownLatch` guarantees both threads hold their first lock before either tries the second. Is the deadlock now deterministic?

```java
import java.util.concurrent.*;

public class DeterministicDeadlock {
    private final Object lockA = new Object();
    private final Object lockB = new Object();
    private final CountDownLatch bothLocked = new CountDownLatch(2);

    public void method1() throws InterruptedException {
        synchronized (lockA) {
            System.out.println(Thread.currentThread().getName() + " holds lockA");
            bothLocked.countDown();
            bothLocked.await();     // wait until method2 also holds lockB
            synchronized (lockB) {
                System.out.println("method1 complete");
            }
        }
    }

    public void method2() throws InterruptedException {
        synchronized (lockB) {
            System.out.println(Thread.currentThread().getName() + " holds lockB");
            bothLocked.countDown();
            bothLocked.await();     // wait until method1 also holds lockA
            synchronized (lockA) {
                System.out.println("method2 complete");
            }
        }
    }
}
```

Follow-up: How would you detect this programmatically? How would you fix it without removing synchronization?

---

<!-- id: concurrency/threadlocal-use-cases-and-memory-leak -->
## Q7. ThreadLocal -- Use Cases and Memory Leak Risks ★★

What does the following code print, and what is the hidden danger? Focus on what `Task 3` and `Task 4` see.

```java
import java.util.concurrent.*;

public class ThreadLocalLeak {
    private static final ThreadLocal<String> USER_CONTEXT = new ThreadLocal<>();

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);

        // Task 1: set user context for "Alice"
        pool.submit(() -> {
            USER_CONTEXT.set("Alice");
            System.out.println("Task1 [" + Thread.currentThread().getName()
                + "] user=" + USER_CONTEXT.get());
            // BUG: no remove() call
        });

        // Task 2: set user context for "Bob"
        pool.submit(() -> {
            USER_CONTEXT.set("Bob");
            System.out.println("Task2 [" + Thread.currentThread().getName()
                + "] user=" + USER_CONTEXT.get());
            // BUG: no remove() call
        });

        Thread.sleep(500); // let tasks 1 and 2 complete

        // Task 3: does NOT set user context -- expects null
        pool.submit(() -> {
            String leaked = USER_CONTEXT.get();
            System.out.println("Task3 [" + Thread.currentThread().getName()
                + "] user=" + leaked + " (expected null!)");
        });

        // Task 4: does NOT set user context -- expects null
        pool.submit(() -> {
            String leaked = USER_CONTEXT.get();
            System.out.println("Task4 [" + Thread.currentThread().getName()
                + "] user=" + leaked + " (expected null!)");
        });

        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
    }
}
```

Follow-up: Why does `ThreadLocal` cause memory leaks specifically in thread pools? What is the relationship between `ThreadLocal`, `ThreadLocalMap`, and `WeakReference`?

---

<!-- id: concurrency/completablefuture-thread-ambiguity-and -->
## Q8. CompletableFuture Thread Ambiguity and Future Exception Handling ★★

What thread runs each `thenApply` stage? Is it always the same thread?

```java
import java.util.concurrent.*;

public class CompletableFutureThreadQuiz {
    public static void main(String[] args) throws Exception {
        ExecutorService es = Executors.newFixedThreadPool(2);

        // Part A: exception wrapping -- what is caught?
        Future<?> f1 = es.submit(() -> { throw new RuntimeException("Boom!"); });
        try { f1.get(); }
        catch (Exception e) { System.out.println("Caught: " + e.getClass().getSimpleName()); }

        // Part B: supplyAsync completes BEFORE thenApply is registered
        CompletableFuture<String> fast = CompletableFuture.supplyAsync(() -> "fast");
        Thread.sleep(200); // ensure fast has completed
        fast.thenApply(s -> {
            System.out.println("B thread: " + Thread.currentThread().getName());
            return s;
        }).join();

        // Part C: supplyAsync completes AFTER thenApply is registered
        CompletableFuture<String> slow = CompletableFuture.supplyAsync(() -> {
            try { Thread.sleep(500); } catch (InterruptedException e) {}
            return "slow";
        });
        slow.thenApply(s -> {
            System.out.println("C thread: " + Thread.currentThread().getName());
            return s;
        }).join();

        // es.shutdown() is NOT called -- does the program terminate?
    }
}
```

Follow-up: What is the rule for which thread runs a non-async `thenApply`? What is the difference between `thenApply` and `thenApplyAsync`? Why does the program not terminate?

---

<!-- id: concurrency/reentrantlock-vs-synchronized -->
## Q9. ReentrantLock vs synchronized ★★

What is the output? What happens if you remove the `finally` block?

```java
import java.util.concurrent.locks.*;

public class ReentrantQuiz {
    private final ReentrantLock lock = new ReentrantLock();
    private int count = 0;

    public void increment() {
        lock.lock();
        try {
            count++;
            lock.lock();   // second lock acquisition
            try {
                count++;
            } finally {
                lock.unlock();
            }
        } finally {
            lock.unlock();
        }
    }

    public static void main(String[] args) throws Exception {
        ReentrantQuiz rq = new ReentrantQuiz();
        Thread t1 = new Thread(rq::increment);
        Thread t2 = new Thread(rq::increment);
        t1.start(); t2.start();
        t1.join();  t2.join();
        System.out.println("Count: " + rq.count);
    }
}
```

Follow-up: Name three capabilities `ReentrantLock` provides that `synchronized` does not.

---

<!-- id: concurrency/countdownlatch-cyclicbarrier-semaphore -->
## Q10. CountDownLatch, CyclicBarrier, Semaphore ★★

What is the output order? Can `CyclicBarrier` be used in place of `CountDownLatch` here?

```java
import java.util.concurrent.*;

public class LatchBarrierQuiz {
    public static void main(String[] args) throws Exception {
        CountDownLatch latch = new CountDownLatch(3);

        for (int i = 1; i <= 3; i++) {
            final int id = i;
            new Thread(() -> {
                System.out.println("Worker " + id + " done");
                latch.countDown();
            }).start();
        }

        latch.await();
        System.out.println("All workers finished");

        CyclicBarrier barrier = new CyclicBarrier(3, () -> {
            System.out.println("Barrier action by " + Thread.currentThread().getName());
        });

        for (int i = 1; i <= 3; i++) {
            final int id = i;
            new Thread(() -> {
                try {
                    System.out.println("Phase1 Worker " + id);
                    barrier.await();
                    System.out.println("Phase2 Worker " + id);
                } catch (Exception e) {}
            }).start();
        }
    }
}
```

Follow-up: What is the fundamental difference between `CountDownLatch` and `CyclicBarrier`? Can a `CountDownLatch` be reset?

---

<!-- id: concurrency/atomic-classes-and-cas -->
## Q11. Atomic Classes and CAS ★★★

Is `SafeSequence` truly thread-safe? What about `UnsafeCheck`?

```java
import java.util.concurrent.atomic.*;

public class AtomicQuiz {

    static class SafeSequence {
        private AtomicInteger value = new AtomicInteger(0);

        public int getNext() {
            return value.getAndIncrement();
        }
    }

    static class UnsafeCheck {
        private AtomicInteger value = new AtomicInteger(0);

        public void checkAndAct() {
            if (value.get() == 0) {        // check
                value.incrementAndGet();    // act
            }
        }
    }
}
```

Follow-up: What is CAS (Compare-And-Swap)? What is the ABA problem? How does Java solve it?

---

<!-- id: concurrency/happens-before-relationship -->
## Q12. Happens-Before Relationship ★★★

Can the assertion fail? Explain using happens-before rules.

```java
public class HappensBefore {
    private int x = 0;
    private volatile boolean flag = false;

    // Thread 1
    public void writer() {
        x = 42;            // S1
        flag = true;        // S2
    }

    // Thread 2
    public void reader() {
        if (flag) {         // S3
            assert x == 42; // S4 — can this fail?
        }
    }
}
```

Follow-up: What if `flag` were NOT `volatile`? What does "happens-before" mean formally? Is it the same as "happens before in time"?

---

<!-- id: concurrency/producer-consumer-problem -->
## Q13. Producer-Consumer Problem ★★

The following code has a subtle bug. Find it.

```java
import java.util.LinkedList;

public class ProducerConsumerBug {
    private final LinkedList<Integer> buffer = new LinkedList<>();
    private final int MAX = 5;

    public synchronized void produce(int val) throws InterruptedException {
        if (buffer.size() == MAX) {  // line X
            wait();
        }
        buffer.add(val);
        System.out.println("Produced: " + val + " | size: " + buffer.size());
        notify();
    }

    public synchronized int consume() throws InterruptedException {
        if (buffer.size() == 0) {    // line Y
            wait();
        }
        int val = buffer.removeFirst();
        System.out.println("Consumed: " + val + " | size: " + buffer.size());
        notify();
        return val;
    }
}
```

Follow-up: What is a "spurious wakeup"? Why must `wait()` always be called in a `while` loop? What would you use from `java.util.concurrent` instead of this hand-rolled solution?

---

<!-- id: concurrency/thread-safety-of-collections -->
## Q14. Thread Safety of Collections ★★

What can go wrong with this code?

```java
import java.util.*;
import java.util.concurrent.*;

public class CollectionSafety {
    public static void main(String[] args) throws Exception {
        List<Integer> syncList = Collections.synchronizedList(new ArrayList<>());
        for (int i = 0; i < 1000; i++) syncList.add(i);

        // Thread 1: iterate
        new Thread(() -> {
            for (Integer val : syncList) {  // line A
                System.out.println(val);
            }
        }).start();

        // Thread 2: modify
        new Thread(() -> {
            syncList.remove(0);              // line B
        }).start();
    }
}
```

Follow-up: Why does `Collections.synchronizedList()` not make iteration safe? What is the difference between `ConcurrentHashMap` and `Collections.synchronizedMap()`? What is a copy-on-write collection?

---

<!-- id: concurrency/fork-join-framework -->
## Q15. Fork/Join Framework ★★★

What is the output? What happens if you replace `invokeAll` with sequential `fork()` calls?

```java
import java.util.concurrent.*;

public class ForkJoinQuiz extends RecursiveTask<Long> {
    private final long[] array;
    private final int start, end;
    private static final int THRESHOLD = 3;

    public ForkJoinQuiz(long[] array, int start, int end) {
        this.array = array;
        this.start = start;
        this.end = end;
    }

    @Override
    protected Long compute() {
        if (end - start <= THRESHOLD) {
            long sum = 0;
            for (int i = start; i < end; i++) sum += array[i];
            System.out.println(Thread.currentThread().getName()
                + " sums [" + start + ".." + (end-1) + "] = " + sum);
            return sum;
        }
        int mid = (start + end) / 2;
        ForkJoinQuiz left  = new ForkJoinQuiz(array, start, mid);
        ForkJoinQuiz right = new ForkJoinQuiz(array, mid, end);
        invokeAll(left, right);
        return left.join() + right.join();
    }

    public static void main(String[] args) {
        long[] data = {1, 2, 3, 4, 5, 6, 7, 8};
        ForkJoinPool pool = new ForkJoinPool(2);
        long result = pool.invoke(new ForkJoinQuiz(data, 0, data.length));
        System.out.println("Total: " + result);
        pool.shutdown();
    }
}
```

Follow-up: What is work-stealing? Why is `fork()` then `compute()` then `join()` preferred over `fork()` + `fork()` + `join()` + `join()`?

---

<!-- id: concurrency/virtual-threads-java-21 -->
## Q16. Virtual Threads (Java 21) ★★

What is the fundamental difference between virtual threads and platform threads? What problem does Part B demonstrate?

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.*;

public class VirtualThreadQuiz {
    private static final ReentrantLock lock = new ReentrantLock();
    private static int counter = 0;

    public static void main(String[] args) throws Exception {
        // Part A: 100,000 virtual threads, each sleeping 1 second
        long start = System.currentTimeMillis();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 100_000; i++) {
                executor.submit(() -> {
                    Thread.sleep(1000);
                    return null;
                });
            }
        } // close() waits for all tasks
        System.out.println("Virtual: " + (System.currentTimeMillis() - start) + "ms");

        // Part B: synchronized + virtual thread
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < 100; i++) {
            threads.add(Thread.startVirtualThread(() -> {
                synchronized (VirtualThreadQuiz.class) {
                    try { Thread.sleep(10); } catch (InterruptedException e) {}
                    counter++;
                }
            }));
        }
        for (Thread t : threads) t.join();
        System.out.println("Counter (synchronized): " + counter);

        // Part C: ReentrantLock + virtual thread
        counter = 0;
        threads.clear();
        for (int i = 0; i < 100; i++) {
            threads.add(Thread.startVirtualThread(() -> {
                lock.lock();
                try {
                    Thread.sleep(10);
                    counter++;
                } catch (InterruptedException e) {
                } finally {
                    lock.unlock();
                }
            }));
        }
        for (Thread t : threads) t.join();
        System.out.println("Counter (ReentrantLock): " + counter);
    }
}
```

Follow-up: What is "pinning" in the context of virtual threads? Why does `synchronized` cause it but `ReentrantLock` does not? When should you NOT use virtual threads?

---

<!-- id: concurrency/stampedlock-optimistic-read-pattern -->
## Q17. StampedLock -- Optimistic Read Pattern ★★★

What can go wrong if you remove the `validate()` check? When would you choose `StampedLock` over `ReentrantReadWriteLock`?

```java
import java.util.concurrent.locks.*;

public class StampedLockQuiz {
    private final StampedLock sl = new StampedLock();
    private double x, y;

    // Optimistic read -- what happens if a write occurs mid-read?
    public double distanceFromOrigin() {
        long stamp = sl.tryOptimisticRead();        // non-blocking, returns stamp
        double currentX = x, currentY = y;           // read fields into locals
        if (!sl.validate(stamp)) {                    // was there a concurrent write?
            stamp = sl.readLock();                    // fall back to pessimistic read lock
            try {
                currentX = x;
                currentY = y;
            } finally {
                sl.unlockRead(stamp);
            }
        }
        return Math.sqrt(currentX * currentX + currentY * currentY);
    }

    public void moveBy(double deltaX, double deltaY) {
        long stamp = sl.writeLock();
        try {
            x += deltaX;
            y += deltaY;
        } finally {
            sl.unlockWrite(stamp);
        }
    }

    // Danger: what happens if you try to use StampedLock reentrantly?
    public void nestedWrite() {
        long stamp1 = sl.writeLock();
        try {
            long stamp2 = sl.writeLock();   // what happens here?
            try {
                x = 0;
            } finally {
                sl.unlockWrite(stamp2);
            }
        } finally {
            sl.unlockWrite(stamp1);
        }
    }
}
```

Follow-up: Why is optimistic reading faster than a traditional read lock? Can `StampedLock` be used reentrantly? What happens if you call `writeLock()` while already holding the write lock?

---

<!-- id: concurrency/completablefuture-composition-thencompose -->
## Q18. CompletableFuture Composition -- thenCompose vs thenApply ★★

What does each chain print? What is the type difference between `result1` and `result2`?

```java
import java.util.concurrent.*;

public class CompletableFutureComposition {

    static CompletableFuture<String> fetchUser(int id) {
        return CompletableFuture.supplyAsync(() -> {
            if (id <= 0) throw new IllegalArgumentException("Invalid id: " + id);
            return "User-" + id;
        });
    }

    static CompletableFuture<String> fetchOrders(String user) {
        return CompletableFuture.supplyAsync(() -> "Orders for " + user);
    }

    public static void main(String[] args) {
        // Chain 1: thenCompose (flatMap) vs thenApply (map) -- spot the type difference
        CompletableFuture<String> result1 = fetchUser(1)
                .thenCompose(user -> fetchOrders(user));

        CompletableFuture<CompletableFuture<String>> result2 = fetchUser(1)
                .thenApply(user -> fetchOrders(user));     // nested future!

        System.out.println("result1: " + result1.join());
        System.out.println("result2: " + result2.join().join());

        // Chain 2: exception handling -- what gets printed?
        fetchUser(-1)
                .thenCompose(user -> fetchOrders(user))
                .exceptionally(ex -> "Fallback: " + ex.getCause().getMessage())
                .thenAccept(System.out::println)
                .join();

        // Chain 3: handle vs exceptionally
        fetchUser(-1)
                .handle((result, ex) -> {
                    if (ex != null) return "Handled: " + ex.getCause().getMessage();
                    return result;
                })
                .thenAccept(System.out::println)
                .join();
    }
}
```

Follow-up: When do you use `thenCompose` vs `thenApply`? What is the difference between `exceptionally` and `handle`? Can `handle` transform a success result?

---

<!-- id: concurrency/safe-publication -->
## Q19. Safe Publication ★★

Which reads are safe? Which might see a partially constructed object or stale data?

```java
import java.util.concurrent.atomic.AtomicReference;

public class SafePublication {

    static class Holder {
        int value;                          // non-final
        Holder(int v) { this.value = v; }
    }

    static class SafeHolder {
        final int value;                    // final
        SafeHolder(int v) { this.value = v; }
    }

    // Case A: non-volatile reference, non-final field
    static Holder holderA;

    // Case B: non-volatile reference, final field
    static SafeHolder holderB;

    // Case C: volatile reference to mutable array
    static volatile int[] arrayC;

    // Case D: AtomicReference, then mutation
    static final AtomicReference<int[]> refD = new AtomicReference<>();

    // Thread 1 publishes
    static void publish() {
        holderA = new Holder(42);
        holderB = new SafeHolder(42);
        arrayC  = new int[]{1, 2, 3};
        refD.set(new int[]{1, 2, 3});
    }

    // Thread 2 reads (no synchronization beyond what is shown above)
    static void consume() {
        // A: can holderA.value be 0 here?
        if (holderA != null) System.out.println(holderA.value);

        // B: can holderB.value be 0 here?
        if (holderB != null) System.out.println(holderB.value);

        // C: can arrayC[0] be something unexpected?
        int[] arr = arrayC;
        if (arr != null) System.out.println(arr[0]);

        // D: Thread 2 reads and mutates -- is this safe?
        int[] d = refD.get();
        if (d != null) { d[0] = 99; }
    }
}
```

Follow-up: What are the four safe publication idioms in Java? Why does the `final` field guarantee work even without `volatile`?

---

<!-- id: concurrency/structured-concurrency-java-21-preview -->
## Q20. Structured Concurrency (Java 21 Preview) ★★★

What can go wrong in `fetchUnstructured()`? How does `fetchStructured()` fix it?

```java
import java.util.concurrent.*;

public class StructuredConcurrencyQuiz {
    record User(String name) {}
    record Order(String item) {}

    // Unstructured -- what can go wrong?
    static String fetchUnstructured() throws Exception {
        ExecutorService es = Executors.newVirtualThreadPerTaskExecutor();
        Future<User> userFuture = es.submit(() -> fetchUser());
        Future<Order> orderFuture = es.submit(() -> fetchOrder());

        User user = userFuture.get();     // if this throws...
        Order order = orderFuture.get();   // ...this task keeps running (leaked!)
        es.shutdown();
        return user.name() + " bought " + order.item();
    }

    // Structured -- how does this fix the problem?
    static String fetchStructured() throws Exception {
        try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
            StructuredTaskScope.Subtask<User> userTask = scope.fork(() -> fetchUser());
            StructuredTaskScope.Subtask<Order> orderTask = scope.fork(() -> fetchOrder());

            scope.join();
            scope.throwIfFailed();

            return userTask.get().name() + " bought " + orderTask.get().item();
        }
    }

    static User fetchUser() throws Exception {
        Thread.sleep(200);
        return new User("Alice");
    }

    static Order fetchOrder() throws Exception {
        Thread.sleep(500);
        if (Math.random() > 0.5) throw new RuntimeException("Order service down");
        return new Order("Widget");
    }
}
```

Follow-up: What is the advantage of `ShutdownOnFailure` vs `ShutdownOnSuccess`? How does structured concurrency relate to virtual threads? What happens if you call `scope.fork()` after `scope.join()`?
