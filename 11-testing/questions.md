# Testing in Java -- Interview Questions

---

<!-- id: testing/junit-5-lifecycle-beforeall-vs-beforeeach -->
## Q1: JUnit 5 Lifecycle -- @BeforeAll vs @BeforeEach, @Nested, Test Instance Lifecycle ★★

Explain the difference between `@BeforeAll` and `@BeforeEach`. What is the default test instance lifecycle, and how does `@TestInstance(Lifecycle.PER_CLASS)` change behavior? How do `@Nested` classes interact with the outer class's lifecycle methods?

Given this code, predict the exact output:

```java
@TestInstance(TestInstance.Lifecycle.PER_METHOD) // default
class LifecycleTest {

    private int counter = 0;

    @BeforeAll
    static void beforeAll() {
        System.out.println("beforeAll");
    }

    @BeforeEach
    void beforeEach() {
        counter++;
        System.out.println("beforeEach, counter=" + counter);
    }

    @Test
    void testA() {
        System.out.println("testA, counter=" + counter);
    }

    @Test
    void testB() {
        System.out.println("testB, counter=" + counter);
    }

    @Nested
    class InnerTest {

        @BeforeEach
        void innerBeforeEach() {
            System.out.println("innerBeforeEach, counter=" + counter);
        }

        @Test
        void testC() {
            System.out.println("testC, counter=" + counter);
        }
    }
}
```

Follow-up: Why must `@BeforeAll` be `static` by default? What happens if you switch to `PER_CLASS`?

---

<!-- id: testing/parameterizedtest-valuesource-csvsource -->
## Q2: @ParameterizedTest -- @ValueSource, @CsvSource, @MethodSource ★★

What is the difference between `@ValueSource`, `@CsvSource`, and `@MethodSource`? When would you use each one? What happens if a `@MethodSource` method is not static?

```java
class ParameterizedTests {

    @ParameterizedTest
    @ValueSource(strings = {"racecar", "madam", ""})
    void testIsPalindrome_valueSource(String word) {
        assertTrue(StringUtils.isPalindrome(word));
    }

    @ParameterizedTest
    @CsvSource({
        "1, 1, 2",
        "2, 3, 5",
        "-1, 1, 0"
    })
    void testAdd_csvSource(int a, int b, int expected) {
        assertEquals(expected, Calculator.add(a, b));
    }

    @ParameterizedTest
    @MethodSource("provideUsers")
    void testUserValidation(User user, boolean expected) {
        assertEquals(expected, validator.isValid(user));
    }

    static Stream<Arguments> provideUsers() {
        return Stream.of(
            Arguments.of(new User("Alice", 25), true),
            Arguments.of(new User("", -1), false),
            Arguments.of(new User(null, 25), false)
        );
    }
}
```

Follow-up: The empty string `""` in the `@ValueSource` -- is that a valid palindrome? What does this reveal about your test design?

---

<!-- id: testing/mockito-fundamentals-mock-vs-spy-vs-stub -->
## Q3: Mockito Fundamentals -- mock vs spy vs stub ★★

What is the actual difference between a mock, a spy, and a stub? Most developers use `mock()` for everything -- when does that break? Show what happens when you spy on a class with side effects in its methods.

```java
class NotificationService {
    private final EmailClient emailClient;

    NotificationService(EmailClient emailClient) {
        this.emailClient = emailClient;
    }

    public boolean sendWelcome(User user) {
        String body = buildWelcomeEmail(user); // expensive, hits template engine
        return emailClient.send(user.getEmail(), body);
    }

    String buildWelcomeEmail(User user) {
        // imagine this calls a template engine, reads files, etc.
        return TemplateEngine.render("welcome", Map.of("name", user.getName()));
    }
}

// Test with spy -- what goes wrong?
@Test
void spyProblem() {
    NotificationService spyService = spy(new NotificationService(mock(EmailClient.class)));

    // Developer wants to stub buildWelcomeEmail, but...
    when(spyService.buildWelcomeEmail(any())).thenReturn("Hello!");
    // ^^^ This CALLS the real method first, then stubs it.
    // The template engine blows up before the stub takes effect.

    spyService.sendWelcome(new User("Alice", "alice@test.com"));
}
```

