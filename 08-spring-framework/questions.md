# Spring Framework -- Tricky Interview Questions

> Questions that trip up developers who *use* Spring daily but never looked under the hood.
> Difficulty: ★ Easy | ★★ Medium | ★★★ Hard

---

## IoC and Dependency Injection

<!-- id: spring-framework/what-problem-does-springs-ioc-container -->
**Q1 ★★** -- What concrete problem does Spring's IoC container solve that you *couldn't* solve with plain `new` and factory methods? Give an example where IoC gives you something factories alone cannot.

<!-- id: spring-framework/field-vs-constructor-vs-setter-injection -->
**Q2 ★★★** -- `@Autowired` can be placed on a field, a setter, or a constructor. Which should you prefer and why? What breaks if you rely exclusively on field injection in a large codebase?

---

## Bean Lifecycle and Scopes

<!-- id: spring-framework/complete-bean-lifecycle -->
**Q3 ★★★** -- What does this bean print during startup and shutdown, and in what order? Where do `BeanPostProcessor` callbacks fit relative to these methods?

```java
@Component
public class LifecycleBean implements InitializingBean, DisposableBean {

    @PostConstruct
    public void postConstruct()           { System.out.println("A"); }

    @Override
    public void afterPropertiesSet()      { System.out.println("B"); }

    // registered via @Bean(initMethod = "customInit") in a @Configuration class
    public void customInit()              { System.out.println("C"); }

    @PreDestroy
    public void preDestroy()              { System.out.println("D"); }

    @Override
    public void destroy()                 { System.out.println("E"); }

    public void customDestroy()           { System.out.println("F"); }
}
```

Which callbacks run on the *raw* bean, and which on the proxy? What goes wrong if `@PostConstruct` calls a `@Transactional` method on `this`?

<!-- id: spring-framework/bean-scopes-and-the-prototype-in -->
**Q4 ★★** -- Name the two standard bean scopes in Spring (and the four additional web-aware scopes). What happens if you inject a `prototype`-scoped bean into a `singleton`-scoped bean without any special handling?

<!-- id: spring-framework/fixing-the-stale-prototype-problem -->
**Q5 ★★★** -- How would you fix the "stale prototype inside a singleton" problem? Describe at least two approaches and explain the trade-offs.

---

## Stereotype Annotations

<!-- id: spring-framework/component-vs-service-vs-repository-vs -->
**Q6 ★** -- `@Component`, `@Service`, `@Repository`, and `@Controller` all register a bean. Is there any *functional* difference between them, or are the names purely cosmetic?

---

## Spring AOP and Proxies

<!-- id: spring-framework/jdk-dynamic-proxy-vs-cglib -->
**Q7 ★★★** -- Spring AOP uses either JDK dynamic proxies or CGLIB proxies. When does it choose each one? What limitation does a JDK dynamic proxy have that CGLIB avoids, and what limitation does CGLIB introduce?

<!-- id: spring-framework/transactional-self-invocation-bug -->
**Q8 ★★★** -- The developer expects `saveOrder` to run inside a transaction, but it does not. What is wrong, and how does the proxy-based architecture explain it? Give at least two fixes.

```java
@Service
public class OrderService {

    public void processOrder(Order order) {
        validate(order);
        saveOrder(order);   // developer expects a transaction here
    }

    @Transactional
    public void saveOrder(Order order) {
        orderRepository.save(order);
        inventoryRepository.deduct(order.getItems());
    }
}
```

---

## @Transactional Deep Dive

<!-- id: spring-framework/rollback-behavior-with-checked-exceptions -->
**Q9 ★★** -- Will this code rollback the database insert when `sendConfirmation()` throws? Why or why not?

```java
@Service
public class OrderService {

    @Transactional
    public void placeOrder(Order order) throws MessagingException {
        orderRepository.save(order);
        emailService.sendConfirmation(order); // throws checked MessagingException
    }
}
```

How do you change the rollback behavior for checked exceptions?

<!-- id: spring-framework/required-vs-requires-new-vs-nested-and -->
**Q10 ★★★** -- Explain the difference between `REQUIRED`, `REQUIRES_NEW`, and `NESTED` propagation levels. For each one, describe a concrete scenario where it is the correct choice and a scenario where it causes problems.

What are Spring's transaction isolation levels, and what anomaly does each prevent?

---

## Spring Boot Auto-Configuration

<!-- id: spring-framework/spring-boot-auto-configuration -->
**Q11 ★★** -- How does Spring Boot's auto-configuration actually work? Trace the journey from `@SpringBootApplication` down to a conditional bean being registered. What role do `spring.factories` / `AutoConfiguration.imports` play?

---

## Spring Security

<!-- id: spring-framework/spring-security-filter-chain -->
**Q12 ★★★** -- Describe what happens to an HTTP request as it passes through the Spring Security filter chain. At what point is authentication performed vs. authorization? Where would you insert a custom filter, and how?

---

## Spring MVC Request Lifecycle

