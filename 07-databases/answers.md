# Database Interview Answers

---

<!-- id: databases/acid-properties -->
## A1. ACID Properties ★

**Atomicity** -- A transaction is all-or-nothing. If any statement in a transaction fails, every preceding change is rolled back as though the transaction never happened.

- Example violation: A bank transfer debits Account A but the system crashes before crediting Account B. Without atomicity, money vanishes.

**Consistency** -- A transaction moves the database from one valid state to another. All constraints (primary keys, foreign keys, CHECK constraints, triggers) must hold after the transaction commits.

- Example violation: An `INSERT` creates an order referencing a `customer_id` that does not exist. Without consistency enforcement, orphan rows accumulate.

**Isolation** -- Concurrent transactions behave as though they execute serially. One transaction cannot observe the intermediate state of another.

- Example violation: Transaction T1 reads a row, Transaction T2 modifies it, then T1 reads again and gets a different value within the same transaction (non-repeatable read).

**Durability** -- Once a transaction commits, its changes survive any subsequent crash (power failure, OS crash, hardware fault).

- Example violation: A committed purchase disappears after a server restart because the data was only in memory and was never flushed to disk or the write-ahead log.

**Common misconception:** Developers assume "consistent" means "replicas are in sync." That is replication consistency, not the C in ACID. ACID consistency means invariants (constraints) are preserved.

---

<!-- id: databases/transaction-isolation-levels -->
## A2. Transaction Isolation Levels ★★★

| Level | Dirty Read | Non-Repeatable Read | Phantom Read |
|---|---|---|---|
| **Read Uncommitted** | Possible | Possible | Possible |
| **Read Committed** | Prevented | Possible | Possible |
| **Repeatable Read** | Prevented | Prevented | Possible |
| **Serializable** | Prevented | Prevented | Prevented |

### Concrete walkthrough: Read Committed

```
-- Session A                           -- Session B
BEGIN;                                 BEGIN;
UPDATE accounts SET balance = 0
  WHERE id = 1;
                                       -- Under READ UNCOMMITTED, Session B
                                       -- could see balance = 0 (dirty read).
                                       -- Under READ COMMITTED, Session B
                                       -- still sees the old balance.
ROLLBACK;
                                       SELECT balance FROM accounts
                                         WHERE id = 1;
                                       -- Sees original balance. Dirty read prevented.
```

But Read Committed still allows **non-repeatable reads**:

```
-- Session A                           -- Session B (READ COMMITTED)
                                       BEGIN;
                                       SELECT balance FROM accounts
                                         WHERE id = 1;    -- (1) returns 1000
BEGIN;
UPDATE accounts SET balance = 500
  WHERE id = 1;
COMMIT;
                                       SELECT balance FROM accounts
                                         WHERE id = 1;    -- (2) returns 500!
                                       -- Same query, different result.
                                       COMMIT;
```

**At point (1):** Session B sees `balance = 1000`. Session A has not yet made any changes.

**At point (2):** Session B sees `balance = 500`. Session A's UPDATE has been committed, and under READ COMMITTED each statement gets a fresh snapshot, so Session B now sees the updated value. This is a non-repeatable read -- the same query within the same transaction returned a different result. Under REPEATABLE READ, Session B would still see `balance = 1000` at point (2) because it uses the snapshot from the start of the transaction.

### Phantom read walkthrough

```
-- Session A                           -- Session B (REPEATABLE READ)
                                       BEGIN;
                                       SELECT * FROM orders
                                         WHERE amount > 100;
                                       -- Returns 3 rows: ids 1, 2, 3
BEGIN;
INSERT INTO orders (id, amount)
  VALUES (999, 200);
COMMIT;
                                       SELECT * FROM orders
                                         WHERE amount > 100;
                                       -- Under REPEATABLE READ (SQL standard):
                                       --   Returns 4 rows! Row 999 is a "phantom."
                                       -- Under SERIALIZABLE:
                                       --   Still returns 3 rows. Phantom prevented.
                                       COMMIT;
```

**Note:** MySQL InnoDB's REPEATABLE READ actually prevents most phantom reads via next-key locking -- this is an implementation detail beyond the SQL standard.

### How databases implement these

- **Read Committed** (PostgreSQL default): Each statement sees a snapshot taken at statement start.
- **Repeatable Read** (MySQL InnoDB default for REPEATABLE READ): Snapshot taken at first read in the transaction.
- **Serializable**: PostgreSQL uses Serializable Snapshot Isolation (SSI) with dependency tracking; InnoDB uses gap locks and next-key locks.

**Common misconception:** MySQL's REPEATABLE READ actually prevents phantom reads in most cases because InnoDB uses next-key locking. This is an implementation detail, not a guarantee of the SQL standard.

---

<!-- id: databases/indexing-b-tree-vs-hash -->
## A3. Indexing: B-Tree vs Hash ★★

### B-Tree Index

