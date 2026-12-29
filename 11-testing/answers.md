# Testing in Java -- Interview Answers

---

<!-- id: testing/junit-5-lifecycle-beforeall-vs-beforeeach -->
## A1: JUnit 5 Lifecycle -- @BeforeAll vs @BeforeEach, @Nested, Test Instance Lifecycle ★★

**Direct answer:**

- `@BeforeAll` runs once before all tests in a class. `@BeforeEach` runs before every individual test.
- Default lifecycle is `PER_METHOD`: JUnit creates a **new instance** of the test class for every test method. This means instance fields reset between tests.
- `PER_CLASS`: JUnit creates one instance and reuses it. Instance fields carry state across tests. `@BeforeAll` no longer needs to be `static`.

**Output of the code:**

```
beforeAll
beforeEach, counter=1
testA, counter=1
beforeEach, counter=1       <-- counter resets because new instance
testB, counter=1
beforeEach, counter=1       <-- new instance again (outer class for @Nested)
innerBeforeEach, counter=1
testC, counter=1
```

The counter is always 1 because `PER_METHOD` creates a fresh object each time. Every instance starts with `counter = 0`, then `@BeforeEach` increments it to 1.

**Why @BeforeAll must be static by default:**

With `PER_METHOD`, there is no single test instance that lives for the entire class. JUnit has not created any instance yet when it needs to run `@BeforeAll`, so the method must be `static` -- it belongs to the class, not an instance.

With `PER_CLASS`, there is exactly one instance, so `@BeforeAll` can be an instance method.

**@Nested class behavior:**

- `@Nested` inner classes get their own lifecycle but share the outer class's `@BeforeEach` methods.
- The outer `@BeforeEach` runs first, then the inner `@BeforeEach`.
- `@Nested` classes cannot have `@BeforeAll` or `@AfterAll` methods unless they use `PER_CLASS`.
- Each `@Nested` test creates a new instance of **both** the outer and inner class (in `PER_METHOD` mode).

**Common misconception:** Developers think `@BeforeAll` runs "before each test" because they confuse "all" with "each." `@BeforeAll` runs exactly once. `@BeforeEach` runs N times for N tests. Another misconception: developers assume instance fields persist between tests. They do not in `PER_METHOD` mode.

---

<!-- id: testing/parameterizedtest-valuesource-csvsource -->
## A2: @ParameterizedTest -- @ValueSource, @CsvSource, @MethodSource ★★

**Direct answer:**

| Source | Use when | Limitation |
|---|---|---|
| `@ValueSource` | Single argument of a simple type (String, int, long, double) | Only one parameter, only primitives/strings |
| `@CsvSource` | Multiple arguments that can be expressed as comma-separated strings | No complex objects, awkward escaping |
| `@MethodSource` | Complex objects, computed data, any number of arguments | Requires a separate provider method |

**When @MethodSource method is not static:**

If the lifecycle is `PER_METHOD` (default), a non-static `@MethodSource` method causes a `JUnitException` at runtime. JUnit cannot call an instance method before constructing the test instance, and the argument source is resolved before instance creation.

Fix: make it `static`, or switch to `@TestInstance(Lifecycle.PER_CLASS)`.

**The empty string trap:**

```java
@ValueSource(strings = {"racecar", "madam", ""})
```

Is `""` a palindrome? By most definitions, yes -- an empty string reads the same forwards and backwards. But this reveals a test design problem: **you are testing your implementation's handling of edge cases, but the expected behavior for edge cases must be explicitly defined, not assumed.** If the business says empty strings are invalid input, then `isPalindrome("")` should throw or return false, not true.

**Better test design:**

```java
@ParameterizedTest
@CsvSource({
    "racecar, true",
    "madam, true",
    "hello, false",
    "'', true",        // explicitly asserting edge case
    "a, true"          // single char
})
void testIsPalindrome(String word, boolean expected) {
    assertEquals(expected, StringUtils.isPalindrome(word));
}
```

