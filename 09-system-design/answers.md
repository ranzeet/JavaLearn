# System Design Fundamentals -- Answers

---

<!-- id: system-design/horizontal-vs-vertical-scaling -->
## A1. Horizontal vs Vertical Scaling ★★

**Horizontal scaling** (scale out) adds more machines to a pool. **Vertical scaling** (scale up) adds more CPU, RAM, or disk to an existing machine.

### Scaling strategy for the scenario

At 1,000 req/s on a single 64-core server, your first question should be: what is the bottleneck?

```
Current State:
+----------------------------------------------------+
|  Single Server (64 cores, 256 GB RAM)              |
|  +------------------+   +------------------------+ |
|  | Spring Boot App  |-->| PostgreSQL (single DB) | |
|  | 1,000 req/s      |   | Connections saturating | |
|  +------------------+   +------------------------+ |
+----------------------------------------------------+

Target State (10x):
                     +---> App Server 1 --+
                     |                     |
Client --> LB -------+---> App Server 2 --+---> PgBouncer --> PostgreSQL Primary
                     |                     |         |              |
                     +---> App Server N --+          |         Replication
                                                     |              |
                                              Read Replicas (1..N)
                                              + Redis Cache Layer
```

### What breaks first at 10x

1. **Database connections.** PostgreSQL handles ~500 concurrent connections well. At 10,000 req/s, you will exhaust the connection pool. Solution: add PgBouncer for connection pooling.
2. **Read throughput.** Add read replicas and route read-only queries to them.
3. **Application CPU/memory.** The Spring Boot app itself is stateless (or should be), so horizontal scaling is straightforward -- add more instances behind a load balancer.

### Trade-offs beyond the obvious

| Dimension | Vertical | Horizontal |
|---|---|---|
| State management | Simple -- one machine, one memory space | Hard -- state must be shared or externalized |
| Consistency | Trivial (single node) | Requires coordination (distributed locks, consensus) |
| Failure blast radius | Entire system goes down | One node fails, others continue |
| Cost curve | Exponential -- high-end hardware costs disproportionately more | Linear -- commodity hardware scales predictably |
| Code complexity | No distributed systems concerns | Must handle network partitions, retries, idempotency |
| Latency | Lower (no network hops between components) | Higher (inter-node communication) |
| Hard ceiling | Physical limits of a single machine | Theoretically unlimited |

### Application changes needed for horizontal scaling

1. **Externalize session state.** Move HTTP sessions from in-memory to Redis or a database. Spring Session makes this a configuration change.
2. **Stateless design.** No local file storage, no in-memory caches that assume a single instance.
3. **Database connection management.** Use connection pooling (HikariCP + PgBouncer).
4. **Health checks.** Each instance must expose `/actuator/health` for the load balancer to route around failures.

### When vertical scaling wins

- **Databases with strong consistency needs.** A single powerful PostgreSQL node avoids the complexity of distributed transactions.
- **Early-stage products.** The engineering overhead of a distributed system is not justified when you have 1,000 users.
- **Low-latency, in-memory workloads.** A single machine with 512 GB RAM avoids serialization and network round-trips.

### Real-world example

Stack Overflow serves millions of requests per day from a small number of vertically-scaled servers. They chose this deliberately because it keeps operational complexity low.

---

<!-- id: system-design/load-balancing-algorithms -->
## A2. Load Balancing Algorithms ★★

### Algorithm selection for each workload

```
                        +---> Product Search (CPU-heavy)
                        |     Algorithm: Least Connections
                        |
Client --> Load --------+---> User Sessions (WebSockets)
           Balancer     |     Algorithm: Consistent Hashing
                        |
                        +---> Checkout (stateful transaction)
                              Algorithm: Consistent Hashing
```

### Round Robin

Distributes requests sequentially across servers: 1, 2, 3, 1, 2, 3, ...

```
Request 1  -->  Server A
Request 2  -->  Server B
Request 3  -->  Server C
Request 4  -->  Server A   (cycles back)
```

**Best for:** Stateless services where all servers have equal capacity (e.g., a fleet of identical REST API pods).

**Poor choice when:** Servers have unequal capacity or requests have vastly different processing times. A slow request on Server A means the next request routed there queues behind it, while B and C sit idle.

### Least Connections

Routes each new request to the server with the fewest active connections.

```
Server A: 5 active connections
Server B: 2 active connections  <-- next request goes here
Server C: 4 active connections
```

**Why it fits product search:** Search queries have highly variable duration (a simple keyword search vs. a complex filtered aggregation). Round Robin would pile slow queries onto one server. Least Connections adapts to real-time load.

**Poor choice when:** Connection count does not reflect actual load. A server might have few connections but each is CPU-intensive.

### Consistent Hashing

Hashes the request key (e.g., user ID) to a position on a virtual ring. The request goes to the nearest server clockwise on the ring.

```
        Server A
       /        \
      /    RING   \
  Server D      Server B
      \          /
       \        /
        Server C

  hash(user_42) lands between B and C --> routed to C
```

**Why it fits WebSocket sessions:** WebSocket connections are long-lived. If a user reconnects, they should land on the same server that holds their session state. Consistent hashing guarantees this without a session store. When a server is added or removed, only ~1/N of keys are remapped.

**Why it fits checkout:** During a multi-step checkout, the same user must hit the same server. Consistent hashing on `user_id` pins them to one server for the duration.

**Poor choice when:** You want even distribution and have a small number of servers. Without virtual nodes, the ring can become unbalanced.

---

<!-- id: system-design/caching-strategies -->
## A3. Caching Strategies ★★★

### Cache-Aside (Lazy Loading)

The application manages the cache explicitly.

```
READ:
  1. App checks cache
  2. Cache miss? App reads from DB
  3. App writes result to cache
  4. Return data

WRITE:
  1. App writes to DB
  2. App invalidates (deletes) cache entry
```

**When to use:** Most common general-purpose strategy. Good when reads far outnumber writes. You only cache data that is actually requested.

**Main failure mode:** Cache miss stampede (the exact problem in this scenario).

### Write-Through

Every write goes to the cache AND the database synchronously before returning.

```
WRITE:
  1. App writes to cache
  2. Cache synchronously writes to DB
  3. Return success

READ:
  1. App reads from cache (always a hit for previously written data)
```

**When to use:** When you cannot tolerate stale reads. Good for user session data or configuration.

**Main failure mode:** Write latency doubles because every write hits two systems.

### Write-Behind (Write-Back)

Writes go to the cache immediately. The cache asynchronously flushes to the database in batches.

```
WRITE:
  1. App writes to cache
  2. Return success immediately
  3. Cache flushes to DB asynchronously (batched)

  Timeline:
  App --> Cache (instant) ........... Cache --> DB (later, batched)
```

**When to use:** High write throughput where some data loss is acceptable (analytics counters, activity logs).

**Main failure mode:** Data loss. If the cache node crashes before flushing, those writes are gone.

### Recommendation for the scenario