A self-balancing tree (usually a B+ tree) where leaf nodes store pointers to rows and are linked in order. Because leaves are sorted, B-Trees support:

- Equality lookups: `WHERE id = 5`
- Range queries: `WHERE created_at > '2024-01-01'`
- Prefix searches: `WHERE name LIKE 'Al%'`
- ORDER BY without an extra sort step

**Time complexity:** O(log N) for lookups.

### Hash Index

A hash table mapping hash(column_value) to row pointers. Supports only exact equality:

- `WHERE id = 5` -- fast, O(1) average
- `WHERE id > 5` -- **cannot use hash index**

PostgreSQL supports hash indexes. MySQL InnoDB does not (Memory engine does). In practice B-Tree covers the hash use case almost as well, so hash indexes are rare.

### When indexes hurt performance

**1. High-write, low-read tables (e.g., audit logs).**
Every INSERT/UPDATE/DELETE must also update every index. On a table with 6 indexes, an INSERT does 7 writes. If the table is append-only and rarely queried, those indexes are pure overhead.

**2. Low-cardinality columns.**
Indexing a `gender` column with 3 distinct values on a 10M-row table is wasteful. The optimizer will ignore the index and do a sequential scan because it would have to visit most of the table through the index anyway (index pages + data pages > sequential scan of data pages).

```sql
-- This index is usually useless:
CREATE INDEX idx_gender ON users(gender);

-- This composite index is useful because it narrows far more:
CREATE INDEX idx_gender_city ON users(gender, city);
```

### EXPLAIN plan analysis (from the question)

The `EXPLAIN ANALYZE` output shows a **Seq Scan** on `events` even though `idx_events_user` exists. Why?

```
Seq Scan on events  (cost=0.00..25432.00 rows=500000 width=36) (actual time=0.021..142.306 rows=12 loops=1)
  Filter: ((user_id = 42) AND ((event_type)::text = 'LOGIN'::text))
  Rows Removed by Filter: 1000000
```

The optimizer chose a sequential scan because the planner estimated 500,000 matching rows (half the table). At that selectivity, reading the index plus fetching heap pages is more expensive than a straight sequential scan. The planner's estimate was wildly off (actual rows=12), likely due to stale statistics -- running `ANALYZE events` would give the planner accurate data and cause it to choose an index scan. Additionally, the index covers only `user_id`, so even with accurate stats a composite index on both filter columns would be more efficient.

**Fix:** Create a composite index covering both filter columns:

```sql
CREATE INDEX idx_events_user_type ON events(user_id, event_type);

-- New EXPLAIN ANALYZE:
-- Index Scan using idx_events_user_type on events  (cost=0.42..8.60 rows=15 width=36) (actual time=0.025..0.038 rows=12 loops=1)
--   Index Cond: ((user_id = 42) AND ((event_type)::text = 'LOGIN'::text))
-- Planning Time: 0.120 ms
-- Execution Time: 0.055 ms
```

Execution time drops from 142ms to under 0.1ms -- the index eliminates the full table scan.

**Common misconception:** "More indexes = faster queries." Each index speeds up specific queries but slows down all writes and consumes disk and memory.

---

<!-- id: databases/sql-join-types -->
## A4. SQL JOIN Types ★★

### The five JOINs

```sql
-- INNER JOIN: only rows where the join condition matches in both tables.
SELECT * FROM orders o INNER JOIN customers c ON o.customer_id = c.id;

-- LEFT JOIN: all rows from the left table; NULLs where the right has no match.
SELECT * FROM customers c LEFT JOIN orders o ON c.id = o.customer_id;

-- RIGHT JOIN: mirror of LEFT JOIN. All rows from the right table.
SELECT * FROM orders o RIGHT JOIN customers c ON o.customer_id = c.id;

-- FULL OUTER JOIN: all rows from both; NULLs on the side that has no match.
SELECT * FROM customers c FULL OUTER JOIN orders o ON c.id = o.customer_id;

-- CROSS JOIN: Cartesian product. Every row in A paired with every row in B.
SELECT * FROM sizes CROSS JOIN colors;  -- 5 sizes x 4 colors = 20 rows
```

### Sample data output (from the question)

Given:
```
customers:  | id | name    |     orders:  | id | customer_id | product  |
            | 1  | Alice   |              | 10 | 1           | Laptop   |
            | 2  | Bob     |              | 11 | 1           | Mouse    |
            | 3  | Charlie |              | 12 | 4           | Keyboard |
```

**INNER JOIN result** (2 rows):
```
| name  | product |
|-------|---------|
| Alice | Laptop  |
| Alice | Mouse   |
```
Only rows where `c.id = o.customer_id` matches. Bob (no orders), Charlie (no orders), and Keyboard (customer_id=4, no such customer) are all excluded.

**LEFT JOIN result** (4 rows):
```
| name    | product |
|---------|---------|
| Alice   | Laptop  |
| Alice   | Mouse   |
| Bob     | NULL    |
| Charlie | NULL    |
```
All customers kept. Alice appears **twice** because she has two matching orders (row multiplication). Bob and Charlie have no matching orders so `product` is NULL. The Keyboard order (customer_id=4) is still excluded because no customer has id=4.