Follow-up: How do you fix the spy problem above? (Hint: `doReturn(...).when(...)`)

---

<!-- id: testing/mockito-verify-vs-assert-when-does-verify -->
## Q4: Mockito verify vs assert -- When Does verify Add Value? ★★

When does `verify()` actually matter, and when is it just noise? Show a test that verifies but does not assert -- explain why it gives false confidence.

```java
// Useless test -- verifies interaction but proves nothing about correctness
@Test
void uselessVerifyTest() {
    OrderService orderService = new OrderService(mock(PaymentGateway.class), mock(InventoryService.class));

    orderService.placeOrder(new Order("item-1", 2, 29.99));

    verify(mock(PaymentGateway.class)).charge(any(), anyDouble());
    // What did we actually prove?
    // - We didn't check the amount charged
    // - We didn't check if inventory was decremented
    // - We didn't check the return value
    // - The test passes even if charge() is called with wrong amount
}

// Meaningful verify -- behavior matters
@Test
void meaningfulVerifyTest() {
    PaymentGateway gateway = mock(PaymentGateway.class);
    InventoryService inventory = mock(InventoryService.class);
    OrderService orderService = new OrderService(gateway, inventory);

    orderService.placeOrder(new Order("item-1", 2, 29.99));

    verify(gateway).charge("item-1", 59.98);           // exact amount
    verify(inventory).decrement("item-1", 2);           // exact quantity
    verify(gateway, never()).refund(any(), anyDouble()); // no accidental refund
}
```

Follow-up: When is `verifyNoMoreInteractions()` appropriate vs paranoid?

---

<!-- id: testing/argument-captors-argumentcaptor-vs -->
## Q5: Argument Captors -- ArgumentCaptor vs argThat ★★

When should you use `ArgumentCaptor` vs `argThat()`? Show an example of capturing a complex object to inspect its fields.

```java
@Test
void captorExample() {
    EmailService emailService = mock(EmailService.class);
    UserRegistration registration = new UserRegistration(emailService);

    registration.register(new User("Alice", "alice@test.com"));

    ArgumentCaptor<EmailMessage> captor = ArgumentCaptor.forClass(EmailMessage.class);
    verify(emailService).send(captor.capture());

    EmailMessage sentEmail = captor.getValue();
    assertAll(
        () -> assertEquals("alice@test.com", sentEmail.getTo()),
        () -> assertEquals("Welcome!", sentEmail.getSubject()),
        () -> assertThat(sentEmail.getBody(), containsString("Alice"))
    );
}

// Same thing with argThat -- more concise but worse error messages
@Test
void argThatExample() {
    EmailService emailService = mock(EmailService.class);
    UserRegistration registration = new UserRegistration(emailService);

    registration.register(new User("Alice", "alice@test.com"));

    verify(emailService).send(argThat(email ->
        email.getTo().equals("alice@test.com") &&
        email.getSubject().equals("Welcome!")
    ));
    // If this fails, Mockito says "argument(s) are different" with no detail
}
```

Follow-up: What happens if `send()` is called multiple times and you use `captor.getValue()` vs `captor.getAllValues()`?

---

<!-- id: testing/springboottest-vs-webmvctest-vs -->
## Q6: @SpringBootTest vs @WebMvcTest vs @DataJpaTest ★★★

What does each annotation load? Why is using `@SpringBootTest` for every test a problem? What is a "test slice"?