**Cache-Aside** is the right strategy (50,000 reads vs. 50 writes), but you must solve the stampede problem.

```
Flash Sale Stampede:

  Cache entry expires
       |
  +----+----+----+----+
  |    |    |    |    |
  R1   R2   R3  ...  R1000   (all hit DB simultaneously)
       |
       v
  DB overwhelmed, latency spikes

Solution -- Mutex/Lock Pattern:

  Cache entry expires
       |
  R1 acquires lock --> reads DB --> writes cache --> releases lock
  R2..R1000 wait on lock --> cache hit (R1 populated it)
```

**Java/Spring implementation:**

```java
@Service
public class ProductCatalogService {

    @Autowired private RedisTemplate<String, Product> redis;
    @Autowired private ProductRepository repo;

    public Product getProduct(Long id) {
        String key = "product:" + id;
        Product cached = redis.opsForValue().get(key);
        if (cached != null) return cached;

        // Mutex: only one thread populates cache
        String lockKey = "lock:" + key;
        boolean locked = redis.opsForValue()
            .setIfAbsent(lockKey, "1", Duration.ofSeconds(5));

        if (locked) {
            try {
                Product product = repo.findById(id).orElseThrow();
                redis.opsForValue().set(key, product, Duration.ofMinutes(10));
                return product;
            } finally {
                redis.delete(lockKey);
            }
        } else {
            // Another thread holds the lock; retry with backoff until cache is populated
            int retries = 10;
            long waitMs = 50;
            for (int i = 0; i < retries; i++) {
                Thread.sleep(waitMs);
                Product result = redis.opsForValue().get(key);
                if (result != null) return result;
                waitMs = Math.min(waitMs * 2, 500); // exponential backoff, cap at 500ms
            }
            // Fallback: all retries exhausted, read from DB directly
            return repo.findById(id).orElseThrow();
        }
    }
}
```

### Summary table

| Strategy | Read latency | Write latency | Consistency | Data loss risk |
|---|---|---|---|---|
| Cache-Aside | Miss: high, Hit: low | Low (DB only) | Stale reads possible | None (DB is source of truth) |
| Write-Through | Low (always cached) | High (two writes) | Strong | Low |
| Write-Behind | Low | Very low | Stale DB | **High** if cache crashes |

---

<!-- id: system-design/content-delivery-networks-cdn -->
## A4. Content Delivery Networks (CDN) ★

A CDN is a geographically distributed network of edge servers that caches content close to users.

### Architecture for the scenario

```
User in Tokyo              CDN Edge (Tokyo)             Origin Server (US-East)
     |                          |                              |
     |-- GET /hero.png -------->|                              |
     |                          |-- cache miss? -------------->|
     |                          |<-- 200 OK + image -----------|
     |                          |   (caches locally)           |
     |<-- 200 OK + image -------|                              |
     |                          |                              |
     |-- GET /bundle.js ------->|                              |
     |<-- 200 OK (from cache) --|  (origin never contacted)    |
     |                          |                              |
     |-- GET /api/welcome ----->|  DO NOT CACHE                |
     |                          |-- proxied directly --------->|
     |                          |<-- "Welcome back, Yuki" -----|
     |<-- personalized resp ----|                              |
```

### What to serve through the CDN

| Content | CDN? | Reason |
|---|---|---|
| 2 MB hero image | Yes | Static, identical for all users, largest payload |
| 500 KB JS bundle | Yes | Static, versioned by hash, cacheable forever |
| "Welcome back, [name]" | No | Personalized, user-specific, cannot share |

### What to cache through a CDN (general rules)

**Good candidates:**
- Static assets: images, CSS, JavaScript bundles, fonts, videos
- Public API responses that rarely change (product catalog, store locations)
- Pre-rendered HTML pages (marketing pages, blog posts)

**Poor candidates:**
- User-specific data (shopping cart, account details) -- cannot share across users
- Real-time data (stock prices, live scores) -- stale instantly
- Authenticated API responses -- risk of serving one user's data to another

### Cache invalidation pitfalls

Stale content after origin updates is the most common CDN operational problem.

**Causes:**
- Incorrect `Cache-Control` headers (e.g., missing `no-cache` on dynamic content, overly long `max-age` on assets that change)
- Purge propagation delays -- a global purge can take 30-60 seconds to reach all edge nodes
- Race conditions between purge and re-caching: a request arrives at an edge node after the purge is issued but before it is processed, re-caching the stale content

**Mitigations:**
- **Versioned URLs:** Append a content hash to the filename (e.g., `bundle.a3f8c2.js`). When content changes, the URL changes, so the old cached version is never served. This is the most reliable approach.
- **Short TTLs for frequently changing content:** Set `Cache-Control: max-age=60` for content that updates often, accepting slightly more origin traffic.
- **Purge-then-wait-then-verify workflows:** After issuing a purge, wait for propagation (30-60s), then verify from multiple edge locations that the new content is served before considering the deploy complete.

### Real-world example

Netflix uses CDN edge servers (their own Open Connect appliances) placed inside ISP networks. During peak hours, over 90% of traffic is served from these edge servers, never touching Netflix's origin.

---

<!-- id: system-design/message-queues-kafka-vs-rabbitmq -->
## A5. Message Queues -- Kafka vs RabbitMQ ★★

### Core architecture difference

RabbitMQ is a **traditional message broker** (smart broker, dumb consumers). Messages are pushed to consumers and removed after acknowledgment.

Kafka is a **distributed commit log** (dumb broker, smart consumers). Messages are appended to partitions and consumers track their own offset.

```
RabbitMQ:                           Kafka:

  Producer --> Queue --> Consumer      Producer --> Partition 0: [msg1][msg2][msg3]
               (message deleted                     offset: 0     1     2
                after ACK)                  Consumer A reads at offset 1 -->
                                            Consumer B reads at offset 0 -->
                                            (messages retained regardless)
```

### Mapping the scenario

```
Order Placed Event
       |
       +---> [Kafka Topic: order-events] ---> Inventory Service (reserve)
       |                                 ---> Payment Service (charge)
       |                                 ---> Analytics Consumer (record)
       |                                       ^
       |                                       | Replay last month?
       |                                       | Rewind offset to 30 days ago.
       |
       +---> [RabbitMQ: email-queue] ---> Email Workers
              |                            (competing consumers)
              |-- Priority Queue ---------> Password resets (priority=10)
              |-- Normal Queue -----------> Marketing emails (priority=1)
```

| Task | Technology | Why |
|---|---|---|
| Inventory reservation | Kafka | Multiple consumers need same event; ordering per user matters |
| Payment charging | Kafka | Same event triggers it; needs ordering guarantees per order |
| Analytics recording | Kafka | Needs replay capability (rewind offset to rebuild dashboards) |
| Email sending | RabbitMQ | Needs priority routing; complex routing logic (headers/patterns) |

### When to choose each

