# Core Java Interview Questions

---

<!-- id: core-java/integer-cache-gotcha -->
### Q1 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        Integer a = 127;
        Integer b = 127;
        Integer c = 128;
        Integer d = 128;

        System.out.println(a == b);
        System.out.println(c == d);
    }
}
```

---

<!-- id: core-java/string-pool-and-intern -->
### Q2 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        String s1 = "hello";
        String s2 = "hello";
        String s3 = new String("hello");
        String s4 = new String("hello").intern();

        System.out.println(s1 == s2);
        System.out.println(s1 == s3);
        System.out.println(s1 == s4);
    }
}
```

---

<!-- id: core-java/initialization-order -->
### Q3 ★★ — What's the output?

```java
public class Test {
    static {
        System.out.println("Static block");
    }

    {
        System.out.println("Instance block");
    }

    public Test() {
        System.out.println("Constructor");
    }

    public static void main(String[] args) {
        System.out.println("Main");
        new Test();
        new Test();
    }
}
```

---

<!-- id: core-java/constructor-calls-overridden-method -->
### Q4 ★★★ — What's the output?

```java
// assume separate files
public class Parent {
    public Parent() {
        print();
    }
    public void print() {
        System.out.println("Parent");
    }
}

public class Child extends Parent {
    private int x = 10;

    @Override
    public void print() {
        System.out.println("Child: x = " + x);
    }

    public static void main(String[] args) {
        new Child();
    }
}
```

---

<!-- id: core-java/finally-runs-even-after-return -->
### Q5 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        try {
            System.out.println("try");
            return;
        } finally {
            System.out.println("finally");
        }
    }
}
```

---

<!-- id: core-java/finally-modifies-a-primitive-after-return -->
### Q6 ★★★ — What's the output?

```java
public class Test {
    public static int getValue() {
        int x = 1;
        try {
            return x;
        } finally {
            x = 99;
        }
    }

    public static void main(String[] args) {
        System.out.println(getValue());
    }
}
```

---

<!-- id: core-java/pattern-matching-instanceof-java-16 -->
### Q7 ★★ — What's the output? Does Line A compile?

```java
public class Test {
    public static String describe(Object obj) {
        if (!(obj instanceof String s)) {
            return "Not a string";
        }
        return s.toUpperCase();   // Line A
    }

    public static void main(String[] args) {
        System.out.println(describe("hello"));
        System.out.println(describe(42));
        System.out.println(describe(null));
    }
}
```

---

<!-- id: core-java/swap-doesnt-work -->
### Q8 ★★ — What's the output?

```java
public class Test {
    public static void swap(Integer a, Integer b) {
        Integer temp = a;
        a = b;
        b = temp;
    }

    public static void main(String[] args) {
        Integer x = 1;
        Integer y = 2;
        swap(x, y);
        System.out.println("x = " + x + ", y = " + y);
    }
}
```

---

<!-- id: core-java/implicit-casting-with-compound-assignment -->
### Q9 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        byte b = 10;
        // b = b + 1;      // Line A
        b += 1;             // Line B

        short s = 100;
        // s = s + 1;       // Line C
        s += 1;             // Line D
        s++;                // Line E

        System.out.println(b + ", " + s);
    }
}
```

Will this compile? What's the output? Why do Lines A and C fail to compile if uncommented, while Lines B, D, and E work?

---

<!-- id: core-java/equals-and-reference-equality-with-mixed -->
### Q10 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        Object obj = "hello";
        String str = "hello";

        System.out.println(obj == str);
        System.out.println(obj.equals(str));

        obj = new Object();
        System.out.println(obj.equals("hello"));
    }
}
```

---

<!-- id: core-java/static-method-hiding -->
### Q11 ★★ — Can you override a static method? What about hiding? What's the output?

```java
// assume separate files
public class Parent {
    public static void greet() {
        System.out.println("Hello from Parent");
    }
}

public class Child extends Parent {
    public static void greet() {
        System.out.println("Hello from Child");
    }

    public static void main(String[] args) {
        Parent p = new Child();
        p.greet();
    }
}
```

---

<!-- id: core-java/hashcode-equals-contract -->
### Q12 ★★ — Why must you override `hashCode()` when you override `equals()`? What breaks if you don't?

---

<!-- id: core-java/stringbuilder-doesnt-override-equals -->
### Q13 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        String s1 = "Java";
        String s2 = "Java";
        StringBuilder sb1 = new StringBuilder("Java");
        StringBuilder sb2 = new StringBuilder("Java");

        System.out.println(s1.equals(s2));
        System.out.println(sb1.equals(sb2));
    }
}
```

