# Design Patterns -- Interview Answers

---

<!-- id: design-patterns/singleton-thread-safe-implementations -->
## A1. Singleton: Thread-Safe Implementations ★★★

**Direct answer:** There are five common implementations. The enum singleton is the best general-purpose choice; the static holder idiom is best when you need a class (not an enum).

### 1. Eager initialization

```java
public class EagerSingleton {
    private static final EagerSingleton INSTANCE = new EagerSingleton();
    private EagerSingleton() {}
    public static EagerSingleton getInstance() { return INSTANCE; }
}
```

Thread-safe because the JVM guarantees static final field initialization happens once, before any thread can access it. Downside: instance is created even if never used.

### 2. Synchronized method

```java
public class SyncSingleton {
    private static SyncSingleton instance;
    private SyncSingleton() {}
    public static synchronized SyncSingleton getInstance() {
        if (instance == null) instance = new SyncSingleton();
        return instance;
    }
}
```

Thread-safe but every call pays the synchronization cost, even after initialization.

### 3. Double-checked locking (broken before Java 5)

```java
public class DCLSingleton {
    private static volatile DCLSingleton instance; // volatile is essential
    private DCLSingleton() {}
    public static DCLSingleton getInstance() {
        if (instance == null) {                     // first check (no lock)
            synchronized (DCLSingleton.class) {
                if (instance == null) {             // second check (with lock)
                    instance = new DCLSingleton();
                }
            }
        }
        return instance;
    }
}
```

**Why it was broken pre-Java 5:** Before JSR-133 revised the Java Memory Model, the JVM could reorder the write to `instance` and the writes inside the constructor. Thread A could publish the reference before the object's fields were initialized. Thread B would see `instance != null`, skip the synchronized block, and read an incompletely constructed object. The Java 5 JMM guarantees that a `volatile` write happens-before any subsequent `volatile` read, preventing this reordering.

### 4. Static holder idiom (Bill Pugh)

```java
public class HolderSingleton {
    private HolderSingleton() {}
    private static class Holder {
        static final HolderSingleton INSTANCE = new HolderSingleton();
    }
    public static HolderSingleton getInstance() {
        return Holder.INSTANCE;
    }
}
```

Lazy, thread-safe, no synchronization overhead. The inner class is not loaded until `getInstance()` is first called; class loading is inherently synchronized by the JVM.

### 5. Enum singleton (recommended)

```java
public enum EnumSingleton {
    INSTANCE;

    public void doSomething() { /* ... */ }
}
```

**Why it is best:**
- Thread-safe by the language spec.
- Serialization-safe -- the JVM guarantees only one instance survives deserialization.
- Reflection-safe -- `Constructor.newInstance()` throws `IllegalArgumentException` for enum types.
- Concise.

### Bug analysis of Q1's `ConnectionManager`

The code in Q1 is **not thread-safe**. It has two bugs:

1. **Missing `volatile` on the `instance` field.** Without `volatile`, Thread B may see a stale (null or partially constructed) value of `instance` due to the Java Memory Model allowing reordering. The field must be declared `private static volatile ConnectionManager instance`.

2. **Missing second null check inside the `synchronized` block.** The code performs the outer null check, but once inside `synchronized`, it unconditionally creates a new instance. Two threads could both pass the outer `if (instance == null)` check before either acquires the lock. The first thread enters the `synchronized` block and creates the instance. The second thread then enters the `synchronized` block and **creates the instance again**, overwriting the first. The fix is to add `if (instance == null)` inside the `synchronized` block -- this is the "double-checked" part of double-checked locking.

The corrected version is the DCL singleton shown in section 3 above.

**Real-world usage:**
- `java.lang.Runtime.getRuntime()` -- eager singleton.
- Spring beans are singletons by default (managed by the container, not the class itself).

---

<!-- id: design-patterns/factory-method-vs-abstract-factory-vs -->
## A2. Factory Method vs Abstract Factory vs Builder ★★

**Direct answer:**
| Pattern | Use when... |
|---------|-------------|
| Factory Method | You need *one* product but want subclasses to decide the concrete type. |
| Abstract Factory | You need *families* of related products that must be used together. |
| Builder | Construction is complex -- many optional parameters, validation, or multi-step assembly. |

### Factory Method

```java
// The framework defines the contract
public abstract class Dialog {
    public void render() {
        Button button = createButton(); // factory method
        button.render();
    }
    protected abstract Button createButton();
}

public class WindowsDialog extends Dialog {
    @Override
    protected Button createButton() { return new WindowsButton(); }
}
```

**When it fits:** A framework creates objects but wants application code to specify the concrete type. The JDK's `Collection.iterator()` is a factory method -- each collection returns its own `Iterator` implementation.

### Abstract Factory

```java
public interface UIFactory {
    Button createButton();
    Checkbox createCheckbox();
    TextField createTextField();
}

public class MaterialUIFactory implements UIFactory {
    public Button createButton()       { return new MaterialButton(); }
    public Checkbox createCheckbox()   { return new MaterialCheckbox(); }
    public TextField createTextField()  { return new MaterialTextField(); }
}
```

**When it fits:** You need several related objects that must be from the same family. Mixing a `MaterialButton` with a `CupertinoCheckbox` would be a bug. `javax.xml.parsers.DocumentBuilderFactory` is an Abstract Factory.

### Builder

```java
public class HttpRequest {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final byte[] body;

    private HttpRequest(Builder b) {
        this.url = Objects.requireNonNull(b.url);
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.body = b.body == null ? null : b.body.clone();
    }

    public static class Builder {
        private String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private byte[] body;

        public Builder url(String url)                { this.url = url; return this; }
        public Builder method(String method)          { this.method = method; return this; }
        public Builder header(String k, String v)     { headers.put(k, v); return this; }
        public Builder body(byte[] body)              { this.body = body; return this; }
        public HttpRequest build()                    { return new HttpRequest(this); }
    }
}
```

**When it fits:** Many optional parameters, immutable target object, or multi-step construction with validation. `Stream.Builder`, `Locale.Builder`, and `java.net.http.HttpRequest.newBuilder()` are JDK builders. (Note: `StringBuilder` uses the word "builder" but is **not** an example of the GoF Builder pattern -- it simply appends data incrementally. It has no Director, no separation of construction from representation, and always produces a `String`. See A14 for a detailed comparison.)

### Refactoring Q2's `NotificationService`

The switch-case in Q2 violates the Open/Closed Principle. Refactored using a Factory Method approach with a registry:

```java
// Step 1: Define the factory interface
public interface NotificationFactory {
    Notification create();
}

// Step 2: Register factories by type (simple factory with registry)
public class NotificationService {
    private final Map<String, NotificationFactory> factories = new HashMap<>();

    public NotificationService() {
        factories.put("EMAIL", EmailNotification::new);
        factories.put("SMS",   SmsNotification::new);
        factories.put("PUSH",  PushNotification::new);
    }

    public void register(String type, NotificationFactory factory) {
        factories.put(type, factory);
    }

    public Notification create(String type) {
        NotificationFactory factory = factories.get(type);
        if (factory == null) {
            throw new IllegalArgumentException("Unknown notification type: " + type);
        }
        return factory.create();
    }
}
```

Adding a new notification type (e.g., `"SLACK"`) requires only calling `register("SLACK", SlackNotification::new)` -- no modification to the existing `create()` method. This is the Factory Method pattern applied via a registry rather than subclassing.

**Poor-fit scenarios:**
- Builder for a class with two required fields and no optionals -- over-engineering.
- Factory Method when you need families of objects -- you get inconsistent combos.
- Abstract Factory when you have only one product -- unnecessary abstraction layer.

---

<!-- id: design-patterns/strategy-vs-state -->
## A3. Strategy vs State ★★

**Direct answer:** Strategy lets the *client* choose the algorithm. State lets the *object* change its own behavior when its internal state changes -- and the state objects themselves typically trigger the transitions.

### Strategy

```java
public interface CompressionStrategy {
    byte[] compress(byte[] data);
}

public class ZipCompression implements CompressionStrategy {
    public byte[] compress(byte[] data) { /* zip logic */ return data; }
}

public class GzipCompression implements CompressionStrategy {
    public byte[] compress(byte[] data) { /* gzip logic */ return data; }
}

public class FileProcessor {
    private CompressionStrategy strategy;

    public FileProcessor(CompressionStrategy strategy) {
        this.strategy = strategy;             // client picks the algorithm
    }

    public void setStrategy(CompressionStrategy strategy) {
        this.strategy = strategy;
    }

    public byte[] process(byte[] data) {
        return strategy.compress(data);
    }
}
```

The `FileProcessor` does not know or care which strategy it has. The *caller* decides.

### State

```java
public interface OrderState {
    void next(Order order);
    void cancel(Order order);
}

public class PendingState implements OrderState {
    public void next(Order order)   { order.setState(new ApprovedState()); }
    public void cancel(Order order) { order.setState(new CancelledState()); }
}

public class ApprovedState implements OrderState {
    public void next(Order order)   { order.setState(new ShippedState()); }
    public void cancel(Order order) { throw new IllegalStateException("Cannot cancel approved order"); }
}

public class Order {
    private OrderState state = new PendingState();

    void setState(OrderState state) { this.state = state; }
    public void next()   { state.next(this); }
    public void cancel() { state.cancel(this); }
}
```

The *state objects* decide the transitions. The `Order` does not contain `if/else` chains.

**Key differences:**

| Aspect | Strategy | State |
|--------|----------|-------|
| Who picks the behavior? | Client / external code | The object itself (via state transitions) |
| Awareness of alternatives | Each strategy is independent | Each state knows which states it can transition to |
| Replacement frequency | Typically set once or rarely | Changes frequently throughout the object's lifetime |

**JDK examples:**
- Strategy: `Comparator` passed to `Collections.sort()`.
- State: `java.lang.Thread` has states (`NEW`, `RUNNABLE`, `BLOCKED`, ...) that govern what operations are legal.

---

<!-- id: design-patterns/observer-pattern-and-javas-built-in -->
## A4. Observer Pattern and Java's Built-In Mechanisms ★★

**Direct answer:** Observer defines a one-to-many dependency so that when one object (the subject) changes state, all dependents (observers) are notified automatically.

### Manual implementation

```java
public interface EventListener<T> {
    void onEvent(T event);
}

public class EventBus<T> {
    private final List<EventListener<T>> listeners = new CopyOnWriteArrayList<>();

    public void subscribe(EventListener<T> listener)   { listeners.add(listener); }
    public void unsubscribe(EventListener<T> listener)  { listeners.remove(listener); }
    public void publish(T event) {
        for (EventListener<T> l : listeners) l.onEvent(event);
    }
}
```

### Evolution in Java

| Mechanism | Status | Notes |
|-----------|--------|-------|
| `java.util.Observer` / `Observable` | Deprecated (Java 9) | `Observable` is a class, not an interface -- forces single inheritance. `setChanged()` is `protected` -- can't compose. No type safety. No thread safety guarantees. |
| `PropertyChangeListener` / `PropertyChangeSupport` | Still in `java.beans` | Fine for bound JavaBean properties. Used heavily in Swing. |
| `java.util.concurrent.Flow` (Java 9+) | Current standard | Reactive Streams interfaces (`Publisher`, `Subscriber`, `Subscription`, `Processor`). Supports back-pressure. |
| Spring `ApplicationEvent` | Framework-specific | Decoupled event system. `@EventListener` annotated methods. Supports async via `@Async`. Generics-aware since Spring 4.2. |

### Java 9 Flow API example

```java
import java.util.concurrent.Flow;
import java.util.concurrent.SubmissionPublisher;

public class FlowDemo {
    public static void main(String[] args) throws Exception {
        try (SubmissionPublisher<String> publisher = new SubmissionPublisher<>()) {
            publisher.subscribe(new Flow.Subscriber<>() {
                private Flow.Subscription subscription;

                public void onSubscribe(Flow.Subscription s) {
                    this.subscription = s;
                    s.request(1);                           // back-pressure: request one item
                }
                public void onNext(String item) {
                    System.out.println("Received: " + item);
                    subscription.request(1);                // request next
                }
                public void onError(Throwable t) { t.printStackTrace(); }
                public void onComplete()         { System.out.println("Done"); }
            });

            publisher.submit("Hello");
            publisher.submit("World");
        }
        Thread.sleep(500); // let async delivery finish
    }
}
```

**Why `Observable` was deprecated:** It violates basic OO design -- you must extend a class rather than implement an interface, it has no generics, and its notification order is unspecified. The `Flow` API and Spring events are strictly better alternatives.

---

<!-- id: design-patterns/decorator-vs-proxy -->
## A5. Decorator vs Proxy ★★★

**Direct answer:**
- **Decorator** adds *new behavior* to an object. It is about *enhancement*.
- **Proxy** controls *access* to an object. It is about *control*.

Both implement the same interface as the wrapped object. The structural difference is subtle; the intent difference is not.

### Decorator -- adds behavior