| Dimension | RabbitMQ | Kafka |
|---|---|---|
| Message ordering | Per-queue FIFO | Per-partition ordering (guaranteed) |
| Throughput | Tens of thousands/sec | Millions/sec |
| Consumer model | Push-based, competing consumers | Pull-based, consumer groups |
| Message retention | Deleted after consumption | Retained for configurable duration |
| Routing | Flexible (exchanges, bindings, topics) | Simple (topic + partition) |
| Replay | Not possible (message gone) | Consumers can rewind offset |

---

<!-- id: system-design/database-sharding -->
## A6. Database Sharding ★★★

Sharding splits a single database into multiple smaller databases (shards), each holding a subset of the data.

### Sharding strategy for the scenario

```
Before (single instance):
+--------------------------------------------------+
| PostgreSQL (2B rows, 80% disk)                   |
| +--------+  +--------+  +----------+             |
| | users  |  | orders |  | products |             |
| | (PK:   |  | (FK:   |  | (shared  |             |
| | user_id|  | user_id|  | catalog) |             |
| +--------+  +--------+  +----------+             |
+--------------------------------------------------+

After (sharded by user_id):
+-------------------+  +-------------------+  +-------------------+
| Shard A           |  | Shard B           |  | Shard C           |
| users  (1-700M)   |  | users  (700M-1.4B)|  | users  (1.4B-2.1B)|
| orders (for those)|  | orders (for those)|  | orders (for those)|
+-------------------+  +-------------------+  +-------------------+

+-------------------+
| Shared DB         |   <-- NOT sharded
| products (global) |
+-------------------+
```

### Sharding strategies

**Range-based sharding:** Assign rows to shards based on value ranges.

```
Shard A: users with ID    1 - 1,000,000
Shard B: users with ID 1,000,001 - 2,000,000
Shard C: users with ID 2,000,001 - 3,000,000
```

Pros: Simple, range queries stay on one shard.
Cons: Hot spots. If new users are most active, the last shard gets all the write traffic.

**Hash-based sharding:** Hash the shard key and modulo by shard count.

```
shard_id = hash(user_id) % num_shards

hash(42)   % 3 = 0  --> Shard A
hash(99)   % 3 = 2  --> Shard C
hash(1001) % 3 = 1  --> Shard B
```

Pros: Even distribution.
Cons: Range queries must scatter to all shards. Adding a shard changes the modulo and requires reshuffling data.

**Directory-based sharding:** A lookup table maps each key to its shard.

```
Lookup Table:
  user_42   --> Shard B
  user_99   --> Shard A
  user_1001 --> Shard C
```

Pros: Maximum flexibility -- move individual keys without global reshuffling.
Cons: The lookup table is a single point of failure and a potential bottleneck.

### The cross-shard join problem

When the product team asks for a report joining orders across all users:

```
Report Query: "Total revenue per product category last quarter"

Option 1 -- Scatter-Gather:
  App --> Shard A: SELECT product_id, SUM(amount) FROM orders GROUP BY product_id
      --> Shard B: (same query)
      --> Shard C: (same query)
      --> App merges results in memory

Option 2 -- Denormalization:
  Maintain a separate analytics/reporting database (read replica or data warehouse)
  that receives all order events and stores them in a single un-sharded table.
  Run reports against this database.

Option 3 -- CDC Pipeline:
  orders (all shards) --CDC--> Kafka --> Data Warehouse (BigQuery/Redshift)
  Reports run against the warehouse, not the OLTP shards.
```

### Operational challenges sharding introduces

1. **Cross-shard joins.** Requires application-level joins or denormalization.
2. **Distributed transactions.** ACID across shards requires two-phase commit, which is slow and fragile.
3. **Rebalancing.** When a shard gets too large, splitting it means data migration with zero downtime.
4. **Unique constraints.** Ensuring global uniqueness (e.g., unique email) across shards requires a centralized check or globally unique ID generation.
5. **Operational complexity.** Backups, schema migrations, and monitoring multiply by the number of shards.
6. **Aggregation queries.** `SELECT COUNT(*)` or `GROUP BY` must fan out to every shard and merge results.

### Real-world example

Instagram shards its PostgreSQL databases by user ID. They use hash-based sharding with thousands of logical shards mapped to a smaller number of physical servers, allowing them to rebalance by moving logical shards.

---

<!-- id: system-design/microservices-vs-monolith -->
## A7. Microservices vs Monolith ★★

### Honest trade-offs

| Dimension | Monolith | Microservices |
|---|---|---|
| Development speed (early) | Faster -- one codebase, one deploy | Slower -- service boundaries, contracts, infra |
| Development speed (at scale) | Slower -- merge conflicts, coupled deploys | Faster -- independent team ownership |
| Debugging | Stack traces are local and complete | Distributed tracing required (Zipkin, Jaeger) |
| Data consistency | ACID transactions are easy | Distributed transactions are hard (saga pattern) |
| Deployment risk | All-or-nothing deploy | Independent, granular deploys |
| Operational overhead | One app to monitor | Dozens/hundreds of apps to monitor |
| Latency | In-process function calls (nanoseconds) | Network calls between services (milliseconds) |
| Team autonomy | Low -- shared codebase | High -- each team owns their service |

### Pushing back on the CTO

For this scenario (8 people, 10K users, weekly deploys), microservices are almost certainly premature:

1. **Team size does not justify it.** With 8 developers and 3 modules, you would have 2-3 people per service. That is not enough for independent ownership -- people will work across services anyway, losing the autonomy benefit while paying the distributed systems tax.

2. **Weekly deploys signal low friction.** Microservices shine when teams block each other on deploys. If you deploy once a week without pain, you do not have a monolith deployment problem.

3. **Netflix comparison is misleading.** Netflix has 2,000+ engineers, hundreds of teams, and needs independent scaling of encoding, recommendations, and streaming. An 8-person startup has none of these constraints.

4. **What you actually pay:** Each service needs its own CI/CD pipeline, monitoring, alerting, database, API contracts, and versioning. For 3 services, that is 3x the operational burden with no scaling benefit at 10K users.

### When to start extracting

```
Monolith --> Modular Monolith --> Extract hot services --> Microservices
              (clean module                  (only the parts
               boundaries,                    that need independent
               no network hops)               scaling/deployment)
```

Extract a service when:
- **One module has fundamentally different scaling needs** (e.g., the product catalog needs 100x more read capacity than auth).
- **One module has a different deployment cadence** (e.g., the catalog changes 10x/day but auth changes once a month).
- **A dedicated team forms around a module** (> 5 people working only on that domain).
- **Technology divergence** (e.g., the catalog needs Elasticsearch, but everything else runs on PostgreSQL).

---

<!-- id: system-design/api-gateway-pattern -->
## A8. API Gateway Pattern ★★

### Before and after architecture

