# Spring Framework -- Answers

---

<!-- id: spring-framework/what-problem-does-springs-ioc-container -->
## A1 -- What problem does Spring's IoC container solve? ★★

**Direct answer:** IoC inverts the responsibility for creating and wiring dependencies from the application code to the container. The object no longer decides *which* implementation it gets -- the container decides.

**Why this matters beyond factories:**

A hand-rolled factory still requires the caller to *know about* the factory and ask it for an object. The dependency graph is coded into the application. With Spring's IoC container:

1. **The wiring is external.** You can swap implementations (real vs. mock, prod vs. dev) without touching any business class.
2. **Lifecycle management is centralized.** The container manages singleton scope, eager/lazy initialization, destruction callbacks, and circular references -- things a factory must reimplement per-project.
3. **Cross-cutting concerns (AOP) become transparent.** The container can wrap beans in proxies for transactions, security, caching -- something plain factories cannot do.

```java
// Without IoC -- caller is coupled to concrete class AND factory
OrderService svc = ServiceFactory.createOrderService();

// With IoC -- caller declares a need, container fulfills it
@Service
public class CheckoutService {
    private final OrderService orderService; // interface

    public CheckoutService(OrderService orderService) {
        this.orderService = orderService;  // injected by container
    }
}
```

**Common pitfall:** Candidates say "IoC makes code loosely coupled." Push back: factories also decouple. The real value is *container-managed lifecycle + transparent proxying + externalized configuration*.

---

<!-- id: spring-framework/field-vs-constructor-vs-setter-injection -->
## A2 -- Field vs. constructor vs. setter injection ★★★

**Direct answer:** Prefer **constructor injection**. It is the only style that:

- Allows fields to be `final` (immutable after construction).
- Makes dependencies explicit in the constructor signature.
- Fails fast: if a dependency is missing, the context won't start -- you get an error at startup, not a `NullPointerException` at runtime.
- Works in unit tests without any Spring context (just call `new`).

**Why field injection is dangerous:**

```java
@Service
public class OrderService {
    @Autowired
    private PaymentGateway gateway; // no way to set this without reflection
}
```

- You cannot instantiate `OrderService` in a plain JUnit test without a DI framework or reflection.
- Dependencies are hidden -- you must read the class body, not just the constructor, to know what it needs.
- You cannot make the field `final`, so another developer might accidentally reassign it.

**Setter injection** has a narrow use case: optional or reconfigurable dependencies.

```java
@Service
public class ReportService {
    private final DataSource dataSource;

    // Constructor injection for required dependency
    public ReportService(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    private NotificationService notificationService;

    // Setter injection for optional dependency
    @Autowired(required = false)
    public void setNotificationService(NotificationService ns) {
        this.notificationService = ns;
    }
}
```

**Common pitfall:** Since Spring 4.3 a single-constructor class does not need `@Autowired` on the constructor -- Spring infers it. Candidates often don't know this.

---

<!-- id: spring-framework/complete-bean-lifecycle -->
## A3 -- Complete bean lifecycle ★★★

```mermaid
flowchart TD
    A[Instantiate bean] --> B[Populate properties / DI]
    B --> C[BeanNameAware.setBeanName]
    C --> D[BeanFactoryAware.setBeanFactory]
    D --> E[ApplicationContextAware.setApplicationContext]
    E --> F["BeanPostProcessor.postProcessBeforeInitialization()"]
    F --> G["@PostConstruct ← runs inside BPP via CommonAnnotationBeanPostProcessor"]
    G --> H["InitializingBean.afterPropertiesSet()"]
    H --> I["@Bean(initMethod) / init-method"]
    I --> J["BeanPostProcessor.postProcessAfterInitialization()"]
    J --> K["✅ Bean ready for use"]
    K --> L["@PreDestroy"]
    L --> M["DisposableBean.destroy()"]
    M --> N["@Bean(destroyMethod) / destroy-method"]

    style G fill:#ff9800,color:#fff
    style F fill:#ff9800,color:#fff
    style J fill:#ff9800,color:#fff
```

> **Note:** Orange = BeanPostProcessor hooks. Note: @PostConstruct is invoked BY CommonAnnotationBeanPostProcessor during the before-init BPP phase, not as a separate step.

**Direct answer -- the code prints A, B, C during startup and D, E, F during shutdown, in that exact order.**

**Full lifecycle (order):**

```
1.  BeanDefinition is loaded (XML / annotation scanning / Java config)
2.  Bean is instantiated (constructor call)
3.  Dependencies are injected (setter / field injection)
4.  BeanNameAware.setBeanName()
5.  BeanFactoryAware.setBeanFactory()
6.  ApplicationContextAware.setApplicationContext()
7.  BeanPostProcessor.postProcessBeforeInitialization()   <-- ALL BPPs
      ↳ @PostConstruct is invoked HERE                    <-- prints "A"
        (by CommonAnnotationBeanPostProcessor, which is itself a BPP)
8.  InitializingBean.afterPropertiesSet()                 <-- prints "B"
9.  Custom init-method (@Bean(initMethod="customInit"))   <-- prints "C"
10. BeanPostProcessor.postProcessAfterInitialization()    <-- ALL BPPs
    (This is where AOP proxies are created)
12. Bean is ready for use
    ...
13. @PreDestroy method                                    <-- prints "D"
14. DisposableBean.destroy()                              <-- prints "E"
15. Custom destroy-method                                 <-- prints "F"
```

**Code demonstrating the full lifecycle with a BeanPostProcessor:**

```java
@Component
public class LifecycleBean implements InitializingBean, DisposableBean,
        BeanNameAware, ApplicationContextAware {

    private String beanName;

    public LifecycleBean() {
        System.out.println("1. Constructor");
    }

    @Autowired
    public void setDependency(SomeDependency dep) {
        System.out.println("2. Dependency injected");
    }

    @Override
    public void setBeanName(String name) {
        this.beanName = name;
        System.out.println("3. BeanNameAware.setBeanName()");
    }

    @Override
    public void setApplicationContext(ApplicationContext ctx) {
        System.out.println("4. ApplicationContextAware");
    }

    // BPP.postProcessBeforeInitialization() runs here (step 5)
    // @PostConstruct is invoked DURING this phase by CommonAnnotationBeanPostProcessor (a BPP)

    @PostConstruct
    public void postConstruct() {
        System.out.println("6. @PostConstruct");        // prints "A"
    }

    @Override
    public void afterPropertiesSet() {
        System.out.println("7. InitializingBean");       // prints "B"
    }

    public void customInit() {
        System.out.println("8. @Bean(initMethod)");      // prints "C"
    }

    // BPP.postProcessAfterInitialization() runs here (step 9)
    // AOP proxy wrapping happens HERE

    @PreDestroy
    public void preDestroy() {
        System.out.println("10. @PreDestroy");           // prints "D"
    }

    @Override
    public void destroy() {
        System.out.println("11. DisposableBean");        // prints "E"
    }

    public void customDestroy() {
        System.out.println("12. custom destroy-method"); // prints "F"
    }
}
```