This makes the expected behavior explicit. `@ValueSource` only carries inputs -- you cannot pair them with expected outputs. For anything beyond "all these values should return true," use `@CsvSource` or `@MethodSource`.

**Common misconception:** `@ValueSource` supports `null`. It does not. Use `@NullSource`, `@EmptySource`, or `@NullAndEmptySource` for those cases.

---

<!-- id: testing/mockito-fundamentals-mock-vs-spy-vs-stub -->
## A3: Mockito Fundamentals -- mock vs spy vs stub ★★

**Direct answer:**

- **Mock**: A completely fake object. All methods return defaults (null, 0, false, empty collections). No real code executes unless you stub a method.
- **Spy**: Wraps a real object. All methods call the real implementation by default. You selectively override specific methods.
- **Stub**: Not a Mockito type -- it is a concept. When you call `when(mock.method()).thenReturn(value)`, you are stubbing. A stub provides predetermined answers.

**Why the spy breaks:**

```java
when(spyService.buildWelcomeEmail(any())).thenReturn("Hello!");
```

This line evaluates `spyService.buildWelcomeEmail(any())` **first** (calling the real method on the spy), then passes the result to `when()`. The real `buildWelcomeEmail` executes -- the template engine fires, files are read, and it may throw an exception before the stub is ever installed.

**The fix -- doReturn syntax:**

```java
doReturn("Hello!").when(spyService).buildWelcomeEmail(any());
```

This tells Mockito to intercept the call **without executing the real method**. The `doReturn/doThrow/doAnswer` family is spy-safe because Mockito registers the stubbing before the method is invoked.

**When to use each:**

| Test double | Use when |
|---|---|
| Mock | You don't need real behavior. You want to control outputs and verify interactions. |
| Spy | You need mostly real behavior but want to override one method (e.g., skip an expensive call). |
| Stub (concept) | Any time you configure a return value on a mock or spy. |

**Common misconception:** "Spy is just a partial mock." Technically true, but the mindset matters. If you find yourself stubbing most methods on a spy, you should use a mock instead. If you find yourself stubbing most methods on a mock, consider whether the class has too many responsibilities.

---

<!-- id: testing/mockito-verify-vs-assert-when-does-verify -->
## A4: Mockito verify vs assert -- When Does verify Add Value? ★★

**Direct answer:**

- `verify()` checks that a method **was called** with specific arguments. It tests interactions (side effects).
- `assert*()` checks that a **value is correct**. It tests outcomes (return values, state).

**verify adds value when:** the side effect IS the behavior. If the purpose of calling `placeOrder()` is to charge the customer and decrement inventory, then verifying those calls with exact arguments is the test.

**verify is noise when:** the return value already proves correctness. If `calculateTotal()` returns the right number, verifying that it called `multiply()` internally is testing implementation details.

**Why the useless test is useless:**

```java
verify(mock(PaymentGateway.class)).charge(any(), anyDouble());
```

Three problems:
1. `any()` and `anyDouble()` match anything -- the method could be called with wrong arguments and the test still passes.
2. No assertion on the return value of `placeOrder()`.
3. The test creates a **new mock** inside `verify()` instead of referencing the one injected into the service, so the verify checks a different object entirely and would actually fail or be meaningless.

**verifyNoMoreInteractions -- when to use:**

Appropriate: when unintended calls have consequences (double-charging a payment, sending duplicate emails). It is a correctness check.

Paranoid: when applied to every mock in every test. This couples tests to implementation details. If you refactor the internal call order, every test breaks even though behavior is unchanged.

```java
// Appropriate
verify(paymentGateway).charge("item-1", 59.98);
verifyNoMoreInteractions(paymentGateway); // no double-charge

// Paranoid
verify(logger).info(anyString());
verifyNoMoreInteractions(logger); // who cares if there's extra logging?
```

**Rule of thumb:** Use `assert` for query methods (methods that return values). Use `verify` for command methods (methods that cause side effects). If a test has only `verify` and no `assert`, ask: "What outcome am I actually testing?"