```java
// JDK: java.io streams are the textbook Decorator chain
InputStream raw       = new FileInputStream("data.gz");
InputStream buffered  = new BufferedInputStream(raw);       // adds buffering
InputStream ungzipped = new GZIPInputStream(buffered);      // adds decompression

// Each decorator adds behavior. The client always sees InputStream.
```

```java
public class LoggingList<E> implements List<E> {
    private final List<E> delegate;

    public LoggingList(List<E> delegate) { this.delegate = delegate; }

    @Override
    public boolean add(E e) {
        System.out.println("Adding: " + e);
        return delegate.add(e);     // enhanced with logging
    }
    // ... delegate all other methods
}
```

### Proxy -- controls access

```java
// JDK: java.lang.reflect.Proxy
public class LazyConnectionProxy implements Connection {
    private Connection realConnection;
    private final DataSource ds;

    public LazyConnectionProxy(DataSource ds) { this.ds = ds; }

    private Connection real() throws SQLException {
        if (realConnection == null) {
            realConnection = ds.getConnection();     // lazy initialization
        }
        return realConnection;
    }

    @Override
    public PreparedStatement prepareStatement(String sql) throws SQLException {
        return real().prepareStatement(sql);          // access control: defer creation
    }
    // ...
}
```

### Key differences

| Aspect | Decorator | Proxy |
|--------|-----------|-------|
| Intent | Add responsibilities | Control access |
| Knows wrapped type at compile time? | Yes -- receives it via constructor | May create it internally (lazy proxy) |
| Stacking | Commonly chained (stream wrappers) | Rarely chained |
| Typical uses | Logging, caching, encryption, compression | Lazy init, security, remote, virtual |

**Can a class be both?** Yes. Spring's `@Transactional` proxy both controls access (starts/commits/rolls back a transaction) and adds behavior (transaction management). The classification depends on which intent dominates.

**JDK examples:**
- Decorator: `BufferedInputStream`, `Collections.synchronizedList()`
- Proxy: `Collections.unmodifiableList()`, `java.lang.reflect.Proxy`, `java.rmi` stubs, Spring AOP proxies

**Common interview debate -- `Collections.unmodifiableList()`:** This is frequently classified as a Decorator, but the Proxy argument is stronger. A Decorator *adds* behavior (e.g., `BufferedInputStream` adds buffering). `unmodifiableList()` does not add behavior -- it *restricts access* by throwing `UnsupportedOperationException` on any mutating operation (`add`, `set`, `remove`). Controlling access is the defining intent of the Proxy pattern (specifically a *protection proxy*). The wrapper does not enhance the list; it guards it. If you encounter this debate in an interview, acknowledge both sides but argue Proxy: restricting access is not the same as adding functionality.

---

<!-- id: design-patterns/template-method-vs-strategy -->
## A6. Template Method vs Strategy ★★

**Direct answer:**
- **Template Method** uses *inheritance*: define the skeleton in a base class, let subclasses override specific steps.
- **Strategy** uses *composition*: inject an algorithm object from outside.

### Template Method

```java
public abstract class DataParser {
    // The template method -- final so subclasses can't change the algorithm's structure
    public final List<Record> parse(InputStream input) {
        String raw = readData(input);
        List<String> tokens = tokenize(raw);
        List<Record> records = convertToRecords(tokens);
        validate(records);
        return records;
    }

    protected abstract List<String> tokenize(String raw);       // hook: subclass provides
    protected abstract List<Record> convertToRecords(List<String> tokens);

    protected String readData(InputStream input) { /* default impl */ return ""; }
    protected void validate(List<Record> records) { /* optional hook, default no-op */ }
}

public class CsvParser extends DataParser {
    @Override
    protected List<String> tokenize(String raw) { /* CSV splitting */ return List.of(); }
    @Override
    protected List<Record> convertToRecords(List<String> tokens) { /* ... */ return List.of(); }
}
```

### When Template Method is the better choice

Despite "prefer composition over inheritance," Template Method wins when:

1. **The algorithm skeleton is fixed and must not be altered.** The `final` template method guarantees the step order. With Strategy, the client could call steps out of order or skip them.
2. **Multiple steps must vary together.** If steps 2 and 4 of a 5-step algorithm always change as a pair, a single subclass overrides both. With Strategy you would need two coordinated strategy objects.
3. **Framework extension points.** JDK's `AbstractList.get()` and `size()` are template hooks -- subclasses provide them, and the base class builds `iterator()`, `indexOf()`, `contains()`, etc. on top.

**JDK examples:**
- Template Method: `AbstractList`, `AbstractMap`, `HttpServlet.service()` dispatching to `doGet`/`doPost`.
- Strategy: `Comparator`, `LayoutManager`, `javax.servlet.Filter`.

---

<!-- id: design-patterns/adapter-vs-facade-vs-bridge -->
## A7. Adapter vs Facade vs Bridge ★★

**Direct answer:**

| Pattern | Purpose | Direction |
|---------|---------|-----------|
| Adapter | Make an *existing* interface compatible with a *required* interface | Wraps ONE existing class/interface |
| Facade | Provide a *simplified* interface to a *complex subsystem* | Wraps MANY classes |
| Bridge | Decouple an *abstraction* from its *implementation* so both can vary independently | Splits one class hierarchy into TWO |

### Adapter

```java
// You have this legacy class
public class LegacyRectangle {
    public void draw(int x1, int y1, int x2, int y2) { /* ... */ }
}

// Your framework expects this interface
public interface Shape {
    void draw(int x, int y, int width, int height);
}

// Adapter bridges the gap
public class RectangleAdapter implements Shape {
    private final LegacyRectangle legacy;

    public RectangleAdapter(LegacyRectangle legacy) { this.legacy = legacy; }

    @Override
    public void draw(int x, int y, int width, int height) {
        legacy.draw(x, y, x + width, y + height);    // translates the call
    }
}
```

**JDK:** `Arrays.asList()` adapts an array to the `List` interface. `InputStreamReader` adapts a byte stream to a character stream.

### Facade

```java
// Complex subsystem: Compiler has Lexer, Parser, AST optimizer, CodeGenerator
public class CompilerFacade {
    public byte[] compile(String source) {
        List<Token> tokens  = new Lexer().tokenize(source);
        ASTNode ast         = new Parser().parse(tokens);
        ASTNode optimized   = new Optimizer().optimize(ast);
        return new CodeGenerator().generate(optimized);
    }
}
// Client calls compilerFacade.compile(source) instead of orchestrating four classes.
```

**JDK:** `javax.faces.context.FacesContext` is a facade over servlet request/response/session. Spring's `JdbcTemplate` is a facade over raw JDBC.