**Why it matters -- raw bean vs. proxy:**

- `BeanPostProcessor.postProcessAfterInitialization()` (step 11) is where `AbstractAutoProxyCreator` wraps beans in AOP proxies. This means **all init callbacks** (`@PostConstruct`, `afterPropertiesSet()`, `customInit()`) run on the **raw** bean, not the proxy.
- If your `@PostConstruct` calls a `@Transactional` method on `this`, the transaction will NOT be active because the proxy does not exist yet:

```java
@Component
public class BrokenSetup {

    @PostConstruct
    public void init() {
        loadCache(); // calls this.loadCache() -- raw bean, NO proxy, NO transaction!
    }

    @Transactional
    public void loadCache() {
        // This runs WITHOUT a transaction when called from @PostConstruct
        List<Item> items = itemRepository.findAll();
    }
}
```

- If you implement both `@PostConstruct` AND `InitializingBean`, `@PostConstruct` fires first.

**Important nuance:** `@PostConstruct` is not a separate lifecycle phase after all BPPs complete their `postProcessBeforeInitialization` calls. It is invoked *by* `CommonAnnotationBeanPostProcessor`, which is itself a `BeanPostProcessor`. During the before-initialization phase, each registered BPP runs in order; when `CommonAnnotationBeanPostProcessor`'s turn comes, it calls `@PostConstruct`. The lifecycle list above shows them as separate numbered steps for clarity of output ordering, but architecturally `@PostConstruct` is part of the BPP before-init phase.

**Common pitfall:** Candidates confuse `BeanFactoryPostProcessor` (modifies bean *definitions* before any bean is created) with `BeanPostProcessor` (modifies bean *instances* after creation). They are completely different extension points.

---

<!-- id: spring-framework/bean-scopes-and-the-prototype-in -->
## A4 -- Bean scopes and the prototype-in-singleton trap ★★

**Direct answer -- standard scopes:**

| Scope | Instances | Lifecycle |
|---|---|---|
| `singleton` (default) | One per ApplicationContext | Created at startup (unless lazy), destroyed at shutdown |
| `prototype` | New instance every `getBean()` | Created on demand, **never destroyed by the container** |
| `request` | One per HTTP request | Web-aware only |
| `session` | One per HTTP session | Web-aware only |
| `application` | One per ServletContext | Web-aware only |
| `websocket` | One per WebSocket session | Web-aware only |

**The prototype-in-singleton trap:**

```java
@Component
@Scope("singleton")
public class SingletonService {
    @Autowired
    private PrototypeBean proto; // injected ONCE at singleton creation
}
```

The `PrototypeBean` is created **once** when the singleton is created and then reused forever. You effectively turned your prototype into a singleton.

**Common pitfall:** Candidates claim "prototype means a new instance for every method call." It means a new instance for every *container lookup* -- and injection is just one lookup.

---

<!-- id: spring-framework/fixing-the-stale-prototype-problem -->
## A5 -- Fixing the stale prototype problem ★★★

**Approach 1: `ObjectFactory` / `ObjectProvider` (recommended)**

```java
@Component
public class SingletonService {
    private final ObjectProvider<PrototypeBean> protoProvider;

    public SingletonService(ObjectProvider<PrototypeBean> protoProvider) {
        this.protoProvider = protoProvider;
    }

    public void doWork() {
        PrototypeBean fresh = protoProvider.getObject(); // new instance each time
    }
}
```

Trade-off: Clean, no AOP magic, testable. Slightly more verbose.

**Approach 2: Scoped proxy (`proxyMode`)**

```java
@Component
@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)
public class PrototypeBean { ... }
```

Now Spring injects a CGLIB proxy. Every method call on the proxy delegates to a *fresh* prototype instance.

Trade-off: Transparent to the caller, but adds proxy overhead, and the "fresh instance per method call" behavior can surprise you -- state set on one call is gone on the next.

**Approach 3: `@Lookup` method injection**

```java
@Component
public abstract class SingletonService {
    @Lookup
    protected abstract PrototypeBean createPrototype();
}
```

Spring overrides the abstract method via CGLIB. Trade-off: requires the class to be non-final and abstract or the method to be non-private.

**Common pitfall:** Using `ApplicationContext.getBean()` directly works but couples your code to the Spring API. Prefer `ObjectProvider`.

---

<!-- id: spring-framework/component-vs-service-vs-repository-vs -->
## A6 -- @Component vs @Service vs @Repository vs @Controller ★

**Direct answer:** Functionally, `@Service` and `@Component` are identical. `@Repository` and `@Controller` are not.

