# Modern Java Features Interview Questions (Java 9-21)

---

<!-- id: modern-java-features/optional-misuse-spotter -->
### Q1 ★★ -- Optional Misuse Spotter

Five snippets use `Optional`. For each one, state whether it is **correct** or a **misuse**, and what happens at runtime.

```java
// Snippet A
Optional<String> name = fetchName();
System.out.println(name.get());

// Snippet B
public void greet(Optional<String> name) {
    System.out.println("Hello, " + name.orElse("stranger"));
}

// Snippet C
public class User {
    private Optional<String> middleName = Optional.empty();
}

// Snippet D
Optional<String> opt = Optional.of(null);

// Snippet E
String fallback1 = Optional.of("X").orElse(expensiveCall());
String fallback2 = Optional.of("X").orElseGet(() -> expensiveCall());
// Does expensiveCall() execute in both cases?
```

---

<!-- id: modern-java-features/var-type-inference -->
### Q2 ★★ -- var Type Inference: Which Lines Compile?

For each declaration, answer **compiles** or **does not compile** and explain why.

```java
// 1
var x = 10;

// 2
var list = new ArrayList<>();

// 3
var fn = (String s) -> s.length();

// 4
var obj = null;

// 5
var arr = { 1, 2, 3 };

// 6
var val = switch ("A") { case "A" -> 1; default -> 2; };

// 7
var comparator = (Comparator<String>) (a, b) -> a.compareTo(b);

// 8
public var getName() { return "Alice"; }
```

---

<!-- id: modern-java-features/switch-expressions-and-pattern-matching -->
### Q3 ★★ -- Switch Expressions and Pattern Matching

**Part A.** What does this print?

```java
String result = switch ("B") {
    case "A" -> "first";
    case "B" -> {
        System.out.println("evaluating B");
        yield "second";
    }
    case "C" -> "third";
    default -> "unknown";
};
System.out.println(result);
```

**Part B.** Does this compile? (Java 21)

```java
sealed interface Shape permits Circle, Rectangle {}
record Circle(double r) implements Shape {}
record Rectangle(double w, double h) implements Shape {}

String describe(Shape s) {
    return switch (s) {
        case Circle c   -> "Circle r=" + c.r();
        case Rectangle r -> "Rect " + r.w() + "x" + r.h();
    };
}
```

**Part C.** Arrow syntax vs colon syntax -- what is wrong here?

```java
int x = switch (day) {
    case MONDAY -> { System.out.println("Mon"); yield 1; }
    case TUESDAY: yield 2;
    default -> 0;
};
```

---

<!-- id: modern-java-features/text-blocks -->
### Q4 ★★ -- Text Blocks: What Does This Produce?

**Part A.** What is the exact string value (show whitespace)?

```java
String a = """
        Hello,
        World!
        """;
```

**Part B.** And this one? Note the closing `"""` position.

```java
String b = """
        Hello,
        World!
""";
```

**Part C.** What about escape sequences?

```java
String c = """
        line1\
        line2\s
        line3
        """;
```

---

<!-- id: modern-java-features/module-system-jpms -->
### Q5 ★★★ -- Module System (JPMS)

**Part A.** A library module exposes its public API but uses internal helper classes. Write a `module-info.java` that:
- Exports the `com.lib.api` package to everyone.
- Opens `com.lib.internal` for reflection (e.g., frameworks like Jackson) but does **not** export it at compile time.
- Provides a `com.lib.spi.Plugin` service with implementation `com.lib.internal.DefaultPlugin`.

**Part B.** Two JARs on the modulepath both contain the package `com.util.helpers`. What happens and why? How is this different from the classpath behavior?

**Part C.** Given these two modules:

```java
// module-info.java for module A
module A {
    exports com.a.api;
}

// module-info.java for module B
module B {
    requires A;
}
```

Can code in module B access a `public` class in `com.a.internal` (which is NOT exported)? What about via reflection?

---

<!-- id: modern-java-features/stream-api-advanced -->
### Q6 ★★★ -- Stream API Advanced

**Part A.** What is the difference? Will this code throw?

```java
var list1 = Stream.of(1, 2, 3).collect(Collectors.toList());
list1.add(4); // line X

var list2 = Stream.of(1, 2, 3).toList();
list2.add(4); // line Y
```

**Part B.** Rewrite this `flatMap` using `mapMulti` (Java 16):

```java
Stream.of(Optional.of("a"), Optional.empty(), Optional.of("b"))
      .flatMap(Optional::stream)
      .toList();
```

