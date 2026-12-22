# JavaLearn

206 tricky interview questions across 12 topics — designed to expose shallow knowledge and build real understanding.

## Topics

| # | Section | Questions | Focus |
|---|---------|-----------|-------|
| 01 | [Core Java](01-core-java/questions.md) | 32 | OOP edge cases, String pool, autoboxing, records, sealed classes, reflection |
| 02 | [Collections & Generics](02-collections-generics/questions.md) | 20 | HashMap internals, fail-fast iterators, type erasure, PECS, WeakHashMap |
| 03 | [Concurrency](03-concurrency/questions.md) | 20 | volatile, synchronized, deadlocks, virtual threads, StampedLock, structured concurrency |
| 04 | [JVM Internals](04-jvm-internals/questions.md) | 15 | Memory model, GC algorithms, classloading, safepoints, escape analysis |
| 05 | [Design Patterns](05-design-patterns/questions.md) | 15 | Singleton pitfalls, Factory vs Builder, SOLID violations, Iterator, Command |
| 06 | [Networking, OS & Web](06-networking-os-web/questions.md) | 23 | TCP/UDP, HTTP/2-3, TLS, REST, CORS, WebSocket, OWASP, OAuth2 |
| 07 | [Databases](07-databases/questions.md) | 15 | ACID, isolation levels, EXPLAIN plans, N+1, MVCC, composite indexes, Redis |
| 08 | [Spring Framework](08-spring-framework/questions.md) | 22 | Bean lifecycle, @Transactional traps, AOP proxies, @Async, WebFlux |
| 09 | [System Design](09-system-design/questions.md) | 15 | Scaling, caching, sharding, circuit breakers, CQRS, sagas, distributed tracing |
| 10 | [Java I/O & Serialization](10-java-io-serialization/questions.md) | 12 | Streams, NIO, try-with-resources, Serializable, deserialization attacks |
| 11 | [Testing](11-testing/questions.md) | 12 | JUnit 5, Mockito, Spring test slices, TDD, coverage traps, async testing |
| 12 | [Modern Java (9-21)](12-modern-java-features/questions.md) | 10 | Optional, var, switch expressions, text blocks, JPMS, sealed classes |

## Question Types

- **"What's the output?"** — code snippets that force you to trace execution
- **Gotcha / trap** — classic interview traps (pass-by-value, String ==, volatile atomicity)
- **Compare & contrast** — HashMap vs ConcurrentHashMap, PUT vs PATCH, orchestration vs choreography
- **Scenario-based** — "Your API handles 1K req/s, traffic will 10x — what's your strategy?"
- **"Why, not what"** — why is String immutable? Why does wait() need synchronized?

## Difficulty

- ★ — fundamentals (few remain — most questions start at ★★)
- ★★ — intermediate (the bulk — covers what most interviews test)
- ★★★ — advanced (the questions that separate good from great)

## How to Use

1. Read a question, attempt an answer **before** looking at the solution
2. Work through one section at a time, in order
3. For code questions — trace execution by hand, don't just read
4. Revisit questions you got wrong after 2-3 days (spaced repetition)

## Structure

```
JavaLearn/
├── 01-core-java/questions.md
├── 02-collections-generics/questions.md
├── 03-concurrency/questions.md
├── 04-jvm-internals/questions.md
├── 05-design-patterns/questions.md
├── 06-networking-os-web/questions.md
├── 07-databases/questions.md
├── 08-spring-framework/questions.md
├── 09-system-design/questions.md
├── 10-java-io-serialization/questions.md
├── 11-testing/questions.md
└── 12-modern-java-features/questions.md
```

## License

Personal use. Feel free to fork and adapt for your own learning.
