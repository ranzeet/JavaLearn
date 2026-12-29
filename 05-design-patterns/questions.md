# Design Patterns -- Interview Questions

> Audience: developers who know the pattern names but struggle with *when* and *why*.
> Difficulty: ★ easy | ★★ medium | ★★★ hard

---

<!-- id: design-patterns/singleton-thread-safe-implementations -->
### Q1. Singleton: Thread-Safe Implementations ★★★

What are the different ways to implement a thread-safe Singleton in Java? Explain why double-checked locking was broken before Java 5, what the JMM change fixed, and why the enum approach is considered the best practice by Josh Bloch.

**Is this implementation thread-safe? What is the bug?**

```java
public class ConnectionManager {
    private static ConnectionManager instance;

    private ConnectionManager() {}

    public static ConnectionManager getInstance() {
        if (instance == null) {
            synchronized (ConnectionManager.class) {
                instance = new ConnectionManager();
            }
        }
        return instance;
    }
}
```

**JDK sub-question:** `java.lang.Runtime.getRuntime()` is a Singleton. What implementation style does it use? Name another Singleton in the JDK.

---

<!-- id: design-patterns/factory-method-vs-abstract-factory-vs -->
### Q2. Factory Method vs Abstract Factory vs Builder ★★

All three are creational patterns. When would you choose one over the other? Give a concrete scenario for each where the other two would be a poor fit.

**Refactor this switch-case using the appropriate creational pattern:**

```java
public class NotificationService {
    public Notification create(String type) {
        switch (type) {
            case "EMAIL": return new EmailNotification();
            case "SMS":   return new SmsNotification();
            case "PUSH":  return new PushNotification();
            default: throw new IllegalArgumentException("Unknown: " + type);
        }
    }
}
```

**JDK sub-question:** `Collection.iterator()` is a factory method. Why is it a Factory Method and not a simple factory? What is the Abstract Factory in `javax.xml.parsers`?

---

<!-- id: design-patterns/strategy-vs-state -->
### Q3. Strategy vs State ★★

Both patterns use composition and delegate to an interface. An interviewer says "they look identical in a UML diagram." What is the *real* difference in intent and responsibility for switching behavior?

**What pattern does this code implement -- Strategy or State? How can you tell?**

```java
public interface TaxCalculator {
    double calculate(double amount);
}

public class UsTaxCalculator implements TaxCalculator {
    public double calculate(double amount) { return amount * 0.07; }
}

public class EuVatCalculator implements TaxCalculator {
    public double calculate(double amount) { return amount * 0.20; }
}

public class InvoiceService {
    private TaxCalculator calculator;

    public InvoiceService(TaxCalculator calculator) {
        this.calculator = calculator;
    }

    public void setCalculator(TaxCalculator calculator) {
        this.calculator = calculator;
    }

    public double computeTotal(double subtotal) {
        return subtotal + calculator.calculate(subtotal);
    }
}
```

**JDK sub-question:** `Comparator` passed to `Collections.sort()` is a Strategy. What JDK class uses the State pattern? (Hint: think about `Thread` states.)

---

<!-- id: design-patterns/observer-pattern-and-javas-built-in -->
### Q4. Observer Pattern and Java's Built-In Mechanisms ★★

How does the Observer pattern work, and how does it relate to `java.util.Observer`/`Observable`, `PropertyChangeListener`, Java 9 `Flow` API, and Spring's `ApplicationEvent` system? Why was `java.util.Observable` deprecated?

**What pattern does this code implement? What is the concurrency issue?**

```java
public class StockTicker {
    private final List<PriceListener> listeners = new ArrayList<>();
    private double price;

    public void addListener(PriceListener listener) {
        listeners.add(listener);
    }

    public void setPrice(double price) {
        this.price = price;
        for (PriceListener l : listeners) {
            l.onPriceChange(price);
        }
    }
}
```

