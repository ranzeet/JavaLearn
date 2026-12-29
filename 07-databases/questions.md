# Database Interview Questions for Java Developers

---

<!-- id: databases/acid-properties -->
### Q1. ACID Properties ★

What does each letter in ACID actually guarantee? Give an example where violating each property leads to a real data problem.

---

<!-- id: databases/transaction-isolation-levels -->
### Q2. Transaction Isolation Levels ★★★

Name the four SQL transaction isolation levels from weakest to strongest. For each level, state which anomaly (dirty read, non-repeatable read, phantom read) it prevents and which it still allows.

Given these two concurrent sessions, what does Session B see at each `SELECT` under Read Committed vs Read Uncommitted?

```sql
-- Session A                           -- Session B
BEGIN;                                 BEGIN;
UPDATE accounts SET balance = 0
  WHERE id = 1;
                                       SELECT balance FROM accounts WHERE id = 1;  -- (1)
ROLLBACK;
                                       SELECT balance FROM accounts WHERE id = 1;  -- (2)
                                       COMMIT;
```

Now explain how a **phantom read** occurs: Session B runs the same range query twice, but Session A inserts a matching row in between:

```sql
-- Session A                           -- Session B (REPEATABLE READ)
                                       BEGIN;
                                       SELECT * FROM orders
                                         WHERE amount > 100;  -- returns 3 rows
BEGIN;
INSERT INTO orders (id, amount)
  VALUES (999, 200);
COMMIT;
                                       SELECT * FROM orders
                                         WHERE amount > 100;  -- how many rows now?
                                       COMMIT;
```

---

<!-- id: databases/indexing-b-tree-vs-hash -->
### Q3. Indexing: B-Tree vs Hash ★★

Explain how a B-Tree index and a Hash index work internally. When would you choose one over the other? Give two realistic scenarios where adding an index actually hurts performance instead of helping.

Given this table and query, interpret the `EXPLAIN ANALYZE` output -- is the index being used? What is the bottleneck?

```sql
CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    user_id INT,
    event_type VARCHAR(50),
    created_at TIMESTAMP
);
CREATE INDEX idx_events_user ON events(user_id);

EXPLAIN ANALYZE
SELECT * FROM events WHERE user_id = 42 AND event_type = 'LOGIN';

-- Output:
-- Seq Scan on events  (cost=0.00..25432.00 rows=15 width=36) (actual time=0.021..142.306 rows=12 loops=1)
--   Filter: ((user_id = 42) AND ((event_type)::text = 'LOGIN'::text))
--   Rows Removed by Filter: 1000000
-- Planning Time: 0.082 ms
-- Execution Time: 142.351 ms
```

---

<!-- id: databases/sql-join-types -->
### Q4. SQL JOIN Types ★★

Explain INNER JOIN, LEFT JOIN, RIGHT JOIN, FULL OUTER JOIN, and CROSS JOIN. Why is the popular "Venn diagram" explanation of JOINs misleading? What mental model is more accurate?

Given these two tables, what is the exact output of each query?

```sql
-- Sample data:
-- customers:  | id | name    |     orders:  | id | customer_id | product  |
--             | 1  | Alice   |              | 10 | 1           | Laptop   |
--             | 2  | Bob     |              | 11 | 1           | Mouse    |
--             | 3  | Charlie |              | 12 | 4           | Keyboard |

SELECT c.name, o.product
  FROM customers c INNER JOIN orders o ON c.id = o.customer_id;

SELECT c.name, o.product
  FROM customers c LEFT JOIN orders o ON c.id = o.customer_id;

-- How many rows does each return? Why does Alice appear twice in the LEFT JOIN?
-- What happens to Charlie? What happens to the Keyboard order?
```

---

<!-- id: databases/the-n-1-query-problem -->
### Q5. The N+1 Query Problem ★★

What is the N+1 query problem? The following JPA code triggers it -- how many SQL queries does it execute if there are 100 departments? Show the generated SQL and three ways to fix it.

```java
@Entity
public class Department {
    @Id private Long id;
    private String name;

    @OneToMany(mappedBy = "department")
    private List<Employee> employees;  // default: FetchType.LAZY
}

// Controller code:
List<Department> depts = entityManager
    .createQuery("SELECT d FROM Department d", Department.class)
    .getResultList();

for (Department d : depts) {
    System.out.println(d.getName() + ": " + d.getEmployees().size());
}
```

---

<!-- id: databases/normalization-1nf-through-3nf -->
### Q6. Normalization: 1NF through 3NF ★★

Define First, Second, and Third Normal Form. For each, give an unnormalized table and show how to fix it. When is deliberate denormalization a good idea?

---

<!-- id: databases/cap-theorem -->
### Q7. CAP Theorem ★★★

State the CAP theorem. Why is it impossible for a distributed system to guarantee all three properties simultaneously during a network partition? Give a real-world database example for each of CP, AP, and explain why "CA" systems don't truly exist in distributed environments.

---

<!-- id: databases/sql-vs-nosql -->
### Q8. SQL vs NoSQL ★

When should you actually choose a relational database over a NoSQL store, and vice versa? Name specific database products for each category and the use case where they shine. What is the most common mistake developers make when choosing between them?

---