```java
// Loads EVERYTHING -- all beans, all configs, embedded server
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FullBlownTest {
    // Startup time: 15-30 seconds
    // Uses: full integration tests that need the whole context
}

// Loads only web layer -- controllers, filters, advice, MockMvc
@WebMvcTest(UserController.class)
class UserControllerTest {
    @Autowired MockMvc mockMvc;
    @MockBean UserService userService; // must mock dependencies

    @Test
    void shouldReturn200() throws Exception {
        when(userService.findById(1L)).thenReturn(Optional.of(new User("Alice")));

        mockMvc.perform(get("/users/1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Alice"));
    }
    // Startup time: 2-5 seconds
}

// Loads only JPA layer -- repositories, EntityManager, test database
@DataJpaTest
class UserRepositoryTest {
    @Autowired TestEntityManager entityManager;
    @Autowired UserRepository userRepository;

    @Test
    void shouldFindByEmail() {
        entityManager.persist(new User("Alice", "alice@test.com"));
        entityManager.flush();

        Optional<User> found = userRepository.findByEmail("alice@test.com");
        assertTrue(found.isPresent());
    }
    // Startup time: 3-7 seconds
}
```

Follow-up: You have 500 tests. 400 use `@SpringBootTest`. Each takes 20 seconds to start a context. How do you fix the build time?

---

<!-- id: testing/test-doubles-mock-stub-fake-dummy-spy -->
## Q7: Test Doubles -- mock, stub, fake, dummy, spy ★★

What is the difference between all five types of test doubles? When is each appropriate? Show code for each.

```java
// DUMMY -- passed but never used
@Test
void dummyExample() {
    Logger dummyLogger = mock(Logger.class); // never called, just satisfies constructor
    var service = new OrderService(realRepo, dummyLogger);
    // test doesn't care about logging
}

// STUB -- returns canned answers
@Test
void stubExample() {
    Clock stubClock = Clock.fixed(Instant.parse("2024-01-15T10:00:00Z"), ZoneId.of("UTC"));
    var service = new ReportService(stubClock);

    Report report = service.generateDailyReport();

    assertEquals(LocalDate.of(2024, 1, 15), report.getDate());
}

// MOCK -- verifies interactions
@Test
void mockExample() {
    EventPublisher mockPublisher = mock(EventPublisher.class);
    var service = new UserService(realRepo, mockPublisher);

    service.register(new User("Alice"));

    verify(mockPublisher).publish(any(UserRegisteredEvent.class));
}

// FAKE -- working implementation with shortcuts
class FakeUserRepository implements UserRepository {
    private final Map<Long, User> store = new HashMap<>();
    private long sequence = 1;

    @Override
    public User save(User user) {
        user.setId(sequence++);
        store.put(user.getId(), user);
        return user;
    }

    @Override
    public Optional<User> findById(Long id) {
        return Optional.ofNullable(store.get(id));
    }
}

// SPY -- real object with selective overrides
@Test
void spyExample() {
    UserRepository realRepo = new UserRepositoryImpl(dataSource);
    UserRepository spyRepo = spy(realRepo);

    doReturn(Optional.of(new User("Cached"))).when(spyRepo).findById(99L);
    // All other calls go to the real database
}
```

Follow-up: You need to test a service that calls an external payment API. Which test double is best -- and why not a mock?

---

<!-- id: testing/testing-transactional-behavior-auto -->
## Q8: Testing @Transactional Behavior -- Auto-Rollback Pitfalls ★★★

Why do tests annotated with `@Transactional` automatically roll back? When does this hide real bugs?

```java
@SpringBootTest
@Transactional // <-- every test rolls back automatically
class OrderServiceTest {

    @Autowired OrderService orderService;
    @Autowired OrderRepository orderRepository;

    @Test
    void shouldCreateOrder() {
        Order order = orderService.createOrder(new CreateOrderRequest("item-1", 2));

        assertNotNull(order.getId());
        assertEquals("item-1", order.getItemId());
        // Test passes! But...
    }
}

// The bug this hides:
@Service
public class OrderService {
    @Transactional
    public Order createOrder(CreateOrderRequest request) {
        Order order = new Order(request.getItemId(), request.getQuantity());
        orderRepository.save(order);
        // BUG: forgot to call flush() or the entity has
        // a constraint violation that only surfaces on commit
        return order;
    }
}
// In production, this throws ConstraintViolationException on commit.
// In tests, the transaction never commits -- so the test passes.
```

Another hidden bug:

```java
// LazyInitializationException hidden by @Transactional tests
@Entity
public class Order {
    @OneToMany(fetch = FetchType.LAZY)
    private List<OrderItem> items;
}

@Test
@Transactional // keeps session open for entire test
void shouldLoadOrderItems() {
    Order order = orderService.findById(1L);
    int itemCount = order.getItems().size(); // works in test, session is open
    // In production controller (no open session), this throws LazyInitializationException
}
```

Follow-up: How do you write tests that catch these bugs?

---

<!-- id: testing/code-coverage-trap-100-coverage-broken -->
## Q9: Code Coverage Trap -- 100% Coverage, Broken Code ★★

Why can a method have 100% line coverage but still contain a bug? Show a concrete example.

```java
public class PriceCalculator {
    public double calculateDiscount(double price, CustomerType type) {
        double discount;
        if (type == CustomerType.PREMIUM) {
            discount = price * 0.20;
        } else if (type == CustomerType.REGULAR) {
            discount = price * 0.10;
        } else {
            discount = 0;
        }
        return price - discount; // BUG: should return discount, not price - discount
        // Or maybe this IS correct and the method name is misleading
        // Either way, the test below doesn't catch it
    }
}

// 100% line coverage, zero value
@Test
void testDiscount() {
    PriceCalculator calc = new PriceCalculator();
    // Covers every branch!
    calc.calculateDiscount(100.0, CustomerType.PREMIUM);
    calc.calculateDiscount(100.0, CustomerType.REGULAR);
    calc.calculateDiscount(100.0, CustomerType.GUEST);
    // But... no assertions. All lines covered. No bugs caught.
}

// Another variant -- assertions that assert nothing useful
@Test
void testDiscountWithWeakAssertions() {
    PriceCalculator calc = new PriceCalculator();
    double result = calc.calculateDiscount(100.0, CustomerType.PREMIUM);
    assertNotNull(result);    // primitives can't be null
    assertTrue(result >= 0);  // almost always true
    // Coverage: 100%. Bugs found: 0.
}
```

Follow-up: What metric is more meaningful than line coverage? (Hint: mutation testing)

---

<!-- id: testing/tdd-vs-bdd-what-problem-does-each-solve -->
## Q10: TDD vs BDD -- What Problem Does Each Solve? ★★

What is the actual difference between TDD and BDD? When is TDD overkill? Show the Given/When/Then structure.

```java
// TDD style -- test drives the design
// 1. Write a failing test
@Test
void shouldRejectWithdrawalExceedingBalance() {
    Account account = new Account(100.0);
    assertThrows(InsufficientFundsException.class,
        () -> account.withdraw(150.0));
}
// 2. Write minimal code to pass
// 3. Refactor

// BDD style -- specification by example
@Test
@DisplayName("Given an account with $100, when withdrawing $150, then it should reject")
void withdrawalExceedingBalance() {
    // Given
    Account account = new Account(100.0);

    // When / Then
    InsufficientFundsException ex = assertThrows(
        InsufficientFundsException.class,
        () -> account.withdraw(150.0)
    );
    assertEquals("Insufficient funds: balance=$100.00, requested=$150.00", ex.getMessage());
}

// BDD with a framework (Cucumber / JBehave)
// Feature file:
// Feature: Account withdrawal
//   Scenario: Overdraft rejection
//     Given an account with balance of $100
//     When the user withdraws $150
//     Then the withdrawal should be rejected
//     And the balance should remain $100
```

Follow-up: You have a simple CRUD app with no business logic. Is TDD worth it? What about a financial calculation engine?

---

<!-- id: testing/testing-async-code-completablefuture -->
## Q11: Testing Async Code -- CompletableFuture, @Async, Scheduled Tasks ★★★

How do you test asynchronous code in Java? What are the common pitfalls where tests pass but the code is broken?