---

<!-- id: testing/argument-captors-argumentcaptor-vs -->
## A5: Argument Captors -- ArgumentCaptor vs argThat ★★

**Direct answer:**

| Approach | Use when | Advantage | Disadvantage |
|---|---|---|---|
| `ArgumentCaptor` | You need to inspect multiple fields of the captured argument | Clear failure messages, can inspect individual fields | More verbose, two-step (capture then assert) |
| `argThat()` | Simple one-liner matching | Concise | Bad error messages -- just says "arguments are different" with no detail |

**When to use ArgumentCaptor:**

Use it when the object passed to a mock is complex and you want to assert on individual fields with meaningful failure messages:

```java
ArgumentCaptor<EmailMessage> captor = ArgumentCaptor.forClass(EmailMessage.class);
verify(emailService).send(captor.capture());

EmailMessage sent = captor.getValue();
assertEquals("alice@test.com", sent.getTo());
// If this fails, you get: "expected alice@test.com but was bob@test.com"
```

**When to use argThat:**

Use it for simple inline checks where a lambda is clearer than a captor:

```java
verify(repo).save(argThat(user -> user.getName().equals("Alice")));
// If this fails: "Argument(s) are different! Wanted: save(<custom argument matcher>)"
// No detail on WHY it didn't match.
```

**getValue() vs getAllValues():**

```java
// send() called once -- getValue() returns that single argument
EmailMessage single = captor.getValue();

// send() called 3 times -- getValue() returns the LAST captured value
// getAllValues() returns all 3 in order
List<EmailMessage> all = captor.getAllValues();
assertEquals(3, all.size());
assertEquals("first@test.com", all.get(0).getTo());
assertEquals("third@test.com", all.get(2).getTo());
```

If `send()` was called multiple times and you use `getValue()`, you silently ignore all calls except the last one. This can mask bugs where the method was called with wrong arguments on earlier invocations.

**Common misconception:** You can use `ArgumentCaptor` in stubbing (`when(...)`). Mockito discourages this. Captors are designed for verification. Use `argThat()` or `any()` in stubbing.

---

<!-- id: testing/springboottest-vs-webmvctest-vs -->
## A6: @SpringBootTest vs @WebMvcTest vs @DataJpaTest ★★★

**Direct answer:**

| Annotation | Loads | Use for | Startup time |
|---|---|---|---|
| `@SpringBootTest` | Entire application context -- all beans, configs, auto-configurations | Full integration tests | 15-30s |
| `@WebMvcTest` | Only web layer: controllers, `@ControllerAdvice`, `WebMvcConfigurer`, filters, converters. NO service, repository, or other beans | Testing controller logic, request mapping, validation, serialization | 2-5s |
| `@DataJpaTest` | Only JPA layer: repositories, `EntityManager`, Flyway/Liquibase, embedded DB. NO controllers or services | Testing repository queries, entity mappings | 3-7s |

**What is a test slice?**

A test slice loads only a subset of the application context relevant to a specific layer. `@WebMvcTest` is the web slice. `@DataJpaTest` is the JPA slice. `@JsonTest` is the serialization slice.

**Why @SpringBootTest everywhere hurts:**

1. **Startup time**: Spring caches contexts, but different configurations (`@MockBean` combinations, properties) create different cache keys. 400 test classes with varying `@MockBean` declarations = 400 context startups.
2. **False confidence**: `@SpringBootTest` loads everything, which masks missing bean definitions and circular dependencies that surface only in production profiles.
3. **Brittleness**: Any change to any bean can break unrelated tests because they all share the same large context.
4. **Memory**: Each cached context stays in memory. Many distinct contexts = high memory pressure in CI.

**Fixing the 400-test build time problem:**