```
BEFORE (no gateway):
+--------+     GET /api/users/me          +----------------+
|        |---(1)------------------------->| User Service   |
|        |     GET /api/orders/recent      +----------------+
|        |---(2)------------------------->| Order Service  |
|        |     GET /api/products/featured  +----------------+
| Mobile |---(3)------------------------->| Product Service|
|  App   |     GET /api/cart               +----------------+
|        |---(4)------------------------->| Cart Service   |
|        |     GET /api/recommendations    +----------------+
|        |---(5)------------------------->| Reco Service   |
|        |     GET /api/notifications      +----------------+
|        |---(6)------------------------->| Notif Service  |
+--------+                                 +----------------+

Each call: DNS lookup + TLS handshake + JWT validation = ~100ms overhead x 6 = 600ms

AFTER (with gateway):
+--------+     GET /api/home              +-------------+     +----------------+
|        |---(1 call)-------------------->|             |---->| User Service   |
| Mobile |                                | API Gateway |---->| Order Service  |
|  App   |<--(aggregated response)--------|  (Spring    |---->| Product Service|
+--------+                                |   Cloud GW) |---->| Cart Service   |
                                          |             |---->| Reco Service   |
                                          +-------------+     +----------------+

One call: DNS + TLS + JWT validation once = ~100ms. Gateway fans out internally.
```

### What the API Gateway does

**Core responsibilities:**
- **Request routing:** Maps `/api/users/*` to the User Service, `/api/orders/*` to the Order Service
- **Authentication/Authorization:** Validates JWT tokens once at the edge
- **Rate limiting:** Enforces per-client request quotas
- **Request aggregation:** Combines responses from multiple services into one client response
- **Protocol translation:** Accepts REST from clients, calls gRPC backend services
- **SSL termination:** Handles TLS at the edge so internal traffic can be unencrypted
- **Response transformation:** Strips internal fields, reshapes payloads for different clients (mobile vs web)

### How it differs from a reverse proxy

| Feature | Nginx Reverse Proxy | API Gateway |
|---|---|---|
| URL-based routing | Yes (built-in) | Yes (built-in) |
| Load balancing | Yes (built-in) | Yes (built-in) |
| Auth/token validation | Yes, requires config (ngx_http_auth_jwt_module for JWT, plus auth_request for external auth) | Yes (built-in, first-class feature) |
| Rate limiting | Yes, requires config (limit_req with key-based rules, not just IP) | Yes (built-in per-user, per-tier policies) |
| Request aggregation | No | Yes (built-in) |
| Request/response transformation | Yes, requires plugins/config (sub_filter, Lua scripting via OpenResty) | Yes (built-in, declarative) |
| Developer portal / API docs | No | Yes |

> **Note:** The distinction is less about capability and more about **built-in vs requires plugins/config**. Nginx can do most of what an API Gateway does, but requires explicit module installation, Lua scripting (OpenResty), or external auth services. API Gateways provide these features as first-class, declarative, out-of-the-box functionality.

### Risks it introduces

1. **Single point of failure.** If the gateway goes down, everything goes down. Must be highly available (multiple instances, health checks).
2. **Latency overhead.** Every request pays an extra network hop.
3. **Bottleneck.** All traffic funnels through one component. Must be stateless and horizontally scalable.
4. **Complexity magnet.** Teams are tempted to put business logic in the gateway. It should remain thin.

---

<!-- id: system-design/rate-limiting-algorithms -->
## A9. Rate Limiting Algorithms ★★

### Why the prospect's script breaks

The prospect sends 100 requests in 1 second. If you use a **fixed window counter** (most naive approach), the counter resets at the minute boundary. But within that minute, their burst consumed the entire quota instantly.

### Token Bucket

A bucket holds tokens. Each request consumes one token. Tokens are added at a fixed rate. If the bucket is empty, the request is rejected.

```
Bucket capacity: 10 tokens
Refill rate: 2 tokens/second

Time 0s:  [**********] 10 tokens -- bucket full
           5 requests arrive --> 5 tokens consumed
          [*****     ]  5 tokens remain

Time 1s:  [*******   ]  7 tokens (5 + 2 refilled)
           3 requests arrive --> 3 tokens consumed
          [****      ]  4 tokens remain

Time 2s:  [******    ]  6 tokens (4 + 2 refilled)
           8 requests arrive --> only 6 succeed, 2 rejected
          [          ]  0 tokens
```

**Key behavior:** Allows bursts up to bucket capacity, but sustains only the refill rate. The prospect could burst 100 requests if the bucket capacity is 100, but then must wait for refill.

### Sliding Window

Tracks exact request timestamps within a time window. Count of requests in the window determines if the limit is exceeded.

```
Window: 10 requests per 60 seconds

Timeline (each | is a request):

  12:00:00                              12:01:00
  [  | | |    | | |    | | | |  ]
     1 2 3    4 5 6    7 8 9 10         <-- at limit

  New request at 12:00:45?
  Count requests in [11:59:45 - 12:00:45] = window slides forward
  If count >= 10, reject.
```

**Sliding Window Counter variant (saves memory):**

```
Previous window (12:00-12:01): 8 requests
Current window  (12:01-12:02): 3 requests (so far)
Current position: 15 seconds into the current window (25%)

Weighted count = 3 + 8 * (1 - 0.25) = 3 + 6 = 9
Limit: 10 --> allow
```

### Recommendation for the scenario

**Token Bucket** is the better choice here. Configure it as:

```
Bucket capacity: 100 (allows the full burst)
Refill rate:     100 tokens / 60 seconds = ~1.67 tokens/second

Prospect's script behavior:
  Second 0:  Sends 100 requests, all succeed (bucket drained)
  Seconds 1-59: Bucket refills at ~1.67/sec
  Second 60: Bucket has ~100 tokens again

This is fair: the prospect gets their 100 requests in any pattern they want.
```

A **Sliding Window** would also work but is stricter -- it spreads the limit evenly and does not allow bursts. For a public API where developer experience matters, Token Bucket "feels" fairer.

### Trade-off comparison

| Dimension | Token Bucket | Sliding Window Log | Sliding Window Counter |
|---|---|---|---|
| Burst tolerance | High (up to bucket size) | None (strict) | Low (approximate) |
| Memory per user | O(1) -- two values | O(N) -- all timestamps | O(1) -- two counters |
| Accuracy | Approximate | Exact | Approximate |
| Fairness | Less fair (bursty users win) | Most fair | Fairly fair |
| Implementation | Simple | Complex | Moderate |

### Java implementation note

In a distributed system, rate limit state must be shared. Redis is the most common backing store (using `INCR` and `EXPIRE` for counters, or sorted sets for sliding window logs). Libraries like Bucket4j (Java) implement token bucket with support for distributed backends.

---

<!-- id: system-design/eventual-consistency -->
## A10. Eventual Consistency ★★★

### The scenario problem

```
Time 0: Customer in Paris updates address
        +----> US Primary DB: address = "123 Rue de Rivoli, Paris"
        |      (write accepted)
        |
        +----> Replication to EU Replica ..... (in flight, ~200ms)
        |
Time 1: Customer places order (50ms later)
        +----> Order Service reads address from EU Replica
               EU Replica still has: address = "456 Old Street, London"
               Order ships to WRONG address
```

