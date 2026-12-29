# JavaLearn

211 tricky interview questions with detailed answers across 12 topics — designed to expose shallow knowledge and build real understanding.

**Study interactively:** https://ranzeet.github.io/JavaLearn/ (tracks progress in your browser, schedules reviews around your interview date).

New here? Start with the [study guide](00-study-guide.md) (3-day, 1-week, 2-week and 1-month plans).

## Topics

| # | Section | Questions | Focus |
|---|---------|-----------|-------|
| 01 | Core Java ([Q](01-core-java/questions.md) / [A](01-core-java/answers.md)) | 32 | OOP edge cases, String pool, autoboxing, records, sealed classes, reflection |
| 02 | Collections & Generics ([Q](02-collections-generics/questions.md) / [A](02-collections-generics/answers.md)) | 20 | HashMap internals, fail-fast iterators, type erasure, PECS, WeakHashMap |
| 03 | Concurrency ([Q](03-concurrency/questions.md) / [A](03-concurrency/answers.md)) | 20 | volatile, synchronized, deadlocks, virtual threads, StampedLock, structured concurrency |
| 04 | JVM Internals ([Q](04-jvm-internals/questions.md) / [A](04-jvm-internals/answers.md)) | 15 | Memory model, GC algorithms, classloading, safepoints, escape analysis |
| 05 | Design Patterns ([Q](05-design-patterns/questions.md) / [A](05-design-patterns/answers.md)) | 15 | Singleton pitfalls, Factory vs Builder, SOLID violations, Iterator, Command |
| 06 | Networking, OS & Web ([Q](06-networking-os-web/questions.md) / [A](06-networking-os-web/answers.md)) | 23 | TCP/UDP, HTTP/2-3, TLS, REST, CORS, WebSocket, OWASP, OAuth2 |
| 07 | Databases ([Q](07-databases/questions.md) / [A](07-databases/answers.md)) | 15 | ACID, isolation levels, EXPLAIN plans, N+1, MVCC, composite indexes, Redis |
| 08 | Spring Framework ([Q](08-spring-framework/questions.md) / [A](08-spring-framework/answers.md)) | 22 | Bean lifecycle, @Transactional traps, AOP proxies, @Async, WebFlux |
| 09 | System Design ([Q](09-system-design/questions.md) / [A](09-system-design/answers.md)) | 15 | Scaling, caching, sharding, circuit breakers, CQRS, sagas, distributed tracing |
| 10 | Java I/O & Serialization ([Q](10-java-io-serialization/questions.md) / [A](10-java-io-serialization/answers.md)) | 12 | Streams, NIO, try-with-resources, Serializable, deserialization attacks |
| 11 | Testing ([Q](11-testing/questions.md) / [A](11-testing/answers.md)) | 12 | JUnit 5, Mockito, Spring test slices, TDD, coverage traps, async testing |
| 12 | Modern Java 9-21 ([Q](12-modern-java-features/questions.md) / [A](12-modern-java-features/answers.md)) | 10 | Optional, var, switch expressions, text blocks, JPMS, sealed classes |

## Question Types

- **"What's the output?"** — code snippets that force you to trace execution
- **Gotcha / trap** — classic interview traps (pass-by-value, String ==, volatile atomicity)
- **Compare & contrast** — HashMap vs ConcurrentHashMap, PUT vs PATCH, orchestration vs choreography
- **Scenario-based** — "Your API handles 1K req/s, traffic will 10x — what's your strategy?"
- **"Why, not what"** — why is String immutable? Why does wait() need synchronized?

## Answer Format

Each answer gives the direct answer first, then why (the underlying mechanism), the actual output for code questions, and the common misconception behind the question.

## Difficulty

- ★ — fundamentals (few remain — most questions start at ★★)
- ★★ — intermediate (the bulk — covers what most interviews test)
- ★★★ — advanced (the questions that separate good from great)

## How to Use

1. Read a question and attempt an answer **before** opening the answers file
2. Work through one section at a time, in order
3. For code questions — trace execution by hand, don't just read
4. Revisit questions you got wrong after 2-3 days (spaced repetition)

## Structure

```
JavaLearn/
├── 00-study-guide.md
├── 01-core-java/            questions.md + answers.md
├── 02-collections-generics/ questions.md + answers.md
├── 03-concurrency/          questions.md + answers.md
├── 04-jvm-internals/        questions.md + answers.md
├── 05-design-patterns/      questions.md + answers.md
├── 06-networking-os-web/    questions.md + answers.md
├── 07-databases/            questions.md + answers.md
├── 08-spring-framework/     questions.md + answers.md
├── 09-system-design/        questions.md + answers.md
├── 10-java-io-serialization/questions.md + answers.md
├── 11-testing/              questions.md + answers.md
└── 12-modern-java-features/ questions.md + answers.md
```

## License

Personal use. Feel free to fork and adapt for your own learning.