**JDK sub-question:** Why does `java.beans.PropertyChangeSupport` still exist while `java.util.Observable` was deprecated? What advantage does `SubmissionPublisher` (Java 9) provide over a hand-rolled observer list?

---

<!-- id: design-patterns/decorator-vs-proxy -->
### Q5. Decorator vs Proxy ★★★

Both wrap an object behind the same interface. In what fundamental way do their *intents* differ? Can a single class be both a Decorator and a Proxy? Give an example from the JDK for each.

**Is this a Decorator, a Proxy, or both? Justify your answer.**

```java
public class CachingUserRepository implements UserRepository {
    private final UserRepository delegate;
    private final Map<Long, User> cache = new ConcurrentHashMap<>();

    public CachingUserRepository(UserRepository delegate) {
        this.delegate = delegate;
    }

    @Override
    public User findById(Long id) {
        return cache.computeIfAbsent(id, delegate::findById);
    }
}
```

**JDK sub-question:** `BufferedInputStream` is a Decorator. `Collections.unmodifiableList()` returns a wrapper -- is that a Decorator or a Proxy? Defend your answer.

---

<!-- id: design-patterns/template-method-vs-strategy -->
### Q6. Template Method vs Strategy ★★

Both let you vary part of an algorithm. One uses inheritance, the other composition. When is Template Method actually the better choice despite the conventional preference for composition over inheritance?

**Identify the Template Method pattern in this code. Which method is the "template" and which are the "hooks"?**

```java
public abstract class OrderProcessor {
    public final void processOrder(Order order) {
        validate(order);
        applyDiscount(order);
        calculateShipping(order);
        charge(order);
        sendConfirmation(order);
    }

    protected abstract void applyDiscount(Order order);
    protected abstract void calculateShipping(Order order);

    protected void validate(Order order) {
        if (order.getItems().isEmpty()) throw new IllegalArgumentException("Empty order");
    }

    protected void charge(Order order) { /* default payment logic */ }

    protected void sendConfirmation(Order order) { /* default email */ }
}
```

**JDK sub-question:** `AbstractList` uses Template Method -- which methods are the hooks that subclasses must override? How does `HttpServlet.service()` use Template Method?

---

<!-- id: design-patterns/adapter-vs-facade-vs-bridge -->
### Q7. Adapter vs Facade vs Bridge ★★

All three are structural patterns that sit between a client and some target code. How do their purposes differ? Draw the line: when does an Adapter stop being an Adapter and start being a Facade?

**Which pattern does this code use? Could it be refactored to use a different structural pattern? Why or why not?**

```java
public class PaymentGateway {
    private final StripeClient stripe;

    public PaymentGateway(StripeClient stripe) {
        this.stripe = stripe;
    }

    public PaymentResult charge(String customerId, BigDecimal amount) {
        StripeCharge charge = stripe.createCharge(
            new StripeRequest(customerId, amount.multiply(new BigDecimal(100)).intValue(), "usd")
        );
        return new PaymentResult(charge.getId(), charge.getStatus().equals("succeeded"));
    }
}
```

**JDK sub-question:** `Arrays.asList()` is an Adapter. `InputStreamReader` adapts byte streams to character streams. JDBC as a whole is a Bridge. Explain why JDBC is a Bridge and not an Adapter.

---

<!-- id: design-patterns/dependency-injection -->
### Q8. Dependency Injection ★

What specific problem does Dependency Injection solve? A junior developer says "it's just passing arguments to a constructor." Are they wrong? Explain the difference between DI the *principle* and a DI *container/framework*.

**What is wrong with this class from a DI perspective? Fix it.**

```java
public class ReportService {
    public Report generate(String reportType) {
        DataSource ds = new MySqlDataSource("jdbc:mysql://prod:3306/reports");
        List<Row> data = ds.query("SELECT * FROM " + reportType);
        PdfGenerator pdf = new PdfGenerator();
        return pdf.create(data);
    }
}
```