### Strong vs Eventual Consistency

```
Strong Consistency:                   Eventual Consistency:

  Write X=5                            Write X=5
      |                                    |
  All reads return 5 immediately       Read from Replica A: X=5 (got the write)
                                       Read from Replica B: X=3 (stale)
                                       ... time passes ...
                                       Read from Replica B: X=5 (now consistent)
```

### CAP theorem context

The CAP theorem states that during a network partition, a distributed system must choose between:
- **Consistency:** Every read returns the most recent write
- **Availability:** Every request receives a response

Eventual consistency chooses **availability**. This is the "AP" side of CAP. For a global e-commerce platform, you generally want availability (the site stays up even if one region is partitioned), but specific operations (like address-then-order) need stronger guarantees.

### Two patterns to solve the read-your-writes problem

**Pattern 1: Session-sticky reads (read-your-writes consistency)**

```
Customer writes address
    |
    v
Route this customer's subsequent reads to the PRIMARY
(not a replica) for N seconds after their last write.

Implementation:
  1. On write, set a cookie: last_write_ts = now()
  2. On read, if (now - last_write_ts < 5s), route to primary
  3. After 5s, resume reading from replicas
```

**Pattern 2: Causal consistency with version vectors**

```
Customer writes address --> response includes version token: v=42
    |
    v
Customer places order --> sends version token v=42 with request
    |
    v
Order Service reads address with "read-at-least v=42"
    If EU replica is behind v=42, wait or route to primary
```

**Spring Boot implementation using session-sticky reads:**

```java
@Service
public class AddressService {

    @Autowired private JdbcTemplate primaryDb;
    @Autowired private JdbcTemplate replicaDb;
    @Autowired private RedisTemplate<String, String> redis;

    public void updateAddress(Long userId, Address addr) {
        primaryDb.update("UPDATE addresses SET ... WHERE user_id=?", userId);
        // Mark this user as "recently wrote"
        redis.opsForValue().set(
            "recent-write:" + userId, "1", Duration.ofSeconds(5));
    }

    public Address getAddress(Long userId) {
        // If user recently wrote, read from primary
        if (redis.hasKey("recent-write:" + userId)) {
            return primaryDb.queryForObject(
                "SELECT * FROM addresses WHERE user_id=?", userId);
        }
        return replicaDb.queryForObject(
            "SELECT * FROM addresses WHERE user_id=?", userId);
    }
}
```

### Where eventual consistency is acceptable vs. not

| Scenario | Acceptable? | Why |
|---|---|---|
| Social media feed | Yes | 2-second delay is invisible to users |
| Product review counts | Yes | "1,247 reviews" vs "1,248" does not affect decisions |
| Bank account balance | No | Two ATMs could both allow $80 withdrawal from $100 |
| Last-item inventory | No | Two customers "buy" the same last unit |
| Shipping address (this scenario) | Needs read-your-writes | The writing user must see their own update immediately |

### Real-world systems

- **Amazon DynamoDB:** Eventually consistent reads by default, strongly consistent reads available at higher cost and latency.
- **Apache Cassandra:** Tunable consistency per query (ONE, QUORUM, ALL).
- **DNS:** The internet's most familiar eventually consistent system. TTL-based propagation means changes take minutes to hours.

---

<!-- id: system-design/circuit-breaker-pattern -->
## A11. Circuit Breaker Pattern ★★

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open : failure count >= threshold
    Open --> HalfOpen : timeout expires
    HalfOpen --> Closed : probe request succeeds
    HalfOpen --> Open : probe request fails

    state Closed {
        [*] --> Monitoring
        Monitoring : Requests pass through
        Monitoring : Track failure count
        Monitoring : Reset count on success
    }

    state Open {
        [*] --> Rejecting
        Rejecting : All requests fail fast
        Rejecting : No calls to downstream
        Rejecting : Wait for timeout
    }

    state HalfOpen {
        [*] --> Probing
        Probing : Allow limited requests
        Probing : Test if service recovered
    }
```

> **Key:** In OPEN state, requests fail immediately without hitting the downstream service — this prevents cascading failures. The timeout (typically 30-60s) gives the failing service time to recover.

### The cascading failure problem

```
Normal operation:
  Checkout --> Payment Gateway (200ms) --> Success

During outage:
  Checkout --> Payment Gateway (30s timeout) --> Thread blocked
  Checkout --> Payment Gateway (30s timeout) --> Thread blocked
  Checkout --> Payment Gateway (30s timeout) --> Thread blocked
  ... 200 threads exhausted in seconds ...

  Result: Cart browsing, order history, everything dies
          because all threads are stuck waiting on the gateway.
```

### How the Circuit Breaker prevents this

The circuit breaker monitors failures and "trips" to prevent further calls to the failing service.

```
+------------------+          +------------------+          +-------------------+
|     CLOSED       |          |      OPEN        |          |    HALF-OPEN      |
|                  |          |                  |          |                   |
| All requests     | failure  | All requests     | timeout  | Let ONE request   |
| pass through     | threshold| fail immediately | expires  | through as a test |
|                  | exceeded |  (no call made)  |          |                   |
| Monitor success/ +--------->| Return fallback  +--------->| Success?          |
| failure rate     |          | response         |          |   --> CLOSED      |
|                  |<---------+                  |          | Failure?          |
|                  | success  |                  |          |   --> OPEN        |
+------------------+          +------------------+          +-------------------+
```

**State transitions:**

| State | Behavior | Transition condition |
|---|---|---|
| CLOSED | Requests pass through normally. Failures are counted. | Failure rate exceeds threshold (e.g., 50% of last 10 calls) --> OPEN |
| OPEN | Requests fail immediately with a fallback response. No call to the downstream service. | Wait duration expires (e.g., 30 seconds) --> HALF-OPEN |
| HALF-OPEN | Allow a limited number of test requests through. | Test succeeds --> CLOSED. Test fails --> OPEN. |

### Resilience4j implementation in Spring Boot

```java
// application.yml
resilience4j:
  circuitbreaker:
    instances:
      paymentGateway:
        slidingWindowSize: 10
        failureRateThreshold: 50
        waitDurationInOpenState: 30s
        permittedNumberOfCallsInHalfOpenState: 3
        slowCallDurationThreshold: 2s
        slowCallRateThreshold: 80

// PaymentService.java
@Service
public class PaymentService {

    @CircuitBreaker(name = "paymentGateway", fallbackMethod = "paymentFallback")
    public PaymentResult charge(PaymentRequest request) {
        return paymentGatewayClient.charge(request); // may timeout or fail
    }

    private PaymentResult paymentFallback(PaymentRequest request, Throwable t) {
        // Queue for retry, return pending status
        retryQueue.enqueue(request);
        return PaymentResult.pending("Payment queued, will retry shortly");
    }
}

