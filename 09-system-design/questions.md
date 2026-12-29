# System Design Fundamentals -- Interview Questions

> Scenario-based questions for mid-level Java developers.
> Difficulty: ★ Easy | ★★ Medium | ★★★ Hard

---

<!-- id: system-design/horizontal-vs-vertical-scaling -->
**Q1. Horizontal vs Vertical Scaling** ★★

Your API handles 1,000 requests/second today. Marketing tells you traffic will 10x next month due to a product launch. Your current setup is a single 64-core, 256 GB RAM server running a Spring Boot monolith backed by PostgreSQL. Walk through your scaling strategy. When would you scale the server up vs. adding more servers? What breaks first, and what changes does your application need to support horizontal scaling?

---

<!-- id: system-design/load-balancing-algorithms -->
**Q2. Load Balancing Algorithms** ★★

You run an e-commerce platform with three backend servers. One handles product search (CPU-heavy, variable response times), another handles user sessions (long-lived WebSocket connections), and the third handles checkout (stateful, must route the same user to the same server during a transaction). For each workload, pick a load balancing algorithm (Round Robin, Least Connections, or Consistent Hashing) and explain why the other two would be a poor fit.

---

<!-- id: system-design/caching-strategies -->
**Q3. Caching Strategies** ★★★

Your product catalog service reads from a PostgreSQL database. It handles 50,000 reads/sec but only 50 writes/sec. Response times spike during flash sales because cache entries expire and thousands of concurrent requests hit the database simultaneously. Compare Cache-Aside, Write-Through, and Write-Behind strategies. Which one would you pick for this workload, and how would you prevent the stampede problem?

---

<!-- id: system-design/content-delivery-networks-cdn -->
**Q4. Content Delivery Networks (CDN)** ★

Your company launches a video streaming product. Users in Tokyo experience 3-second load times for the landing page, while users in Virginia (where your origin server lives) see 200ms. The landing page includes a 2 MB hero image, a 500 KB JavaScript bundle, and a personalized "Welcome back, [name]" banner. Explain which parts you would serve through a CDN, which you would not, and what the architecture looks like.

---

<!-- id: system-design/message-queues-kafka-vs-rabbitmq -->
**Q5. Message Queues -- Kafka vs RabbitMQ** ★★

You are building an order processing system. When a customer places an order, the following must happen: inventory is reserved, payment is charged, a confirmation email is sent, and an analytics event is recorded. The analytics team also wants to replay last month's events to rebuild their dashboards. Meanwhile, emails need priority routing -- password resets before marketing emails. Which parts of this system use Kafka and which use RabbitMQ? Justify each choice.

---

<!-- id: system-design/database-sharding -->
**Q6. Database Sharding** ★★★

Your SaaS application stores 2 billion rows of user activity data in a single PostgreSQL instance. Queries are slowing down, and the database disk is at 80% capacity. You decide to shard. Your tables include `users` (shard key: user_id), `orders` (references user_id), and `products` (shared across all users). Walk through your sharding strategy. What happens when the product team asks for a report that joins orders across all users?

---

<!-- id: system-design/microservices-vs-monolith -->
**Q7. Microservices vs Monolith** ★★

Your 8-person startup has a Django monolith serving 10,000 users. The CTO wants to rewrite everything as microservices because "that is what Netflix does." The app has three modules: user auth, product catalog, and order management. The team deploys once a week. Push back on this plan or support it -- but give concrete technical reasons, not opinions. Under what specific conditions would you start extracting services?

---

<!-- id: system-design/api-gateway-pattern -->
**Q8. API Gateway Pattern** ★★

Your company has 12 microservices. The mobile app makes 6 separate API calls to render the home screen, and each call requires a JWT validation. Mobile users on slow networks complain about latency. A junior developer suggests adding an API Gateway. Explain what it would do, how it differs from the Nginx reverse proxy you already have, and what new risks it introduces. Sketch the before-and-after architecture.

---

<!-- id: system-design/rate-limiting-algorithms -->
**Q9. Rate Limiting Algorithms** ★★

You run a public REST API. A free-tier user is allowed 100 requests per minute. During a demo, a prospect's script sends 100 requests in the first second, then nothing for the remaining 59 seconds -- but their integration breaks because they hit the limit immediately. They complain that "100 per minute should mean I can send 100 anytime in that minute." Explain the difference between Token Bucket and Sliding Window algorithms, and recommend which one to use so the free-tier limit feels fair while still protecting your servers from abuse.

---

<!-- id: system-design/eventual-consistency -->
**Q10. Eventual Consistency** ★★★

You are designing a global e-commerce platform with data centers in the US, Europe, and Asia. A customer in Paris updates their shipping address, then immediately places an order. The order service reads the address from a replica that has not yet received the update, and the package ships to the old address. How do you prevent this? Explain eventual vs. strong consistency, the CAP theorem trade-off you are making, and at least two concrete patterns to solve this read-your-writes problem.

---

<!-- id: system-design/circuit-breaker-pattern -->
**Q11. Circuit Breaker Pattern** ★★

Your checkout microservice calls a third-party payment gateway. During peak hours, the gateway starts responding with 30-second timeouts instead of its usual 200ms. Your service's thread pool is exhausted within seconds, and the entire checkout flow -- including parts that do not depend on the gateway -- goes down. How does the Circuit Breaker pattern prevent this cascading failure? Walk through the three states (Closed, Open, Half-Open), explain how you would implement it in Spring Boot with Resilience4j, and describe when you would use a circuit breaker vs. a simple retry.

---

<!-- id: system-design/cqrs-and-event-sourcing -->
**Q12. CQRS and Event Sourcing** ★★★

You are building a financial ledger system. Auditors need a complete, immutable history of every balance change. The read pattern is a dashboard that queries aggregated balances across thousands of accounts, while the write pattern is individual debit/credit transactions. The single normalized database cannot keep up with both workloads. Explain how CQRS (Command Query Responsibility Segregation) and Event Sourcing solve this. What are the downsides, and when would this architecture be overkill?

---

<!-- id: system-design/saga-pattern -->
**Q13. Saga Pattern** ★★★

A customer places an order on your platform. The order service must coordinate: (1) reserve inventory, (2) charge payment, (3) schedule shipping. If payment fails after inventory is reserved, you must undo the reservation. You cannot use a distributed transaction (2PC) because each service owns its own database. Explain the Saga pattern. Compare orchestration (a central coordinator) vs. choreography (event-driven). Which do you choose for this scenario, and how do you handle the compensation when step 2 fails?

---

<!-- id: system-design/idempotency-in-distributed-systems -->
**Q14. Idempotency in Distributed Systems** ★★

A customer clicks "Pay Now" on your checkout page. The request reaches your payment service, which charges the credit card and returns a 200 response -- but the response is lost due to a network timeout. The client retries. Without protection, the customer is charged twice. How do you make this payment API idempotent? Explain the idempotency key pattern, where the key is stored, what happens on retry, and how this applies beyond payments to any distributed system with at-least-once delivery.

---

<!-- id: system-design/distributed-tracing -->
**Q15. Distributed Tracing** ★★

A user reports that the checkout page takes 12 seconds to load. Your architecture has 10 microservices involved in rendering that page. Without distributed tracing, you have no idea which service is slow. Explain how a request gets traced across all 10 services using trace IDs and span IDs. How does context propagation work? Sketch the architecture with OpenTelemetry, a collector, and a backend like Jaeger. How would you use this to find the bottleneck?