**JDK sub-question:** Does the JDK itself use DI anywhere? (Hint: `ServiceLoader` is a form of DI. How does it differ from Spring's `@Autowired`?)

---

<!-- id: design-patterns/immutable-object-pattern -->
### Q9. Immutable Object Pattern ★★

How do you create a truly immutable class in Java? What subtle mistakes can break immutability even when all fields are `final`? How does Java 14+ `record` help, and where does it fall short?

**Is this class truly immutable? Find all the bugs.**

```java
public final class Event {
    private final String name;
    private final Date startDate;
    private final List<String> tags;

    public Event(String name, Date startDate, List<String> tags) {
        this.name = name;
        this.startDate = startDate;
        this.tags = tags;
    }

    public String getName()      { return name; }
    public Date getStartDate()   { return startDate; }
    public List<String> getTags() { return tags; }
}
```

**JDK sub-question:** `String` is immutable -- but `BigInteger` has a subtle mutability concern in older JDK versions related to `magnitude` array leaking. How does `List.copyOf()` (Java 10) help with defensive copying compared to `Collections.unmodifiableList()`?

---

<!-- id: design-patterns/solid-principles-real-world-violations -->
### Q10. SOLID Principles -- Real-World Violations ★★★

For each SOLID principle, give one concrete, common violation you have seen in production Java code and explain how to fix it. Focus on the two principles developers violate most often: the Single Responsibility Principle and the Dependency Inversion Principle.

**Which SOLID principle does this code violate? Refactor it.**

```java
public class UserController {
    public Response handleRequest(Request request) {
        // Validate
        if (request.getEmail() == null || !request.getEmail().contains("@")) {
            return Response.badRequest("Invalid email");
        }
        // Business logic
        User user = new User(request.getName(), request.getEmail());
        // Persistence
        Connection conn = DriverManager.getConnection("jdbc:mysql://localhost/db");
        PreparedStatement ps = conn.prepareStatement("INSERT INTO users VALUES (?, ?)");
        ps.setString(1, user.getName());
        ps.setString(2, user.getEmail());
        ps.executeUpdate();
        // Notification
        new SmtpClient("smtp.gmail.com").send(user.getEmail(), "Welcome!");
        return Response.ok();
    }
}
```

**JDK sub-question:** The JDK's `java.util.Date` class violates which SOLID principle by being both a date value and a SQL timestamp via inheritance? How did `java.time` fix this?

---

<!-- id: design-patterns/iterator-pattern -->
### Q11. Iterator Pattern ★★

Why does Java's `Iterator` interface include a `remove()` method? What happens if you call `remove()` twice without calling `next()` in between? What is `ConcurrentModificationException` and how does the fail-fast mechanism work?

**What is wrong with this code? How would you fix it?**

```java
List<String> names = new ArrayList<>(List.of("Alice", "Bob", "Charlie", "Dave"));

for (String name : names) {
    if (name.startsWith("C")) {
        names.remove(name);
    }
}
```

**Follow-up:** Compare `Iterator.remove()` with `Collection.removeIf()`. Why did Java 8 add `removeIf()` as a default method?

**JDK sub-question:** `Enumeration` was Java 1.0's iterator. How does `Iterator` improve on it? Why does `Spliterator` (Java 8) exist alongside `Iterator`?

---

<!-- id: design-patterns/command-pattern -->
### Q12. Command Pattern ★★

How does the Command pattern decouple the invoker from the receiver? How does it enable undo/redo functionality? Name a real-world framework that uses the Command pattern.

**Implement undo for this text editor using the Command pattern. What interface and classes do you need?**

```java
public class TextEditor {
    private StringBuilder text = new StringBuilder();

    public void type(String words) {
        text.append(words);
    }

    public void delete(int count) {
        int start = text.length() - count;
        if (start < 0) start = 0;
        text.delete(start, text.length());
    }

    public String getText() {
        return text.toString();
    }
}
```

**JDK sub-question:** `Runnable` is often called the simplest Command pattern in Java. How does `java.util.concurrent.Callable` extend this idea? How does `CompletableFuture` compose commands?

---

<!-- id: design-patterns/chain-of-responsibility -->
### Q13. Chain of Responsibility ★★★

How does the Chain of Responsibility pattern work? How do Servlet `Filter` chains and Spring `HandlerInterceptor`s use this pattern? What is the difference between a "pure" chain (only one handler processes) and a "pipeline" chain (every handler processes)?

**This code has a classic smell that the Chain of Responsibility pattern fixes. Refactor it.**

```java
public class RequestHandler {
    public Response handle(Request request) {
        // Authentication
        if (request.getToken() == null) {
            return Response.unauthorized();
        }
        User user = authService.validate(request.getToken());
        if (user == null) {
            return Response.unauthorized();
        }
        // Rate limiting
        if (rateLimiter.isExceeded(user)) {
            return Response.tooManyRequests();
        }
        // Logging
        logger.info("Request from " + user.getName());
        // Actual business logic
        return businessService.process(request);
    }
}
```

**JDK sub-question:** `java.util.logging.Logger` has parent loggers forming a chain. How does `javax.servlet.FilterChain.doFilter()` implement Chain of Responsibility? What role does `chain.doFilter(request, response)` play?

---

<!-- id: design-patterns/builder-vs-constructor-telescoping -->
### Q14. Builder vs Constructor Telescoping ★★

When does the Builder pattern become essential over constructor overloading? What is the "telescoping constructor" anti-pattern and why does it fail at scale?

**This class has the telescoping constructor problem. Refactor it using the Builder pattern.**

```java
public class ServerConfig {
    private final String host;
    private final int port;
    private final boolean ssl;
    private final int maxConnections;
    private final int timeout;
    private final boolean logging;
    private final String logLevel;
    private final int retryCount;

    public ServerConfig(String host, int port) {
        this(host, port, false, 100, 30000, false, "INFO", 3);
    }

    public ServerConfig(String host, int port, boolean ssl) {
        this(host, port, ssl, 100, 30000, false, "INFO", 3);
    }

    public ServerConfig(String host, int port, boolean ssl, int maxConnections) {
        this(host, port, ssl, maxConnections, 30000, false, "INFO", 3);
    }

    public ServerConfig(String host, int port, boolean ssl, int maxConnections,
                         int timeout, boolean logging, String logLevel, int retryCount) {
        this.host = host;
        this.port = port;
        this.ssl = ssl;
        this.maxConnections = maxConnections;
        this.timeout = timeout;
        this.logging = logging;
        this.logLevel = logLevel;
        this.retryCount = retryCount;
    }
}
```

**JDK sub-question:** `Locale.Builder`, `Calendar.Builder`, and `java.net.http.HttpRequest.newBuilder()` all use the Builder pattern. How does `StringBuilder` differ from the GoF Builder pattern?

---

<!-- id: design-patterns/java-stream-api-which-design-patterns -->
### Q15. Java Stream API: Which Design Patterns? ★★★

The Java Stream API combines multiple design patterns. Identify which patterns are at work in this pipeline and explain each one:

```java
List<String> result = employees.stream()          // Iterator?
    .filter(e -> e.getSalary() > 50000)           // Strategy?
    .map(Employee::getName)                        // ?
    .sorted(Comparator.naturalOrder())             // ?
    .collect(Collectors.toList());                 // ?
```

Which of these patterns does the Stream API use?
- Builder (how is the pipeline built?)
- Iterator (how are elements traversed?)
- Strategy (where do lambdas fit?)
- Decorator/Pipeline (how are operations composed?)

**Follow-up:** How does lazy evaluation in Streams relate to these patterns? What pattern does `Collectors.toList()` vs `Collectors.groupingBy()` represent?

**JDK sub-question:** `Stream.of(...).map(...).filter(...)` returns a new Stream at each step -- is this more like a Builder or a Decorator chain? Why is `Stream.builder()` a separate concept from the pipeline itself?