// Usage with retry inside the circuit breaker:
@CircuitBreaker(name = "paymentGateway", fallbackMethod = "paymentFallback")
@Retry(name = "paymentGateway", fallbackMethod = "paymentFallback")
public PaymentResult charge(PaymentRequest request) {
    return paymentGatewayClient.charge(request);
}
```

### Circuit Breaker vs Simple Retry

| Dimension | Simple Retry | Circuit Breaker |
|---|---|---|
| When to use | Transient errors (network blip, DNS hiccup) | Sustained outages (service down for minutes) |
| Failure behavior | Keeps trying N times with backoff | Stops trying entirely after threshold |
| Thread pool impact | Threads blocked during retries | Threads freed immediately (fail fast) |
| Recovery detection | Does not detect recovery | Half-Open state probes for recovery |
| Cascading failure | Can cause -- retries amplify load | Prevents -- stops the flood |

**Rule of thumb:** Use retries for transient failures (network glitch, 503 during deploy). Use a circuit breaker when the downstream service might be down for an extended period. In practice, combine both: retry 2-3 times inside a circuit breaker.

```
Request --> Circuit Breaker --> Retry (2 attempts) --> Payment Gateway
            (if open,           (if transient
             fail fast)          error, retry)
```

---

<!-- id: system-design/cqrs-and-event-sourcing -->
## A12. CQRS and Event Sourcing ★★★

### The problem

```
Single Database:
  +-----------------------------------------------------------+
  |  PostgreSQL                                                |
  |                                                            |
  |  WRITES (transactions):         READS (dashboard):         |
  |  INSERT INTO ledger_entries     SELECT account_id,         |
  |  (account_id, amount,            SUM(amount) as balance    |
  |   type, timestamp)              FROM ledger_entries         |
  |  VALUES (42, -500,              GROUP BY account_id         |
  |   'DEBIT', NOW());             HAVING ... ORDER BY ...     |
  |                                                            |
  |  Writes lock rows that          Aggregation scans millions |
  |  reads need to scan.            of rows, blocking writes.  |
  +-----------------------------------------------------------+
```

### CQRS: Separate the read and write models

```
                     COMMAND SIDE                    QUERY SIDE
                    (optimized for writes)           (optimized for reads)

                    +------------------+             +------------------+
                    | Command Handler  |             | Query Handler    |
                    | (validate, apply)|             | (read only)      |
                    +--------+---------+             +--------+---------+
                             |                                |
                             v                                v
                    +------------------+             +------------------+
                    | Write Store      |   events    | Read Store       |
                    | (normalized,     | ----------> | (denormalized,   |
                    |  append-only     |  (async)    |  pre-aggregated, |
                    |  ledger entries) |             |  materialized    |
                    +------------------+             |  views)          |
                                                    +------------------+

Write Store schema:                   Read Store schema:
  ledger_entries (                      account_balances (
    id, account_id,                       account_id,
    amount, type,                         current_balance,  -- pre-computed
    timestamp                             last_updated
  )                                     )
```

### Event Sourcing: Store events, not state

Instead of storing the current balance, store every event that changed it. The current state is derived by replaying events.

```
Event Store (append-only):
+----+------------+--------+-------+---------------------+
| ID | account_id | type   | amount| timestamp           |
+----+------------+--------+-------+---------------------+
|  1 |         42 | CREDIT |  1000 | 2024-01-01 09:00:00 |
|  2 |         42 | DEBIT  |  -200 | 2024-01-02 14:30:00 |
|  3 |         42 | DEBIT  |  -500 | 2024-01-03 10:15:00 |
|  4 |         42 | CREDIT |   300 | 2024-01-04 16:45:00 |
+----+------------+--------+-------+---------------------+

Current balance = replay: 1000 - 200 - 500 + 300 = $600

Auditor needs history? --> Query the event store directly.
No data is ever deleted or mutated.
```

### How CQRS + Event Sourcing work together

```
+----------+     Command      +------------------+     Event         +-------------+
|  Client   | --------------> | Command Handler  | ----------------> | Event Store |
| (debit    |                 | (validate balance|                   | (append     |
|  $500)    |                 |  >= $500, emit   |                   |  only)      |
+----------+                  |  DebitEvent)     |                   +------+------+
                              +------------------+                          |
                                                                           | publish
                                                                           v
+----------+     Query        +------------------+     Projection   +-------------+
|  Client   | --------------> | Query Handler    | <--------------- | Event        |
| (dashboard|                 | (read pre-       |   (subscribes,   | Processor   |
|  balance) |                 |  computed view)  |    updates read   +-------------+
+----------+                  +------------------+    model)
```

### Java/Spring implementation sketch

```java
// Command side
@Service
public class AccountCommandHandler {

    @Autowired private EventStore eventStore;

    public void handle(DebitCommand cmd) {
        List<Event> history = eventStore.getEvents(cmd.getAccountId());
        Account account = Account.replay(history); // rebuild state

        if (account.getBalance() < cmd.getAmount()) {
            throw new InsufficientFundsException();
        }

        eventStore.append(new DebitEvent(
            cmd.getAccountId(), cmd.getAmount(), Instant.now()));
    }
}

// Event projection (updates read model)
@Component
public class BalanceProjection {

    @Autowired private AccountBalanceRepository readRepo;

    @EventHandler
    public void on(DebitEvent event) {
        AccountBalance balance = readRepo.findById(event.getAccountId());
        balance.subtract(event.getAmount());
        readRepo.save(balance);  // denormalized read model
    }
}
```

### Downsides

| Downside | Impact |
|---|---|
| Eventual consistency between write and read models | Dashboard may show stale balance for milliseconds |
| Complexity | Two data models, projections, event versioning |
| Event schema evolution | Changing event structure requires migration or upcasting |
| Debugging difficulty | State is derived, not stored -- must replay to inspect |
| Storage growth | Event store grows forever (snapshots help but add complexity) |

### When this architecture is overkill

- **Simple CRUD apps.** A blog or todo app does not need event sourcing.
- **Low read/write asymmetry.** If reads and writes are balanced, a single database with proper indexing suffices.
- **Small data volumes.** If you have 10,000 rows, the aggregation query takes 2ms. No need to pre-compute.
- **No audit requirements.** If you do not need an immutable history, event sourcing adds complexity without benefit.

---

<!-- id: system-design/saga-pattern -->
## A13. Saga Pattern ★★★

### The problem: distributed transactions without 2PC

```
Order Placement Flow:
  Step 1: Reserve inventory    (Inventory Service, owns inventory_db)
  Step 2: Charge payment       (Payment Service, owns payment_db)
  Step 3: Schedule shipping    (Shipping Service, owns shipping_db)

Each service owns its own database --> no shared transaction.
Two-Phase Commit (2PC) is too slow and fragile for microservices.
```

### What is a Saga?

A saga is a sequence of local transactions. Each step has a **compensating action** that undoes it if a later step fails.

```
Happy Path:
  Reserve Inventory --> Charge Payment --> Schedule Shipping --> DONE