### Why the Venn diagram is misleading

The Venn diagram metaphor treats tables as sets of elements and joins as set intersections. This is wrong because:

1. **Tables are not sets of the same type.** `customers` and `orders` contain different things. A Venn diagram implies elements are comparable -- they are not.
2. **A single row in one table can match multiple rows in the other.** A customer with 5 orders produces 5 rows in the result. A Venn diagram cannot show row multiplication.
3. **The ON clause is not set membership.** It is an arbitrary predicate that can even be `ON 1=1` (which gives you a cross join).

### Better mental model

Think of JOINs as a **nested loop with a filter**:

```
for each row in left_table:
    for each row in right_table:
        if ON condition is true:
            emit combined row
    if no match was found AND this is a LEFT/FULL join:
        emit left row + NULLs
```

The database optimizer may use hash joins, merge joins, or index lookups, but the logical behavior is this loop.

---

<!-- id: databases/the-n-1-query-problem -->
## A5. The N+1 Query Problem ★★

### What it is

You execute 1 query to fetch N parent entities, then N additional queries to fetch each parent's related children. Total: N + 1 queries.

### JPA example (the code from the question)

The code fires these SQL queries:

```sql
-- Query 1 (the "1" in N+1):
SELECT d.id, d.name FROM department d;

-- Then for EACH department, when d.getEmployees() is accessed:
-- Query 2:  SELECT e.* FROM employee e WHERE e.department_id = 1;
-- Query 3:  SELECT e.* FROM employee e WHERE e.department_id = 2;
-- Query 4:  SELECT e.* FROM employee e WHERE e.department_id = 3;
-- ...
-- Query 101: SELECT e.* FROM employee e WHERE e.department_id = 100;
```

**Total: 101 SQL queries** for 100 departments. Each round-trip has network latency (often 0.5-2ms), so 101 round-trips alone add 50-200ms even if each query is trivial.

### Three fixes

**1. JOIN FETCH (JPQL)**

```java
List<Department> departments = entityManager
    .createQuery(
        "SELECT DISTINCT d FROM Department d JOIN FETCH d.employees",
        Department.class)
    .getResultList();
// 1 query: SELECT d.*, e.* FROM department d JOIN employee e ...
```

**Why DISTINCT is needed:** Without it, the SQL JOIN produces one row per (department, employee) pair. JPA maps each result row to a Department instance, so a department with 5 employees appears 5 times in the returned list. `DISTINCT` in JPQL deduplicates the entity instances. (In Hibernate 6+, duplicates are eliminated automatically, but earlier versions require the explicit `DISTINCT`.)

**2. @EntityGraph**

```java
@EntityGraph(attributePaths = {"employees"})
List<Department> findAll();  // Spring Data repository method
```

**3. Batch fetching (Hibernate)**

```java
@OneToMany(mappedBy = "department")
@BatchSize(size = 50)
private List<Employee> employees;
// Instead of N queries, fires ceil(N/50) queries using WHERE department_id IN (?, ?, ...)
```

**Common misconception:** Setting `FetchType.EAGER` does not fix N+1 -- it just moves the N queries to load time instead of access time (unless the query uses a JOIN FETCH).

---

<!-- id: databases/normalization-1nf-through-3nf -->
## A6. Normalization: 1NF through 3NF ★★

### First Normal Form (1NF)

**Rule:** Every column holds atomic (indivisible) values. No repeating groups or arrays.

Unnormalized:

| student_id | name | phone_numbers |
|---|---|---|
| 1 | Alice | 555-0001, 555-0002 |

Fixed (1NF):

| student_id | name | phone_number |
|---|---|---|
| 1 | Alice | 555-0001 |
| 1 | Alice | 555-0002 |

Or better: a separate `student_phones` table.

### Second Normal Form (2NF)

**Rule:** 1NF + every non-key column depends on the **entire** composite primary key, not just part of it.

Violating 2NF (composite key: `student_id, course_id`):

| student_id | course_id | student_name | grade |
|---|---|---|---|
| 1 | 101 | Alice | A |

`student_name` depends only on `student_id`, not on the full key `(student_id, course_id)`. This is a partial dependency.

Fixed (2NF): Split into `students(student_id, student_name)` and `enrollments(student_id, course_id, grade)`.

### Third Normal Form (3NF)

**Rule:** 2NF + no transitive dependencies. Every non-key column depends directly on the primary key, not through another non-key column.

Violating 3NF:

| employee_id | department_id | department_name |
|---|---|---|
| 1 | 10 | Engineering |

`department_name` depends on `department_id`, which depends on `employee_id`. This is a transitive dependency.

Fixed (3NF): `employees(employee_id, department_id)` and `departments(department_id, department_name)`.

### When to denormalize