### Bridge

```java
// Abstraction hierarchy
public abstract class Notification {
    protected final MessageSender sender;      // <-- bridge to implementation

    public Notification(MessageSender sender) { this.sender = sender; }
    public abstract void send(String message);
}

public class UrgentNotification extends Notification {
    public UrgentNotification(MessageSender sender) { super(sender); }
    public void send(String message) { sender.send("[URGENT] " + message); }
}

// Implementation hierarchy
public interface MessageSender {
    void send(String message);
}

public class EmailSender implements MessageSender {
    public void send(String message) { /* send email */ }
}

public class SmsSender implements MessageSender {
    public void send(String message) { /* send SMS */ }
}

// Usage: new UrgentNotification(new SmsSender()).send("Server down");
```

Abstraction (`Notification` hierarchy) and implementation (`MessageSender` hierarchy) vary independently.

**JDK:** JDBC itself is a Bridge -- `DriverManager` / `Connection` / `Statement` are the abstraction; each database vendor provides the implementation.

### When does an Adapter become a Facade?

An Adapter wraps **one** interface and makes it conform to **another specific** interface. If you find yourself wrapping **multiple** classes or simplifying a workflow rather than translating a signature, you have crossed into Facade territory.

---

<!-- id: design-patterns/dependency-injection -->
## A8. Dependency Injection ★

**Direct answer:** DI solves the problem of *tight coupling*: when a class creates its own dependencies, it cannot be tested, reused, or reconfigured without modifying the class itself.

### Without DI -- tightly coupled

```java
public class OrderService {
    private final MySqlOrderRepository repo = new MySqlOrderRepository(); // hard-coded
    private final SmtpEmailService email = new SmtpEmailService();        // hard-coded

    public void placeOrder(Order order) {
        repo.save(order);
        email.sendConfirmation(order);
    }
}
// Cannot unit test without a real MySQL database and SMTP server.
```

### With DI -- loosely coupled

```java
public class OrderService {
    private final OrderRepository repo;
    private final EmailService email;

    public OrderService(OrderRepository repo, EmailService email) {   // dependencies injected
        this.repo = repo;
        this.email = email;
    }

    public void placeOrder(Order order) {
        repo.save(order);
        email.sendConfirmation(order);
    }
}

// In a test:
OrderService svc = new OrderService(new FakeOrderRepository(), new FakeEmailService());
```

### DI the principle vs DI the container

The junior developer is *partially* right. Constructor injection is just passing arguments. That alone gives you testability and loose coupling. You do not need Spring or Guice.

A **DI container** (Spring, Guice, Dagger) adds:
- Automatic wiring -- you declare dependencies, the container resolves and injects them.
- Lifecycle management -- the container controls when objects are created and destroyed.
- Scope management -- singleton, prototype, request, session scopes.
- AOP integration -- the container can wrap injected beans with proxies for transactions, security, etc.

