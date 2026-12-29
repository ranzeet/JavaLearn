# Study Guide — Prioritized by Interview ROI

Pick the track that matches the time you have. Tracks are cumulative: each one includes everything in the previous track.

| Track | Questions | For |
|---|---|---|
| [3-Day Crash](#3-day-crash-24-questions) | 24 | Interview this week |
| [1-Week Sprint](#1-week-sprint-adds-37-questions-61-total) | 61 | Interview next week |
| [2-Week Deep Dive](#2-week-deep-dive-adds-68-questions-129-total) | 129 | You want to be strong, not just pass |
| [1-Month Mastery](#1-month-mastery-all-211) | 211 | Everything |

Questions are listed by title and link to the section's question file. Open the section, find the question by title, and try it **before** opening the answers.

---

## 3-Day Crash (24 questions)

### Day 1 (10 questions)

**Core Java** ([questions](01-core-java/questions.md) · [answers](01-core-java/answers.md))
- [Integer Cache Gotcha](01-core-java/questions.md) ★★
- [Constructor Calls Overridden Method](01-core-java/questions.md) ★★★
- [Swap Doesn't Work](01-core-java/questions.md) ★★
- [equals() and Reference Equality with Mixed Types](01-core-java/questions.md) ★★
- [String Pool and intern()](01-core-java/questions.md) ★★
- [hashCode/equals Contract](01-core-java/questions.md) ★★

**Collections & Generics** ([questions](02-collections-generics/questions.md) · [answers](02-collections-generics/answers.md))
- [HashMap Internals](02-collections-generics/questions.md) ★★★
- [HashMap vs Hashtable vs ConcurrentHashMap](02-collections-generics/questions.md) ★★
- [Fail-Fast vs Fail-Safe Iterators](02-collections-generics/questions.md) ★★
- [Wildcards and PECS](02-collections-generics/questions.md) ★★★

### Day 2 (8 questions)

**Concurrency** ([questions](03-concurrency/questions.md) · [answers](03-concurrency/answers.md))
- [volatile -- What It Guarantees and What It DOESN'T](03-concurrency/questions.md) ★★
- [Deadlock, Livelock, Starvation](03-concurrency/questions.md) ★★★
- [Happens-Before Relationship](03-concurrency/questions.md) ★★★
- [Thread Safety of Collections](03-concurrency/questions.md) ★★

**Spring Framework** ([questions](08-spring-framework/questions.md) · [answers](08-spring-framework/answers.md))
- [Field vs. constructor vs. setter injection](08-spring-framework/questions.md) ★★★
- [@Transactional self-invocation bug](08-spring-framework/questions.md) ★★★
- [Rollback behavior with checked exceptions](08-spring-framework/questions.md) ★★
- [Circular dependencies](08-spring-framework/questions.md) ★★

### Day 3 (6 questions)

**Databases** ([questions](07-databases/questions.md) · [answers](07-databases/answers.md))
- [ACID Properties](07-databases/questions.md) ★
- [Transaction Isolation Levels](07-databases/questions.md) ★★★
- [The N+1 Query Problem](07-databases/questions.md) ★★
- [Optimistic vs Pessimistic Locking](07-databases/questions.md) ★★★

**System Design** ([questions](09-system-design/questions.md) · [answers](09-system-design/answers.md))
- [Horizontal vs Vertical Scaling](09-system-design/questions.md) ★★
- [Caching Strategies](09-system-design/questions.md) ★★★

## 1-Week Sprint (adds 37 questions, 61 total)

Everything in the 3-Day Crash, plus:

**Core Java** ([questions](01-core-java/questions.md) · [answers](01-core-java/answers.md))
- [Initialization Order](01-core-java/questions.md) ★★
- [Implicit Casting with Compound Assignment](01-core-java/questions.md) ★★
- [Abstract Class vs Interface (Java 8+)](01-core-java/questions.md) ★★
- [Lambdas and Effectively Final Variables](01-core-java/questions.md) ★★★
- [Stream API: Reuse and Lazy Evaluation](01-core-java/questions.md) ★★★
- [Records (Java 16+)](01-core-java/questions.md) ★★

**Collections & Generics** ([questions](02-collections-generics/questions.md) · [answers](02-collections-generics/answers.md))
- [ArrayList vs LinkedList: When Does LinkedList Actually Win?](02-collections-generics/questions.md) ★★
- [Type Erasure](02-collections-generics/questions.md) ★★★
- [The equals/hashCode Catastrophe](02-collections-generics/questions.md) ★★★
- [ConcurrentModificationException: The One That Doesn't Throw](02-collections-generics/questions.md) ★★★

**Concurrency** ([questions](03-concurrency/questions.md) · [answers](03-concurrency/answers.md))
- [Thread vs Runnable vs Callable](03-concurrency/questions.md) ★
- [wait()/notify()/notifyAll() -- Why Inside synchronized?](03-concurrency/questions.md) ★★
- [ThreadLocal -- Use Cases and Memory Leak Risks](03-concurrency/questions.md) ★★
- [CompletableFuture Thread Ambiguity and Future Exception Handling](03-concurrency/questions.md) ★★
- [Virtual Threads (Java 21)](03-concurrency/questions.md) ★★

**JVM Internals** ([questions](04-jvm-internals/questions.md) · [answers](04-jvm-internals/answers.md))
- [JVM Memory Layout](04-jvm-internals/questions.md) ★★
- [GC Roots and Live Object Identification](04-jvm-internals/questions.md) ★★★
- [PermGen vs Metaspace](04-jvm-internals/questions.md) ★★

**Design Patterns** ([questions](05-design-patterns/questions.md) · [answers](05-design-patterns/answers.md))
- [Singleton: Thread-Safe Implementations](05-design-patterns/questions.md) ★★★
- [Dependency Injection](05-design-patterns/questions.md) ★
- [SOLID Principles -- Real-World Violations](05-design-patterns/questions.md) ★★★

**Networking, OS & Web** ([questions](06-networking-os-web/questions.md) · [answers](06-networking-os-web/answers.md))
- [What happens when you type a URL and press Enter](06-networking-os-web/questions.md) ★★★
- [REST constraints -- all six](06-networking-os-web/questions.md) ★★
- [Cookies, Sessions, and JWTs -- how they relate and differ](06-networking-os-web/questions.md) ★★★

**Databases** ([questions](07-databases/questions.md) · [answers](07-databases/answers.md))
- [Indexing: B-Tree vs Hash](07-databases/questions.md) ★★
- [CAP Theorem](07-databases/questions.md) ★★★
- [Composite Indexes and the Leftmost Prefix Rule](07-databases/questions.md) ★★

**Spring Framework** ([questions](08-spring-framework/questions.md) · [answers](08-spring-framework/answers.md))
- [Complete bean lifecycle](08-spring-framework/questions.md) ★★★
- [JDK dynamic proxy vs. CGLIB](08-spring-framework/questions.md) ★★★
- [REQUIRED vs. REQUIRES_NEW vs. NESTED, and isolation levels](08-spring-framework/questions.md) ★★★
- [Spring Boot auto-configuration](08-spring-framework/questions.md) ★★

**Testing** ([questions](11-testing/questions.md) · [answers](11-testing/answers.md))
- [Mockito Fundamentals -- mock vs spy vs stub](11-testing/questions.md) ★★
- [@SpringBootTest vs @WebMvcTest vs @DataJpaTest](11-testing/questions.md) ★★★
- [Code Coverage Trap -- 100% Coverage, Broken Code](11-testing/questions.md) ★★

**Modern Java 9-21** ([questions](12-modern-java-features/questions.md) · [answers](12-modern-java-features/answers.md))
- [Optional Misuse Spotter](12-modern-java-features/questions.md) ★★
- [var Type Inference](12-modern-java-features/questions.md) ★★
- [Switch Expressions and Pattern Matching](12-modern-java-features/questions.md) ★★

## 2-Week Deep Dive (adds 68 questions, 129 total)

Everything above, plus:

**Core Java** ([questions](01-core-java/questions.md) · [answers](01-core-java/answers.md))
- [Pattern Matching instanceof (Java 16+)](01-core-java/questions.md) ★★
- [Variable Shadowing](01-core-java/questions.md) ★★
- [Sealed Classes and Exhaustive Pattern Matching (Java 17+/21+)](01-core-java/questions.md) ★★★
- [NaN Weirdness](01-core-java/questions.md) ★★
- [Try-with-Resources and Suppressed Exceptions](01-core-java/questions.md) ★★★
- [Reflection: risks, encapsulation bypass, and performance](01-core-java/questions.md) ★★★

**Collections & Generics** ([questions](02-collections-generics/questions.md) · [answers](02-collections-generics/answers.md))
- [WeakHashMap: The Self-Cleaning Map](02-collections-generics/questions.md) ★★
- [ArrayDeque vs LinkedList as Queue/Stack](02-collections-generics/questions.md) ★★
- [Stream Collectors: groupingBy, partitioningBy, and toUnmodifiableList Gotchas](02-collections-generics/questions.md) ★★★
- [BlockingQueue: Producer-Consumer with put/take](02-collections-generics/questions.md) ★★★

**Concurrency** ([questions](03-concurrency/questions.md) · [answers](03-concurrency/answers.md))
- [Thread Lifecycle and States](03-concurrency/questions.md) ★
- [ReentrantLock vs synchronized](03-concurrency/questions.md) ★★
- [CountDownLatch, CyclicBarrier, Semaphore](03-concurrency/questions.md) ★★
- [Atomic Classes and CAS](03-concurrency/questions.md) ★★★
- [StampedLock -- Optimistic Read Pattern](03-concurrency/questions.md) ★★★
- [CompletableFuture Composition -- thenCompose vs thenApply](03-concurrency/questions.md) ★★
- [Safe Publication](03-concurrency/questions.md) ★★

**JVM Internals** ([questions](04-jvm-internals/questions.md) · [answers](04-jvm-internals/answers.md))
- [JVM Architecture -- Three Subsystems](04-jvm-internals/questions.md) ★★
- [ClassLoader Delegation Model](04-jvm-internals/questions.md) ★★
- [Tiered Compilation and JIT (C1, C2)](04-jvm-internals/questions.md) ★★★
- [String Pool Location Across Java Versions](04-jvm-internals/questions.md) ★★
- [JVM Safepoints](04-jvm-internals/questions.md) ★★★
- [Escape Analysis and Stack Allocation](04-jvm-internals/questions.md) ★★★

**Design Patterns** ([questions](05-design-patterns/questions.md) · [answers](05-design-patterns/answers.md))
- [Factory Method vs Abstract Factory vs Builder](05-design-patterns/questions.md) ★★
- [Decorator vs Proxy](05-design-patterns/questions.md) ★★★
- [Adapter vs Facade vs Bridge](05-design-patterns/questions.md) ★★
- [Iterator Pattern](05-design-patterns/questions.md) ★★
- [Chain of Responsibility](05-design-patterns/questions.md) ★★★

**Networking, OS & Web** ([questions](06-networking-os-web/questions.md) · [answers](06-networking-os-web/answers.md))
- [TCP vs UDP -- beyond "reliable vs unreliable"](06-networking-os-web/questions.md) ★★
- [TCP three-way handshake](06-networking-os-web/questions.md) ★★
- [HTTP/1.1 vs HTTP/2 vs HTTP/3](06-networking-os-web/questions.md) ★★★
- [DNS resolution process](06-networking-os-web/questions.md) ★★
- [Process vs Thread at the OS level](06-networking-os-web/questions.md) ★
- [Context switching -- what actually happens](06-networking-os-web/questions.md) ★★
- [Virtual memory, paging, and page faults](06-networking-os-web/questions.md) ★★★
- [Mutex vs Semaphore at the OS level](06-networking-os-web/questions.md) ★★
- [Deadlock conditions -- the four Coffman conditions](06-networking-os-web/questions.md) ★★
- [TLS/SSL handshake -- step by step](06-networking-os-web/questions.md) ★★★
- [REST vs gRPC vs GraphQL -- trade-offs](06-networking-os-web/questions.md) ★★★

**Databases** ([questions](07-databases/questions.md) · [answers](07-databases/answers.md))
- [SQL JOIN Types](07-databases/questions.md) ★★
- [MVCC (Multi-Version Concurrency Control)](07-databases/questions.md) ★★★
- [Query Execution Plans](07-databases/questions.md) ★★
- [SQL Injection](07-databases/questions.md) ★★
- [Redis as a Cache -- Cache-Aside Pattern](07-databases/questions.md) ★★

**Spring Framework** ([questions](08-spring-framework/questions.md) · [answers](08-spring-framework/answers.md))
- [What problem does Spring's IoC container solve?](08-spring-framework/questions.md) ★★
- [Bean scopes and the prototype-in-singleton trap](08-spring-framework/questions.md) ★★
- [Spring Security filter chain](08-spring-framework/questions.md) ★★★
- [Spring Data JPA: derived queries, @Query, projections](08-spring-framework/questions.md) ★★
- [@Cacheable: proxy trap, SpEL keys, eviction](08-spring-framework/questions.md) ★★
- [@Async: proxy trap, executor config, return types](08-spring-framework/questions.md) ★★★
- [Spring WebFlux: Mono, Flux, and blocking pitfalls](08-spring-framework/questions.md) ★★

**System Design** ([questions](09-system-design/questions.md) · [answers](09-system-design/answers.md))
- [Load Balancing Algorithms](09-system-design/questions.md) ★★
- [Message Queues -- Kafka vs RabbitMQ](09-system-design/questions.md) ★★
- [Database Sharding](09-system-design/questions.md) ★★★
- [Microservices vs Monolith](09-system-design/questions.md) ★★
- [Circuit Breaker Pattern](09-system-design/questions.md) ★★
- [Idempotency in Distributed Systems](09-system-design/questions.md) ★★

**Java I/O & Serialization** ([questions](10-java-io-serialization/questions.md) · [answers](10-java-io-serialization/answers.md))
- [Try-with-Resources: Close Order and Suppressed Exceptions](10-java-io-serialization/questions.md) ★★
- [Non-Serializable Field](10-java-io-serialization/questions.md) ★★
- [Deserialization Security Risks](10-java-io-serialization/questions.md) ★★★
- [NIO ByteBuffer: flip, compact, clear](10-java-io-serialization/questions.md) ★★★

**Testing** ([questions](11-testing/questions.md) · [answers](11-testing/answers.md))
- [Mockito verify vs assert -- When Does verify Add Value?](11-testing/questions.md) ★★
- [Test Doubles -- mock, stub, fake, dummy, spy](11-testing/questions.md) ★★
- [Testing @Transactional Behavior -- Auto-Rollback Pitfalls](11-testing/questions.md) ★★★
- [Testing Async Code -- CompletableFuture, @Async, Scheduled Tasks](11-testing/questions.md) ★★★

**Modern Java 9-21** ([questions](12-modern-java-features/questions.md) · [answers](12-modern-java-features/answers.md))
- [Module System (JPMS)](12-modern-java-features/questions.md) ★★★
- [Stream API Advanced](12-modern-java-features/questions.md) ★★★
- [Sealed Interfaces + Pattern Matching](12-modern-java-features/questions.md) ★★★

## 1-Month Mastery (all 211)

Do everything above, then work through the remaining 82 questions in each section, in order. By this point you are filling gaps, not learning foundations.

**Final week:** go back to the 3-Day Crash list. If you can answer all 24 without looking at the answers, and explain the *why* for each, you are ready.

---

## Study Tips

1. **Don't read answers immediately.** Write or say your answer first. The struggle is where learning happens.
2. **Trace code by hand.** For "what's the output?" questions, write down each step. Don't just eyeball it.
3. **Explain out loud.** Interviews are verbal. If you can't explain it to someone, you don't understand it yet.
4. **Revisit what you got wrong.** Next day, then again about halfway to your interview. Questions you got right can leave the pile.
5. **Don't memorize, understand.** An interviewer will rephrase the question. If you memorized the answer you'll freeze; if you understand the mechanism you'll adapt.
6. **Code it.** For 10-15 key questions, write and run the code. Seeing `false` print when you expected `true` burns the lesson in.

## Priority by Role

| Role | Focus sections | Less critical |
|---|---|---|
| **Junior** | Core Java, Collections, Databases, Testing | JVM Internals, Design Patterns, System Design |
| **Mid-level** | Core Java, Collections, Concurrency, Networking/Web, Databases, Spring, Testing | JVM Internals, System Design |
| **Senior** | All, especially Concurrency, JVM Internals, Design Patterns, System Design | — |
| **Backend** | Core Java, Collections, Concurrency, JVM Internals, Databases, Spring, System Design | Web parts of Networking |
| **Full-stack** | Core Java, Collections, Concurrency, Networking/Web, Databases, Spring, Modern Java | JVM Internals, Design Patterns |