```java
// 1. Replace @SpringBootTest with slices where possible
@WebMvcTest(UserController.class) // instead of @SpringBootTest

// 2. Standardize @MockBean combinations so contexts can be reused
// BAD: each test class mocks a different set of beans
@SpringBootTest
class TestA { @MockBean ServiceA a; }
@SpringBootTest
class TestB { @MockBean ServiceA a; @MockBean ServiceB b; }
// These create two separate contexts

// GOOD: use a shared base class with the same mock set
@SpringBootTest
abstract class BaseIntegrationTest {
    @MockBean ServiceA serviceA;
    @MockBean ServiceB serviceB;
}
class TestA extends BaseIntegrationTest { }
class TestB extends BaseIntegrationTest { }
// Both reuse the same cached context

// 3. Use plain unit tests with Mockito for service layer logic
// No Spring context needed at all
@ExtendWith(MockitoExtension.class)
class UserServiceTest {
    @Mock UserRepository userRepository;
    @InjectMocks UserService userService;
}
```

**Common misconception:** "If the test passes with `@SpringBootTest`, it proves the whole thing works." No. It proves it works in the test profile, with an embedded database, with test properties. Production uses a different database, different connection pool, different caching config.

---

<!-- id: testing/test-doubles-mock-stub-fake-dummy-spy -->
## A7: Test Doubles -- mock, stub, fake, dummy, spy ★★

**Direct answer:**

| Double | Purpose | Behavior | Example |
|---|---|---|---|
| **Dummy** | Fill a parameter that is never used | Does nothing, exists to satisfy a signature | A `Logger` passed to a constructor but never called in the test path |
| **Stub** | Provide canned answers to calls | Returns predetermined values, no behavior verification | A `Clock.fixed()` that always returns the same time |
| **Mock** | Verify interactions | Records calls, asserts they happened with correct args | Verifying `eventPublisher.publish()` was called |
| **Fake** | Lightweight working implementation | Actually works, but takes shortcuts | In-memory `HashMap`-based repository instead of a real database |
| **Spy** | Real object with selective overrides | Delegates to real implementation by default, can override specific methods | Real repository where you override one slow query |

**For the external payment API -- use a Fake, not a mock:**

```java
// FAKE: a lightweight HTTP server that behaves like the payment API
class FakePaymentServer {
    private final List<PaymentRequest> receivedRequests = new ArrayList<>();
    private PaymentResponse nextResponse = PaymentResponse.success();

    // Setup methods
    public void willRespond(PaymentResponse response) { this.nextResponse = response; }
    public void willTimeout() { /* configure a delay */ }

    // Inspection methods
    public List<PaymentRequest> getReceivedRequests() { return receivedRequests; }

    // Runs on a real HTTP port
    public void start(int port) {
        // Uses WireMock, MockServer, or a simple embedded server
    }
}
```

**Why not a mock for external services?**

1. Mocks bypass HTTP serialization/deserialization. A mock `PaymentClient.charge()` never tests JSON parsing, HTTP headers, error codes, or timeout handling.
2. Mocks make you test implementation details: "did we call `charge()` with these args?" A fake lets you test behavior: "given the payment API returns a declined status, does our service handle it correctly?"
3. Fakes can simulate failures (timeouts, 500s, malformed responses) that mocks cannot represent naturally.

```java
@Test
void shouldHandlePaymentDecline() {
    fakePaymentServer.willRespond(PaymentResponse.declined("Insufficient funds"));

    OrderResult result = orderService.placeOrder(order);

    assertEquals(OrderStatus.PAYMENT_DECLINED, result.getStatus());
    assertEquals("Insufficient funds", result.getReason());
}

@Test
void shouldHandlePaymentTimeout() {
    fakePaymentServer.willTimeout();

    OrderResult result = orderService.placeOrder(order);

    assertEquals(OrderStatus.PAYMENT_TIMEOUT, result.getStatus());
    // Also verify retry behavior, circuit breaker state, etc.
}
```

---

<!-- id: testing/testing-transactional-behavior-auto -->
## A8: Testing @Transactional Behavior -- Auto-Rollback Pitfalls ★★★