- **Read-heavy reporting tables** where JOIN cost dominates. Store precomputed aggregates.
- **High-throughput event systems** where write speed matters more than storage efficiency.
- **Caching layers** (materialized views, Redis) that duplicate data intentionally.

**Common misconception:** "Always normalize to 3NF." In practice, most production schemas are a mix. E-commerce systems often denormalize order line items to capture the price at time of purchase rather than joining to a products table whose prices change.

---

<!-- id: databases/cap-theorem -->
## A7. CAP Theorem ★★★

### Statement

During a network partition (which is inevitable in distributed systems -- switches fail, cables get cut, cloud AZs lose connectivity), you must choose between **Consistency** and **Availability**:

- **Consistency (C):** Every read receives the most recent write or an error.
- **Availability (A):** Every request receives a non-error response (without guaranteeing it contains the most recent write).
- **Partition tolerance (P):** The system continues to operate despite network partitions between nodes.

When a partition occurs, there are only two options:

- **Refuse to respond until the partition heals** (sacrifice A, keep C) -- CP system.
- **Respond with potentially stale data** (sacrifice C, keep A) -- AP system.

You cannot both guarantee freshness and guarantee a response when nodes cannot communicate.

### Why "pick 2 of 3" is misleading

CAP is often stated as "pick any two," suggesting CA, CP, and AP are symmetric choices. This is a misconception. Partitions are not optional in a distributed system -- they are a fact of networks. Since P is mandatory, the real choice is always between C and A during a partition. When the network is healthy, you can have both C and A.

### Real-world examples

| Choice | Database | Behavior during partition |
|---|---|---|
| **CP** | ZooKeeper, etcd, HBase, MongoDB (default) | Rejects writes to minority partition. Nodes that cannot reach a quorum return errors. |
| **AP** | Cassandra, DynamoDB, CouchDB | Accepts reads and writes on all reachable nodes. Resolves conflicts after partition heals (last-write-wins, vector clocks, CRDTs). |

### Why "CA" does not exist in distributed systems

A CA system would sacrifice partition tolerance. A single-node PostgreSQL instance is "CA" in the trivial sense that there is no network partition possible, but that is not a distributed system. The moment you add replication across a network, P is mandatory, and you must choose between C and A.

**Common misconception:** CAP is not a permanent, all-or-nothing choice. Many systems (e.g., CockroachDB, YugabyteDB) choose CP by default but allow per-query or per-table tuning. CAP applies per operation during a partition, not as a global system label.

---

<!-- id: databases/sql-vs-nosql -->
## A8. SQL vs NoSQL ★

### When to use a relational database

- **Complex relationships** between entities (orders, customers, products, inventory).
- **Need for strong consistency** and ACID transactions (banking, e-commerce checkout).
- **Ad-hoc queries** -- SQL is far more expressive for slicing data in ways you did not anticipate at design time.
- **Data integrity** via constraints, foreign keys, and triggers.

Products: PostgreSQL, MySQL, Oracle, SQL Server.

### When to use NoSQL

- **Document store** (MongoDB, Couchbase): Schema varies per record. Rapid iteration. CMS, catalogs with varied attributes.
- **Key-value store** (Redis, DynamoDB): Extreme throughput for simple lookups. Session storage, caching, feature flags.
- **Wide-column store** (Cassandra, HBase): Massive write throughput, time-series data, IoT event streams.
- **Graph database** (Neo4j, Amazon Neptune): Relationships are the primary query target. Social networks, fraud detection, recommendation engines.

### The most common mistake

Choosing NoSQL because "it scales" without understanding the query patterns. Many teams adopt MongoDB, model their data relationally with references everywhere, then discover they have recreated a relational database -- but without JOINs, foreign keys, or ACID. If your data is relational, use a relational database.

The second most common mistake: choosing SQL for a problem that is fundamentally a graph (e.g., building a recommendation engine with 15-table recursive JOINs).

---

<!-- id: databases/connection-pooling-hikaricp -->
## A9. Connection Pooling (HikariCP) ★★

### Why a new connection per request is bad

Opening a database connection involves:

1. TCP handshake (1 round-trip).
2. TLS handshake if encrypted (1-2 round-trips).
3. Database authentication protocol (1+ round-trips).
4. Server-side memory allocation (session buffers, parse caches).

Each connection setup takes 5-30ms. Under load, thousands of short-lived connections exhaust database resources (file descriptors, memory, process slots), causing connection refusals.

### How connection pooling works

A pool pre-creates a fixed set of connections at startup and lends them to request threads. When a thread finishes, it returns the connection to the pool instead of closing it. The next thread reuses it instantly (microseconds, not milliseconds).

```
Thread-1 --borrows--> [Pool: conn-A, conn-B, conn-C] --returns-->
Thread-2 --borrows--> [Pool: conn-B, conn-C]          --returns-->
```

### Key HikariCP parameters