Failure at Step 2 (payment fails):
  Reserve Inventory --> Charge Payment (FAILS!)
                        |
                        v
  Compensate:  Release Inventory  <-- undo step 1
               (no payment to undo -- it failed)
               Order marked as FAILED
```

### Compensation table

| Step | Action | Compensating Action |
|---|---|---|
| 1 | Reserve inventory | Release inventory |
| 2 | Charge payment | Refund payment |
| 3 | Schedule shipping | Cancel shipment |

### Orchestration vs Choreography

**Orchestration: a central coordinator controls the flow**

```
+-------------------+
|  Order Saga       |
|  Orchestrator     |
|                   |
|  1. reserve() ----+----> Inventory Service
|                   |<---- OK
|  2. charge()  ----+----> Payment Service
|                   |<---- FAILED
|  3. compensate()--+----> Inventory Service: release()
|                   |
|  Result: FAILED   |
+-------------------+
```

```java
// Orchestrator implementation
@Service
public class OrderSagaOrchestrator {

    @Autowired private InventoryClient inventory;
    @Autowired private PaymentClient payment;
    @Autowired private ShippingClient shipping;

    // No @Transactional here: sagas explicitly avoid distributed transactions.
    // Each service call (reserve, charge, schedule) manages its own local transaction.
    public OrderResult placeOrder(Order order) {
        // Step 1
        ReservationId reservation = inventory.reserve(order.getItems());

        try {
            // Step 2
            PaymentId paymentId = payment.charge(order.getPayment());

            try {
                // Step 3
                shipping.schedule(order.getShippingDetails());
                return OrderResult.success(order.getId());
            } catch (ShippingException e) {
                payment.refund(paymentId);       // compensate step 2
                inventory.release(reservation);  // compensate step 1
                return OrderResult.failed("Shipping unavailable");
            }
        } catch (PaymentException e) {
            inventory.release(reservation);      // compensate step 1
            return OrderResult.failed("Payment failed");
        }
    }
}
```

**Choreography: each service reacts to events, no central coordinator**

```
+----------+   OrderCreated    +-----------+   InventoryReserved   +---------+
| Order    |------------------>| Inventory |---------------------->| Payment |
| Service  |                   | Service   |                       | Service |
+----------+                   +-----------+                       +---------+
                                     ^                                  |
                                     |          PaymentFailed           |
                                     +----------------------------------+
                                     |
                                     v
                               Release inventory
                               (compensate)
```

### Comparison

| Dimension | Orchestration | Choreography |
|---|---|---|
| Coordination | Central orchestrator | Decentralized, event-driven |
| Visibility | Easy -- orchestrator has the full flow | Hard -- flow is scattered across services |
| Coupling | Orchestrator knows all services | Services are coupled to event contracts (schemas), not to producing services directly |
| Complexity for N steps | Linear (one place to look) | Grows with event interactions; harder to trace and debug |
| Single point of failure | Orchestrator is critical | No single point |
| Adding new steps | Modify orchestrator | Add new event listener (no code changes elsewhere) |

### Recommendation for this scenario

**Orchestration.** The order placement flow is a well-defined, linear sequence with clear compensation steps. An orchestrator makes the flow visible and debuggable. Choreography works better for loosely coupled, non-linear flows (e.g., "when a user signs up, multiple services independently react").

### Edge case: what if compensation fails?

If `inventory.release()` fails during compensation:
1. **Retry with exponential backoff.** Compensation must be idempotent so retries are safe.
2. **Dead letter queue.** If retries exhaust, write to a DLQ for manual intervention.
3. **Saga log.** The orchestrator persists its state so it can resume compensation after a crash.

---

<!-- id: system-design/idempotency-in-distributed-systems -->
## A14. Idempotency in Distributed Systems ★★

### The double-charge problem

```
Client                    Payment Service              Stripe
  |                             |                        |
  |-- POST /charge ----------->|                        |
  |                             |-- charge $50 -------->|
  |                             |<-- OK, charge_id=abc -|
  |                             |                        |
  |   <--- 200 OK -------------|                        |
  |   (response LOST due to     |                        |
  |    network timeout)         |                        |
  |                             |                        |
  |-- POST /charge (retry) --->|                        |
  |                             |-- charge $50 -------->|  <-- DOUBLE CHARGE!
  |                             |<-- OK, charge_id=def -|
  |                             |                        |
  |   <--- 200 OK -------------|                        |
```

### The idempotency key pattern

The client generates a unique key (UUID) for each logical operation and sends it with the request. The server uses this key to detect duplicates.

```
Client                    Payment Service              Stripe
  |                             |                        |
  |-- POST /charge ----------->|                        |
  |   Idempotency-Key: uuid-1  |                        |
  |                             | Store in DB:           |
  |                             | key=uuid-1,            |
  |                             | status=PROCESSING      |
  |                             |                        |
  |                             |-- charge $50 -------->|
  |                             |<-- OK, charge_id=abc -|
  |                             |                        |
  |                             | Update DB:             |
  |                             | key=uuid-1,            |
  |                             | status=COMPLETED,      |
  |                             | response={charge:abc}  |
  |                             |                        |
  |   <--- 200 OK -------------|                        |
  |   (response LOST)          |                        |
  |                             |                        |
  |-- POST /charge (retry) --->|                        |
  |   Idempotency-Key: uuid-1  |                        |
  |                             | Lookup DB: uuid-1      |
  |                             | Found! status=COMPLETED|
  |                             | Return stored response |
  |                             | (NO new charge made)   |
  |                             |                        |
  |   <--- 200 OK -------------|                        |
  |   (same response as before) |                        |
```

### Java/Spring implementation

```java
@RestController
public class PaymentController {

    @Autowired private IdempotencyStore store;  // backed by Redis or DB
    @Autowired private PaymentService paymentService;

    @PostMapping("/charge")
    public ResponseEntity<PaymentResult> charge(
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody PaymentRequest request) {

        // 1. Check if we have already processed this key
        IdempotencyRecord existing = store.find(idempotencyKey);
        if (existing != null) {
            if (existing.getStatus() == Status.PROCESSING) {
                return ResponseEntity.status(409).build(); // conflict, still processing
            }
            return ResponseEntity.ok(existing.getResponse()); // return cached response
        }

        // 2. Mark as processing (with TTL for cleanup)
        store.save(new IdempotencyRecord(
            idempotencyKey, Status.PROCESSING, null, Duration.ofHours(24)));

        try {
            // 3. Process the payment
            PaymentResult result = paymentService.charge(request);

            // 4. Store the result
            store.update(idempotencyKey, Status.COMPLETED, result);
            return ResponseEntity.ok(result);

        } catch (Exception e) {
            store.update(idempotencyKey, Status.FAILED, null);
            throw e;
        }
    }
}
```

### Where the idempotency key is stored

| Storage | Pros | Cons |
|---|---|---|
| Redis | Fast, TTL built-in | Lost on restart unless persisted |
| PostgreSQL | Durable, transactional with the charge | Slower lookup |
| DynamoDB | Durable, fast, TTL built-in | Additional dependency |

Best practice: use a database table with a unique constraint on the idempotency key, inside the same transaction as the business operation.

### Beyond payments: where idempotency matters

| Scenario | Why idempotency is needed |
|---|---|
| Message queue consumers | At-least-once delivery means duplicates are guaranteed |
| Webhook receivers | The sender retries if it does not get a 200 |
| API gateways with retries | Automatic retries on 5xx can duplicate side effects |
| Distributed saga compensation | Compensation steps may be retried; must not double-refund |
| Database migrations | Re-running a migration must not duplicate data |

### Key design rules

1. **The client generates the key**, not the server. This ensures the same logical operation always maps to the same key, even across retries.
2. **Keys have a TTL.** Do not store them forever. 24-48 hours is typical.
3. **The key scope matters.** Per-user? Per-endpoint? Per-operation? Usually per-user + per-endpoint.
4. **Handle the PROCESSING race.** If a retry arrives while the first request is still processing, return 409 Conflict (not a new charge).

---

<!-- id: system-design/distributed-tracing -->
## A15. Distributed Tracing ★★

### The observability problem

```
User: "Checkout is slow"