**Direct answer:**

Spring's test framework wraps each `@Transactional` test method in a transaction and rolls it back after the test completes. This is a convenience: it automatically cleans up database state between tests.

**Why it hides bugs:**

1. **Constraint violations deferred to commit**: JPA flushes SQL to the database at commit time (by default). If a `NOT NULL` constraint, unique constraint, or foreign key constraint is violated, the exception only surfaces when the transaction commits. Since the test rolls back instead of committing, the exception never fires.

2. **LazyInitializationException hidden**: `@Transactional` keeps the Hibernate session open for the entire test method. Lazy-loaded collections can be accessed freely inside the test. In production, the session is typically closed after the service method returns, so accessing a lazy collection in the controller or serialization layer throws `LazyInitializationException`.

3. **Transaction boundary behavior**: If your service calls multiple `@Transactional` methods, they might run in separate transactions in production but in the same test transaction because the outer `@Transactional` on the test method wraps everything.

**How to catch these bugs:**

```java
// Strategy 1: Don't use @Transactional on the test -- let the real transaction commit
@SpringBootTest
class OrderServiceRealTransactionTest {

    @Autowired OrderService orderService;
    @Autowired OrderRepository orderRepository;

    @AfterEach
    void cleanup() {
        orderRepository.deleteAll(); // manual cleanup
    }

    @Test
    void shouldCreateOrder() {
        Order order = orderService.createOrder(new CreateOrderRequest("item-1", 2));
        // Transaction committed by the service method
        // Any constraint violation would surface HERE

        Order found = orderRepository.findById(order.getId()).orElseThrow();
        assertEquals("item-1", found.getItemId());
    }
}

// Strategy 2: Force a flush inside the test
@Test
@Transactional
void shouldCreateOrderWithFlush() {
    Order order = orderService.createOrder(new CreateOrderRequest("item-1", 2));
    entityManager.flush(); // forces SQL to execute NOW, constraint violations surface
}

// Strategy 3: Test lazy loading outside a transaction
@Test
void shouldNotThrowLazyInit() {
    // createOrder runs in its own transaction and commits
    Long orderId = orderService.createOrder(request).getId();

    // No @Transactional here -- session is closed
    Order order = orderService.findById(orderId);
    // If getItems() is lazy and not fetched, this throws LazyInitializationException
    // which is EXACTLY what happens in production -- test correctly catches the bug
    assertDoesNotThrow(() -> order.getItems().size());
}
```

**Common misconception:** "@Transactional on tests is bad." It is not bad -- it is a tool. Use it when you want clean rollback between tests and are testing logic, not JPA behavior. Remove it when you need to verify commit-time behavior or session lifecycle.

---

<!-- id: testing/code-coverage-trap-100-coverage-broken -->
## A9: Code Coverage Trap -- 100% Coverage, Broken Code ★★

**Direct answer:**

Line coverage measures whether a line of code was **executed**, not whether it was **tested**. A line that runs with no assertion covering its output contributes to coverage but catches zero bugs.

**Why 100% coverage is meaningless in the example:**

```java
calc.calculateDiscount(100.0, CustomerType.PREMIUM);
// This executes every line in calculateDiscount.
// Coverage tool says: 100% covered.
// But nobody checked if the return value is correct.
```

Adding weak assertions is barely better:

```java
assertNotNull(result);   // double is a primitive, it cannot be null
assertTrue(result >= 0); // passes for ANY non-negative number
```

The method could return 80.0 (price minus discount), 20.0 (the discount amount), 0.0, or 42.0 -- all pass both assertions. The test is decorative.

**A strong test:**

```java
@Test
void premiumCustomerGets20PercentDiscount() {
    double discount = calc.calculateDiscount(100.0, CustomerType.PREMIUM);
    assertEquals(20.0, discount, 0.001); // exact expected value
}
```

Now if the method returns `price - discount` (80.0) instead of `discount` (20.0), the test fails.