**The principle is essential. The container is optional.** Many projects benefit from manual DI (see Google's "Dagger" or even plain constructors). The container shines in large applications where manual wiring becomes tedious.

**Spring example:**

```java
@Service
public class OrderService {
    private final OrderRepository repo;
    private final EmailService email;

    @Autowired  // Spring resolves and injects matching beans
    public OrderService(OrderRepository repo, EmailService email) {
        this.repo = repo;
        this.email = email;
    }
}
```

---

<!-- id: design-patterns/immutable-object-pattern -->
## A9. Immutable Object Pattern ★★

**Direct answer:** To create a truly immutable class: make the class `final`, make all fields `private final`, provide no setters, perform defensive copies of mutable inputs and outputs, and ensure no mutable state leaks via methods.

### Complete example

```java
public final class Money {                                  // 1. class is final
    private final BigDecimal amount;                        // 2. fields are private final
    private final Currency currency;
    private final List<String> auditLog;

    public Money(BigDecimal amount, Currency currency, List<String> auditLog) {
        this.amount = amount;                               // BigDecimal is immutable -- safe
        this.currency = currency;                           // Currency is immutable -- safe
        this.auditLog = List.copyOf(auditLog);              // 3. defensive copy of mutable input
    }

    public BigDecimal getAmount()     { return amount; }
    public Currency getCurrency()     { return currency; }
    public List<String> getAuditLog() { return auditLog; }  // List.copyOf returns unmodifiable
                                                             // 4. no setters anywhere
    public Money add(Money other) {
        if (!this.currency.equals(other.currency))
            throw new IllegalArgumentException("Currency mismatch");
        List<String> newLog = new ArrayList<>(this.auditLog);
        newLog.addAll(other.auditLog);
        return new Money(this.amount.add(other.amount), this.currency, newLog);  // return new instance
    }
}
```

### Subtle mistakes that break immutability

**Mistake 1: Mutable field without defensive copy**
```java
public class BrokenImmutable {
    private final Date createdAt;

    public BrokenImmutable(Date createdAt) {
        this.createdAt = createdAt;      // caller can mutate: createdAt.setTime(0)
    }

    public Date getCreatedAt() {
        return createdAt;                // caller can mutate the returned reference
    }
}
```

**Fix:** `this.createdAt = new Date(createdAt.getTime())` in the constructor and `return new Date(createdAt.getTime())` in the getter. Or better: use `java.time.Instant` which is immutable.

**Mistake 2: Array fields**
```java
private final byte[] data;  // arrays are always mutable
// Fix: clone in constructor and getter, or use List.of()/ByteBuffer.wrap().asReadOnlyBuffer()
```

**Mistake 3: Non-final class**
```java
public class NotFinalImmutable { /* ... */ }
// A subclass can add mutable fields, breaking the immutability contract.
```

### Java records (Java 14+)

```java
public record Point(int x, int y) {}
// Compiler generates: constructor, getters, equals, hashCode, toString
// Fields are private final. Class is implicitly final.
```

**Where records fall short:**
- No defensive copying in the canonical constructor by default -- you must add a compact constructor for mutable components.
- Cannot extend another class (records implicitly extend `java.lang.Record`).
- All fields are exposed via accessors -- no encapsulation of internal state.

```java
public record Event(String name, List<String> tags) {
    public Event {                                      // compact constructor
        tags = List.copyOf(tags);                       // defensive copy -- essential
    }
}
```

### Bug analysis of Q9's `Event` class

The `Event` class in Q9 claims to be immutable but has **three bugs**:

1. **`Date startDate` is not defensively copied in the constructor.** `Date` is mutable. The caller retains a reference to the original `Date` object and can mutate it: `date.setTime(0)` changes the Event's internal state. **Fix:** `this.startDate = new Date(startDate.getTime())` in the constructor.

2. **`Date startDate` is not defensively copied in the getter.** `getStartDate()` returns a direct reference to the internal `Date`. Any caller can mutate it. **Fix:** `return new Date(startDate.getTime())` in the getter. Or better: use `java.time.Instant` or `LocalDateTime`, which are immutable.

3. **`List<String> tags` is not defensively copied.** The constructor stores the caller's list reference directly. The caller can add or remove elements after construction: `tags.add("hacked")`. Likewise, `getTags()` returns the same mutable reference. **Fix:** `this.tags = List.copyOf(tags)` in the constructor. `List.copyOf()` returns an unmodifiable list, so the getter is also safe.

The corrected version:

```java
public final class Event {
    private final String name;
    private final Instant startDate;          // use immutable type instead of Date
    private final List<String> tags;

    public Event(String name, Instant startDate, List<String> tags) {
        this.name = name;
        this.startDate = startDate;           // Instant is immutable -- no copy needed
        this.tags = List.copyOf(tags);        // defensive copy
    }

    public String getName()         { return name; }
    public Instant getStartDate()   { return startDate; }
    public List<String> getTags()   { return tags; }     // List.copyOf returns unmodifiable
}
```

**JDK immutable classes:** `String`, `Integer` (all wrappers), `BigDecimal`, `LocalDate`, `Path`, `Optional`.

---

<!-- id: design-patterns/solid-principles-real-world-violations -->
## A10. SOLID Principles -- Real-World Violations ★★★

### S -- Single Responsibility Principle

**Violation:** A `UserService` that handles authentication, authorization, profile CRUD, email notifications, and audit logging.

```java
// Violation
public class UserService {
    public User authenticate(String username, String password) { /* ... */ }
    public boolean authorize(User user, String resource)       { /* ... */ }
    public void updateProfile(User user, ProfileDto dto)       { /* ... */ }
    public void sendWelcomeEmail(User user)                    { /* ... */ }
    public void logAuditEvent(User user, String action)        { /* ... */ }
}
```

**Fix:** Split into `AuthenticationService`, `AuthorizationService`, `UserProfileService`, `NotificationService`, and `AuditService`. Each has one reason to change.

### O -- Open/Closed Principle

**Violation:** Adding a new payment method requires modifying existing code.

```java
// Violation
public class PaymentProcessor {
    public void process(Payment payment) {
        if (payment.getType() == PaymentType.CREDIT_CARD) { /* ... */ }
        else if (payment.getType() == PaymentType.PAYPAL)  { /* ... */ }
        else if (payment.getType() == PaymentType.CRYPTO)  { /* ... */ }  // new type = modify this class
    }
}
```

**Fix:** Use polymorphism.

```java
public interface PaymentHandler {
    boolean supports(PaymentType type);
    void process(Payment payment);
}

public class PaymentProcessor {
    private final List<PaymentHandler> handlers;

    public PaymentProcessor(List<PaymentHandler> handlers) { this.handlers = handlers; }

    public void process(Payment payment) {
        handlers.stream()
            .filter(h -> h.supports(payment.getType()))
            .findFirst()
            .orElseThrow(() -> new UnsupportedOperationException("No handler for " + payment.getType()))
            .process(payment);
    }
}
// Adding a new payment type = adding a new class. No existing code changes.
```

### L -- Liskov Substitution Principle

**Violation:** `Square extends Rectangle` where `setWidth` and `setHeight` break the parent's contract.

```java
// Violation
public class Rectangle {
    protected int width, height;
    public void setWidth(int w)  { this.width = w; }
    public void setHeight(int h) { this.height = h; }
    public int area()            { return width * height; }
}

public class Square extends Rectangle {
    @Override public void setWidth(int w)  { this.width = w; this.height = w; }
    @Override public void setHeight(int h) { this.width = h; this.height = h; }
}

// Client code that works with Rectangle:
Rectangle r = new Square();
r.setWidth(5);
r.setHeight(3);
assert r.area() == 15; // FAILS: area is 9
```

**Fix:** Do not make `Square` extend `Rectangle`. Use separate classes, or use an immutable `Shape` interface where this problem cannot arise.

### I -- Interface Segregation Principle

**Violation:** A "fat" interface that forces implementors to provide methods they do not need.

```java
// Violation
public interface Worker {
    void work();
    void eat();
    void sleep();
}

public class Robot implements Worker {
    public void work()  { /* ... */ }
    public void eat()   { throw new UnsupportedOperationException(); }  // robots don't eat
    public void sleep() { throw new UnsupportedOperationException(); }  // robots don't sleep
}
```

**Fix:** Split into `Workable`, `Eatable`, `Sleepable`. Classes implement only what they need.

```java
public interface Workable { void work(); }
public interface Eatable  { void eat(); }
public interface Sleepable { void sleep(); }

public class Robot implements Workable {
    public void work() { /* ... */ }
}

public class Human implements Workable, Eatable, Sleepable {
    public void work()  { /* ... */ }
    public void eat()   { /* ... */ }
    public void sleep() { /* ... */ }
}
```

### D -- Dependency Inversion Principle (most commonly violated alongside SRP)

**Violation:** High-level module depends directly on a low-level module.

```java
// Violation
public class ReportGenerator {
    private final MySqlDatabase db = new MySqlDatabase();  // depends on concrete class

    public Report generate() {
        List<Row> data = db.query("SELECT ...");
        return new Report(data);
    }
}
```

**Fix:** Depend on abstractions.

```java
public interface DataSource {
    List<Row> query(String sql);
}

public class ReportGenerator {
    private final DataSource dataSource;

    public ReportGenerator(DataSource dataSource) {    // depends on abstraction
        this.dataSource = dataSource;
    }

    public Report generate() {
        List<Row> data = dataSource.query("SELECT ...");
        return new Report(data);
    }
}
```

Now `ReportGenerator` can work with MySQL, PostgreSQL, an in-memory mock, or a CSV file -- without any code change.

**The two most commonly violated principles in practice are SRP and DIP.** SRP violations manifest as "god classes" that accumulate responsibilities over time. DIP violations manifest as `new` keywords scattered through business logic, making unit testing impossible without a full runtime environment. Both are fixed the same way: introduce interfaces at module boundaries and inject dependencies.

---

<!-- id: design-patterns/iterator-pattern -->
## A11. Iterator Pattern ★★

**Direct answer:** The Iterator pattern provides a way to access elements of a collection sequentially without exposing its internal structure. Java's `Iterator` has `remove()` to allow safe removal during traversal -- something the enhanced for-loop cannot do.

### Why `remove()` exists

The for-each loop (`for (T item : collection)`) uses an `Iterator` internally, but provides no way to remove elements during iteration. Calling `collection.remove()` during a for-each loop triggers `ConcurrentModificationException`. The `Iterator.remove()` method is the only safe way to remove elements while iterating.

### What goes wrong: fail-fast and ConcurrentModificationException

```java
// BROKEN -- throws ConcurrentModificationException
List<String> names = new ArrayList<>(List.of("Alice", "Bob", "Charlie", "Dave"));
for (String name : names) {
    if (name.startsWith("C")) {
        names.remove(name);  // modifies the list while iterating
    }
}
```

**How fail-fast works:** `ArrayList` maintains a `modCount` field. Each structural modification (add, remove) increments it. The iterator captures the expected `modCount` at creation time. On every call to `next()`, the iterator checks whether `modCount` has changed. If it has, it throws `ConcurrentModificationException`.

### Correct approaches

```java
// Approach 1: Iterator.remove()
List<String> names = new ArrayList<>(List.of("Alice", "Bob", "Charlie", "Dave"));
Iterator<String> it = names.iterator();
while (it.hasNext()) {
    if (it.next().startsWith("C")) {
        it.remove();  // safe -- the iterator manages modCount
    }
}

// Approach 2: removeIf() (Java 8+) -- preferred
names.removeIf(name -> name.startsWith("C"));
```

### Calling `remove()` twice without `next()`

```java
Iterator<String> it = names.iterator();
it.next();     // "Alice"
it.remove();   // removes "Alice" -- OK
it.remove();   // throws IllegalStateException
```

The contract requires `next()` before each `remove()`. The iterator tracks whether removal is currently legal -- calling `remove()` sets a flag that blocks a second `remove()` until `next()` is called again.

### Why `removeIf()` was added in Java 8

`removeIf()` is a default method on `Collection`. It is preferable because:
1. More concise and readable than the iterator loop.
2. Implementations can optimize -- `ArrayList.removeIf()` avoids gap-shifting by marking elements first, then compacting in one pass (O(n) vs O(n^2) for repeated `Iterator.remove()`).
3. Works with lambda expressions naturally.

### Enumeration vs Iterator vs Spliterator

| Feature | `Enumeration` (Java 1.0) | `Iterator` (Java 1.2) | `Spliterator` (Java 8) |
|---------|--------------------------|----------------------|------------------------|
| Remove during iteration | No | Yes (`remove()`) | No |
| Fail-fast | No | Yes | N/A (designed for splitting) |
| Parallel support | No | No | Yes (`trySplit()`) |
| Naming | `hasMoreElements()` / `nextElement()` | `hasNext()` / `next()` | `tryAdvance()` / `forEachRemaining()` |
| Characteristics | None | None | `ORDERED`, `SORTED`, `SIZED`, `DISTINCT`, etc. |

`Spliterator` exists because `Iterator` is inherently sequential. `Spliterator.trySplit()` can partition a data source for parallel `Stream` processing. It also carries characteristic flags (e.g., `SIZED`, `ORDERED`) that the Stream pipeline uses for optimization.

---

<!-- id: design-patterns/command-pattern -->
## A12. Command Pattern ★★

**Direct answer:** The Command pattern encapsulates a request as an object, decoupling the invoker (who triggers the action) from the receiver (who performs it). This makes it possible to queue, log, and undo operations.

### How Command enables undo/redo

Each command object stores enough state to reverse its action. An undo stack keeps executed commands; popping and calling `undo()` reverses the last action. A redo stack stores undone commands.

### Text editor with undo

```java
// Command interface
public interface EditorCommand {
    void execute();
    void undo();
}

// Concrete command: type text
public class TypeCommand implements EditorCommand {
    private final TextEditor editor;
    private final String text;

    public TypeCommand(TextEditor editor, String text) {
        this.editor = editor;
        this.text = text;
    }

    @Override
    public void execute() {
        editor.type(text);
    }

    @Override
    public void undo() {
        editor.delete(text.length());
    }
}

// Concrete command: delete text
public class DeleteCommand implements EditorCommand {
    private final TextEditor editor;
    private final int count;
    private String deletedText;  // saved for undo

    public DeleteCommand(TextEditor editor, int count) {
        this.editor = editor;
        this.count = count;
    }

    @Override
    public void execute() {
        String current = editor.getText();
        int start = Math.max(0, current.length() - count);
        deletedText = current.substring(start);
        editor.delete(count);
    }

    @Override
    public void undo() {
        editor.type(deletedText);
    }
}

// Invoker with undo/redo stacks
public class EditorInvoker {
    private final Deque<EditorCommand> undoStack = new ArrayDeque<>();
    private final Deque<EditorCommand> redoStack = new ArrayDeque<>();

    public void execute(EditorCommand command) {
        command.execute();
        undoStack.push(command);
        redoStack.clear();  // new action invalidates redo history
    }

    public void undo() {
        if (undoStack.isEmpty()) return;
        EditorCommand command = undoStack.pop();
        command.undo();
        redoStack.push(command);
    }

    public void redo() {
        if (redoStack.isEmpty()) return;
        EditorCommand command = redoStack.pop();
        command.execute();
        undoStack.push(command);
    }
}
```

### Usage

```java
TextEditor editor = new TextEditor();
EditorInvoker invoker = new EditorInvoker();

invoker.execute(new TypeCommand(editor, "Hello "));
invoker.execute(new TypeCommand(editor, "World"));
System.out.println(editor.getText());  // "Hello World"

invoker.undo();
System.out.println(editor.getText());  // "Hello "

invoker.redo();
System.out.println(editor.getText());  // "Hello World"
```

### Real-world frameworks using Command

- **Swing `Action`** -- `javax.swing.Action` is a Command. Menus, toolbars, and keyboard shortcuts can share the same `Action` object.
- **Spring MVC** -- `HandlerAdapter.handle()` treats each HTTP request as a command.
- **CQRS** (Command Query Responsibility Segregation) -- the entire architecture separates commands (writes) from queries (reads).

### Runnable, Callable, and CompletableFuture

`Runnable` is the simplest Command -- it encapsulates an action with no return value:

```java
Runnable command = () -> System.out.println("Executed");
executor.execute(command);  // invoker is decoupled from the action
```

`Callable<V>` extends the concept with a return value and checked exception. `CompletableFuture` composes commands into pipelines:

```java
CompletableFuture
    .supplyAsync(() -> fetchData())       // Command 1
    .thenApply(data -> transform(data))   // Command 2
    .thenAccept(result -> save(result));   // Command 3
```

Each stage is a Command object that the framework invokes when the previous stage completes.

---

<!-- id: design-patterns/chain-of-responsibility -->
## A13. Chain of Responsibility ★★★

**Direct answer:** Chain of Responsibility passes a request along a chain of handlers. Each handler either processes the request and stops the chain, or passes it to the next handler. It eliminates long `if/else` chains and makes the processing pipeline configurable.

### Two variants

| Variant | Behavior | Example |
|---------|----------|---------|
| **Pure chain** | Exactly one handler processes the request | Exception handling, event bubbling in GUI |
| **Pipeline chain** | Every handler processes, then passes along | Servlet filters, logging, middleware |

### Refactoring the nested if/else

The question's `RequestHandler` with authentication, rate limiting, logging, and business logic all in one method is the classic problem. Refactored:

```java
// Handler interface
public interface RequestFilter {
    Response handle(Request request, FilterChain chain);
}

// Chain implementation
public class FilterChain {
    private final List<RequestFilter> filters;
    private int index = 0;

    public FilterChain(List<RequestFilter> filters) {
        this.filters = filters;
    }

    public Response proceed(Request request) {
        if (index < filters.size()) {
            return filters.get(index++).handle(request, this);
        }
        return Response.ok();  // end of chain
    }
}

// Authentication filter
public class AuthFilter implements RequestFilter {
    private final AuthService authService;

    public AuthFilter(AuthService authService) { this.authService = authService; }

    @Override
    public Response handle(Request request, FilterChain chain) {
        if (request.getToken() == null) return Response.unauthorized();
        User user = authService.validate(request.getToken());
        if (user == null) return Response.unauthorized();
        request.setUser(user);
        return chain.proceed(request);  // pass to next handler
    }
}

// Rate limiting filter
public class RateLimitFilter implements RequestFilter {
    private final RateLimiter rateLimiter;

    public RateLimitFilter(RateLimiter rateLimiter) { this.rateLimiter = rateLimiter; }

    @Override
    public Response handle(Request request, FilterChain chain) {
        if (rateLimiter.isExceeded(request.getUser())) {
            return Response.tooManyRequests();
        }
        return chain.proceed(request);
    }
}

// Logging filter
public class LoggingFilter implements RequestFilter {
    @Override
    public Response handle(Request request, FilterChain chain) {
        logger.info("Request from " + request.getUser().getName());
        return chain.proceed(request);
    }
}
```

### Assembly

```java
FilterChain chain = new FilterChain(List.of(
    new AuthFilter(authService),
    new RateLimitFilter(rateLimiter),
    new LoggingFilter(),
    (req, c) -> businessService.process(req)  // terminal handler
));
Response response = chain.proceed(request);
```

Adding or removing a filter requires no changes to other filters. Reordering is trivial.

### Servlet FilterChain

`javax.servlet.FilterChain` is the textbook implementation:

```java
public class MyFilter implements javax.servlet.Filter {
    @Override
    public void doFilter(ServletRequest request, ServletResponse response,
                         FilterChain chain) throws IOException, ServletException {
        // Pre-processing
        long start = System.currentTimeMillis();

        chain.doFilter(request, response);  // passes to next filter or servlet

        // Post-processing
        long duration = System.currentTimeMillis() - start;
        logger.info("Request took " + duration + "ms");
    }
}
```

The key insight is `chain.doFilter()` -- it invokes the next handler. If you omit this call, the chain stops (useful for authentication filters that reject invalid requests).

### Spring HandlerInterceptor

Spring's `HandlerInterceptor` is a variation with explicit pre/post hooks:

```java
public class AuthInterceptor implements HandlerInterceptor {
    @Override
    public boolean preHandle(HttpServletRequest request,
                             HttpServletResponse response, Object handler) {
        // return false to stop the chain
        return isAuthenticated(request);
    }

    @Override
    public void postHandle(...) { /* after handler, before view */ }

    @Override
    public void afterCompletion(...) { /* always runs, even on exception */ }
}
```

### java.util.logging chain

`java.util.logging.Logger` has parent loggers. When a logger publishes a record, it passes to its own handlers, then (if `useParentHandlers` is true) passes the record up to the parent logger -- a classic chain of responsibility going up the logger hierarchy.

---

<!-- id: design-patterns/builder-vs-constructor-telescoping -->
## A14. Builder vs Constructor Telescoping ★★

**Direct answer:** The Builder pattern becomes essential when a class has more than 3-4 optional parameters. The "telescoping constructor" anti-pattern creates exponential constructor overloads -- unreadable, error-prone (parameter order mistakes), and impossible to maintain as the parameter count grows.

### The problem: telescoping constructors

The question's `ServerConfig` has 4 constructors and 8 parameters. Adding a ninth parameter (e.g., `connectionPoolSize`) would require updating every constructor. With 8 optional parameters, you would need 2^8 = 256 constructors to cover all combinations. In practice, developers settle for a few "common" constructors, forcing callers to pass defaults for parameters they do not care about:

```java
// Caller wants ssl=true and logging=true, but must specify maxConnections and timeout too
new ServerConfig("localhost", 8080, true, 100, 30000, true, "INFO", 3);
// Which int is maxConnections? Which is timeout? Easy to swap by mistake.
```

### The fix: Builder pattern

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

    private ServerConfig(Builder builder) {
        this.host = Objects.requireNonNull(builder.host, "host is required");
        this.port = builder.port;
        this.ssl = builder.ssl;
        this.maxConnections = builder.maxConnections;
        this.timeout = builder.timeout;
        this.logging = builder.logging;
        this.logLevel = builder.logLevel;
        this.retryCount = builder.retryCount;
    }

    // Getters omitted for brevity

    public static class Builder {
        // Required
        private final String host;
        private final int port;

        // Optional with defaults
        private boolean ssl = false;
        private int maxConnections = 100;
        private int timeout = 30_000;
        private boolean logging = false;
        private String logLevel = "INFO";
        private int retryCount = 3;

        public Builder(String host, int port) {
            this.host = host;
            this.port = port;
        }

        public Builder ssl(boolean ssl)                   { this.ssl = ssl; return this; }
        public Builder maxConnections(int maxConnections) { this.maxConnections = maxConnections; return this; }
        public Builder timeout(int timeout)               { this.timeout = timeout; return this; }
        public Builder logging(boolean logging)           { this.logging = logging; return this; }
        public Builder logLevel(String logLevel)          { this.logLevel = logLevel; return this; }
        public Builder retryCount(int retryCount)         { this.retryCount = retryCount; return this; }

        public ServerConfig build() {
            if (port <= 0 || port > 65535) throw new IllegalArgumentException("Invalid port: " + port);
            if (retryCount < 0) throw new IllegalArgumentException("retryCount must be >= 0");
            return new ServerConfig(this);
        }
    }
}
```

### Usage -- clear, self-documenting

```java
ServerConfig config = new ServerConfig.Builder("api.example.com", 443)
    .ssl(true)
    .logging(true)
    .logLevel("DEBUG")
    .build();
