# JVM Internals -- Interview Questions

> Difficulty: ★★ Intermediate | ★★★ Advanced

---

<!-- id: jvm-internals/jvm-architecture-three-subsystems -->
### Q1. ★★ Describe the high-level architecture of the JVM. What are the three main subsystems and how do they interact? Given the following program, trace which subsystem handles each step from class file to execution:

```java
public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("Alice");
        System.out.println(names.get(0));
    }
}
```

---

<!-- id: jvm-internals/jvm-memory-layout -->
### Q2. ★★ Explain the JVM memory layout. Given this code, draw what is on the Heap versus the Stack when execution reaches the line marked `// HERE`:

```java
public class Layout {
    private static final int THRESHOLD = 10;
    private int[] data;

    public Layout(int size) {
        this.data = new int[size];
    }

    public static void main(String[] args) {
        Layout obj = new Layout(5);
        int localVar = 42;
        String msg = "hello";
        // HERE
    }
}
```

Which areas are shared between threads and which are per-thread?

---

<!-- id: jvm-internals/gc-roots-and-live-object-identification -->
### Q3. ★★★ Walk through what happens when a GC cycle identifies live objects. What qualifies as a GC root? After line 8 below, which objects are eligible for garbage collection and why?

```java
1  public static void main(String[] args) {
2      Object a = new Object();       // obj1
3      Object b = new Object();       // obj2
4      Object c = new Object();       // obj3
5      a = b;
6      b = null;
7      c = new Object();              // obj4
8      // Which of obj1, obj2, obj3, obj4 can be GC'd?
9  }
```

Explain why a circular reference between two unreachable objects is still collected.

---

<!-- id: jvm-internals/classloader-delegation-model -->
### Q4. ★★ Explain the ClassLoader delegation model. Study the code below and answer: which ClassLoader loads each class, and what happens if `MyClassLoader` tries to load its own version of `java.lang.String`?

```java
public class MyClassLoader extends ClassLoader {
    @Override
    protected Class<?> findClass(String name) throws ClassNotFoundException {
        byte[] bytes = loadBytesFromCustomSource(name);
        return defineClass(name, bytes, 0, bytes.length);
    }

    public static void main(String[] args) throws Exception {
        MyClassLoader cl = new MyClassLoader();
        Class<?> clazz = cl.loadClass("com.example.Plugin");
        // clazz references java.lang.String internally
        // Which ClassLoader loads String? Which loads Plugin?
    }
}
```

---

<!-- id: jvm-internals/class-loading-process-loading-linking -->
### Q5. ★★★ What are the three phases of class loading (Loading, Linking, Initialization)? During Linking, what happens in Verification, Preparation, and Resolution? Look at this code -- explain why `Config` is loaded but never initialized:

```java
public class Main {
    public static void main(String[] args) {
        int val = Config.MAX_SIZE;
        System.out.println(val);
    }
}

class Config {
    static final int MAX_SIZE = 100;         // compile-time constant
    static { System.out.println("Config initialized!"); }  // never prints
}
```

What would change if `MAX_SIZE` were assigned from a method call instead of a literal?

---

<!-- id: jvm-internals/tiered-compilation-and-jit-c1-c2 -->
### Q6. ★★★ Explain tiered compilation in HotSpot. What do C1 and C2 compilers each optimize for, what are the five compilation tiers, and how does the JVM decide to promote a method from interpreted to compiled? Given this code, predict the compilation progression:

```java
public class HotLoop {
    public static int compute(int n) {
        int sum = 0;
        for (int i = 0; i < n; i++) {
            sum += i * i;
        }
        return sum;
    }

    public static void main(String[] args) {
        for (int i = 0; i < 100_000; i++) {
            compute(1000);  // When does this get JIT-compiled?
        }
    }
}
```

---

<!-- id: jvm-internals/string-pool-location-across-java-versions -->
### Q7. ★★ Where does the String pool live in Java 6, Java 7, and Java 8+? What practical problems did the old location cause? Predict the output of each comparison below and explain why:

```java
String s1 = new String("hello");
String s2 = s1.intern();
String s3 = "hello";
String s4 = new String("hel") + new String("lo");
String s5 = s4.intern();

System.out.println(s1 == s2);   // ?
System.out.println(s2 == s3);   // ?
System.out.println(s4 == s5);   // ?
```

---