```yaml
spring:
  datasource:
    hikari:
      maximum-pool-size: 10      # max connections in pool
      minimum-idle: 5            # connections kept open even when idle
      connection-timeout: 30000  # ms to wait for a connection from pool
      idle-timeout: 600000       # ms before an idle connection is retired
      max-lifetime: 1800000      # ms before a connection is retired regardless
```

**`maximumPoolSize`:** Default is 10. A good starting formula from the HikariCP wiki:

```
pool_size = (core_count * 2) + effective_spindle_count
```

For a 4-core server with SSD: `(4 * 2) + 1 = 9`. Most applications need far fewer connections than developers think.

**`connectionTimeout`:** If all connections are in use and a thread waits longer than this, it gets a `SQLTransientConnectionException`. Setting this too high makes users wait; too low causes spurious failures under brief spikes.

### What goes wrong with misconfiguration

- **Pool too large:** Each connection consumes ~10MB of database memory. 200 connections across 20 microservices = 4000 database connections. The database runs out of memory or hits `max_connections`.
- **Pool too small:** Threads queue up waiting, throughput drops, latency spikes cascade.
- **No leak detection:** A thread that borrows a connection and never returns it (exception in code, missing `finally` block) slowly drains the pool. HikariCP's `leakDetectionThreshold` logs a warning when a connection is held too long.

```java
HikariConfig config = new HikariConfig();
config.setJdbcUrl("jdbc:postgresql://localhost:5432/mydb");
config.setMaximumPoolSize(10);
config.setLeakDetectionThreshold(60000); // warn if held > 60s
DataSource ds = new HikariDataSource(config);
```

**Common misconception:** "More pool connections = better performance." Beyond a point, more connections cause contention (context switching, lock contention on the database), and throughput actually decreases.

---

<!-- id: databases/optimistic-vs-pessimistic-locking -->
## A10. Optimistic vs Pessimistic Locking ★★★

### Pessimistic locking

Assumes conflicts are likely. Acquires a database lock before reading, holding it until the transaction commits.

```sql
BEGIN;
SELECT * FROM products WHERE id = 1 FOR UPDATE;  -- row lock acquired
-- No other transaction can UPDATE or DELETE this row until COMMIT.
UPDATE products SET stock = stock - 1 WHERE id = 1;
COMMIT;  -- lock released
```

In JPA:

```java
Product p = entityManager.find(Product.class, 1L, LockModeType.PESSIMISTIC_WRITE);
p.setStock(p.getStock() - 1);
// Lock held until transaction commits
```

**Pro:** Guarantees no conflict at commit time.
**Con:** Blocks other transactions. Can cause deadlocks if lock ordering is not careful.

### Optimistic locking

Assumes conflicts are rare. No lock is acquired. Instead, a version column detects conflicts at commit time.

```sql
-- Read:
SELECT id, stock, version FROM products WHERE id = 1;
-- Returns: id=1, stock=10, version=3

-- Write (includes version check):
UPDATE products SET stock = 9, version = 4
  WHERE id = 1 AND version = 3;
-- If another transaction already changed version to 4, this updates 0 rows.
-- Application detects this and retries or reports a conflict.
```

In JPA:

```java
@Entity
public class Product {
    @Id private Long id;
    private int stock;

    @Version
    private int version;  // JPA auto-checks and increments this
}

// If two transactions read version=3 and both try to commit,
// the second one gets an OptimisticLockException.
```

### When optimistic locking becomes worse than pessimistic

**High-contention scenarios.** If 50 threads concurrently try to decrement the stock of the same popular product:

- **Optimistic:** All 50 read version=3. Only 1 succeeds. The other 49 get `OptimisticLockException`, retry, and mostly fail again. This retry storm wastes CPU, database I/O, and time.
- **Pessimistic:** Threads queue on the lock. Each succeeds on the first try. Total work is lower even though throughput is serialized.

### Decision guide

| Factor | Optimistic | Pessimistic |
|---|---|---|
| Conflict frequency | Low (< 1%) | High |
| Read-to-write ratio | High (mostly reads) | Low (frequent writes to same rows) |
| Latency tolerance | Retries acceptable | Must succeed first try |
| Deadlock risk | None | Possible |
| Scalability | Better under low contention | Bottleneck under high concurrency |

**Common misconception:** "Optimistic locking doesn't use any locks." At the database level, the UPDATE statement still acquires a short-lived row lock. The difference is that no lock is held between the SELECT and the UPDATE -- the gap where pessimistic locking holds its lock.

---

<!-- id: databases/mvcc-multi-version-concurrency-control -->
## A11. MVCC (Multi-Version Concurrency Control) ★★★

### Core idea

Instead of locking rows for readers, the database keeps **multiple versions** of each row. Readers see a consistent snapshot without blocking writers, and writers don't block readers.

### How PostgreSQL implements MVCC

Every row has two hidden system columns:

- `xmin`: the transaction ID that created this row version.
- `xmax`: the transaction ID that deleted or updated this row version (0 if still live).