```java
// The trap: test passes because it doesn't wait for async result
@Service
public class AsyncOrderService {
    @Async
    public CompletableFuture<OrderResult> processOrder(Order order) {
        // runs on a different thread
        OrderResult result = heavyProcessing(order);
        auditLog.record(order, result);
        return CompletableFuture.completedFuture(result);
    }
}

// BROKEN TEST -- passes but doesn't test anything
@Test
void brokenAsyncTest() {
    asyncOrderService.processOrder(new Order("item-1"));
    // test exits immediately
    // async method hasn't even started yet
    // no assertion, no waiting -- test "passes"
}

// CORRECT TEST -- waits for the future
@Test
void correctAsyncTest() throws Exception {
    CompletableFuture<OrderResult> future =
        asyncOrderService.processOrder(new Order("item-1"));

    OrderResult result = future.get(5, TimeUnit.SECONDS); // blocks with timeout

    assertEquals(OrderStatus.COMPLETED, result.getStatus());
    verify(auditLog).record(any(Order.class), eq(result));
}

// Testing @Scheduled methods
@SpringBootTest
class ScheduledTaskTest {

    @SpyBean
    ScheduledCleanupService cleanupService;

    @Test
    void shouldRunCleanupOnSchedule() {
        // DON'T: Thread.sleep(61000) and hope the scheduler fires
        // DO: call the method directly and test its logic
        cleanupService.cleanupExpiredSessions();

        verify(cleanupService).cleanupExpiredSessions();
        // Or better: test the logic, not the scheduling
        assertEquals(0, sessionRepository.countExpired());
    }
}
```

```java
// Tricky: CompletableFuture.supplyAsync exception swallowed
@Test
void exceptionSwallowedTest() {
    CompletableFuture<String> future = CompletableFuture.supplyAsync(() -> {
        throw new RuntimeException("Boom!");
    });
    // If you never call future.get() or future.join(), the exception is lost
    // Test passes. Code is broken.

    // FIX:
    assertThrows(ExecutionException.class, () -> future.get(1, TimeUnit.SECONDS));
}
```

Follow-up: How do you test that an `@Async` method is actually running asynchronously (not just running synchronously in tests because Spring test disables `@EnableAsync`)?

---

<!-- id: testing/integration-testing-pitfalls-test -->
## Q12: Integration Testing Pitfalls -- Test Pollution, Port Conflicts, State Leaks ★★★

What are the most common integration test failures that are caused by test infrastructure, not actual bugs? Show examples of test pollution, port conflicts, and database state leaks.

```java
// TEST POLLUTION -- test order dependency
@SpringBootTest
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PollutedTest {

    @Autowired UserRepository userRepository;

    @Test
    @org.junit.jupiter.api.Order(1)
    void createUser() {
        userRepository.save(new User("Alice"));
        // leaves data behind
    }

    @Test
    @org.junit.jupiter.api.Order(2)
    void countUsers() {
        assertEquals(0, userRepository.count());
        // FAILS because test 1 left data behind
        // But only fails when tests run in this order
    }
}
```

```java
// PORT CONFLICTS -- two test classes fight over the same port
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
// application.properties: server.port=8080
class TestClassA { /* starts server on 8080 */ }

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
class TestClassB { /* also wants 8080 -- FAILS if A is still running */ }

// FIX: use RANDOM_PORT
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FixedTest {
    @LocalServerPort int port; // injected by Spring
}
```

```java
// @DirtiesContext -- the nuclear option
@SpringBootTest
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ExpensiveTest {
    // Destroys and recreates the entire Spring context after EVERY test method
    // 500 tests * 20 seconds context startup = 2.7 hours of waiting
}

// Better: clean up your own mess
@SpringBootTest
class CleanTest {

    @Autowired UserRepository userRepository;

    @AfterEach
    void cleanup() {
        userRepository.deleteAll();
    }

    @Test
    void testSomething() {
        userRepository.save(new User("Alice"));
        // ... test logic
    }
}
```

```java
// DATABASE STATE LEAK with Testcontainers
@Testcontainers
@SpringBootTest
class ContainerTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:15");

    // If you share the container across test classes (singleton pattern),
    // data from one test class leaks into another.
    // Each test class sees the accumulated state of all previous classes.
}
```

Follow-up: You have a flaky test that passes locally but fails in CI 20% of the time. What is your debugging strategy?