Your architecture:
  Browser --> API Gateway --> Auth --> Cart --> Inventory --> Pricing
                                        |          |
                                        v          v
                                     Payment   Shipping --> Address Service
                                        |
                                        v
                                   Fraud Check

Which of these 10 services is adding the 12 seconds?
Without tracing, you check 10 dashboards and guess.
```

### How distributed tracing works

Every request gets a **trace ID** (the entire journey) and each service call creates a **span** (one unit of work within the trace).

```
Trace ID: abc-123 (the entire checkout request)

Browser --> API Gateway          Span 1: api-gateway (parent=none)
              |
              +--> Auth          Span 2: auth-service (parent=Span 1)
              |     |
              |     +--> DB      Span 3: auth-db-query (parent=Span 2)
              |
              +--> Cart          Span 4: cart-service (parent=Span 1)
                    |
                    +--> Inv     Span 5: inventory-check (parent=Span 4)
                    |     |
                    |     +--> DB  Span 6: inventory-db (parent=Span 5)
                    |
                    +--> Pay     Span 7: payment-service (parent=Span 4)
                          |
                          +--> Fraud  Span 8: fraud-check (parent=Span 7)

Timeline (waterfall view in Jaeger):
|-- Span 1: api-gateway ------------------------------------------------| 12.1s
  |-- Span 2: auth -------|                                               0.1s
     |-- Span 3: db -|                                                    0.05s
                       |-- Span 4: cart ---------------------------------| 11.9s
                         |-- Span 5: inventory ---|                       0.3s
                            |-- Span 6: db --|                            0.2s
                                              |-- Span 7: payment ------| 11.5s  <-- BOTTLENECK
                                                |-- Span 8: fraud -----| 11.3s  <-- ROOT CAUSE
```

The waterfall view instantly shows: Fraud Check is taking 11.3 seconds.

### Context propagation

The trace ID and span ID are passed between services via HTTP headers:

```
Service A --> Service B (HTTP call)

Headers:
  traceparent: 00-abc123-span456-01
                |   |       |     |
                |   |       |     +-- sampled flag
                |   |       +-- parent span ID
                |   +-- trace ID
                +-- version

Each service:
  1. Reads traceparent from incoming request
  2. Creates a new span (child of the parent span)
  3. Passes the traceparent header to outgoing requests
```

### Architecture with OpenTelemetry

```
+-------------+    +-------------+    +-------------+
| Service A   |    | Service B   |    | Service C   |
| +--------+  |    | +--------+  |    | +--------+  |
| | OTel   |  |    | | OTel   |  |    | | OTel   |  |
| | Agent   | |    | | Agent   | |    | | Agent   | |
| +----+---+  |    | +----+---+  |    | +----+---+  |
+------+------+    +------+------+    +------+------+
       |                  |                  |
       v                  v                  v
  +--------------------------------------------------+
  |         OpenTelemetry Collector                   |
  |  (receives, batches, and exports telemetry)       |
  +----+-------------------+-------------------+-----+
       |                   |                   |
       v                   v                   v
  +---------+        +-----------+       +----------+
  | Jaeger  |        | Prometheus|       | Loki     |
  | (traces)|        | (metrics) |       | (logs)   |
  +---------+        +-----------+       +----------+
```

### Spring Boot setup with OpenTelemetry

```java
// build.gradle (or pom.xml)
// Add the OpenTelemetry Java agent as a JVM argument:
// -javaagent:opentelemetry-javaagent.jar

// application.yml
otel:
  exporter:
    otlp:
      endpoint: http://otel-collector:4317
  resource:
    attributes:
      service.name: checkout-service
  traces:
    sampler:
      type: parentbased_traceidratio
      arg: 0.1  # sample 10% of traces in production

// No code changes needed -- the agent auto-instruments:
//   - Spring MVC (incoming HTTP)
//   - RestTemplate / WebClient (outgoing HTTP)
//   - JDBC (database queries)
//   - Kafka producers/consumers
//   - gRPC calls
```

For manual instrumentation when you need custom spans:

```java
@Service
public class FraudCheckService {

    @Autowired private Tracer tracer;

    public FraudResult check(Order order) {
        Span span = tracer.spanBuilder("fraud-rule-evaluation")
            .setAttribute("order.id", order.getId())
            .setAttribute("order.amount", order.getAmount())
            .startSpan();

        try (Scope scope = span.makeCurrent()) {
            FraudResult result = evaluateRules(order);
            span.setAttribute("fraud.score", result.getScore());
            return result;
        } catch (Exception e) {
            span.setStatus(StatusCode.ERROR, e.getMessage());
            span.recordException(e);
            throw e;
        } finally {
            span.end();
        }
    }
}
```

### Using tracing to find the bottleneck

1. **Open Jaeger UI**, search for traces on the checkout endpoint with duration > 10s.
2. **View the waterfall.** Each span shows its duration. The longest span is the bottleneck.
3. **Drill into the slow span.** Check its attributes (SQL query, external API call, etc.).
4. **Compare with a fast trace.** Find a checkout trace that took 500ms. Compare the spans side by side -- what is different?
5. **Set alerts.** Configure the collector to flag traces where any span exceeds a threshold (e.g., Fraud Check > 2s).

### Key concepts summary

| Concept | Purpose |
|---|---|
| Trace ID | Unique ID for the entire request journey across all services |
| Span ID | Unique ID for a single unit of work within a trace |
| Parent Span ID | Links a span to its caller, forming the tree structure |
| Context Propagation | Passing trace/span IDs between services (via HTTP headers, message headers) |
| Sampling | Only recording a percentage of traces to control cost (e.g., 10% in production) |
| Collector | Central component that receives spans, batches them, and exports to backends |
| Baggage | Key-value pairs propagated alongside trace context (e.g., user ID, tenant ID) |