```sql
-- Transaction 100 inserts a row:
INSERT INTO products (id, price) VALUES (1, 10.00);
-- Internally: xmin=100, xmax=0

-- Transaction 200 updates the row:
UPDATE products SET price = 12.00 WHERE id = 1;
-- Internally: old tuple gets xmax=200
--             new tuple created with xmin=200, xmax=0
```

When Transaction 150 (started before 200) reads this row, it sees the old version (price=10.00) because the new tuple's `xmin=200` is not yet visible to its snapshot. Transaction 250 sees price=12.00.

### How MySQL InnoDB implements MVCC

InnoDB stores only the **latest version** in the clustered index. Previous versions are reconstructed from the **undo log** (rollback segment). Each row has a hidden `DB_TRX_ID` (last modifying transaction) and `DB_ROLL_PTR` (pointer to the undo record).

```
Clustered index row:  id=1, price=12.00, DB_TRX_ID=200, DB_ROLL_PTR -> undo
Undo log:             price=10.00, prev_trx_id=100
```

A transaction whose read view predates txn 200 follows the undo chain to reconstruct the old version.

### VACUUM in PostgreSQL

Dead tuples (old row versions that no active transaction can see) waste disk space and slow down sequential scans. `VACUUM` reclaims this space.

```sql
-- Check dead tuples:
SELECT relname, n_dead_tup, last_autovacuum
  FROM pg_stat_user_tables
 WHERE n_dead_tup > 10000;
```

If VACUUM falls behind (long-running transactions hold old snapshots, preventing cleanup):

1. **Table bloat** -- tables grow on disk even without net data growth.
2. **Index bloat** -- indexes point to dead tuples, increasing I/O.
3. **Transaction ID wraparound** -- PostgreSQL's 32-bit transaction IDs can wrap around, potentially causing availability loss — the database effectively halts, refusing new transactions until emergency VACUUM completes. The `autovacuum_freeze_max_age` parameter triggers aggressive vacuuming to prevent this.

**Common misconception:** "MVCC means no locking at all." Writers still acquire row-level locks against other writers. MVCC eliminates read-write contention, not write-write contention.

---

<!-- id: databases/query-execution-plans -->
## A12. Query Execution Plans ★★

### Analyzing the EXPLAIN output from the question

Reading the plan bottom-up (innermost to outermost):

**1. Seq Scan on users** -- the biggest problem.

```
Seq Scan on users u  (actual time=0.020..311.800 rows=200 loops=1)
  Filter: (created_at > '2024-01-01'::date)
  Rows Removed by Filter: 999800
```

Scanning 1,000,000 user rows to find 200 matches. This is a full table scan with 99.98% of rows discarded. **Fix:** Add an index on `created_at`.

```sql
CREATE INDEX idx_users_created_at ON users(created_at);
```

**2. Seq Scan on orders** -- scanning all 1,000,000 orders.

```
Seq Scan on orders o  (actual time=0.010..210.500 rows=1000000 loops=1)
```

The planner builds a hash table from the 200 users, then probes it against every order row. With an index on `orders(user_id)`, the database could do 200 index lookups instead of a million-row scan.

```sql
CREATE INDEX idx_orders_user_id ON orders(user_id);
```

**3. HashAggregate and Sort** -- fast (42kB in memory, 200 rows). Not a bottleneck.

### Improved plan after adding both indexes

```
Sort  (cost=850.12..850.62 rows=200 width=44) (actual time=2.1..2.2 rows=200 loops=1)
  Sort Key: (count(o.id)) DESC
  ->  HashAggregate  (cost=840.00..842.50 rows=200 width=44) (actual time=1.9..2.0 rows=200 loops=1)
        ->  Nested Loop Left Join  (cost=0.85..790.00 rows=10000 width=40) (actual time=0.05..1.5 rows=2500 loops=1)
              ->  Index Scan using idx_users_created_at on users u  (cost=0.42..50.00 rows=200 width=36) (actual time=0.02..0.3 rows=200 loops=1)
                    Index Cond: (created_at > '2024-01-01'::date)
              ->  Index Scan using idx_orders_user_id on orders o  (cost=0.43..3.50 rows=50 width=8) (actual time=0.005..0.005 rows=12 loops=200)
                    Index Cond: (user_id = u.id)
Planning Time: 0.3 ms
Execution Time: 2.3 ms
```

Execution time drops from **1823ms to 2.3ms** -- a 790x improvement.

### Key things to look for in EXPLAIN plans

| Red flag | Meaning |
|---|---|
| `Seq Scan` with high `Rows Removed by Filter` | Missing index |
| `Sort Method: external merge Disk` | Not enough `work_mem`, spilling to disk |
| `loops=N` where N is large | Nested loop over many rows, consider a hash join |
| `actual rows` much higher than `rows` (estimate) | Stale statistics, run `ANALYZE` |
| `Hash Batches: N` where N > 1 | Hash table doesn't fit in `work_mem` |