// No ambiguity. Only specify what you need. Validation at build time.
```

### When Builder becomes essential

1. **More than 3-4 optional parameters** -- constructor overloading becomes unmanageable.
2. **Same-type parameters** -- `new Config("host", 8080, 100, 30000)` -- which `int` is which?
3. **Immutable target objects** -- the builder is mutable during construction; the product is immutable after `build()`.
4. **Validation at build time** -- the `build()` method can enforce cross-field constraints (e.g., if `ssl` is true, port must be 443).
5. **Fluent API** -- builders read like a configuration DSL.

### StringBuilder vs GoF Builder

`StringBuilder` is a *builder* in the colloquial sense (builds up a `String` incrementally), but it is not the GoF Builder pattern. The GoF Builder separates the *construction process* (Director) from the *representation* (Builder). `StringBuilder` has no Director and always produces a `String`. JDK's `Locale.Builder` and `HttpRequest.newBuilder()` are closer to the GoF intent because they construct complex objects with many optional parts and validate at build time.

---

<!-- id: design-patterns/java-stream-api-which-design-patterns -->
## A15. Java Stream API: Which Design Patterns? ★★★

**Direct answer:** The Stream API is a masterclass in combining multiple design patterns. At least four patterns are at work in a single pipeline.

### Pattern breakdown

```java
List<String> result = employees.stream()
    .filter(e -> e.getSalary() > 50000)
    .map(Employee::getName)
    .sorted(Comparator.naturalOrder())
    .collect(Collectors.toList());