| Annotation | Extra behavior |
|---|---|
| `@Component` | Base stereotype. Registers a bean. Nothing more. |
| `@Service` | Alias for `@Component`. **No** extra behavior. Semantic marker only. |
| `@Repository` | Activates **persistence exception translation** -- platform-specific exceptions (e.g., Hibernate's `ConstraintViolationException`) are translated to Spring's `DataAccessException` hierarchy. |
| `@Controller` | Marks the class as a Spring MVC controller. `DispatcherServlet` only scans for `@Controller` (or `@RestController`) when mapping request handlers. |

**Why it matters:** Swapping `@Service` for `@Component` changes nothing. Swapping `@Repository` for `@Component` silently disables exception translation, so your code now catches vendor-specific exceptions.

**Common pitfall:** Candidates say "they're all the same, just for readability." Wrong for `@Repository` and `@Controller`.

---

<!-- id: spring-framework/jdk-dynamic-proxy-vs-cglib -->
## A7 -- JDK dynamic proxy vs. CGLIB ★★★

**Direct answer:**

| | JDK Dynamic Proxy | CGLIB |
|---|---|---|
| Mechanism | Creates a proxy implementing the **same interfaces** as the target | Creates a **subclass** of the target class |
| Requirement | Target must implement at least one interface | Target class must be **non-final**, methods must be **non-final** |
| Spring default (Boot 2.x+) | Not default anymore | **Default** (`spring.aop.proxy-target-class=true`) |
| Performance | Slightly slower for interface method dispatch | Slightly faster (direct subclass call), but class generation at startup is slower |

**When Spring chooses which:**

- If `proxyTargetClass=true` (Spring Boot default) --> CGLIB always.
- If `proxyTargetClass=false` and the bean implements an interface --> JDK proxy.
- If `proxyTargetClass=false` and the bean has no interface --> CGLIB (no choice).

**JDK proxy limitation:** You can only inject the bean by its *interface* type. If you inject by concrete class, you get a `BeanNotOfRequiredTypeException`.

```java
// This breaks with JDK proxy if PaymentServiceImpl implements PaymentService
@Autowired
private PaymentServiceImpl service; // ERROR: proxy is not a PaymentServiceImpl
```

**CGLIB limitation:** Cannot proxy `final` classes or `final` methods. The proxied methods must be overridable.

**Common pitfall:** Candidates assume Spring always uses JDK proxies. Since Spring Boot 2.0, CGLIB is the default.

---

<!-- id: spring-framework/transactional-self-invocation-bug -->
## A8 -- @Transactional self-invocation bug ★★★

**Direct answer:** The most common cause is **self-invocation** -- calling a `@Transactional` method from *within the same class*. The call bypasses the proxy.

```java
@Service
public class OrderService {

    public void processOrder(Order order) {
        // "this" is the raw bean, NOT the proxy
        this.saveOrder(order); // @Transactional is IGNORED
    }

    @Transactional
    public void saveOrder(Order order) {
        repository.save(order);
        // No transaction wraps this call when invoked via processOrder()
    }
}
```

**Why:** Spring's `@Transactional` works via proxies. External callers go through the proxy, which intercepts the call and starts the transaction. When `processOrder()` calls `this.saveOrder()`, it is a direct Java method call on the raw object -- the proxy is never involved.

**Fixes:**

1. **Refactor:** Move `saveOrder()` to a separate bean so the call goes through the proxy.
2. **Self-inject:** Inject the bean into itself (`@Lazy private OrderService self;`) and call `self.saveOrder()`.
3. **Use AspectJ weaving** instead of proxies (`@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)`). This weaves advice directly into the bytecode, so self-invocation works.

**Other causes of silent @Transactional failure:**
- Method is not `public` (CGLIB proxy can only intercept public/protected, but Spring's `TransactionInterceptor` checks for public).
- The class is not a Spring-managed bean.
- The exception type is checked and not listed in `rollbackFor`.

---

<!-- id: spring-framework/rollback-behavior-with-checked-exceptions -->
## A9 -- Rollback behavior with checked exceptions ★★

**Direct answer: No, the database insert will NOT be rolled back.** The order is committed to the database even though `sendConfirmation()` threw `MessagingException`.

**Why:** Spring defaults to rolling back only on `RuntimeException` and `Error`, not on checked exceptions. `MessagingException` is a checked exception, so Spring commits the transaction.

**The design rationale:** This follows the EJB convention. Checked exceptions in Java are intended for *recoverable* business conditions (e.g., `InsufficientFundsException`), where you might want to commit partial work. Unchecked exceptions signal *programming errors* where rollback is the safe default.

**The fix:**

```java
// Option 1: Roll back on specific checked exception
@Transactional(rollbackFor = MessagingException.class)
public void placeOrder(Order order) throws MessagingException {
    orderRepository.save(order);
    emailService.sendConfirmation(order); // now triggers rollback
}

// Option 2: Roll back on ALL exceptions (common team convention)
@Transactional(rollbackFor = Exception.class)
public void placeOrder(Order order) throws MessagingException {
    orderRepository.save(order);
    emailService.sendConfirmation(order);
}

// Option 3: Prevent rollback on specific unchecked exception
@Transactional(noRollbackFor = SomeRuntimeException.class)
public void processOrder(Order order) { ... }
```

**Production gotcha -- silently committed corrupt data:**

```java
@Transactional  // default: no rollback for checked exceptions!
public void transferFunds(Account from, Account to, BigDecimal amount)
        throws InsufficientFundsException {  // checked exception

    from.debit(amount);
    accountRepository.save(from);  // committed!

    if (to.isFrozen()) {
        throw new InsufficientFundsException("Account frozen");
        // Money debited from 'from' but never credited to 'to'
        // Transaction COMMITS because InsufficientFundsException is checked
    }
    to.credit(amount);
    accountRepository.save(to);
}
```

**Common pitfall:** This is one of the most common Spring bugs in production. Many teams adopt a blanket rule: always use `@Transactional(rollbackFor = Exception.class)` and opt out explicitly with `noRollbackFor` when needed.

---

<!-- id: spring-framework/required-vs-requires-new-vs-nested-and -->
## A10 -- REQUIRED vs. REQUIRES_NEW vs. NESTED, and isolation levels ★★★

**Direct answer -- propagation levels:**

| Propagation | Behavior |
|---|---|
| `REQUIRED` (default) | Join the existing transaction if one exists; otherwise create a new one |
| `REQUIRES_NEW` | Always suspend the current transaction and create a *brand new, independent* transaction |
| `NESTED` | Execute within a *savepoint* of the current transaction; if no transaction exists, behave like `REQUIRED` |

### REQUIRED -- when to use, when it goes wrong

**Good scenario:** Multiple service calls that must all succeed or all fail together.

```java
@Transactional // REQUIRED
public void checkout(Cart cart) {
    orderService.createOrder(cart);       // joins this transaction
    paymentService.charge(cart);          // joins this transaction
    // If charge() fails, createOrder() is also rolled back. Correct.
}
```

**Problem scenario:** You want to log an error even if the main transaction rolls back -- but `REQUIRED` means the log is in the same transaction and also rolls back.

### REQUIRES_NEW -- when to use, when it goes wrong

**Good scenario -- audit logging that must survive a rollback:**

```java
@Service
public class TransferService {

    @Transactional // REQUIRED (default)
    public void transfer(Account from, Account to, BigDecimal amount) {
        from.debit(amount);
        to.credit(amount);
        auditService.logTransfer(from, to, amount);
    }
}

@Service
public class AuditService {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logTransfer(Account from, Account to, BigDecimal amount) {
        auditRepo.save(new AuditEntry(...));
        // Commits independently -- survives even if transfer() rolls back
    }
}
```

**Problem -- deadlock:**

If the outer transaction holds a database lock on a row, and the `REQUIRES_NEW` inner transaction tries to lock the same row, the inner blocks waiting for the outer, which blocks waiting for the inner to return. Result: **deadlock**. Each `REQUIRES_NEW` also acquires its own DB connection from the pool, so overuse can exhaust the connection pool.

### NESTED -- when to use, when it goes wrong

**Good scenario -- partial rollback with retry:**

```java
@Service
public class BatchProcessor {

    @Transactional
    public void processBatch(List<Item> items) {
        for (Item item : items) {
            try {
                itemService.processItem(item); // NESTED savepoint
            } catch (Exception e) {
                // Savepoint rolls back, but outer transaction continues
                log.warn("Skipping item {}: {}", item.getId(), e.getMessage());
            }
        }
        // Remaining items commit together
    }
}

@Service
public class ItemService {
    @Transactional(propagation = Propagation.NESTED)
    public void processItem(Item item) {
        // If this fails, only THIS savepoint rolls back
        // The outer batch transaction continues with the next item
        itemRepository.save(transform(item));
    }
}
```

**Problem:** `NESTED` requires JDBC savepoint support. Not all databases or JPA providers support it. Spring's `JpaTransactionManager` supports it, but `JtaTransactionManager` does not. If savepoints are unsupported, you get a `NestedTransactionNotSupportedException`.

**Key distinction:**
- `REQUIRES_NEW`: inner transaction is **completely independent**. If the outer rolls back, the inner is already committed.
- `NESTED`: inner transaction is a **savepoint within the outer**. If the outer rolls back, the nested savepoint is also rolled back.

---

### Transaction isolation levels

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read |
|---|---|---|---|
| `READ_UNCOMMITTED` | Possible | Possible | Possible |
| `READ_COMMITTED` | Prevented | Possible | Possible |
| `REPEATABLE_READ` | Prevented | Prevented | Possible |
| `SERIALIZABLE` | Prevented | Prevented | Prevented |
| `DEFAULT` | Uses the database's default (usually `READ_COMMITTED`) |

```java
@Transactional(isolation = Isolation.REPEATABLE_READ)
public BigDecimal calculateAccountBalance(Long accountId) {
    // Multiple reads of the same row will return the same value
    // even if another transaction modifies it concurrently
    BigDecimal debits = transactionRepo.sumDebits(accountId);
    BigDecimal credits = transactionRepo.sumCredits(accountId);
    return credits.subtract(debits);
}

@Transactional(isolation = Isolation.READ_COMMITTED)
public void transferFunds(Account from, Account to, BigDecimal amount) {
    // Default for most databases (PostgreSQL, Oracle, SQL Server)
    // Sees only committed data, but a re-read may return different values
}
```

**Anomalies explained:**
- **Dirty read:** Reading uncommitted data from another transaction. That transaction might roll back, so you read data that never existed.
- **Non-repeatable read:** Reading the same row twice in the same transaction returns different values because another transaction committed an update in between.
- **Phantom read:** Re-executing a range query returns new rows because another transaction inserted rows that match the query's `WHERE` clause.

**Common pitfall:** Spring's `@Transactional(isolation = ...)` sets the isolation level on the **JDBC connection**. If you use JTA or a connection pool that shares connections across transactions, the isolation setting may be ignored or cause unexpected behavior. Most teams leave `DEFAULT` and let the DBA configure database-level isolation.

---

<!-- id: spring-framework/spring-boot-auto-configuration -->
## A11 -- Spring Boot auto-configuration ★★

**Direct answer -- the chain:**

```
@SpringBootApplication
  = @SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan

@EnableAutoConfiguration
  --> imports AutoConfigurationImportSelector

AutoConfigurationImportSelector
  --> reads META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
      (or META-INF/spring.factories in Boot 2.x)
  --> gets a list of @AutoConfiguration classes

Each @AutoConfiguration class
  --> uses @Conditional annotations to decide whether to activate:
      @ConditionalOnClass, @ConditionalOnMissingBean, @ConditionalOnProperty, etc.
```

**Example:**

```java
@AutoConfiguration
@ConditionalOnClass(DataSource.class)                 // only if DataSource is on the classpath
@ConditionalOnMissingBean(DataSource.class)           // only if user hasn't defined their own
@EnableConfigurationProperties(DataSourceProperties.class)
public class DataSourceAutoConfiguration {

    @Bean
    public DataSource dataSource(DataSourceProperties props) {
        return DataSourceBuilder.create()
            .url(props.getUrl())
            .username(props.getUsername())
            .build();
    }
}
```

**Key insight:** Auto-configuration is *back-off* by design. If you define your own `DataSource` bean, the auto-configured one vanishes (`@ConditionalOnMissingBean`).

**Debugging tip:** Run the application with `--debug` or set `logging.level.org.springframework.boot.autoconfigure=DEBUG` to see the auto-configuration report (positive matches, negative matches, exclusions).

**Common pitfall:** Candidates say "Spring Boot scans the classpath." It does not scan arbitrarily -- it reads a *specific file* listing auto-configuration classes. Only classes listed there are considered.

---

<!-- id: spring-framework/spring-security-filter-chain -->
## A12 -- Spring Security filter chain ★★★

**Direct answer -- request flow:**

```
Client
  |
  v
[DelegatingFilterProxy]           -- Servlet filter, delegates to Spring-managed bean
  |
  v
[FilterChainProxy]                -- The "springSecurityFilterChain" bean
  |
  v
[SecurityFilterChain]             -- Matches by URL pattern, holds ordered filter list
  |
  v  (filters executed in order)
  |
  +-- DisableEncodeUrlFilter
  +-- WebAsyncManagerIntegrationFilter
  +-- SecurityContextPersistenceFilter  -- loads SecurityContext (from session, etc.)
  +-- HeaderWriterFilter
  +-- CsrfFilter
  +-- LogoutFilter
  +-- UsernamePasswordAuthenticationFilter  <-- AUTHENTICATION happens here
  +-- DefaultLoginPageGeneratingFilter
  +-- BasicAuthenticationFilter
  +-- RequestCacheAwareFilter
  +-- SecurityContextHolderAwareRequestFilter
  +-- AnonymousAuthenticationFilter
  +-- SessionManagementFilter
  +-- ExceptionTranslationFilter       <-- catches AuthenticationException / AccessDeniedException
  +-- AuthorizationFilter              <-- AUTHORIZATION happens here (was FilterSecurityInterceptor)
  |
  v
[DispatcherServlet / Controller]
```

**Authentication vs. Authorization:**
- **Authentication** (who are you?) happens mid-chain: `UsernamePasswordAuthenticationFilter` or `BasicAuthenticationFilter` etc. These set the `Authentication` object in `SecurityContextHolder`.
- **Authorization** (are you allowed?) happens at the **end** of the filter chain via `AuthorizationFilter`, which checks `@PreAuthorize`, URL patterns, etc.

**Inserting a custom filter:**

```java
@Bean
public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http
        .addFilterBefore(new JwtTokenFilter(), UsernamePasswordAuthenticationFilter.class)
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/public/**").permitAll()
            .anyRequest().authenticated()
        );
    return http.build();
}
```

**Common pitfall:** `ExceptionTranslationFilter` only catches exceptions thrown by filters *after* it. If your custom filter is placed before it and throws, the exception goes straight to the servlet container unhandled.

---

<!-- id: spring-framework/spring-mvc-request-lifecycle -->
## A13 -- Spring MVC request lifecycle ★★

**Direct answer -- full path:**

```
1. Servlet container receives HTTP request
2. DispatcherServlet.doDispatch() is called
3. HandlerMapping finds the right handler (controller method)
   -- e.g., RequestMappingHandlerMapping matches @RequestMapping annotations
4. HandlerAdapter is selected (RequestMappingHandlerAdapter for @Controller methods)
5. HandlerInterceptor.preHandle() is called (all interceptors, in order)
6. Controller method is invoked
   -- argument resolvers parse @RequestBody, @PathVariable, etc.
   -- method executes, returns a value
7. HandlerInterceptor.postHandle() is called (all interceptors, reverse order)
8. ViewResolver resolves the view name to a View (Thymeleaf, JSP, etc.)
9. View.render() writes the response
10. HandlerInterceptor.afterCompletion() is called
11. Response is sent to the client
```

**@RestController short-circuit:**

`@RestController` = `@Controller` + `@ResponseBody`. When `@ResponseBody` is present, Spring skips steps 8-9 entirely. Instead, `HttpMessageConverter` serializes the return value (usually to JSON via Jackson) and writes it directly to the HTTP response body. No view resolution occurs.

```java
@RestController
public class ApiController {
    @GetMapping("/users/{id}")
    public User getUser(@PathVariable Long id) {
        return userService.findById(id); // serialized to JSON, no view resolver
    }
}

@Controller
public class WebController {
    @GetMapping("/users/{id}")
    public String getUser(@PathVariable Long id, Model model) {
        model.addAttribute("user", userService.findById(id));
        return "user-detail"; // view name -> ViewResolver -> rendered HTML
    }
}
```

**Common pitfall:** Candidates say `@RestController` "returns JSON." It returns whatever the content negotiation and `HttpMessageConverter` produce. If the client sends `Accept: application/xml` and Jackson XML is on the classpath, it returns XML.

---

<!-- id: spring-framework/requestbody-vs-requestparam-vs -->
## A14 -- @RequestBody vs @RequestParam vs @PathVariable ★

**Direct answer:**

| Annotation | Source | Typical use |
|---|---|---|
| `@PathVariable` | URL path segment (`/users/{id}`) | RESTful resource identifiers |
| `@RequestParam` | Query string (`?name=John`) or form data | Filtering, pagination, simple inputs |
| `@RequestBody` | HTTP request body (JSON, XML) | Complex objects in POST/PUT |

```java
@PostMapping("/users/{id}/orders")
public Order createOrder(
    @PathVariable Long id,                    // from: /users/42/orders
    @RequestParam(defaultValue = "false") boolean rush,  // from: ?rush=true
    @RequestBody OrderRequest request         // from: JSON body
) { ... }
```

**Missing @RequestParam behavior:**

- By default, `@RequestParam` is **required**. If missing, Spring throws `MissingServletRequestParameterException` (400 Bad Request).
- Use `required = false` or `defaultValue` to make it optional:

```java
@RequestParam(required = false) String filter         // null if missing
@RequestParam(defaultValue = "10") int pageSize       // 10 if missing
```

**Common pitfall:** `@RequestBody` reads the input stream once. You cannot use it twice in the same handler method, and you cannot combine it with form-encoded `@RequestParam` in a POST (they both read the body).

---

<!-- id: spring-framework/circular-dependencies -->
## A15 -- Circular dependencies ★★

**Direct answer:**

**Setter/field injection -- Spring CAN resolve it (but it's discouraged):**

Spring uses a **three-level cache** to resolve circular dependencies between singleton beans:

1. `singletonObjects` -- fully initialized beans.
2. `earlySingletonObjects` -- partially initialized beans (early references).
3. `singletonFactories` -- factory lambdas that produce early references.

When Bean A depends on Bean B and Bean B depends on Bean A (both singletons, both using setter injection):

1. Spring starts creating A, puts a factory for A in the L3 cache.
2. Spring discovers A needs B, starts creating B.
3. B needs A. Spring finds A's factory in L3, calls it, gets an early reference to A (not yet fully initialized), puts it in L2.
4. B finishes initialization with A's early reference.
5. A finishes initialization with the fully initialized B.

**Constructor injection -- Spring CANNOT resolve it:**

```java
@Component
public class A {
    public A(B b) { } // needs B to exist before A can be constructed
}

@Component
public class B {
    public B(A a) { } // needs A to exist before B can be constructed
}
// Result: BeanCurrentlyInCreationException
```

With constructors, the bean does not exist until the constructor finishes, so there is no "early reference" to give.

**Recent Spring versions (6.x / Boot 3.x):**

Circular dependency resolution via early references is **not allowed by default** (`spring.main.allow-circular-references=false`). Spring now fails fast with a clear error message. The rationale: circular dependencies are a design smell indicating tightly coupled classes. The fix is to redesign (extract a shared dependency, use events, use `@Lazy` on one leg of the cycle).

```java
// Quick escape hatch (not recommended for production)
@Component
public class A {
    public A(@Lazy B b) { } // Spring injects a lazy proxy; breaks the cycle
}
```

**Common pitfall:** Candidates say "Spring handles circular dependencies automatically." It does only for setter-injected singletons, it cannot for constructor injection, and modern Spring disables even the setter-injection workaround by default.

---

<!-- id: spring-framework/profiles-and-conditional-beans -->
## A16 -- Profiles and conditional beans ★★

**Direct answer:**

**Spring profiles** let you tag beans and configuration so they activate only in specific environments.

```java
@Configuration
@Profile("dev")
public class DevDataSourceConfig {
    @Bean
    public DataSource dataSource() {
        return new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).build();
    }
}
```

Activate via: `spring.profiles.active=dev` (property, env var, or programmatic).

**@Conditional without @Profile:**

```java
@Configuration
public class CacheConfig {

    @Bean
    @ConditionalOnProperty(name = "app.cache.enabled", havingValue = "true")
    public CacheManager cacheManager() {
        return new ConcurrentMapCacheManager("orders");
    }

    @Bean
    @ConditionalOnMissingBean(CacheManager.class)
    public CacheManager noOpCacheManager() {
        return new NoOpCacheManager();
    }
}
```

**When to prefer `@ConditionalOnProperty` over `@Profile`:**

- **`@Profile`** is coarse-grained: dev/staging/prod. It toggles entire configuration classes.
- **`@ConditionalOnProperty`** is fine-grained: toggle individual features (`app.feature.newCheckout=true`) independently of the environment. A production environment might have some features toggled on and others off.

You can combine them: a bean that only activates in production AND when a specific feature flag is true.

```java
@Bean
@Profile("prod")
@ConditionalOnProperty(name = "feature.premium-support", havingValue = "true")
public PremiumSupportService premiumSupportService() { ... }
```

**Common pitfall:** `@Profile("!dev")` means "active when 'dev' is NOT the active profile" -- but if no profile is active at all, it still matches, which surprises people.

---

<!-- id: spring-framework/controlleradvice-and-exceptionhandler -->
## A17 -- @ControllerAdvice and @ExceptionHandler ★★

**Direct answer:**

`@ControllerAdvice` is a specialization of `@Component` that lets you define **global** exception handlers, model attributes, and binder customizations across all controllers.

`@ExceptionHandler` annotates a method that handles a specific exception type.

```java
// Global exception handler
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(EntityNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public ErrorResponse handleNotFound(EntityNotFoundException ex) {
        return new ErrorResponse("NOT_FOUND", ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponse handleValidation(MethodArgumentNotValidException ex) {
        List<String> errors = ex.getBindingResult().getFieldErrors().stream()
            .map(e -> e.getField() + ": " + e.getDefaultMessage())
            .toList();
        return new ErrorResponse("VALIDATION_FAILED", errors.toString());
    }

    @ExceptionHandler(Exception.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    public ErrorResponse handleGeneric(Exception ex) {
        return new ErrorResponse("INTERNAL_ERROR", "Something went wrong");
    }
}
```

**Resolution order:**

1. Spring first looks for an `@ExceptionHandler` **in the controller that threw the exception** (local handler).
2. If none matches, Spring looks in `@ControllerAdvice` classes (global handlers).
3. Among multiple `@ControllerAdvice` classes, `@Order` / `Ordered` determines priority (lower value = higher priority).
4. Among multiple `@ExceptionHandler` methods within the same class, the most *specific* exception type wins.

**Key behavior:** A **local** `@ExceptionHandler` in the controller always takes precedence over a global one in `@ControllerAdvice`, even if the global one is more specific.

```java
@RestController
public class OrderController {

    // This wins over any @ControllerAdvice handler for RuntimeException
    @ExceptionHandler(RuntimeException.class)
    public ErrorResponse handleLocally(RuntimeException ex) {
        return new ErrorResponse("ORDER_ERROR", ex.getMessage());
    }
}
```

**`@RestControllerAdvice` vs `@ControllerAdvice`:**
`@RestControllerAdvice` = `@ControllerAdvice` + `@ResponseBody`. Response is serialized to JSON/XML automatically instead of going through a view resolver.

**Scoping `@ControllerAdvice`:**

```java
@ControllerAdvice(basePackages = "com.example.api")       // only controllers in this package
@ControllerAdvice(assignableTypes = {ApiController.class}) // only specific controllers
@ControllerAdvice(annotations = RestController.class)      // only @RestController classes
```

**Common pitfall:** A catch-all `@ExceptionHandler(Exception.class)` in a `@ControllerAdvice` will swallow everything, including Spring's own exceptions (like `HttpRequestMethodNotSupportedException`). This can mask 405/415/406 errors and return a generic 500 instead. Be specific with exception types, or re-throw Spring exceptions you don't want to handle.

---

<!-- id: spring-framework/spring-data-jpa-derived-queries-query -->
## A18 -- Spring Data JPA: derived queries, @Query, projections ★★

**Direct answer:**

Spring Data JPA parses method names and generates JPQL (then SQL) automatically. The method `findByStatusAndCreatedDateAfter(Status status, LocalDate date)` generates:

```sql
SELECT o FROM Order o WHERE o.status = ?1 AND o.createdDate > ?2
```

Which translates to SQL roughly like:

```sql
SELECT * FROM orders WHERE status = ? AND created_date > ?
```

The parser follows a convention: `findBy` + property names + operator keywords (`And`, `Or`, `After`, `Before`, `Like`, `In`, `Between`, `OrderBy`, etc.).

**When derived methods break down:**

```java
// This works but the name is absurd:
List<Order> findByStatusAndCustomerAddressCityAndTotalAmountGreaterThanOrderByCreatedDateDesc(
    Status status, String city, BigDecimal min);

// Use @Query instead:
@Query("SELECT o FROM Order o WHERE o.status = :status " +
       "AND o.customer.address.city = :city " +
       "AND o.totalAmount > :min ORDER BY o.createdDate DESC")
List<Order> findFilteredOrders(@Param("status") Status status,
                               @Param("city") String city,
                               @Param("min") BigDecimal min);
```

**Rule of thumb:** If the derived method name exceeds ~3 property conditions, switch to `@Query` for readability.

**@Query gotchas:**

```java
// JPQL (entity-based) -- default
@Query("SELECT o FROM Order o WHERE o.customer.email = :email")
List<Order> findByCustomerEmail(@Param("email") String email);

// Native SQL -- use nativeQuery = true
@Query(value = "SELECT * FROM orders WHERE customer_email = :email", nativeQuery = true)
List<Order> findByCustomerEmailNative(@Param("email") String email);

// Modifying queries MUST be annotated with @Modifying
@Modifying
@Query("UPDATE Order o SET o.status = :status WHERE o.id = :id")
int updateStatus(@Param("id") Long id, @Param("status") Status status);
// Forgetting @Modifying gives: "Not supported for DML operations"
```

**Projection gotchas and N+1:**

```java
// Interface-based projection (closed)
public interface OrderSummary {
    Long getId();
    Status getStatus();
    String getCustomerName(); // Spring generates a JOIN only for this
}

// Dynamic projection
<T> List<T> findByStatus(Status status, Class<T> type);

// Usage:
List<OrderSummary> summaries = orderRepo.findByStatus(ACTIVE, OrderSummary.class);
```

**N+1 problem with projections:** If `OrderSummary.getCustomerName()` triggers a lazy-loaded association, Spring Data executes 1 query for orders + N queries for each customer. Fix with `@EntityGraph` or a JPQL `JOIN FETCH`:

```java
@Query("SELECT o FROM Order o JOIN FETCH o.customer WHERE o.status = :status")
List<Order> findByStatusWithCustomer(@Param("status") Status status);

// Or using @EntityGraph
@EntityGraph(attributePaths = {"customer"})
List<Order> findByStatus(Status status);
```

**Common pitfall:** Candidates use `findAll()` and filter in Java instead of writing a proper query. This loads the entire table into memory. Always push filtering to the database.

---

<!-- id: spring-framework/cacheable-proxy-trap-spel-keys-eviction -->
## A19 -- @Cacheable: proxy trap, SpEL keys, eviction ★★

**Direct answer:** The code has the same proxy trap as `@Transactional`. `getProductWithFallback()` calls `this.getProduct(id)` -- a direct method call that bypasses the Spring proxy. The `@Cacheable` annotation is never intercepted, so the cache is never consulted.

**How @Cacheable works:**

Spring creates a proxy around the bean. When an external caller invokes a `@Cacheable` method, the proxy:
1. Computes the cache key (from method parameters by default).
2. Checks the cache. If a hit, returns the cached value without calling the method.
3. If a miss, calls the method, caches the result, and returns it.

**Fix the proxy trap:**

```java
// Option 1: Extract to a separate bean (recommended)
@Service
public class ProductService {
    private final ProductCacheService cacheService;

    public Product getProductWithFallback(Long id) {
        try {
            return cacheService.getProduct(id); // goes through proxy
        } catch (Exception e) {
            return DEFAULT_PRODUCT;
        }
    }
}

@Service
public class ProductCacheService {
    @Cacheable("products")
    public Product getProduct(Long id) {
        return productRepository.findById(id).orElseThrow();
    }
}

// Option 2: Self-injection (same pattern as @Transactional)
@Service
public class ProductService {
    @Lazy @Autowired private ProductService self;

    @Cacheable("products")
    public Product getProduct(Long id) {
        return productRepository.findById(id).orElseThrow();
    }

    public Product getProductWithFallback(Long id) {
        try {
            return self.getProduct(id); // goes through proxy
        } catch (Exception e) {
            return DEFAULT_PRODUCT;
        }
    }
}
```

**SpEL in cache keys:**

```java
// Default key: all method parameters
@Cacheable("products")
public Product getProduct(Long id) { ... }
// key = id

// Custom key with SpEL
@Cacheable(value = "products", key = "#id")
public Product getProduct(Long id, boolean includeReviews) { ... }
// Danger: ignores includeReviews -- cache returns stale data for different flag values

// Composite key
@Cacheable(value = "products", key = "#id + '-' + #includeReviews")
public Product getProduct(Long id, boolean includeReviews) { ... }

// Using root object
@Cacheable(value = "products", key = "#root.methodName + #id")
public Product getProduct(Long id) { ... }
```

**Conditional caching:**

```java
// Only cache if result is not null
@Cacheable(value = "products", unless = "#result == null")
public Product findProduct(Long id) { ... }

// Only check cache for IDs > 0
@Cacheable(value = "products", condition = "#id > 0")
public Product getProduct(Long id) { ... }
```

**Cache eviction strategies:**

```java
// Evict single entry
@CacheEvict(value = "products", key = "#product.id")
public void updateProduct(Product product) { ... }

// Evict ALL entries in the cache
@CacheEvict(value = "products", allEntries = true)
public void refreshAllProducts() { ... }

// Cache put -- always call the method and update the cache
@CachePut(value = "products", key = "#product.id")
public Product updateProduct(Product product) {
    return productRepository.save(product);  // returns updated value, caches it
}

// Multiple cache operations
@Caching(
    evict = { @CacheEvict(value = "productList", allEntries = true) },
    put   = { @CachePut(value = "products", key = "#product.id") }
)
public Product updateProduct(Product product) { ... }
```

**Common pitfall:** `@Cacheable` caches the **return value** as-is. If you cache a mutable object and the caller modifies it, the cached copy is also modified (they are the same object in memory). Use immutable DTOs or configure the cache to serialize/copy entries.

---

<!-- id: spring-framework/async-proxy-trap-executor-config-return -->
## A20 -- @Async: proxy trap, executor config, return types ★★★

**Direct answer:** This is the same proxy trap as `@Transactional` and `@Cacheable`. `notifyUser()` calls `this.sendEmail(user)` -- a direct method call on the raw bean that bypasses the proxy. `@Async` is never intercepted, so the method runs synchronously on the caller's thread.

**How @Async works:**

Like `@Transactional`, Spring creates a proxy. When an external caller invokes an `@Async` method, the proxy:
1. Wraps the method call in a `Runnable` or `Callable`.
2. Submits it to a `TaskExecutor` (thread pool).
3. Returns immediately (or returns a `Future`/`CompletableFuture` placeholder).

**Prerequisites -- `@EnableAsync`:**

```java
@Configuration
@EnableAsync
public class AsyncConfig {
    // Without @EnableAsync, @Async annotations are silently ignored!
}
```

**Fix the proxy trap:**

```java
// Option 1: Move async methods to a separate bean (recommended)
@Service
public class NotificationService {
    private final AsyncNotificationSender sender;

    public void notifyUser(User user) {
        sender.sendEmail(user);  // goes through proxy -- async!
        sender.sendSms(user);    // goes through proxy -- async!
    }
}

@Service
public class AsyncNotificationSender {
    @Async
    public CompletableFuture<Boolean> sendEmail(User user) { ... }

    @Async
    public void sendSms(User user) { ... }
}

// Option 2: Self-injection
@Service
public class NotificationService {
    @Lazy @Autowired private NotificationService self;

    public void notifyUser(User user) {
        self.sendEmail(user);  // goes through proxy
        self.sendSms(user);
    }

    @Async
    public CompletableFuture<Boolean> sendEmail(User user) { ... }

    @Async
    public void sendSms(User user) { ... }
}
```

**Valid return types for @Async methods:**

```java
// 1. void -- fire and forget (exceptions are lost unless you configure an AsyncUncaughtExceptionHandler)
@Async
public void sendEmail(User user) { ... }

// 2. Future<T> -- caller can check result later
@Async
public Future<Boolean> sendEmail(User user) {
    // ...
    return new AsyncResult<>(true);
}

// 3. CompletableFuture<T> -- preferred, supports chaining
@Async
public CompletableFuture<Boolean> sendEmail(User user) {
    // ...
    return CompletableFuture.completedFuture(true);
}

// 4. ListenableFuture<T> -- deprecated in Spring 6, use CompletableFuture
```

**Executor configuration:**

```java
@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {

    @Override
    public Executor getAsyncExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(5);
        executor.setMaxPoolSize(20);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("async-");
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) ->
            log.error("Async method {} threw exception: {}", method.getName(), ex.getMessage());
    }
}

// Or use a named executor per method:
@Bean("emailExecutor")
public Executor emailExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(5);
    executor.setThreadNamePrefix("email-");
    executor.initialize();
    return executor;
}

@Async("emailExecutor")  // uses the named executor
public void sendEmail(User user) { ... }
```

**Common pitfall:** Without a custom executor, **plain Spring** (without Boot) uses a `SimpleAsyncTaskExecutor` by default, which creates a **new thread for every task** (no pooling). However, **Spring Boot 2.1+** auto-configures a `ThreadPoolTaskExecutor` via `TaskExecutionAutoConfiguration` with defaults: core pool size 8, unlimited max pool size, and queue capacity 100. While this is a reasonable starting point, you should still tune these values for production workloads -- the unlimited max pool size combined with a bounded queue means the pool can grow unchecked once the queue fills up.

**Another pitfall:** Exceptions in `void` `@Async` methods are **silently swallowed** unless you configure an `AsyncUncaughtExceptionHandler`. This is a frequent source of "ghost" bugs where failures go completely unnoticed.

---

<!-- id: spring-framework/spring-webflux-mono-flux-and-blocking -->
## A21 -- Spring WebFlux: Mono, Flux, and blocking pitfalls ★★

**Direct answer:**

| Type | Description |
|---|---|
| `Mono<T>` | A reactive publisher that emits **0 or 1** element, then completes |
| `Flux<T>` | A reactive publisher that emits **0 to N** elements, then completes |

Both are from Project Reactor, the reactive library Spring WebFlux is built on. They are lazy -- nothing happens until someone subscribes.

**What is wrong with the code:** Calling `.block()` on a reactive pipeline **blocks the calling thread**, defeating the entire purpose of reactive programming. In a WebFlux application running on Netty, there are very few event-loop threads (typically equal to CPU cores). Blocking one of them stalls all requests on that thread. Under load, this causes **thread starvation and application hangs**.

**The fix:**

```java
@RestController
public class UserController {

    private final ReactiveUserRepository userRepository; // returns Mono/Flux

    @GetMapping("/user/{id}")
    public Mono<User> getUser(@PathVariable Long id) {
        // Correct: return the reactive pipeline, never block
        return userRepository.findById(id);
    }

    @GetMapping("/users")
    public Flux<User> getAllUsers() {
        return userRepository.findAll();
    }

    // Composing reactive pipelines:
    @GetMapping("/user/{id}/orders")
    public Flux<Order> getUserOrders(@PathVariable Long id) {
        return userRepository.findById(id)
            .flatMapMany(user -> orderRepository.findByUserId(user.getId()));
    }

    // Error handling in reactive pipelines:
    @GetMapping("/user/{id}")
    public Mono<ResponseEntity<User>> getUserSafe(@PathVariable Long id) {
        return userRepository.findById(id)
            .map(ResponseEntity::ok)
            .defaultIfEmpty(ResponseEntity.notFound().build());
    }
}
```

**When to choose WebFlux vs. Spring MVC:**

| Choose WebFlux when... | Choose Spring MVC when... |
|---|---|
| High concurrency with many I/O-bound requests (chat, streaming, gateway/proxy) | CPU-bound workloads (computation, image processing) |
| You need backpressure (producer is faster than consumer) | Your team is not familiar with reactive patterns |
| Microservices making many parallel downstream calls | You use blocking libraries (JDBC, JPA, most ORMs) |
| Server-Sent Events or WebSocket streaming | You prefer simple, imperative, debuggable code |
| You are already using reactive DB drivers (R2DBC, Reactive MongoDB) | Debuggability and stack traces matter more than throughput |

**Key difference in threading model:**

```
Spring MVC (Tomcat):     1 thread per request, 200+ threads
Spring WebFlux (Netty):  event-loop threads (CPU cores), non-blocking I/O
```

Spring MVC handles concurrency by throwing more threads at it. WebFlux handles concurrency by never blocking a thread.

**Common pitfall:** Mixing blocking and reactive code. If you use a blocking JDBC `DataSource` inside a WebFlux handler, you negate all benefits and get worse performance than Spring MVC. Use R2DBC or wrap blocking calls in `Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`.

```java
// Wrapping a blocking call (last resort -- prefer R2DBC)
@GetMapping("/user/{id}")
public Mono<User> getUser(@PathVariable Long id) {
    return Mono.fromCallable(() -> blockingUserRepository.findById(id))
               .subscribeOn(Schedulers.boundedElastic()); // runs on a separate thread pool
}
```

**Another pitfall:** Candidates say "WebFlux is faster than Spring MVC." It is not inherently faster for single requests. It is more *scalable* for high-concurrency I/O-bound workloads because it uses fewer threads. For low-concurrency or CPU-bound work, Spring MVC is simpler and equally performant.

---

<!-- id: spring-framework/spring-events-eventlistener-vs -->
## A22 -- Spring Events: @EventListener vs @TransactionalEventListener ★★

**Direct answer:**

Spring's event system decouples components using the **observer pattern**. A bean publishes an event via `ApplicationEventPublisher`, and any `@EventListener` method that accepts that event type is invoked.

**When each listener runs (from the question code):**

- `@EventListener onOrderPlaced()` -- runs **synchronously within the same thread and transaction** as `placeOrder()`. It executes immediately when `publishEvent()` is called, *before* `placeOrder()` returns. If it throws, the transaction in `placeOrder()` will roll back.

- `@TransactionalEventListener(AFTER_COMMIT) onOrderCommitted()` -- runs **after the transaction in `placeOrder()` has successfully committed**. If the transaction rolls back, this listener is never invoked.

**The key distinction:**

```
@EventListener:
  placeOrder() -> save() -> publishEvent() -> onOrderPlaced() -> return -> COMMIT

@TransactionalEventListener(AFTER_COMMIT):
  placeOrder() -> save() -> publishEvent() [registered] -> return -> COMMIT -> onOrderCommitted()
```

**Why this matters:**

```java
@Component
public class OrderEventListener {

    // DANGEROUS: runs BEFORE commit
    @EventListener
    public void onOrderPlaced(OrderPlacedEvent event) {
        // The order might not be in the database yet if another transaction
        // tries to read it -- it's only in the current transaction's scope
        emailService.sendConfirmation(event.getOrder());
        // If this throws, the order save rolls back too!
    }

    // SAFE: runs AFTER commit
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onOrderCommitted(OrderPlacedEvent event) {
        // The order is guaranteed to be committed in the database
        // Other transactions can see it
        emailService.sendConfirmation(event.getOrder());
        // If this throws, the order is already committed -- no data loss
    }
}
```

**TransactionPhase options:**

```java
@TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
// Runs just before commit -- useful for validation

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
// Runs after successful commit -- the most common choice

@TransactionalEventListener(phase = TransactionPhase.AFTER_ROLLBACK)
// Runs only if the transaction rolled back -- useful for compensating actions

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMPLETION)
// Runs after commit OR rollback -- useful for cleanup
```

**Making events asynchronous:**

By default, both `@EventListener` and `@TransactionalEventListener` run **synchronously**. To make them async:

```java
@Async
@EventListener
public void onOrderPlaced(OrderPlacedEvent event) {
    // Runs on a separate thread -- does not block placeOrder()
    // But: runs outside the original transaction
    emailService.sendConfirmation(event.getOrder());
}
```

**Custom event classes:**

```java
// Simple POJO (Spring 4.2+, no need to extend ApplicationEvent)
public class OrderPlacedEvent {
    private final Order order;
    private final Instant timestamp;

    public OrderPlacedEvent(Order order) {
        this.order = order;
        this.timestamp = Instant.now();
    }

    public Order getOrder() { return order; }
    public Instant getTimestamp() { return timestamp; }
}

// Generic event with type filtering
@EventListener(condition = "#event.order.status == T(Status).PREMIUM")
public void onPremiumOrder(OrderPlacedEvent event) {
    // Only handles premium orders -- uses SpEL condition
    premiumService.assignDedicatedSupport(event.getOrder());
}
```

**Publishing events:**

```java
@Service
public class OrderService {
    private final ApplicationEventPublisher publisher;

    // Constructor injection (preferred)
    public OrderService(ApplicationEventPublisher publisher) {
        this.publisher = publisher;
    }

    @Transactional
    public void placeOrder(Order order) {
        Order saved = orderRepository.save(order);
        publisher.publishEvent(new OrderPlacedEvent(saved));
    }
}
```

**Common pitfall:** `@TransactionalEventListener` is silently ignored if there is no active transaction when the event is published. If `placeOrder()` is not `@Transactional`, the `AFTER_COMMIT` listener never fires. Use `fallbackExecution = true` to handle this:

```java
@TransactionalEventListener(
    phase = TransactionPhase.AFTER_COMMIT,
    fallbackExecution = true  // also fires if no transaction is active
)
public void onOrderCommitted(OrderPlacedEvent event) { ... }
```

**Another pitfall:** `@TransactionalEventListener(AFTER_COMMIT)` runs in a **new transaction context** (the original is already committed). If the listener needs to write to the database, it must start its own transaction:

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void onOrderCommitted(OrderPlacedEvent event) {
    // Needs its own transaction because the original is already committed
    notificationRepo.save(new Notification(event.getOrder()));
}
```