**Common misconception:** "Just add indexes until the query is fast." Each index has a write-time cost. Use `EXPLAIN ANALYZE` to verify the planner actually uses the index before keeping it.

---

<!-- id: databases/composite-indexes-and-the-leftmost-prefix -->
## A13. Composite Indexes and the Leftmost Prefix Rule ★★

### The rule

A composite (multi-column) index on `(a, b, c)` is stored as a B-tree sorted by `a` first, then `b` within the same `a` value, then `c` within the same `(a, b)` value. The index can only be used efficiently when the query's filter starts from the **leftmost** column.

Think of it like a phone book sorted by (last_name, first_name, middle_name). You can look up "Smith", or "Smith, John", or "Smith, John, D." -- but you cannot jump to all entries with first_name "John" without scanning the whole book.

### Query-by-query analysis

**Query 1:** `WHERE a = 1 AND b = 2 AND c = 3`
- **Uses index fully.** All three columns in a leftmost prefix equality match. Index scan narrows to the exact entry.

**Query 2:** `WHERE a = 1 AND b > 5`
- **Uses index (partial).** The index can seek to `a=1` and then range-scan on `b > 5`. If there were a third condition on `c`, it would be a filter, not an index condition, because `b` used a range.

**Query 3:** `WHERE b = 2 AND c = 3`
- **Cannot use the index.** The leftmost column `a` is not in the WHERE clause. The B-tree cannot navigate to `b=2` entries without first knowing `a`. Falls back to a sequential scan.

**Query 4:** `WHERE a = 1 AND c = 3`
- **Partially uses index.** The index can seek to `a=1` (using the first column), but then must scan all `a=1` entries and filter on `c=3` because `b` is skipped. In PostgreSQL, this may still appear as an Index Scan with a filter. In MySQL 8.0+, "index skip scan" may bridge the gap for low-cardinality `b`.

**Query 5:** `SELECT * FROM t WHERE a = 1 ORDER BY b, c`
- **Uses index fully.** Seeks to `a=1`, then reads in order since the index is already sorted by `(b, c)` within `a=1`. No extra sort step needed.

### Verifying with EXPLAIN

```sql
CREATE INDEX idx_abc ON t(a, b, c);

EXPLAIN SELECT * FROM t WHERE b = 2 AND c = 3;
-- Seq Scan on t  (cost=0.00..1234.00 rows=5 width=...)
--   Filter: ((b = 2) AND (c = 3))
-- Index NOT used.

EXPLAIN SELECT * FROM t WHERE a = 1 AND b = 2 AND c = 3;
-- Index Scan using idx_abc on t  (cost=0.42..8.44 rows=1 width=...)
--   Index Cond: ((a = 1) AND (b = 2) AND (c = 3))
-- Index fully used.
```

**Common misconception:** "A composite index on (a, b, c) is the same as three separate indexes." It is not. Three separate indexes would each cover one column. The composite index covers all queries that start from `a`, but cannot help queries that start from `b` or `c` alone. If you frequently query on `b` alone, you need a separate index on `b`.

---

<!-- id: databases/sql-injection -->
## A14. SQL Injection ★★

### The vulnerability

The code from the question builds SQL by concatenating user input directly into the query string:

```java
String sql = "SELECT * FROM users WHERE username = '" + username
           + "' AND password = '" + password + "'";
```

### The exploit

An attacker enters this as the username:

```
' OR '1'='1' --
```

The resulting SQL becomes:

```sql
SELECT * FROM users WHERE username = '' OR '1'='1' --' AND password = 'anything'
```

- `'1'='1'` is always true, so the WHERE clause matches **every row**.
- `--` comments out the rest of the query (the password check).
- The attacker is logged in as the first user in the table (often an admin).

**More destructive variant** (username input):

```
'; DROP TABLE users; --
```

This terminates the original query and executes `DROP TABLE users`.

### The fix: PreparedStatement

```java
public User findUser(String username, String password) {
    String sql = "SELECT * FROM users WHERE username = ? AND password = ?";
    try (PreparedStatement stmt = connection.prepareStatement(sql)) {
        stmt.setString(1, username);
        stmt.setString(2, password);
        try (ResultSet rs = stmt.executeQuery()) {
            if (rs.next()) {
                return mapUser(rs);
            }
        }
    }
    return null;
}
```

The `?` placeholders are **bind parameters**. The database driver sends the SQL template and the parameter values separately. The database parses the SQL structure first, then substitutes the values. The attacker's input is treated as a literal string value, never as SQL syntax.

### Defense in depth (beyond parameterized queries)

1. **Never store plaintext passwords.** Use bcrypt/scrypt/Argon2. The method above compares raw passwords -- even with PreparedStatement, this is a security failure.

```java
// Correct approach:
String sql = "SELECT * FROM users WHERE username = ?";
// Fetch the stored hash, then verify:
if (BCrypt.checkpw(inputPassword, storedHash)) { ... }
```