**Mutation testing -- a better metric:**

Mutation testing (tools: **PIT** for Java) modifies your source code (mutates it) and checks if your tests fail. If a mutation survives (tests still pass), your tests are weak.

```
Mutation: changed "price * 0.20" to "price * 0.10"
Result: all tests still pass
Conclusion: your tests cannot distinguish 20% from 10% discount
```

Mutation testing measures **test effectiveness**, not just execution.

```xml
<!-- PIT Maven plugin -->
<plugin>
    <groupId>org.pitest</groupId>
    <artifactId>pitest-maven</artifactId>
    <version>1.15.0</version>
    <configuration>
        <targetClasses>
            <param>com.example.service.*</param>
        </targetClasses>
    </configuration>
</plugin>
```

```bash
mvn org.pitest:pitest-maven:mutationCoverage
```

**Common misconception:** "If we hit 80% coverage, our code is well-tested." Coverage is a necessary but not sufficient condition. 80% coverage with strong assertions beats 100% coverage with no assertions. The question is not "was this line run?" but "would this test fail if the line were wrong?"

---

<!-- id: testing/tdd-vs-bdd-what-problem-does-each-solve -->
## A10: TDD vs BDD -- What Problem Does Each Solve? ★★

**Direct answer:**

| | TDD | BDD |
|---|---|---|
| **Focus** | Code design and correctness | Behavior specification and communication |
| **Audience** | Developer | Developer + QA + product owner |
| **Cycle** | Red-Green-Refactor | Discover-Formulate-Automate |
| **Question answered** | "Does this code work?" | "Does this code do what the business needs?" |
| **Naming convention** | `testMethodName` | `Given/When/Then` scenarios |

**TDD cycle:**

1. **Red**: Write a failing test for the next behavior.
2. **Green**: Write the minimum code to make it pass.
3. **Refactor**: Clean up without changing behavior.

TDD drives **design** -- it forces you to think about the API before the implementation. The test IS the first user of your code.

**BDD adds a layer:**

BDD is not a replacement for TDD -- it is a collaboration layer on top. BDD uses a ubiquitous language that non-developers can read:

```gherkin
Scenario: Overdraft rejection
  Given an account with balance of $100
  When the user withdraws $150
  Then the withdrawal should be rejected
  And the balance should remain $100
```

This scenario can be reviewed by product owners, QA, and developers. The step definitions then map to code.

**When TDD is overkill:**

- Simple CRUD with no business logic (e.g., `save(entity)` -> `repository.save(entity)`). The test would mirror the implementation 1:1.
- Prototypes and throwaway code.
- UI layout code (position, colors, spacing). Visual testing tools work better.

**When TDD is essential:**

- Financial calculations, billing, pricing rules. The cost of a bug is high.
- Complex state machines or workflows.
- Code with many edge cases (validation, parsing).
- Public APIs where the interface must be stable.

**Given/When/Then without a BDD framework:**

You do not need Cucumber to use BDD style. JUnit 5's `@DisplayName` and code comments work:

```java
@Test
@DisplayName("Given insufficient balance, when withdrawing, then reject with message")
void insufficientFunds() {
    // Given
    Account account = new Account(100.0);

    // When
    var ex = assertThrows(InsufficientFundsException.class,
        () -> account.withdraw(150.0));

    // Then
    assertEquals("Insufficient funds: balance=$100.00, requested=$150.00",
        ex.getMessage());
    assertEquals(100.0, account.getBalance()); // balance unchanged
}
```

**Common misconception:** "TDD means writing all tests first." No. TDD is incremental: one test at a time, one implementation at a time. Writing all tests first is not TDD -- it is speculative design.

---

<!-- id: testing/testing-async-code-completablefuture -->
## A11: Testing Async Code -- CompletableFuture, @Async, Scheduled Tasks ★★★

**Direct answer:**

The fundamental problem with testing async code: **the test thread and the code thread are different**. If the test does not wait for the async work to finish, it passes before the code runs -- or fails intermittently depending on thread timing.