<!-- id: jvm-internals/permgen-vs-metaspace -->
### Q8. ★★ What is the difference between PermGen and Metaspace? Why was PermGen removed, and can Metaspace still run out of memory? What happens when this code runs in a loop inside an application server with hot-deploy:

```java
// In a web application's ContextListener:
public void contextInitialized(ServletContextEvent e) {
    DriverManager.registerDriver(new com.example.MyDriver());
}
// contextDestroyed() does NOT deregister the driver
// The app is redeployed 50 times...
```

---

<!-- id: jvm-internals/memory-leaks-in-java -->
### Q9. ★★★ Java has garbage collection, yet memory leaks still occur. Look at this cache implementation and identify why it leaks. Then describe two more distinct patterns that cause memory leaks in long-running applications:

```java
public class LeakyCache {
    private static final Map<String, byte[]> cache = new HashMap<>();

    public byte[] getData(String key) {
        if (!cache.containsKey(key)) {
            byte[] data = loadFromDatabase(key);  // 1 MB each
            cache.put(key, data);
        }
        return cache.get(key);
    }
    // No eviction, no size limit, static reference -- what happens over weeks?
}
```

---

<!-- id: jvm-internals/jvm-tuning-flags-and-diagnosis -->
### Q10. ★★ You inherit a Java service that suffers frequent Full GC pauses averaging 3 seconds. The current flags are:

```
-Xms512m -Xmx4g -XX:+UseParallelGC
```

Walk through the JVM flags and tools you would use to diagnose and tune this. Explain what `-Xms`, `-Xmx`, `-XX:+UseG1GC`, `-XX:MaxGCPauseMillis`, and `-XX:+HeapDumpOnOutOfMemoryError` do. What is your first change and why?

---

<!-- id: jvm-internals/jvm-safepoints -->
### Q11. ★★★ What are JVM safepoints? When does the JVM need to reach a safepoint, and what are common causes of long "time to safepoint" pauses? Consider this code -- why might it prevent the JVM from reaching a safepoint promptly?

```java
public long processArray(int[] data) {
    // This is a counted loop with no safepoint poll
    long sum = 0;
    for (int i = 0; i < data.length; i++) {
        sum += data[i];
    }
    return sum;
}
// data.length = 500_000_000
```

---

<!-- id: jvm-internals/escape-analysis-and-stack-allocation -->
### Q12. ★★★ What is Escape Analysis and when does the JVM skip heap allocation? In the code below, which objects are candidates for scalar replacement and which must be heap-allocated? Explain your reasoning:

```java
public class EscapeDemo {
    public long computeDistance(int x1, int y1, int x2, int y2) {
        Point p1 = new Point(x1, y1);   // Does this escape?
        Point p2 = new Point(x2, y2);   // Does this escape?
        long dx = p1.x - p2.x;
        long dy = p1.y - p2.y;
        return dx * dx + dy * dy;
    }

    public Point createAndReturn(int x, int y) {
        Point p = new Point(x, y);      // Does this escape?
        return p;
    }

    record Point(int x, int y) {}
}
```

---

<!-- id: jvm-internals/compressed-oops-ordinary-object-pointers -->
### Q13. ★★ What are Compressed Oops (Ordinary Object Pointers)? Why does the JVM use them by default, and at what heap size do they stop working? What is the practical consequence of increasing your heap from 31 GB to 33 GB in terms of actual usable memory?

---

<!-- id: jvm-internals/string-deduplication-g1-gc -->
### Q14. ★★ How does G1 GC's String Deduplication (`-XX:+UseStringDeduplication`) work? When is it useful versus wasteful? Consider this scenario:

```java
// A service that reads 10 million CSV rows per hour.
// Column 3 is "country" -- one of ~200 distinct values.
// Each row creates a new String for the country field.
// How much memory could string deduplication save?
// When would you prefer intern() instead?
```

---

<!-- id: jvm-internals/what-happens-when-you-run-java-myclass -->
### Q15. ★★★ What happens when you run `java MyClass` from the command line? Trace the complete JVM startup sequence from the OS process creation to the first line of `main()` executing, covering: JVM bootstrap, classloading, bytecode verification, linking, initialization, interpreter startup, and JIT compilation. Use this program as a concrete example:

```java
public class MyClass {
    static int counter = initCounter();

    static int initCounter() {
        System.out.println("Static initializer running");
        return 0;
    }

    public static void main(String[] args) {
        System.out.println("Hello, JVM! counter=" + counter);
    }
}
```

---