<!-- id: spring-framework/spring-mvc-request-lifecycle -->
**Q13 ★★** -- An HTTP request hits a Spring MVC application. Trace its path from the servlet container through `DispatcherServlet`, handler mapping, handler adapter, interceptors, controller, view resolver, and back. Where does `@RestController` short-circuit this flow compared to `@Controller`?

<!-- id: spring-framework/requestbody-vs-requestparam-vs -->
**Q14 ★** -- Explain the difference between `@RequestBody`, `@RequestParam`, and `@PathVariable`. When would you use each, and what happens if a `@RequestParam` is missing from the query string?

---

## Profiles, Conditional Beans, Circular Dependencies, and Exception Handling

<!-- id: spring-framework/circular-dependencies -->
**Q15 ★★** -- How does Spring handle circular dependencies between two singleton beans using constructor injection vs. setter/field injection? When does it fail, and why was the "early reference" workaround removed by default in recent Spring versions?

<!-- id: spring-framework/profiles-and-conditional-beans -->
**Q16 ★★** -- What are Spring profiles? Give an example of `@Conditional` bean registration that does *not* use `@Profile`. When would you prefer `@ConditionalOnProperty` over `@Profile`?

<!-- id: spring-framework/controlleradvice-and-exceptionhandler -->
**Q17 ★★** -- How do `@ControllerAdvice` and `@ExceptionHandler` work together to provide centralized exception handling? What is the resolution order when both a local `@ExceptionHandler` in a controller and a global one in `@ControllerAdvice` match the same exception type?

---

## Spring Data JPA

<!-- id: spring-framework/spring-data-jpa-derived-queries-query -->
**Q18 ★★** -- How do Spring Data JPA derived query methods work under the hood? Consider this repository:

```java
public interface OrderRepository extends JpaRepository<Order, Long> {

    List<Order> findByStatusAndCreatedDateAfter(Status status, LocalDate date);

    @Query("SELECT o FROM Order o WHERE o.customer.email = :email")
    List<Order> findByCustomerEmail(@Param("email") String email);

    @Query("SELECT o.id, o.status FROM Order o WHERE o.status = :status")
    List<Object[]> findIdAndStatusByStatus(@Param("status") Status status);

    <T> List<T> findByStatus(Status status, Class<T> type); // dynamic projection
}
```

What SQL does the first method generate? What problem can dynamic projections cause with the N+1 query? When would you prefer `@Query` over a derived method?

---

## Caching

<!-- id: spring-framework/cacheable-proxy-trap-spel-keys-eviction -->
**Q19 ★★** -- How does `@Cacheable` work in Spring? What is wrong with this code?

```java
@Service
public class ProductService {

    @Cacheable("products")
    public Product getProduct(Long id) {
        return productRepository.findById(id).orElseThrow();
    }

    public Product getProductWithFallback(Long id) {
        try {
            return getProduct(id);  // expects a cache hit
        } catch (Exception e) {
            return DEFAULT_PRODUCT;
        }
    }

    @CacheEvict(value = "products", key = "#product.id")
    public void updateProduct(Product product) {
        productRepository.save(product);
    }
}
```

Explain conditional caching with SpEL, cache key design, and eviction strategies.

---

## @Async

<!-- id: spring-framework/async-proxy-trap-executor-config-return -->
**Q20 ★★★** -- The developer expects `sendEmail` to run on a separate thread, but it runs synchronously. Why?

```java
@Service
public class NotificationService {

    public void notifyUser(User user) {
        sendEmail(user);  // expected to be async
        sendSms(user);
    }

    @Async
    public CompletableFuture<Boolean> sendEmail(User user) {
        // ... send email
        return CompletableFuture.completedFuture(true);
    }

    @Async
    public void sendSms(User user) {
        // ... send SMS
    }
}
```

What is the proxy trap here? How should you configure the executor, and what return types are valid for `@Async` methods?

---

## Spring WebFlux

<!-- id: spring-framework/spring-webflux-mono-flux-and-blocking -->
**Q21 ★★** -- What are `Mono` and `Flux` in Spring WebFlux, and when would you choose reactive (WebFlux) over servlet-based (Spring MVC)? What is wrong with this reactive endpoint?

```java
@RestController
public class UserController {

    @GetMapping("/user/{id}")
    public Mono<User> getUser(@PathVariable Long id) {
        User user = userRepository.findById(id).block(); // !!!
        return Mono.just(user);
    }
}
```

---

## Spring Events

<!-- id: spring-framework/spring-events-eventlistener-vs -->
**Q22 ★★** -- How does Spring's event system work? What is the difference between `@EventListener` and `@TransactionalEventListener`, and when would you use each?

```java
@Service
public class OrderService {
    private final ApplicationEventPublisher publisher;

    @Transactional
    public void placeOrder(Order order) {
        orderRepository.save(order);
        publisher.publishEvent(new OrderPlacedEvent(order));
    }
}

@Component
public class OrderEventListener {

    @EventListener
    public void onOrderPlaced(OrderPlacedEvent event) {
        emailService.sendConfirmation(event.getOrder()); // when does this run?
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onOrderCommitted(OrderPlacedEvent event) {
        inventoryService.reserveStock(event.getOrder()); // when does this run?
    }
}
```