**Testing CompletableFuture:**

```java
@Test
void correctAsyncTest() throws Exception {
    CompletableFuture<OrderResult> future =
        asyncOrderService.processOrder(new Order("item-1"));

    // Block until the future completes, with a timeout
    OrderResult result = future.get(5, TimeUnit.SECONDS);

    assertEquals(OrderStatus.COMPLETED, result.getStatus());
}
```

Always use a timeout. `future.get()` without a timeout will hang indefinitely if the async code deadlocks.

**The @Async trap in Spring tests:**

```java
@SpringBootTest
class AsyncTest {
    @Autowired AsyncOrderService asyncOrderService;

    @Test
    void testAsync() {
        CompletableFuture<OrderResult> future = asyncOrderService.processOrder(order);
        OrderResult result = future.get(5, TimeUnit.SECONDS);
        // ...
    }
}
```

**Pitfall**: If `@EnableAsync` is not active in the test context (or the test profile does not include the async configuration), the `@Async` method runs **synchronously** on the calling thread. The test passes, but it is not testing async behavior at all. The `CompletableFuture` is returned already completed.

**How to verify async is actually async:**

```java
@Test
void shouldRunAsynchronously() {
    String testThreadName = Thread.currentThread().getName();

    CompletableFuture<String> future = asyncService.getExecutionThreadName();
    String asyncThreadName = future.get(5, TimeUnit.SECONDS);

    assertNotEquals(testThreadName, asyncThreadName,
        "Method should run on a different thread");
    assertTrue(asyncThreadName.startsWith("async-executor-"),
        "Should use the configured async thread pool");
}
```

**Testing @Scheduled methods:**

Do NOT rely on the scheduler firing during the test. The scheduler's timing is non-deterministic in test environments.

```java
// BAD: waiting for the scheduler
@Test
void badScheduledTest() {
    Thread.sleep(61_000); // hope it fires within 60 seconds
    // fragile, slow, flaky
}

// GOOD: test the method directly, test the schedule separately
@Test
void testScheduledLogic() {
    // Test the business logic
    cleanupService.cleanupExpiredSessions();
    assertEquals(0, sessionRepository.countExpired());
}

@Test
void testScheduleIsConfigured() {
    // Verify the annotation is present with correct cron
    Method method = CleanupService.class.getMethod("cleanupExpiredSessions");
    Scheduled annotation = method.getAnnotation(Scheduled.class);
    assertEquals("0 0 * * * *", annotation.cron());
}
```

**CompletableFuture exception swallowing:**

```java
CompletableFuture<String> future = CompletableFuture.supplyAsync(() -> {
    throw new RuntimeException("Boom!");
});
// If you never call get()/join(), the exception silently disappears
// The test passes. The code is broken.

// Always call get() or join() and handle the exception:
ExecutionException ex = assertThrows(ExecutionException.class,
    () -> future.get(1, TimeUnit.SECONDS));
assertInstanceOf(RuntimeException.class, ex.getCause());
assertEquals("Boom!", ex.getCause().getMessage());
```

**Awaitility -- cleaner async assertions:**

```java
@Test
void withAwaitility() {
    asyncService.startProcessing(order);

    await()
        .atMost(Duration.ofSeconds(5))
        .pollInterval(Duration.ofMillis(100))
        .untilAsserted(() -> {
            Order processed = orderRepository.findById(order.getId()).orElseThrow();
            assertEquals(OrderStatus.COMPLETED, processed.getStatus());
        });
}
```

**Common misconception:** "My async test passes, so the async code works." If the test does not block on the future or use an awaiting mechanism, it tests nothing. A test that exits before async work completes is a no-op.

---

<!-- id: testing/integration-testing-pitfalls-test -->
## A12: Integration Testing Pitfalls -- Test Pollution, Port Conflicts, State Leaks ★★★

**Direct answer:**