```

### 1. Iterator (internal iteration)

`Stream` replaces the external `Iterator` with internal iteration. Instead of the client pulling elements with `hasNext()`/`next()`, the stream pushes elements through the pipeline. The underlying `Spliterator` governs traversal and can split for parallelism.

```java
// External iteration (Iterator pattern)
Iterator<Employee> it = employees.iterator();
while (it.hasNext()) {
    Employee e = it.next();
    // process
}

// Internal iteration (Stream)
employees.stream().forEach(e -> /* process */);
```

### 2. Strategy (lambdas as strategies)

Each lambda or method reference is a Strategy. The pipeline operations are parameterized with behavior:

```java
.filter(e -> e.getSalary() > 50000)   // Predicate<Employee> is a Strategy for filtering
.map(Employee::getName)                // Function<Employee, String> is a Strategy for transformation
.sorted(Comparator.naturalOrder())     // Comparator<String> is a Strategy for ordering
```

The operations (`filter`, `map`, `sorted`) define *what* to do (filter, transform, sort). The lambdas define *how*. This is Strategy -- the algorithm is selected by the caller.

### 3. Builder (pipeline construction)

Each intermediate operation returns a new `Stream`, building up the pipeline specification without executing it:

```java
Stream<Employee> s1 = employees.stream();                       // source
Stream<Employee> s2 = s1.filter(e -> e.getSalary() > 50000);    // adds filter stage
Stream<String>   s3 = s2.map(Employee::getName);                // adds map stage
Stream<String>   s4 = s3.sorted(Comparator.naturalOrder());     // adds sort stage
// Nothing has executed yet -- the pipeline is a specification (like a Builder before build())
List<String> result = s4.collect(Collectors.toList());           // terminal = build()
```

The terminal operation (`collect`) triggers execution, like `Builder.build()`.

### 4. Decorator / Pipeline (operation composition)

Each intermediate operation wraps the upstream stream, adding behavior. `filter(predicate)` creates a stream that decorates the source with filtering logic. `map(function)` creates a stream that decorates with transformation logic. This is structurally identical to the Decorator pattern:

```java
// Analogous to IO stream decorators:
InputStream raw      = new FileInputStream("data.gz");
InputStream buffered = new BufferedInputStream(raw);       // wraps raw
InputStream ungzipped = new GZIPInputStream(buffered);     // wraps buffered