**Part C.** What does this `teeing` collector produce?

```java
var result = Stream.of(3, 7, 2, 8, 1)
    .collect(Collectors.teeing(
        Collectors.minBy(Comparator.naturalOrder()),
        Collectors.maxBy(Comparator.naturalOrder()),
        (min, max) -> "min=" + min.orElse(0) + " max=" + max.orElse(0)
    ));
System.out.println(result);
```

**Part D.** Given a `Stream<Optional<String>>`, write a one-liner to extract only the present values into a `List<String>`.

---

<!-- id: modern-java-features/records-and-compact-constructors -->
### Q7 ★★ -- Records and Compact Constructors

**Part A.** Does this compile? If so, what does `new Range(5, 3)` produce?

```java
public record Range(int lo, int hi) {
    public Range {
        if (lo > hi) {
            int temp = lo;
            lo = hi;
            hi = temp;
        }
    }
}
```

**Part B.** Does this compile?

```java
public record Point(double x, double y) {
    public Point {
        this.x = Math.abs(x);
        this.y = Math.abs(y);
    }
}
```

**Part C.** Does this compile?

```java
public record Name(String first, String last) {
    public Name {
        Objects.requireNonNull(first);
        Objects.requireNonNull(last);
        first = first.strip();
        last = last.strip();
    }
}
```

---

<!-- id: modern-java-features/sealed-interfaces-pattern-matching -->
### Q8 ★★★ -- Sealed Interfaces + Pattern Matching

**Part A.** This compiles today with no `default` branch. What happens if you later add `record Triangle(double base, double height) implements Shape {}` to the permitted list and recompile only the `Shape` file, NOT the switch?

```java
sealed interface Shape permits Circle, Rectangle {}
record Circle(double r) implements Shape {}
record Rectangle(double w, double h) implements Shape {}

double area(Shape s) {
    return switch (s) {
        case Circle c    -> Math.PI * c.r() * c.r();
        case Rectangle r -> r.w() * r.h();
    };
}
```

**Part B.** Does this compile? Why or why not?

```java
sealed interface Animal permits Dog, Cat {}
final class Dog implements Animal {}
final class Cat implements Animal {}

String sound(Animal a) {
    return switch (a) {
        case Dog d -> "Woof";
        case Cat c -> "Meow";
        default    -> "Unknown";
    };
}
```

**Part C.** Can a sealed interface permit a class in a different package? A different module?

---

<!-- id: modern-java-features/string-enhancements -->
### Q9 ★★ -- String Enhancements (Java 11-17)

What does each snippet print?

```java
// Snippet A
System.out.println("".isEmpty());
System.out.println("".isBlank());
System.out.println("   ".isEmpty());
System.out.println("   ".isBlank());
System.out.println(" ".isBlank()); //   is EM SPACE

// Snippet B
String s = "  hello  ";
System.out.println("[" + s.trim() + "]");
System.out.println("[" + s.strip() + "]");

// Snippet C
System.out.println("Hi %s, age %d".formatted("Alice", 30));

// Snippet D
System.out.println("abc".indent(3));
System.out.println("   abc".indent(-2));

// Snippet E
String result = "hello"
    .transform(s2 -> s2.substring(0, 1).toUpperCase() + s2.substring(1))
    .transform(s2 -> s2 + "!");
System.out.println(result);
```

---

<!-- id: modern-java-features/instanceof-pattern-matching-and-flow -->
### Q10 ★★ -- instanceof Pattern Matching and Guarded Patterns

For each snippet, state whether it **compiles** or **does not compile**, and explain flow scoping.

```java
// Snippet A
Object obj = "hello";
if (obj instanceof String s) {
    System.out.println(s.toUpperCase());
}
System.out.println(s.length()); // <-- this line

// Snippet B
Object obj = "hello";
if (!(obj instanceof String s)) {
    return;
}
System.out.println(s.toUpperCase()); // <-- this line

// Snippet C
Object obj = "hello";
if (obj instanceof String s && s.length() > 3) {
    System.out.println("long string: " + s);
}

// Snippet D
Object obj = "hello";
if (obj instanceof String s || s.length() > 3) {
    System.out.println(s);
}

// Snippet E (Java 21 guarded pattern in switch)
Object obj = "hello";
switch (obj) {
    case String s when s.length() > 3 -> System.out.println("long: " + s);
    case String s                     -> System.out.println("short: " + s);
    default                           -> System.out.println("not a string");
}
```