2. **Principle of least privilege.** The database user for your application should not have DROP TABLE or ALTER permissions. Use a restricted role.

3. **Input validation.** Reject inputs containing unexpected characters for fields like username (allow `[a-zA-Z0-9_]` only). This is a secondary defense, not a replacement for parameterized queries.

4. **ORM usage.** JPA/Hibernate parameterize by default. But `createNativeQuery()` with string concatenation reintroduces the vulnerability:

```java
// STILL VULNERABLE even in JPA:
entityManager.createNativeQuery(
    "SELECT * FROM users WHERE name = '" + userInput + "'");

// SAFE:
entityManager.createNativeQuery(
    "SELECT * FROM users WHERE name = ?1")
    .setParameter(1, userInput);
```

**Common misconception:** "Using an ORM makes you immune to SQL injection." Only if you use parameterized queries. Any string concatenation into native SQL, JPQL, or HQL reintroduces the vulnerability.

---

<!-- id: databases/redis-as-a-cache-cache-aside-pattern -->
## A15. Redis as a Cache -- Cache-Aside Pattern ★★

### How cache-aside works

```
1. Application checks cache for key.
2. CACHE HIT:  Return cached value.
3. CACHE MISS: Query database, store result in cache, return value.
4. On write:   Update database, then invalidate (delete) the cache key.
```

### Problems with the code from the question

**Problem 1: No TTL.** The `set()` call stores the value forever. If the database is updated through another path (admin panel, batch job, another service), the cache serves stale data indefinitely.

**Fix:** Always set a TTL.

```java
redisTemplate.opsForValue().set(key, product, Duration.ofMinutes(30));
```

**Problem 2: Cache stampede (thundering herd).** When the cache entry expires, 1000 concurrent requests all miss the cache simultaneously, all query the database, and all write to Redis. The database gets hit with 1000 identical queries.

**Fix 1: Distributed lock (most common)**

```java
public Product getProduct(Long id) {
    String key = "product:" + id;
    String lockKey = "lock:product:" + id;

    Product cached = redisTemplate.opsForValue().get(key);
    if (cached != null) {
        return cached;
    }

    // Only one thread populates the cache:
    Boolean acquired = redisTemplate.opsForValue()
        .setIfAbsent(lockKey, "1", Duration.ofSeconds(10));

    if (Boolean.TRUE.equals(acquired)) {
        try {
            // Double-check: another thread may have populated while we waited
            cached = redisTemplate.opsForValue().get(key);
            if (cached != null) return cached;

            Product product = productRepository.findById(id).orElse(null);
            if (product != null) {
                redisTemplate.opsForValue().set(key, product, Duration.ofMinutes(30));
            }
            return product;
        } finally {
            redisTemplate.delete(lockKey);
        }
    } else {
        // Another thread is loading; wait briefly and retry
        Thread.sleep(50);
        return getProduct(id);  // retry, will likely hit cache now
    }
}
```

**Fix 2: Probabilistic early expiration.** Each cached value stores its TTL. As expiration approaches, a small percentage of requests proactively refresh the cache before it actually expires, preventing a simultaneous stampede.

**Problem 3: Cache invalidation on writes.** Delete the cache key after updating the database, not before:

```java
public void updateProduct(Product product) {
    productRepository.save(product);           // 1. Update DB first
    redisTemplate.delete("product:" + product.getId()); // 2. Then invalidate cache
}
```

If you update the cache (instead of deleting), you risk a race condition where a stale read overwrites the fresh value.

### TTL strategies

| Strategy | TTL | Use case |
|---|---|---|
| **Short TTL** | 1-5 minutes | Frequently changing data (prices, stock levels) |
| **Medium TTL** | 15-60 minutes | Moderately stable data (user profiles, product details) |
| **Long TTL** | 1-24 hours | Rarely changing data (categories, country codes) |
| **Jittered TTL** | base + random(0, 60s) | Prevents synchronized expiration of keys set at the same time |

Always add jitter to avoid coordinated cache misses:

```java
int ttlSeconds = 1800 + ThreadLocalRandom.current().nextInt(300); // 30-35 min
redisTemplate.opsForValue().set(key, product, Duration.ofSeconds(ttlSeconds));
```

### Cache-aside vs other patterns

| Pattern | Description | Trade-off |
|---|---|---|
| **Cache-aside** | App manages cache reads/writes | Simple, but app bears complexity |
| **Read-through** | Cache itself loads from DB on miss | Cleaner app code, but cache layer must know the data source |
| **Write-through** | Writes go to cache and DB synchronously | Strong consistency, but write latency increases |
| **Write-behind** | Writes go to cache, async flush to DB | Low write latency, but risk of data loss |

**Common misconception:** "Just put Redis in front of everything and your app is fast." Caching adds a consistency challenge. Every piece of cached data can become stale. If you cannot tolerate stale reads for a given entity (e.g., account balance), do not cache it -- or use a very short TTL with read-through invalidation.