// Stream pipeline:
Stream<Employee> source = employees.stream();              // raw source
Stream<Employee> filtered = source.filter(...);            // wraps source
Stream<String> mapped = filtered.map(...);                 // wraps filtered
```

### Lazy evaluation and patterns

Lazy evaluation means intermediate operations build a chain of decorators without processing data. Only the terminal operation drives iteration through the decorator chain. This is what enables:
- **Short-circuiting** -- `findFirst()` can stop after one match without processing the entire source.
- **Fusion** -- multiple `map` operations can be composed into a single function application per element.

### Collectors: Strategy + Builder

`Collector` is itself a mini-Builder with Strategies:

| Collector method | Role |
|-----------------|------|
| `supplier()` | Creates the mutable result container (Builder's initial state) |
| `accumulator()` | Adds an element to the container (Builder's accumulation step) |
| `combiner()` | Merges two containers for parallel execution |
| `finisher()` | Final transformation (Builder's `build()`) |
| `characteristics()` | Optimization hints (CONCURRENT, UNORDERED, IDENTITY_FINISH) |

```java
Collectors.toList()          // Strategy: collect into a List
Collectors.groupingBy(...)   // Strategy: collect into a Map<K, List<V>>
Collectors.joining(", ")     // Strategy: collect into a String
```

### Stream.builder() vs the pipeline

`Stream.builder()` is a literal Builder that constructs the *source* of a stream:

```java
Stream<String> stream = Stream.<String>builder()
    .add("Alpha")
    .add("Beta")
    .add("Gamma")
    .build();
```

The pipeline (`stream().filter().map()`) is a Decorator chain that decorates the source. These are distinct: `Stream.builder()` builds the data, while the pipeline operations build the processing logic.

**Summary table:**

| Pattern | Where in Stream API |
|---------|-------------------|
| Iterator | `Spliterator` drives traversal; `Stream` replaces external `Iterator` with internal iteration |
| Strategy | Lambdas/method references parameterize `filter`, `map`, `sorted`, `collect` |
| Builder | Intermediate operations build up a pipeline spec; terminal operation triggers execution |
| Decorator | Each intermediate operation wraps the upstream `Stream`, adding behavior |
