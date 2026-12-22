# Study Guide — Prioritized by Interview ROI

## 3-Day Crash (30 questions) — "I have an interview Thursday"

Focus: the questions you'll almost certainly be asked.

| # | Section | Questions | Why |
|---|---------|-----------|-----|
| 1 | Core Java | Q1 (Integer cache), Q4 (constructor + override), Q7 (pass-by-value), Q9 (equals/==), Q10 (String pool), Q12 (hashCode contract) | Asked in every interview |
| 2 | Collections | Q2 (HashMap internals), Q3 (HashMap vs ConcurrentHashMap), Q6 (fail-fast), Q9 (PECS) | HashMap is THE most asked topic |
| 3 | Concurrency | Q3 (volatile), Q6 (deadlock), Q12 (happens-before), Q14 (collection thread safety) | Always at least 2 concurrency Qs |
| 4 | Spring | Q5 (@Autowired types), Q8 (self-invocation), Q9 (checked exception rollback), Q15 (circular deps) | Spring devs get grilled on these |
| 5 | Databases | Q1 (ACID), Q2 (isolation levels), Q5 (N+1), Q10 (optimistic vs pessimistic) | Backend = database questions |
| 6 | System Design | Q1 (scaling strategy), Q3 (caching) | Usually 1 design question |

**Study method:** Read question → write your answer on paper → compare with answer file → mark what you got wrong → revisit wrong ones next day.

---

## 1-Week Sprint (70 questions) — "Interview next week"

Everything above, plus:

| # | Section | Add these | Why |
|---|---------|-----------|-----|
| 1 | Core Java | Q3 (init order), Q8 (compound assignment), Q14 (abstract vs interface), Q24 (lambdas), Q25 (streams), Q26 (records) | Modern Java is now expected |
| 2 | Collections | Q1 (ArrayList vs LinkedList), Q8 (type erasure), Q11 (mutated key), Q15 (ConcurrentModificationException) | Edge cases they love |
| 3 | Concurrency | Q1 (submit overloads), Q4 (wait/notify), Q7 (ThreadLocal leak), Q8 (CompletableFuture threads), Q16 (virtual threads) | Virtual threads is a hot topic |
| 4 | JVM | Q2 (heap vs stack), Q3 (GC eligibility), Q8 (Metaspace leak) | Senior roles expect JVM knowledge |
| 5 | Design Patterns | Q1 (Singleton thread-safety), Q8 (DI), Q10 (SOLID) | Pattern questions = senior filter |
| 6 | Networking/Web | Q5 (URL in browser), Q11 (REST constraints), Q14 (cookie/session/JWT) | Full-stack awareness |
| 7 | Spring | Q3 (bean lifecycle), Q7 (AOP proxies), Q10 (propagation), Q11 (auto-config) | Deeper Spring understanding |
| 8 | Databases | Q3 (indexing), Q7 (CAP), Q13 (composite indexes) | Query optimization = seniority signal |
| 9 | Testing | Q3 (mock vs spy vs stub), Q6 (test slices), Q9 (coverage trap) | "How do you test?" is guaranteed |
| 10 | Modern Java | Q1 (Optional misuse), Q2 (var), Q3 (switch expressions) | Shows you're not stuck on Java 8 |

---

## 2-Week Deep Dive (130 questions) — "I want to be strong, not just pass"

Everything above, plus:

| # | Section | Add these | Why |
|---|---------|-----------|-----|
| 1 | Core Java | Q6 (pattern matching), Q15 (shadowing), Q18 (sealed classes), Q19 (NaN), Q28 (try-with-resources), Q31 (reflection) | Covers tricky edge cases |
| 2 | Collections | Q2 (HashMap treeification), Q16 (WeakHashMap), Q17 (ArrayDeque), Q18 (collectors), Q19 (BlockingQueue) | Full collections mastery |
| 3 | Concurrency | Q5 (thread states), Q9 (ReentrantLock), Q10 (CountDownLatch/CyclicBarrier), Q11 (CAS), Q17 (StampedLock), Q18 (CF composition), Q19 (safe publication) | Concurrency depth = senior |
| 4 | JVM | Q1 (architecture), Q4 (ClassLoader), Q6 (JIT), Q7 (String pool), Q11 (safepoints), Q12 (escape analysis) | JVM mastery |
| 5 | Design Patterns | Q2 (Factory), Q5 (Decorator vs Proxy), Q7 (Adapter/Facade/Bridge), Q11 (Iterator), Q13 (Chain of Responsibility) | Pattern recognition |
| 6 | Networking/Web | Q1-Q4 (TCP/UDP, handshake, HTTP, DNS), Q6-Q10 (OS fundamentals), Q16 (TLS), Q18 (REST vs gRPC vs GraphQL) | Systems literacy |
| 7 | Databases | Q4 (JOINs), Q11 (MVCC), Q12 (EXPLAIN), Q14 (SQL injection), Q15 (Redis) | Full DB toolkit |
| 8 | Spring | Q1 (IoC), Q4 (scopes), Q12 (Security), Q18 (JPA), Q19 (@Cacheable), Q20 (@Async), Q21 (WebFlux) | Spring ecosystem breadth |
| 9 | System Design | Q2 (load balancing), Q5 (Kafka vs RabbitMQ), Q6 (sharding), Q7 (microservices vs monolith), Q11 (circuit breaker), Q14 (idempotency) | Design maturity |
| 10 | I/O | Q3 (try-with-resources), Q4 (Serializable), Q8 (deserialization attacks), Q9 (NIO ByteBuffer) | I/O shows depth |
| 11 | Testing | Q4 (verify vs assert), Q7 (test doubles), Q8 (@Transactional testing), Q11 (async testing) | Testing philosophy |
| 12 | Modern Java | Q5 (JPMS), Q6 (Stream advanced), Q8 (sealed + pattern matching) | Forward-looking |

---

## 1-Month Mastery (all 206) — "I want to ace any Java interview"

Do everything above in order, then work through the remaining questions you skipped. By this point you're filling gaps, not learning foundations.

**Final week:** go back to the 30-question crash list. If you can answer all 30 without looking at answers, explaining the WHY for each — you're ready.

---

## Study Tips

1. **Don't read answers immediately.** Write your answer first. The struggle is where learning happens.
2. **Trace code by hand.** For "what's the output?" questions, write down each step. Don't just eyeball it.
3. **Explain out loud.** If you can't explain it to someone, you don't understand it. Talk through answers.
4. **Spaced repetition.** Questions you got wrong → revisit in 2 days → revisit in 5 days → revisit in 10 days.
5. **Don't memorize — understand.** An interviewer will rephrase the question. If you memorized the answer, you'll freeze. If you understand the mechanism, you'll adapt.
6. **Code it.** For 10-15 key questions, actually write and run the code. Seeing `false` print when you expected `true` burns the lesson in.

## Priority by Role

| Role | Focus sections | Less critical |
|------|---------------|---------------|
| **Junior** | 01, 02, 07, 11 | 04, 05, 09 |
| **Mid-level** | 01-03, 06-08, 11 | 04, 09 |
| **Senior** | All, especially 03, 04, 05, 09 | — |
| **Backend** | 01-04, 07-09 | 06 (web parts) |
| **Full-stack** | 01-03, 06, 07, 08, 12 | 04, 05 |