Integration test failures caused by infrastructure -- not by bugs -- are the most time-wasting kind of failure. The test passes locally, fails in CI, or fails only when run with other tests.

**Test pollution (order-dependent tests):**

The root cause: one test leaves state behind that another test depends on (or is broken by).

```java
// Test 1 saves "Alice" and does not clean up.
// Test 2 expects an empty repository.
// If Test 1 runs before Test 2, Test 2 fails.
// If Test 2 runs first, it passes.
```

**Fixes:**

```java
// Option 1: Clean up after each test
@AfterEach
void cleanup() {
    userRepository.deleteAll();
}

// Option 2: Use @Transactional (auto-rollback)
@Transactional
@Test
void testSomething() {
    userRepository.save(new User("Alice"));
    // rolled back after test
}

// Option 3: Use unique data per test
@Test
void testWithUniqueData() {
    String uniqueName = "user-" + UUID.randomUUID();
    userRepository.save(new User(uniqueName));
    assertEquals(1, userRepository.findByNameStartingWith("user-" + uniqueName).size());
}
```

**Port conflicts:**

```java
// NEVER use DEFINED_PORT in tests
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
// Two test classes using DEFINED_PORT will fight over port 8080

// ALWAYS use RANDOM_PORT
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SafeTest {
    @LocalServerPort
    int port;

    @Autowired
    TestRestTemplate restTemplate; // auto-configured to use the random port
}
```

**@DirtiesContext cost:**

`@DirtiesContext` destroys the Spring application context after the test. The next test that needs that context must rebuild it from scratch. This is the **nuclear option**.

A context rebuild takes 15-30 seconds. If 50 test classes use `@DirtiesContext`, that is 12-25 extra minutes of build time.

**When @DirtiesContext is justified:**
- A test modifies a singleton bean's state (e.g., changes a cache, reconfigures a connection pool).
- A test changes `@DynamicPropertySource` values that cannot be reset.

**When it is not justified:**
- Database state left behind -- use `@AfterEach` cleanup instead.
- In-memory state in services -- reset it in `@AfterEach` instead.

**Testcontainers singleton pattern leak:**

```java
// Shared container across test classes
abstract class AbstractContainerTest {
    static final PostgreSQLContainer<?> postgres;

    static {
        postgres = new PostgreSQLContainer<>("postgres:15");
        postgres.start(); // started once, reused across all test classes
    }
}
```

Data from `TestClassA` persists into `TestClassB` because they share the same database.

**Fix: use schema-per-test or truncate tables:**

```java
@BeforeEach
void cleanDatabase(@Autowired JdbcTemplate jdbc) {
    jdbc.execute("TRUNCATE TABLE users CASCADE");
    jdbc.execute("TRUNCATE TABLE orders CASCADE");
}

// Or use a library like DatabaseCleaner / spring-test-dbunit
```

**Debugging a flaky test (passes locally, fails in CI 20% of the time):**

1. **Check for test order dependency**: Run tests in random order locally (`mvn -Dsurefire.runOrder=random`). If it fails, you have test pollution.

2. **Check for timing issues**: Async code, `Thread.sleep()` in tests, race conditions. CI machines are slower -- timeouts that work locally may not work in CI.

3. **Check for resource contention**: Port conflicts, file locks, shared temp directories. CI may run multiple builds in parallel.

4. **Check for environment differences**: Time zones, locale, file path separators, available memory, database version.

5. **Reproduce in a loop**:

```bash
for i in {1..50}; do
  mvn test -pl my-module -Dtest=FlakyTest && echo "PASS $i" || echo "FAIL $i"
done
```

6. **Add diagnostic logging**: Print thread names, timestamps, and intermediate state inside the flaky test. The 20% failure rate pattern often reveals a race condition or cleanup issue.

**Common misconception:** "Flaky tests are acceptable -- just rerun CI." Flaky tests erode trust. Developers start ignoring test failures. Eventually a real bug hides behind "oh, that test is flaky." Fix flaky tests immediately or delete them.