---

<!-- id: core-java/exception-swallowed-by-finally -->
### Q14 ★★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        try {
            try {
                throw new RuntimeException("inner");
            } finally {
                throw new RuntimeException("finally");
            }
        } catch (RuntimeException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

---

<!-- id: core-java/abstract-class-vs-interface-java-8 -->
### Q15 ★★ — Compare abstract classes and interfaces in Java 8+. When would you choose one over the other?

---

<!-- id: core-java/variable-shadowing -->
### Q16 ★★ — What's the output?

```java
public class Test {
    int x = 10;
    static int y = 20;

    public static void main(String[] args) {
        int y = 30;
        System.out.println(y);
        System.out.println(Test.y);

        Test t = new Test();
        t.print(40);
    }

    void print(int x) {
        System.out.println(x);
        System.out.println(this.x);
    }
}
```

---

<!-- id: core-java/method-overloading-resolution-order -->
### Q17 ★★★ — What's the output?

```java
public class Test {
    public static void print(int x) {
        System.out.println("int: " + x);
    }
    public static void print(long x) {
        System.out.println("long: " + x);
    }
    public static void print(Integer x) {
        System.out.println("Integer: " + x);
    }
    public static void print(Object x) {
        System.out.println("Object: " + x);
    }

    public static void main(String[] args) {
        print(5);
    }
}
```

What if the `print(int)` method is removed? And then if `print(long)` is also removed?

---

<!-- id: core-java/final-reference-vs-final-object -->
### Q18 ★★ — What's the output?

```java
public class Test {
    private final int[] arr = {1, 2, 3};

    public static void main(String[] args) {
        Test t = new Test();
        t.arr[0] = 99;
        System.out.println(t.arr[0]);
        // t.arr = new int[]{4, 5, 6};  // Uncomment this — what happens?
    }
}
```

---

<!-- id: core-java/sealed-classes-and-exhaustive-pattern -->
### Q19 ★★★ — Does this compile? What's the output? Why is no `default` branch required in the switch?

```java
sealed interface Shape permits Circle, Square {}
record Circle(double radius) implements Shape {}
record Square(double side) implements Shape {}
// record Triangle(double base, double height) implements Shape {}  // Line A

public class Test {
    static double area(Shape s) {
        return switch (s) {
            case Circle c  -> Math.PI * c.radius() * c.radius();
            case Square sq -> sq.side() * sq.side();
        };
    }

    public static void main(String[] args) {
        System.out.printf("%.2f%n", area(new Circle(5)));
        System.out.printf("%.2f%n", area(new Square(3)));
    }
}
```

Can Line A be uncommented?

---

<!-- id: core-java/nan-weirdness -->
### Q20 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        System.out.println(1.0 == 1.0);
        System.out.println(Double.NaN == Double.NaN);
        System.out.println(Double.NaN != Double.NaN);

        Double a = Double.NaN;
        Double b = Double.NaN;
        System.out.println(a.equals(b));
    }
}
```

---

<!-- id: core-java/enum-constructor -->
### Q21 ★★ — What's the output?

```java
enum Color {
    RED, GREEN, BLUE;

    Color() {
        System.out.println("Constructor called for " + this.name());
    }
}

public class Test {
    public static void main(String[] args) {
        Color c = Color.RED;
    }
}
```

---

<!-- id: core-java/advanced-enum-features -->
### Q22 ★★ — Can an enum implement an interface? Can it have abstract methods? Give an example.

---

<!-- id: core-java/covariant-return-types -->
### Q23 ★★ — What's the output?

```java
// assume separate files
public class Base {
    public Number getValue() {
        return 42;
    }
}

public class Derived extends Base {
    @Override
    public Integer getValue() {
        return 99;
    }

    public static void main(String[] args) {
        Base b = new Derived();
        System.out.println(b.getValue());
    }
}
```

Why does this compile?

---

<!-- id: core-java/diamond-problem-class-wins-rule -->
### Q24 ★★★ — Does this compile? If so, what's the output?

```java
interface Greeting {
    default void hello() {
        System.out.println("Hello from Greeting");
    }
}

interface Farewell {
    default void hello() {
        System.out.println("Hello from Farewell");
    }
}

class Base {
    public void hello() {
        System.out.println("Hello from Base");
    }
}

public class Test extends Base implements Greeting, Farewell {
    public static void main(String[] args) {
        new Test().hello();
    }
}
```

What happens if `Test` does not extend `Base`?

---

<!-- id: core-java/lambdas-and-effectively-final-variables -->
### Q25 ★★★ — What's the output? What happens if Line A is uncommented?

```java
import java.util.function.*;