<!-- id: databases/connection-pooling-hikaricp -->
### Q9. Connection Pooling (HikariCP) ★★

Why is opening a new database connection for every request a bad idea? Explain how connection pooling works. What are the key HikariCP configuration parameters (`maximumPoolSize`, `minimumIdle`, `connectionTimeout`) and what happens when you misconfigure them?

---

<!-- id: databases/optimistic-vs-pessimistic-locking -->
### Q10. Optimistic vs Pessimistic Locking ★★★

Explain optimistic and pessimistic locking. How does each work at the database level and in JPA (`@Version` vs `LockModeType.PESSIMISTIC_WRITE`)? In what scenario does optimistic locking degrade into worse performance than pessimistic locking?

---

<!-- id: databases/mvcc-multi-version-concurrency-control -->
### Q11. MVCC (Multi-Version Concurrency Control) ★★★

How does PostgreSQL (and MySQL InnoDB) handle concurrent reads and writes without readers blocking writers and vice versa? Explain the concept of MVCC, transaction snapshots, and how dead tuples / undo logs factor in. What is the role of `VACUUM` in PostgreSQL, and what happens if it falls behind?

---

<!-- id: databases/query-execution-plans -->
### Q12. Query Execution Plans ★★

Given this `EXPLAIN ANALYZE` output from PostgreSQL, identify the bottleneck and suggest how to fix it:

```sql
EXPLAIN ANALYZE
SELECT u.name, COUNT(o.id) AS order_count
  FROM users u
  LEFT JOIN orders o ON u.id = o.user_id
 WHERE u.created_at > '2024-01-01'
 GROUP BY u.name
 ORDER BY order_count DESC;

-- Output:
-- Sort  (cost=48520.12..48520.62 rows=200 width=44) (actual time=1823.491..1823.510 rows=200 loops=1)
--   Sort Key: (count(o.id)) DESC
--   Sort Method: quicksort  Memory: 42kB
--   ->  HashAggregate  (cost=48510.00..48512.50 rows=200 width=44) (actual time=1823.401..1823.445 rows=200 loops=1)
--         Group Key: u.name
--         ->  Hash Right Join  (cost=14520.00..46010.00 rows=500000 width=40) (actual time=312.100..1520.300 rows=500000 loops=1)
--               Hash Cond: (o.user_id = u.id)
--               ->  Seq Scan on orders o  (cost=0.00..18500.00 rows=1000000 width=8) (actual time=0.010..210.500 rows=1000000 loops=1)
--               ->  Hash  (cost=14500.00..14500.00 rows=200 width=36) (actual time=311.900..311.900 rows=200 loops=1)
--                     Buckets: 1024  Batches: 1  Memory Usage: 15kB
--                     ->  Seq Scan on users u  (cost=0.00..14500.00 rows=200 width=36) (actual time=0.020..311.800 rows=200 loops=1)
--                           Filter: (created_at > '2024-01-01'::date)
--                           Rows Removed by Filter: 999800
-- Planning Time: 0.250 ms
-- Execution Time: 1823.590 ms
```

What indexes would you add? Would the plan change?

---

<!-- id: databases/composite-indexes-and-the-leftmost-prefix -->
### Q13. Composite Indexes and the Leftmost Prefix Rule ★★

You have a composite index on `(a, b, c)`. Which of the following queries can use this index, and which cannot? Explain why.

```sql
-- Query 1:
SELECT * FROM t WHERE a = 1 AND b = 2 AND c = 3;

-- Query 2:
SELECT * FROM t WHERE a = 1 AND b > 5;

-- Query 3:
SELECT * FROM t WHERE b = 2 AND c = 3;

-- Query 4:
SELECT * FROM t WHERE a = 1 AND c = 3;

-- Query 5:
SELECT * FROM t WHERE a = 1 ORDER BY b, c;
```

---

<!-- id: databases/sql-injection -->
### Q14. SQL Injection ★★

This Java code has a critical SQL injection vulnerability. Find it, demonstrate an exploit, and fix it.

```java
public User findUser(String username, String password) {
    String sql = "SELECT * FROM users WHERE username = '" + username
               + "' AND password = '" + password + "'";
    Statement stmt = connection.createStatement();
    ResultSet rs = stmt.executeQuery(sql);
    if (rs.next()) {
        return mapUser(rs);
    }
    return null;
}
```

What input would an attacker provide to bypass authentication? Rewrite the method using `PreparedStatement`. What other layers of defense should exist beyond parameterized queries?

---

<!-- id: databases/redis-as-a-cache-cache-aside-pattern -->
### Q15. Redis as a Cache -- Cache-Aside Pattern ★★

Explain the cache-aside (lazy-loading) pattern. Given the Java code below, identify the problems and explain how to handle cache stampede, TTL strategy, and cache invalidation.

```java
public Product getProduct(Long id) {
    String key = "product:" + id;
    Product cached = redisTemplate.opsForValue().get(key);
    if (cached != null) {
        return cached;
    }
    Product product = productRepository.findById(id).orElse(null);
    if (product != null) {
        redisTemplate.opsForValue().set(key, product);
    }
    return product;
}
```

What happens when the cache entry expires and 1000 concurrent requests hit this method simultaneously? How would you prevent a cache stampede? What TTL strategy would you use?