public class Test {
    public static void main(String[] args) {
        int x = 10;
        // x++;  // Line A

        Predicate<Integer> greaterThanX = n -> n > x;
        Function<Integer, Integer> doubler = n -> n * 2;

        System.out.println(greaterThanX.test(5));
        System.out.println(greaterThanX.test(15));
        System.out.println(doubler.andThen(n -> n + 1).apply(5));

        Runnable r = () -> System.out.println("run");
        r.run();
    }
}
```

---

<!-- id: core-java/stream-api-reuse-and-lazy-evaluation -->
### Q26 ★★★ — What's the output? What happens if Line A is uncommented?

```java
import java.util.*;
import java.util.stream.*;

public class Test {
    public static void main(String[] args) {
        List<String> names = List.of("Alice", "Bob", "Charlie", "Dave");

        Stream<String> stream = names.stream().filter(s -> s.length() > 3);
        System.out.println(stream.count());
        // stream.findFirst();  // Line A

        names.stream()
            .filter(s -> {
                System.out.println("Filtering: " + s);
                return s.startsWith("C");
            })
            .limit(1)
            .forEach(System.out::println);
    }
}
```

---

<!-- id: core-java/records-java-16 -->
### Q27 ★★ — What's the output? Do Lines A and B compile?

```java
public class Test {
    record Point(int x, int y) {
        Point {
            if (x < 0 || y < 0) throw new IllegalArgumentException("Negative");
        }
        // private int z;  // Line A
    }

    public static void main(String[] args) {
        Point p1 = new Point(1, 2);
        Point p2 = new Point(1, 2);

        System.out.println(p1.x());
        System.out.println(p1.equals(p2));
        System.out.println(p1.hashCode() == p2.hashCode());
        System.out.println(p1);
        // p1.x = 10;  // Line B
    }
}
```

---

<!-- id: core-java/try-with-resources-and-suppressed -->
### Q28 ★★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        try (AutoCloseable a = () -> System.out.println("Close A");
             AutoCloseable b = () -> System.out.println("Close B")) {
            System.out.println("Try body");
            throw new RuntimeException("from try");
        } catch (Exception e) {
            System.out.println("Caught: " + e.getMessage());
            Throwable[] suppressed = e.getSuppressed();
            System.out.println("Suppressed count: " + suppressed.length);
        }
    }
}
```

---

<!-- id: core-java/array-covariance -->
### Q29 ★★ — What's the output?

```java
public class Test {
    public static void main(String[] args) {
        Object[] arr = new String[3];
        arr[0] = "hello";
        arr[1] = 42;
    }
}
```

Does this compile? What happens at runtime?

---

<!-- id: core-java/object-class-methods -->
### Q30 ★★★ — What are the methods defined in `java.lang.Object`? Which ones are `final`? Why does `clone()` have `protected` access?

---

<!-- id: core-java/reflection-risks-encapsulation-bypass-and -->
### Q31 ★★★ — Reflection -- risks, encapsulation bypass, and performance

Given this code that uses reflection to call a private method:

```java
public class Secret {
    private String getSecret() {
        return "top-secret-value";
    }
}

public class ReflectionDemo {
    public static void main(String[] args) throws Exception {
        Secret obj = new Secret();
        Method m = Secret.class.getDeclaredMethod("getSecret");
        m.setAccessible(true);
        String value = (String) m.invoke(obj);
        System.out.println(value);
    }
}
```

1. What are the risks of using reflection like this?
2. How does `setAccessible(true)` bypass encapsulation? What does it
   actually do at the JVM level?
3. How does the Java Platform Module System (JPMS, Java 9+) change
   the behavior of this code? What is `--add-opens` and when would
   you use it?
4. What is the performance cost of reflective invocation vs direct
   method calls? How can you mitigate it?

---

<!-- id: core-java/custom-annotations-retry -->
### Q32 ★★ — Custom Annotations -- write a @Retry annotation

Write a custom `@Retry` annotation with `maxAttempts` and `delay`
parameters. Answer:

1. What `@Retention` and `@Target` do you need, and why?
2. What is the difference between `RetentionPolicy.SOURCE`,
   `RetentionPolicy.CLASS`, and `RetentionPolicy.RUNTIME`?
3. Show how Spring AOP (or a plain `InvocationHandler` proxy) would
   process this annotation at runtime to automatically retry a method
   on failure.
4. Can annotation values be determined at runtime (e.g., from a config
   file)? Why or why not?
