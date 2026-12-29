# JVM Internals -- Interview Answers

---

<!-- id: jvm-internals/jvm-architecture-three-subsystems -->
## A1. JVM Architecture -- Three Subsystems ★★

The JVM consists of three main subsystems:

1. **ClassLoader Subsystem** -- Finds, loads, and links `.class` bytecode into the Runtime Data Areas.
2. **Runtime Data Areas** -- The memory structures the JVM uses at runtime (Heap, Stacks, Method Area, PC Registers, Native Method Stacks).
3. **Execution Engine** -- Reads bytecode from the Runtime Data Areas and executes it. Contains the Interpreter, the JIT Compiler, and the Garbage Collector.

```
 .class files
      |
      v
+---------------------+
| ClassLoader Subsystem|
| (Bootstrap, Platform, App)|
+---------------------+
      |
      v
+---------------------+       +---------------------+
| Runtime Data Areas   | <---> | Execution Engine     |
| - Heap               |       | - Interpreter        |
| - Stacks (per thread)|       | - JIT Compiler (C1/C2)|
| - Method Area        |       | - Garbage Collector  |
| - PC Registers       |       +---------------------+
| - Native Method Stacks|              |
+---------------------+               v
                              Native Method Interface
                                       |
                                       v
                              Native Method Libraries
```

**Tracing the example program step by step:**

```java
public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("Alice");
        System.out.println(names.get(0));
    }
}
```

| Step | What happens | Subsystem |
|------|-------------|-----------|
| 1 | `App.class` is located on the classpath and loaded | ClassLoader |
| 2 | `App` class metadata is placed in the Method Area; bytecode is stored | Runtime Data Areas |
| 3 | `ArrayList.class` and `String.class` are loaded (delegation to Bootstrap/App CL) | ClassLoader |
| 4 | `main()` starts executing via the interpreter; a stack frame is pushed | Execution Engine |
| 5 | `new ArrayList<>()` allocates an object on the Heap | Runtime Data Areas |
| 6 | `"Alice"` string literal is resolved from the constant pool to the String pool (Heap) | Runtime Data Areas |
| 7 | If `main()` is called many times, C1/C2 JIT-compiles it to native code | Execution Engine (JIT) |
| 8 | When objects become unreachable, GC reclaims heap memory | Execution Engine (GC) |

**How they interact:** The ClassLoader loads bytecode and places class metadata into the Method Area and object instances onto the Heap. The Execution Engine reads bytecode from the Method Area, manipulates objects on the Heap, and uses the per-thread Stack for method frames. When a method becomes "hot," the JIT compiler replaces interpreted bytecode with native machine code.

**Common misconception:** The GC is part of the Execution Engine, not a separate subsystem. It runs inside the JVM process, not alongside it.

---

<!-- id: jvm-internals/jvm-memory-layout -->
## A2. JVM Memory Layout ★★

```mermaid
graph TD
    subgraph "JVM Memory"
        subgraph "Heap (shared across threads)"
            subgraph "Young Generation"
                E["Eden"]
                S0["Survivor 0"]
                S1["Survivor 1"]
            end
            O["Old Generation (Tenured)"]
        end

        subgraph "Non-Heap"
            M["Metaspace (class metadata, method bytecode)"]
            CC["Code Cache (JIT-compiled native code)"]
        end

        subgraph "Per-Thread (one per thread)"
            ST["Stack (frames: locals + operand stack)"]
            PC["PC Register"]
            NS["Native Method Stack"]
        end
    end

    E -->|"Minor GC survivors"| S0
    S0 -->|"Age threshold"| O
    S1 -->|"Age threshold"| O

    style E fill:#66bb6a,color:#fff
    style S0 fill:#42a5f5,color:#fff
    style S1 fill:#42a5f5,color:#fff
    style O fill:#ef5350,color:#fff
    style M fill:#ab47bc,color:#fff
    style ST fill:#ffa726,color:#fff
```

> **Color key:** Green = new objects land here. Blue = survived at least 1 GC. Red = long-lived objects. Purple = class metadata (no size limit by default). Orange = per-thread, not shared.

| Area | Shared? | Stores |
|------|---------|--------|
| **Heap** | Shared across all threads | Object instances and arrays |
| **Stack** (per thread) | Per-thread | Frames: local variables, operand stack, return address |
| **Method Area** (Metaspace since Java 8) | Shared | Class metadata, constant pool, static variables, method bytecode |
| **PC Register** | Per-thread | Address of the current bytecode instruction being executed |
| **Native Method Stack** | Per-thread | Frames for native (C/C++) method calls |

**Analyzing the code at `// HERE`:**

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

```
  STACK (main thread)                          HEAP
 +-------------------------------+    +----------------------------------+
 | main() frame                  |    |                                  |
 |   args    -> -----------------=--->| String[] (length 0)              |
 |   obj     -> -----------------=--->| Layout instance                  |
 |   localVar = 42 (primitive,   |    |   .data -> [int[5]: 0,0,0,0,0]  |
 |              stays on stack)  |    |                                  |
 |   msg     -> -----------------=--->| "hello" (in String pool, Heap)   |
 +-------------------------------+    +----------------------------------+

  METHOD AREA (Metaspace)
 +-------------------------------+
 | Layout.class metadata         |
 |   THRESHOLD = 10 (inlined*)   |
 |   method bytecode             |
 | String.class, Object.class ...|
 +-------------------------------+

 * THRESHOLD is a compile-time constant (static final int literal).
   javac inlines it at usage sites. The field still exists in metadata
   but is never read at runtime.
```

**What lives where:**

| Item | Location | Why |
|------|----------|-----|
| `obj` reference | Stack | Local variable (pointer, 4 or 8 bytes) |
| `Layout` instance | Heap | Object instances always live on the Heap |
| `int[] data` array | Heap | Arrays are objects in Java |
| `localVar = 42` | Stack | Primitive local variable |
| `msg` reference | Stack | Local variable pointing to pooled String |
| `"hello"` String | Heap (String pool) | String literals are interned on the Heap |
| `THRESHOLD = 10` | Method Area (inlined) | `static final` compile-time constant |
| `Layout.class` metadata | Method Area / Metaspace | Class structure, bytecode |

**Key details:**

- The **Heap** is further divided into **Young Generation** (Eden + two Survivor spaces) and **Old Generation** (Tenured). New objects are allocated in Eden; survivors get promoted.
- Each **Stack frame** contains the method's local variable array, its operand stack (used by bytecode instructions), and a reference to the runtime constant pool of the method's class.
- **Metaspace** (the modern Method Area) lives in native memory, not on the Java heap. It grows automatically but can be bounded with `-XX:MaxMetaspaceSize`.

```
            SHARED                          PER-THREAD
 +-------------------------+       +-------------------------+
 |         HEAP            |       | Thread 1                |
 | +---------------------+ |       |  +--------+ +--------+ |
 | | Young Gen            | |       |  | Stack  | | PC Reg | |
 | | +------+ +--------+ | |       |  +--------+ +--------+ |
 | | | Eden | |Survivor| | |       +-------------------------+
 | | +------+ +--------+ | |       | Thread 2                |
 | +---------------------+ |       |  +--------+ +--------+ |
 | | Old Gen              | |       |  | Stack  | | PC Reg | |
 | +---------------------+ |       |  +--------+ +--------+ |
 +-------------------------+       +-------------------------+
 | Method Area (Metaspace) |
 | - Class metadata        |
 | - Constant pool          |
 | - Static variables       |
 +-------------------------+
```

**Common misconception:** "Static variables live on the Stack." They do not. Static variables are part of the class metadata in the Method Area/Metaspace. Local variables live on the Stack; object instances and their fields (including those referenced by statics) live on the Heap.

---

<!-- id: jvm-internals/gc-roots-and-live-object-identification -->
## A3. GC Roots and Live Object Identification ★★★

**Direct answer:** The GC starts from a set of **GC roots** and traverses all references reachable from them. Any object not reachable from a root is eligible for collection -- even if it participates in a circular reference.

**GC Roots include:**

1. **Local variables and parameters** on active thread stacks
2. **Active threads** themselves (the `Thread` objects)
3. **Static fields** of loaded classes
4. **JNI references** from native code
5. **Synchronization monitors** -- objects currently used as monitors
6. **Internal JVM references** (e.g., system ClassLoaders, basic exception classes)

**Analyzing the code:**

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

Trace the references at line 8:

```
After line 2:  a -> obj1,  b -> null,   c -> null
After line 3:  a -> obj1,  b -> obj2,   c -> null
After line 4:  a -> obj1,  b -> obj2,   c -> obj3
After line 5:  a -> obj2,  b -> obj2,   c -> obj3     // obj1 loses its only ref
After line 6:  a -> obj2,  b -> null,   c -> obj3
After line 7:  a -> obj2,  b -> null,   c -> obj4     // obj3 loses its only ref

At line 8:
  GC roots (stack vars):  a -> obj2,  c -> obj4
  Reachable:   obj2 (via a), obj4 (via c)
  ELIGIBLE FOR GC:  obj1 (unreachable since line 5)
                    obj3 (unreachable since line 7)
  NOT eligible:     obj2 (reachable via a)
                    obj4 (reachable via c)
```

**Why circular references are still collected:**

```
  GC Root (stack var)
       |
       v
     [A] ----> [B]
                 |
                 v
               [C] ----> [D]

  Unreachable island (no path from any root):
     [X] ----> [Y]
      ^          |
      +----------+
```

Objects X and Y reference each other, but neither is reachable from any GC root. The mark phase never visits them, so they remain unmarked and are swept. This is why Java's tracing collectors are immune to the circular-reference problem that plagues reference-counting systems (like CPython's basic collector).

**Algorithm walk-through (Mark-and-Sweep):**
1. **Mark phase:** Start from each GC root. Follow every reference. Mark each visited object as "live."
2. **Sweep phase:** Walk the entire heap. Any object not marked is reclaimed. Reset marks on live objects.
3. (Optionally) **Compact phase:** Slide live objects together to eliminate fragmentation.

**Common misconception:** "Setting an object to `null` immediately frees it." It does not. Setting to `null` only removes one reference. The object is reclaimed at the next GC cycle, only if no other references to it exist. In the example, `b = null` does NOT make obj2 eligible -- `a` still points to it.

---

<!-- id: jvm-internals/classloader-delegation-model -->
## A4. ClassLoader Delegation Model ★★

**Direct answer:** The Bootstrap ClassLoader loads `String`. The custom `MyClassLoader` loads `Plugin`. When `MyClassLoader` tries to define its own `java.lang.String`, the JVM throws a `SecurityException`.

**Analyzing the code:**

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
    }
}
```

| Class | Loaded by | Why |
|-------|-----------|-----|
| `com.example.Plugin` | `MyClassLoader` | Not found by any parent; `findClass()` is invoked |
| `java.lang.String` | Bootstrap ClassLoader | Parent-first delegation: Bootstrap finds it first |
| `MyClassLoader` itself | Application ClassLoader | It lives on the classpath |

**Hierarchy:**

```
+---------------------------+
| Bootstrap ClassLoader     |  (loads java.base module / rt.jar)
| (native, written in C++)  |
+---------------------------+
           ^
           | delegates to parent
+---------------------------+
| Platform ClassLoader      |  (loads java.sql, java.xml, etc.)
| (was "Extension" pre-J9)  |
+---------------------------+
           ^
           | delegates to parent
+---------------------------+
| Application ClassLoader   |  (loads classpath / module-path)
| (also called System CL)   |
+---------------------------+
           ^
           | delegates to parent
+---------------------------+
| MyClassLoader             |
+---------------------------+
```

**Delegation flow (parent-first model):**
1. `MyClassLoader` receives `loadClass("com.example.Plugin")`.
2. It first asks its parent (Application CL).
3. Application CL asks Platform CL.
4. Platform CL asks Bootstrap CL.
5. If none of the parents can find the class, control falls back down, and `MyClassLoader`'s own `findClass()` is invoked.

**What happens if you try to load your own `java.lang.String`:**

```java
// This will throw SecurityException at runtime:
defineClass("java.lang.String", myBytes, 0, myBytes.length);
// Exception: "Prohibited package name: java.lang"
```

The JVM explicitly protects the `java.*` package. Even if you override `loadClass()` and skip delegation, `defineClass()` checks the package name and rejects it. This is a security invariant, not just a convention.

**Common misconception:** "You can override `java.lang.*` classes with a custom ClassLoader." You cannot. The JVM enforces package-level protection regardless of your delegation strategy.

---

<!-- id: jvm-internals/class-loading-process-loading-linking -->
## A5. Class Loading Process: Loading, Linking, Initialization ★★★

### Loading
The ClassLoader reads the `.class` file (from disk, network, or generated at runtime) and creates a `java.lang.Class` object representing it in the Method Area.

### Linking (three sub-phases)

| Sub-phase | What happens | Example failure |
|-----------|-------------|-----------------|
| **Verification** | Bytecode is checked for structural correctness, type safety, and adherence to the JVM spec. | `VerifyError` if bytecode was hand-edited to have an invalid stack map |
| **Preparation** | Static fields are allocated and set to **default values** (0, null, false). Not user-assigned values. | -- |
| **Resolution** | Symbolic references in the constant pool are replaced with direct references (memory addresses). Can be lazy. | `NoClassDefFoundError` if a referenced class cannot be found |

### Initialization
The class's `<clinit>` method (static initializer blocks and static field assignments) runs. The JVM guarantees this happens exactly once and is thread-safe.

```
  .class bytes --> [Loading] --> [Linking] --> [Initialization]
                                   |
                        +----------+----------+
                        |          |          |
                   Verify    Prepare    Resolve
```

**Analyzing the code:**

```java
public class Main {
    public static void main(String[] args) {
        int val = Config.MAX_SIZE;
        System.out.println(val);     // Prints 100, but "Config initialized!" never prints
    }
}

class Config {
    static final int MAX_SIZE = 100;         // compile-time constant
    static { System.out.println("Config initialized!"); }
}
```

**Why `Config` is loaded but never initialized:**

`MAX_SIZE` is a `static final` field assigned a **compile-time constant** (an `int` literal). `javac` inlines the value `100` directly into `Main.class`'s bytecode at the usage site. At runtime, `Main` never actually accesses the `Config` class -- the bytecode contains `bipush 100` directly. So `Config` may be loaded (if the JVM resolves the constant pool eagerly), but it is never **initialized** because there is no "active use" of the class.

**What would change if `MAX_SIZE` were assigned from a method call:**

```java
class Config {
    static final int MAX_SIZE = computeMax();  // NOT a compile-time constant
    static int computeMax() { return 100; }
    static { System.out.println("Config initialized!"); }
}
```

Now `MAX_SIZE` is not a compile-time constant (its value is determined at runtime). Accessing `Config.MAX_SIZE` constitutes an **active use**, which triggers initialization. "Config initialized!" would print.

**JLS active use triggers that cause initialization:**
1. `new`, `getstatic`, `putstatic`, `invokestatic` bytecode instructions targeting the class
2. Reflection (`Class.forName()` with default initialize=true)
3. Initializing a subclass triggers superclass initialization
4. The class is the initial class (contains `main()`)

**Common misconception:** "`Class.forName()` and `ClassLoader.loadClass()` do the same thing." They do not. `Class.forName("X")` loads AND initializes the class. `ClassLoader.loadClass("X")` only loads it; initialization is deferred until first active use.

---

<!-- id: jvm-internals/tiered-compilation-and-jit-c1-c2 -->
## A6. Tiered Compilation and JIT (C1, C2) ★★★

**Direct answer:** HotSpot uses tiered compilation by default (since Java 8). The C1 compiler produces lightly optimized code quickly; the C2 compiler produces heavily optimized code slowly. The JVM starts interpreting, then promotes hot methods through increasingly aggressive compilation tiers.

### The Five Tiers

| Tier | Mode | Profiling? | Speed of generated code |
|------|------|-----------|------------------------|
| 0 | Interpreter | Yes (basic counters) | Slowest |
| 1 | C1, no profiling | No | Fast compile, modest code |
| 2 | C1, limited profiling | Yes (invocation + back-edge counters) | Fast compile, modest code |
| 3 | C1, full profiling | Yes (type profiles, branch frequencies) | Fast compile, modest code |
| 4 | C2, full optimization | No (uses profiling data from tier 3) | Slow compile, fastest code |

**Typical promotion path:**

```
Tier 0 (interpret) --> Tier 3 (C1 + full profiling) --> Tier 4 (C2 optimized)
```

If C2's queue is backed up, the JVM may compile at Tier 2 as a fallback. For trivial methods, it may go directly to Tier 1 (C1, no profiling, since there is no need for further optimization).

**Analyzing the example code:**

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
            compute(1000);
        }
    }
}
```

**Compilation progression of `compute()`:**

```
Iteration       What happens
-----------     --------------------------------------------------
1 - ~100        Tier 0: Interpreter executes compute().
                Invocation counter increments each call.
                Back-edge counter increments 1000x per call (the loop).

~100 - ~200     Tier 3: C1 compiles compute() with full profiling.
                The loop's back-edge counter (~100,000) exceeded the
                threshold. C1 inserts profiling instrumentation to
                track branch frequencies and type profiles.

~200+           Tier 4: C2 compiles compute() with full optimization.
                Using Tier 3 profiling data, C2 applies:
                - Loop unrolling (the for loop)
                - Strength reduction (i * i optimization)
                - Range check elimination (no array access, but
                  applies to similar patterns)
                - On-Stack Replacement (OSR) may replace the
                  currently-running interpreted loop mid-execution
```

**How the JVM decides to compile:**
- Each method has an **invocation counter** and a **back-edge counter** (counts loop iterations).
- With **tiered compilation** (default since Java 8), methods progress through tiers with different thresholds: Tier 3 (C1 with full profiling) kicks in after ~200 invocations, and Tier 4 (C2 full optimization) after ~5,000. The classic `-XX:CompileThreshold` (default 10,000) only applies in **non-tiered mode** (`-XX:-TieredCompilation`).
- **On-Stack Replacement (OSR):** For long-running loops, the JVM can replace the currently-executing interpreted frame with compiled code mid-loop, without waiting for the method to exit and re-enter.
- Profiling data collected at Tier 3 informs C2 optimizations: inlining, escape analysis, loop unrolling, dead code elimination, speculative devirtualization.

**Key C2 optimizations:**
- **Inlining:** Copies callee bytecode into the caller, eliminating call overhead.
- **Escape analysis:** If an object does not escape a method, it can be allocated on the stack or even scalar-replaced (broken into individual fields). (See A12 for details.)
- **Speculative devirtualization:** If profiling shows a virtual call always targets one type, compile a direct call with a type guard.
- **Loop unrolling:** Replicate loop body N times to reduce branch overhead.

**Common misconception:** "JIT compilation happens once and the result is permanent." C2-compiled code can be **deoptimized** back to the interpreter if speculative assumptions are invalidated (e.g., a new subclass is loaded that breaks a monomorphic call assumption). This is called an "uncommon trap."

---

<!-- id: jvm-internals/string-pool-location-across-java-versions -->
## A7. String Pool Location Across Java Versions ★★

| Version | String Pool Location | Implication |
|---------|---------------------|-------------|
| Java 6 and earlier | **PermGen** (fixed-size) | Pool limited by `-XX:MaxPermSize`; heavy use of `intern()` could cause `OutOfMemoryError: PermGen space` |
| Java 7 | **Heap** (moved out of PermGen) | Pool benefits from full heap size; collected by normal GC |
| Java 8+ | **Heap** (PermGen replaced by Metaspace entirely) | Same as Java 7; Metaspace holds class metadata, not interned strings |

**Analyzing the code:**

```java
String s1 = new String("hello");
String s2 = s1.intern();
String s3 = "hello";
String s4 = new String("hel") + new String("lo");
String s5 = s4.intern();

System.out.println(s1 == s2);   // false
System.out.println(s2 == s3);   // true
System.out.println(s4 == s5);   // depends on Java version (see below)
```

**Step-by-step memory trace:**

```
Step 1: String s1 = new String("hello");
  - The literal "hello" is placed in the String pool (if not already there).
  - new String(...) creates a SECOND object on the heap, copying the chars.
  - s1 -> heap copy (NOT the pool reference)

Step 2: String s2 = s1.intern();
  - intern() looks up "hello" in the pool. It already exists (from the literal).
  - Returns the pool reference.
  - s2 -> pool reference

Step 3: String s3 = "hello";
  - String literal -> returns existing pool reference.
  - s3 -> pool reference (same as s2)

Step 4: String s4 = new String("hel") + new String("lo");
  - Concatenation via StringBuilder creates a NEW String "hello" on the heap.
  - This "hello" is a different object from both s1 and the pool entry.
  - s4 -> new heap object

Step 5: String s5 = s4.intern();
  - "hello" is already in the pool (from step 1's literal).
  - Returns the existing pool reference.
  - s5 -> pool reference (same as s2 and s3)
```

```
  s1 == s2:  false   s1 is the heap copy; s2 is the pool reference
  s2 == s3:  true    Both are the same pool reference
  s4 == s5:  false   s4 is a new heap object; s5 is the pool reference
```

**Note on `s4 == s5`:** If the literal `"hello"` had NOT been created before `s4.intern()` is called (i.e., no prior use of the `"hello"` literal), then in Java 7+ `intern()` would put the **heap reference itself** into the pool (no copy), making `s4 == s5` return `true`. In this specific code, the literal `"hello"` on line 1 populates the pool first, so `s4 == s5` is `false`.

**Practical problem with the old location:** In Java 6, a web application doing heavy XML parsing or dynamic string creation with `intern()` would fill PermGen and crash. Increasing `-XX:MaxPermSize` only delayed the problem. Moving the pool to the Heap in Java 7 let normal GC manage interned strings alongside other objects.

**Common misconception:** "All string literals are created at class loading time." String literals are resolved lazily. The literal is in the constant pool as a symbolic reference; the `String` object is created the first time the `ldc` instruction for that constant executes.

---

<!-- id: jvm-internals/permgen-vs-metaspace -->
## A8. PermGen vs Metaspace ★★

| Aspect | PermGen (Java 7 and earlier) | Metaspace (Java 8+) |
|--------|------------------------------|----------------------|
| **Location** | Inside the JVM process, contiguous with the Heap | Native memory (outside the Java heap) |
| **Default size** | Fixed; default ~64-82 MB | Unbounded by default; grows as needed |
| **Sizing flag** | `-XX:MaxPermSize` | `-XX:MaxMetaspaceSize` (optional cap) |
| **GC behavior** | Collected during Full GC only | Collected when class metadata is unreachable (ClassLoader is GC'd) |
| **Stored data** | Class metadata, interned strings, static variables | Class metadata, static variables (interned strings moved to Heap in Java 7) |

**Why PermGen was removed:**
1. **Sizing headaches:** Developers had to guess `-XX:MaxPermSize`. Too small and the app crashed; too large and memory was wasted.
2. **Fragmentation:** PermGen was a contiguous block. When classes were unloaded (common in app servers with hot-deploy), the freed space was fragmented and hard to reuse.
3. **Merging HotSpot and JRockit:** Oracle wanted a single JVM codebase. JRockit never had PermGen, so Metaspace was the converged design.

**Analyzing the hot-deploy scenario:**

```java
// contextDestroyed() does NOT deregister the driver
// The app is redeployed 50 times...
```

```
Redeploy 1:
  DriverManager (loaded by Platform CL, lives forever)
      --> MyDriver instance #1
          --> MyDriver.class
              --> WebAppClassLoader #1
                  --> ALL classes loaded by WebAppCL #1

Redeploy 2:
  DriverManager still holds MyDriver #1 AND #2
      --> MyDriver instance #2
          --> MyDriver.class (new version)
              --> WebAppClassLoader #2
                  --> ALL classes loaded by WebAppCL #2

After 50 redeploys:
  50 WebAppClassLoaders alive in Metaspace
  50 copies of every web app class
  Metaspace grows ~50x what it should be
  Eventually: OutOfMemoryError: Metaspace
```

**The root cause:** `DriverManager` is loaded by the Bootstrap ClassLoader and uses a static list. Each redeployed `MyDriver` instance retains a reference chain to its `WebAppClassLoader`, preventing the entire classloader (and all its classes) from being garbage collected.

**Fix:** Always deregister in `contextDestroyed()`:

```java
public void contextDestroyed(ServletContextEvent e) {
    Enumeration<Driver> drivers = DriverManager.getDrivers();
    while (drivers.hasMoreElements()) {
        Driver d = drivers.nextElement();
        if (d.getClass().getClassLoader() == getClass().getClassLoader()) {
            DriverManager.deregisterDriver(d);
        }
    }
}
```

**Can Metaspace run out of memory?** Yes.
- If you set `-XX:MaxMetaspaceSize=128m` and load more class metadata than that, you get `OutOfMemoryError: Metaspace`.
- Even without a cap, if the OS runs out of native memory, allocation fails.
- ClassLoader leaks (as demonstrated above) cause Metaspace to grow continuously.

**Common misconception:** "Metaspace cannot cause OutOfMemoryError because it auto-grows." It can. Auto-growth just means it does not have a hard JVM-imposed limit by default. The operating system's memory is still finite.

---

<!-- id: jvm-internals/memory-leaks-in-java -->
## A9. Memory Leaks in Java ★★★

Despite garbage collection, memory leaks occur when objects are **reachable but no longer needed.** The GC can only collect unreachable objects; if a reference chain from a GC root to a useless object exists, the GC treats it as live.

### Pattern 1: Collections that only grow (the "cache without eviction")

**Analyzing the provided code:**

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
}
```

**What happens over weeks:**

```
Week 1:  cache has 1,000 unique keys  ->  ~1 GB in cache
Week 2:  cache has 5,000 unique keys  ->  ~5 GB in cache
Week 4:  cache has 20,000 unique keys ->  OutOfMemoryError

GC Root chain:
  LeakyCache.class (loaded by App CL, always reachable)
      --> static field 'cache' (HashMap)
          --> 20,000 Entry nodes
              --> 20,000 byte[] arrays (1 MB each)
```

The `static` map is a GC root reference. Every entry added is reachable forever. The GC sees all 20,000 byte arrays as live and cannot reclaim any of them.

**Fix:** Use a bounded cache with eviction:

```java
// Option 1: LRU cache with max size
private static final Map<String, byte[]> cache =
    new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry eldest) {
            return size() > 1000;  // evict when over 1000 entries
        }
    };

// Option 2: WeakHashMap (entries are GC'd when keys are unreachable)
// Option 3: Caffeine or Guava Cache with size/time-based eviction
```

### Pattern 2: Listener/callback registration without deregistration

```java
public class Sensor {
    private final List<SensorListener> listeners = new ArrayList<>();

    public void addListener(SensorListener l) { listeners.add(l); }
    // No removeListener() ever called
}

// Usage in a UI framework:
class DashboardPanel extends JPanel implements SensorListener {
    DashboardPanel(Sensor s) {
        s.addListener(this);  // registers
    }
    // Panel is "closed" but never deregistered from Sensor
    // Sensor holds a reference -> panel + its entire view tree stays in memory
}
```

```
GC Root
  --> Sensor instance
      --> listeners list
          --> DashboardPanel (supposed to be closed)
              --> child components, images, buffers...
              --> ~50 MB retained per "closed" panel
```

**Fix:** Always pair `addListener` with `removeListener` in lifecycle methods. Consider `WeakReference`-based listener lists.

### Pattern 3: ClassLoader leaks in application servers

When a web app is redeployed, the old `WebAppClassLoader` should become unreachable so that all its loaded classes and static fields can be collected. But if **any** reference from outside the webapp (e.g., a JDBC driver registered in `DriverManager`, a thread-local in a container thread, a shutdown hook) holds an object whose class was loaded by the old ClassLoader, the entire ClassLoader -- and every class it loaded -- is retained.

```
GC Root (DriverManager)
    --> JDBC Driver instance
        --> Driver.class
            --> Old WebAppClassLoader
                --> ALL classes it loaded (MB of Metaspace + Heap)
```

**Fix:** Deregister drivers in `contextDestroyed()`. Clear thread-locals. Remove shutdown hooks. Libraries like `ClassLoader Leak Prevention` automate this.

**Common misconception:** "If I call `System.gc()`, leaks will be cleaned up." No. Leaked objects are reachable. `System.gc()` only collects unreachable objects. Forcing GC more often just wastes CPU.

---

<!-- id: jvm-internals/jvm-tuning-flags-and-diagnosis -->
## A10. JVM Tuning Flags and Diagnosis ★★

### Analyzing the scenario

Current flags: `-Xms512m -Xmx4g -XX:+UseParallelGC`

**Three immediate problems:**

| Problem | Why it matters |
|---------|---------------|
| `-Xms512m` != `-Xmx4g` | Heap starts at 512 MB and grows to 4 GB. Resizing happens during GC cycles, adding overhead to each collection. Setting -Xms equal to -Xmx eliminates this overhead. |
| `+UseParallelGC` | Parallel GC is a throughput-oriented collector. It stops the world for BOTH minor and major GC. With a 4 GB heap, Full GC can easily take 3+ seconds. |
| No GC logging enabled | You are flying blind. |

**First change:** Set `-Xms` equal to `-Xmx` and switch to G1GC:

```
-Xms4g -Xmx4g -XX:+UseG1GC -XX:MaxGCPauseMillis=200
```

This eliminates resize overhead during GC cycles and switches to a collector designed for pause-time targets.

### Step-by-step diagnosis approach

**1. Enable GC logging to understand what is happening:**
```
-Xlog:gc*:file=gc.log:time,uptime,level,tags   # Java 9+ unified logging
-verbose:gc -Xloggc:gc.log -XX:+PrintGCDetails  # Java 8
```

**2. Capture a heap dump on OOM:**
```
-XX:+HeapDumpOnOutOfMemoryError
-XX:HeapDumpPath=/var/dumps/
```

**3. Analyze with tools:** `jstat -gcutil <pid>`, `jmap -histo <pid>`, VisualVM, Eclipse MAT for heap dumps, GCViewer / GCEasy for GC logs.

### Key flags explained

| Flag | What it does |
|------|-------------|
| `-Xms512m` | **Initial** heap size. Set equal to `-Xmx` to avoid heap resizing at runtime. |
| `-Xmx4g` | **Maximum** heap size. The upper bound the Heap can grow to. |
| `-XX:+UseG1GC` | Use the G1 (Garbage-First) collector. Default in Java 9+. Targets pause-time goals. |
| `-XX:MaxGCPauseMillis=200` | G1's **target** pause time (soft goal, not a guarantee). G1 adjusts region sizes and collection sets to try to meet it. |
| `-XX:+HeapDumpOnOutOfMemoryError` | Writes a `.hprof` heap dump file when OOM occurs. Essential for post-mortem analysis. |
| `-XX:NewRatio=2` | Ratio of Old Gen to Young Gen (2 means Old is 2x Young). |
| `-XX:MetaspaceSize=256m` | Initial Metaspace threshold before GC triggers to unload classes. |
| `-XX:+UseZGC` | Use ZGC, a low-latency collector with sub-millisecond pauses (Java 15+). |

### Collector selection guide

```
Requirement                   Recommended Collector
--------------------------    ---------------------
Max throughput, big heap      Parallel GC (-XX:+UseParallelGC)
Low latency, medium heap      G1 GC (-XX:+UseG1GC)
Ultra-low latency (<1ms)      ZGC (-XX:+UseZGC) or Shenandoah
Small heap, single CPU        Serial GC (-XX:+UseSerialGC)
```

### Complete tuning workflow for the scenario

1. **Set `-Xms` = `-Xmx`** (both to 4g) -- eliminates heap resize overhead during GC cycles.
2. **Switch to G1 GC** -- designed for pause-time targets; does incremental, region-based collection.
3. **Enable GC logging** -- analyze whether Full GCs are caused by Old Gen filling up (possible memory leak) or promotion rate spikes.
4. **Check promotion rate** -- if objects are promoted to Old Gen too quickly, increase Young Gen with `-XX:NewRatio=1` or `-Xmn`.
5. **If pauses are still too long**, consider ZGC (`-XX:+UseZGC`) for sub-millisecond pauses.
6. **If the heap dump shows a growing data structure**, it is a memory leak (see A9) -- no amount of GC tuning fixes a leak.

**Common misconception:** "Setting a larger heap always reduces GC pauses." A larger heap can make individual GC pauses **longer** because the collector has more memory to scan. The key is choosing the right collector and tuning the generation sizes to match your allocation pattern.

---

<!-- id: jvm-internals/jvm-safepoints -->
## A11. JVM Safepoints ★★★

### What are safepoints?

A **safepoint** is a point in program execution where all thread-local state is known and consistent, allowing the JVM to perform operations that require all threads to be paused or in a known state. The JVM inserts safepoint polls (checks) at specific locations in the generated code.

### When does the JVM need a safepoint?

| Operation | Why it needs a safepoint |
|-----------|------------------------|
| **Garbage Collection** | GC needs a consistent snapshot of all object references. Threads must be stopped so references do not change during the mark phase. |
| **Deoptimization** | When JIT-compiled code assumptions are invalidated, the JVM must replace compiled frames with interpreter frames. |
| **Thread stack dump** | `jstack` or `Thread.getAllStackTraces()` needs consistent stack states. |
| **Biased lock revocation** | Revoking a biased lock requires stopping the thread that holds it. |
| **Class redefinition** | Hot-swapping classes (JVMTI agents, debuggers) needs all threads at known points. |
| **Code cache management** | Flushing the code cache or invalidating compiled methods. |

### Where are safepoint polls inserted?

```
Location                                  Safepoint poll?
----------------------------------------  ---------------
Method entry/exit                         Yes
Back-edge of uncounted loops              Yes (loop with Object iterator, etc.)
Back-edge of COUNTED int loops            NO (before JDK 17)
JNI calls (on return)                     Yes
Allocation sites                          Yes
```

### Analyzing the problem code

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

**Why this prevents timely safepoint arrival:**

Before JDK 17, C2-compiled counted `int` loops (where the loop variable is an `int` and the bound is known) do NOT contain safepoint polls. The JVM omits them as an optimization because it assumes the loop will finish quickly.

With `data.length = 500_000_000`, this loop takes seconds to complete. During that entire time, this thread cannot reach a safepoint. All OTHER threads that have already reached their safepoints are **also frozen**, waiting for this one straggler. The result:

```
Time to safepoint (TTSP) timeline:

Thread 1: [at safepoint, waiting..............................]
Thread 2: [at safepoint, waiting..............................]
Thread 3: [running counted loop.......................] -> safepoint
                                                        ^
                                              All threads frozen
                                              for this entire duration

GC cannot start until ALL threads are at safepoints.
Total pause = time for slowest thread to reach safepoint + GC time
```

**Diagnosis with JVM flags:**

```
# Java 9+: log safepoint activity
-Xlog:safepoint=info

# Java 8:
-XX:+PrintSafepointStatistics -XX:PrintSafepointStatisticsCount=1

# Output shows "spin" and "sync" times -- high sync time means
# a thread is slow to reach a safepoint
```

**Solutions:**

```java
// Solution 1: Use a long loop variable (not an int)
for (long i = 0; i < data.length; i++) {  // long loops get safepoint polls
    sum += data[(int) i];
}

// Solution 2: Break into chunks
for (int i = 0; i < data.length; i += 1024) {
    int end = Math.min(i + 1024, data.length);
    for (int j = i; j < end; j++) {
        sum += data[j];
    }
    // Outer loop back-edge has a safepoint poll
}

// Solution 3: Use JDK 17+ (improvements in JDK 17+, see JDK-8223051)
// JDK 17+ inserts safepoint polls in counted loops by default
// controlled by -XX:+UseCountedLoopSafepoints (on by default since JDK 17)
```

**Common misconception:** "Safepoints only matter during GC." They affect deoptimization, biased locking, debugging, and thread dumps. A long TTSP degrades all of these operations, not just garbage collection.

---

<!-- id: jvm-internals/escape-analysis-and-stack-allocation -->
## A12. Escape Analysis and Stack Allocation ★★★

### What is Escape Analysis?

**Escape Analysis (EA)** is a C2 JIT compiler optimization that determines whether an object allocated inside a method can be accessed (or "escapes") outside that method or thread. Based on the result, the JVM can apply three optimizations:

| EA Result | Optimization | Effect |
|-----------|-------------|--------|
| **No escape** | **Scalar replacement** -- break the object into its individual fields, stored in registers or on the stack | Zero heap allocation, no GC pressure |
| **No escape** | **Stack allocation** (conceptual; HotSpot uses scalar replacement instead) | Object lifetime tied to stack frame |
| **No escape** | **Lock elision** -- remove synchronization on the object | No lock overhead |
| **Arg escape** (passed to a method but does not escape thread) | Possible stack allocation | Reduced GC pressure |
| **Global escape** (stored in a field, returned, or shared between threads) | **Normal heap allocation** | Standard behavior |

### Analyzing the code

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

**Analysis of each allocation:**

```
computeDistance():
  p1 = new Point(x1, y1)
    - Created in the method
    - Only p1.x and p1.y are read
    - Never stored in a field, never returned, never passed to another method
    - VERDICT: No escape -> SCALAR REPLACED
      p1 is eliminated entirely. The JIT uses x1 and y1 directly.

  p2 = new Point(x2, y2)
    - Same analysis as p1
    - VERDICT: No escape -> SCALAR REPLACED

  After EA, computeDistance() compiles to something like:
    long dx = x1 - x2;      // no Point objects at all
    long dy = y1 - y2;
    return dx * dx + dy * dy;

createAndReturn():
  p = new Point(x, y)
    - Created in the method
    - RETURNED to the caller -> escapes the method
    - VERDICT: Global escape -> HEAP ALLOCATED
      The JVM cannot eliminate this allocation because the caller
      needs a reference to the object.
```

**When EA is defeated (common pitfalls):**

```java
// 1. Object stored in a field -> global escape
this.lastPoint = new Point(x, y);

// 2. Object passed to a non-inlined method -> global escape
unknownMethod(new Point(x, y));
// (Unless unknownMethod is inlined, the JVM cannot prove it does not escape)

// 3. Object stored in an array -> global escape (arrays can be shared)
points[i] = new Point(x, y);

// 4. Object used in synchronized block AND escapes -> lock not elided
synchronized(new Object()) { ... }
// Lock IS elided here (object does not escape), but:
synchronized(sharedLock) { ... }
// Lock is NOT elided (sharedLock escapes)
```

**Verifying EA with JVM flags:**

```
# Print which allocations EA eliminates
-XX:+PrintEscapeAnalysis
-XX:+PrintEliminateAllocations

# Or with unified logging (Java 9+):
-Xlog:jit+compilation=debug
```

**Practical impact:** In a hot loop calling `computeDistance()` 10 million times, EA eliminates 20 million Point allocations. Without EA, those 20 million objects create GC pressure and consume ~160 MB of Eden space per cycle (each Point ~ 16 bytes object header + 8 bytes fields).

**Common misconception:** "EA means Java does stack allocation like C++." HotSpot does not literally allocate objects on the stack. It uses **scalar replacement**, which is even better -- the object is completely eliminated, and its fields become local variables or registers. This only works if the object does not escape. If it escapes, it must be heap-allocated regardless.

---

<!-- id: jvm-internals/compressed-oops-ordinary-object-pointers -->
## A13. Compressed Oops (Ordinary Object Pointers) ★★

### What are Compressed Oops?

On a 64-bit JVM, object references (pointers) are 8 bytes each. **Compressed Oops** is a technique where the JVM uses 4-byte references instead of 8-byte references by exploiting the fact that objects are always aligned to 8-byte boundaries.

**How it works:**

```
Uncompressed (64-bit pointer):
  Reference = absolute memory address
  Size: 8 bytes per reference
  Addressable: full 64-bit address space

Compressed (32-bit pointer):
  Reference = (actual_address - base) >> 3   (divide by 8, the alignment)
  Size: 4 bytes per reference
  Addressable: 2^32 * 8 = 32 GB of heap

  To dereference:
  actual_address = base + (compressed_ref << 3)   (multiply by 8)
```

```
Memory with 8-byte alignment:

Address:  0x00  0x08  0x10  0x18  0x20  0x28  ...
          [obj] [obj] [obj] [obj] [obj] [obj]
Compressed
index:     0     1     2     3     4     5    ...

32-bit index can represent 2^32 positions * 8 bytes = ~32 GB
```

### When do they stop working?

| Heap Size | Compressed Oops | Reference Size |
|-----------|----------------|----------------|
| < ~32 GB (with default 8-byte alignment) | **Enabled** (default, `-XX:+UseCompressedOops`) | 4 bytes |
| > ~32 GB (with default alignment) | **Disabled** (cannot encode addresses in 32 bits) | 8 bytes |

> **Note:** The ~32 GB cutoff assumes default 8-byte object alignment. With `-XX:ObjectAlignmentInBytes=16`, compressed oops extend to ~64 GB, but larger alignment wastes space due to padding.

### The 32 GB cliff: when bigger is worse

```
Scenario: Increasing heap from 31 GB to 33 GB

31 GB heap with Compressed Oops:
  - References: 4 bytes each
  - Object headers: 12 bytes (compressed)
  - Usable heap: 31 GB
  - Effective data density: HIGH

33 GB heap WITHOUT Compressed Oops:
  - References: 8 bytes each (doubled!)
  - Object headers: 16 bytes (uncompressed)
  - Every object is ~1.5x larger due to wider references
  - Usable heap: 33 GB, but ~40-50% is consumed by wider references
  - Effective data density: LOWER than 31 GB!
```

**Real-world example:**

```
An application storing 100 million objects, each with 5 reference fields:

With Compressed Oops (31 GB heap):
  References per object: 5 * 4 bytes  = 20 bytes
  Object header:                        12 bytes
  Payload (say 32 bytes of data):       32 bytes
  Total per object:                     64 bytes
  100M objects:                         ~6.0 GB

Without Compressed Oops (33 GB heap):
  References per object: 5 * 8 bytes  = 40 bytes  (+20 bytes!)
  Object header:                        16 bytes   (+4 bytes!)
  Payload:                              32 bytes
  Total per object:                     88 bytes   (37% larger)
  100M objects:                         ~8.2 GB    (2.2 GB wasted on pointers)
```

**Recommendation:** If your application needs more than 31 GB, consider either:
1. Staying at 31 GB and optimizing data structures to fit
2. Jumping to 40+ GB to ensure the extra space compensates for wider references
3. Using `-XX:ObjectAlignmentInBytes=16` to extend compressed oops to ~64 GB (at the cost of more internal fragmentation)

**Common misconception:** "64-bit JVM always uses 8-byte pointers." Not true. By default, any 64-bit JVM with a heap under ~32 GB uses compressed oops with 4-byte references. You would need `-XX:-UseCompressedOops` to force 8-byte references on a small heap.

---

<!-- id: jvm-internals/string-deduplication-g1-gc -->
## A14. String Deduplication (G1 GC) ★★

### How does String Deduplication work?

When `-XX:+UseStringDeduplication` is enabled with G1 GC, the collector identifies `String` objects that have the same `char[]` (or `byte[]` in Java 9+) content and makes them share a single backing array.

**Mechanism:**

```
Before deduplication:

String A: "United States"  -->  byte[] { U,n,i,t,e,d, ,S,t,a,t,e,s }
String B: "United States"  -->  byte[] { U,n,i,t,e,d, ,S,t,a,t,e,s }  (duplicate)
String C: "United States"  -->  byte[] { U,n,i,t,e,d, ,S,t,a,t,e,s }  (duplicate)

After deduplication:

String A: "United States"  --+
String B: "United States"  --+--> byte[] { U,n,i,t,e,d, ,S,t,a,t,e,s }  (shared)
String C: "United States"  --+

The String objects themselves are NOT removed (A, B, C remain separate).
Only the backing byte[] arrays are shared. The duplicate byte[] arrays
are released for GC.
```

**Key details:**
- Candidate strings are **identified during G1 young GC**, but the actual deduplication work (hashing, comparison, and array replacement) is performed by a **dedicated concurrent thread** outside of the stop-the-world pause.
- It only targets strings that have **survived at least one GC** (controlled by `-XX:StringDeduplicationAgeThreshold`, default 3).
- It uses a hash table to find duplicates. The hashing adds some CPU overhead on the concurrent deduplication thread.
- It is **not** the same as `intern()` -- the `String` objects remain separate; only the backing array is shared.

### Analyzing the CSV scenario

```
// A service that reads 10 million CSV rows per hour.
// Column 3 is "country" -- one of ~200 distinct values.
// Each row creates a new String for the country field.
```

**Memory analysis:**

```
Without deduplication or intern():
  10M rows * 1 String per row = 10M String objects
  Average country name: ~10 chars = ~10 bytes (Latin-1 compact strings)
  byte[] overhead: 16 bytes header + 10 bytes data = 26 bytes, padded to 32
  String overhead: 16 bytes header + 12 bytes fields = 28 bytes, padded to 32
  Total per row: ~64 bytes
  10M rows: ~640 MB per hour just for country strings

With String Deduplication:
  10M String objects remain (each 32 bytes)       = 320 MB
  But only 200 distinct byte[] arrays (shared)    = ~6.4 KB
  Savings on byte[] alone: ~320 MB per hour

With intern() instead:
  Only 200 String objects total                   = ~12.8 KB
  10M calls to intern() (hash lookup each time)   = CPU overhead
  But memory savings are maximal
```

**When to use String Deduplication vs `intern()`:**

| Criterion | String Deduplication | `intern()` |
|-----------|---------------------|------------|
| **Code changes required** | None (JVM flag only) | Must modify code |
| **String objects deduplicated** | No (only backing arrays) | Yes (single canonical String) |
| **When savings appear** | After GC cycles (delayed) | Immediately |
| **CPU overhead** | Moderate (hashing during GC) | Per-call overhead for hash lookup |
| **Thread safety** | Built-in (GC is synchronized) | Thread-safe (pool is synchronized) |
| **Best for** | Large apps with unknown duplication patterns | Known high-duplication fields like country codes, status enums |

**For the CSV scenario:** `intern()` is better here because you **know** the country field has only ~200 distinct values. Calling `country = country.intern()` at parse time saves both the String object and the byte[] array, and avoids waiting for GC cycles.

String Deduplication is better when you **do not know** which strings are duplicated, or when modifying the code is not feasible (third-party libraries creating duplicate strings).

**When is it wasteful?**
- When strings are mostly unique (e.g., UUIDs, timestamps) -- the hash table lookup cost adds overhead with no savings.
- With non-G1 collectors (the flag is G1-specific, though ZGC added support in later JDK versions).
- When strings are very short-lived (they get GC'd before deduplication kicks in).

**Common misconception:** "String Deduplication replaces `intern()`." It does not. `intern()` deduplicates the `String` objects themselves (you get the same reference). Deduplication only shares the internal `byte[]` arrays -- the `String` objects remain separate. `s1 == s2` is still `false` after deduplication, but `s1.equals(s2)` is `true` and they share the same backing array.

---

<!-- id: jvm-internals/what-happens-when-you-run-java-myclass -->
## A15. What Happens When You Run `java MyClass` ★★★

### Complete JVM startup sequence

Using this program as a concrete example:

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

### Phase-by-phase trace

```
$ java MyClass
       |
       v
+------------------------------------------------------------------+
| PHASE 1: OS Process Creation                                      |
|                                                                    |
| 1. OS creates a new process                                       |
| 2. OS loads the 'java' launcher executable                        |
| 3. Launcher parses command-line args (classpath, flags, main class)|
| 4. Launcher calls JNI_CreateJavaVM() to initialize the JVM        |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 2: JVM Bootstrap                                            |
|                                                                    |
| 1. Memory regions allocated:                                       |
|    - Heap (Eden, Survivor, Old Gen) per -Xms/-Xmx                 |
|    - Metaspace (native memory, initially small)                    |
|    - Thread stacks, code cache, direct byte buffers                |
| 2. GC threads started (G1: concurrent mark, refine threads, etc.) |
| 3. JIT compiler threads started (C1, C2 compiler queues)          |
| 4. Bootstrap ClassLoader initialized (native, no Java code yet)   |
| 5. Core classes loaded: Object, Class, String, System, Thread...  |
| 6. Main thread created as a Java Thread object                     |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 3: Loading MyClass                                          |
|                                                                    |
| 1. Application ClassLoader searches the classpath for              |
|    MyClass.class                                                   |
| 2. Delegation: App CL -> Platform CL -> Bootstrap CL              |
|    Bootstrap and Platform do not have MyClass -> falls back to App |
| 3. App CL reads MyClass.class bytes from disk                     |
| 4. A java.lang.Class object for MyClass is created in Metaspace   |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 4: Linking                                                  |
|                                                                    |
| 4a. VERIFICATION                                                   |
|   - Bytecode structural checks (magic number 0xCAFEBABE,          |
|     version, constant pool integrity)                              |
|   - Type safety: stack map frames verified, no stack underflows,   |
|     all local variable accesses are type-correct                   |
|   - If verification fails -> VerifyError                           |
|                                                                    |
| 4b. PREPARATION                                                    |
|   - Static fields allocated with DEFAULT values:                   |
|     counter = 0  (default for int, NOT the initCounter() result)   |
|   - Method tables and vtable created                               |
|                                                                    |
| 4c. RESOLUTION (may be lazy)                                       |
|   - Symbolic references in constant pool resolved to direct refs:  |
|     "java/lang/System" -> Class object for System                  |
|     "java/io/PrintStream.println" -> method address                |
|     "initCounter:()I" -> method address                            |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 5: Initialization of MyClass                                |
|                                                                    |
| 1. JVM acquires initialization lock for MyClass                    |
| 2. Superclass (Object) initialized first (already done during      |
|    bootstrap)                                                      |
| 3. <clinit> executes (static initializer):                         |
|    a. counter = initCounter()                                      |
|    b. initCounter() is called via INTERPRETER (not yet compiled)   |
|    c. initCounter() needs System.out.println -> triggers loading   |
|       and initialization of System, PrintStream, etc.              |
|    d. "Static initializer running" is printed                      |
|    e. counter is assigned 0 (the return value)                     |
| 4. MyClass is now fully initialized                                |
|                                                                    |
| Output so far: "Static initializer running"                        |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 6: main() Execution (Interpreted)                           |
|                                                                    |
| 1. JVM locates main(String[]) in MyClass                          |
| 2. A stack frame is pushed for main()                              |
| 3. Interpreter executes bytecode instruction by instruction:       |
|    - getstatic System.out                                          |
|    - new StringBuilder (for string concatenation)                  |
|    - ldc "Hello, JVM! counter="                                    |
|    - getstatic MyClass.counter (value is 0)                        |
|    - invokevirtual StringBuilder.append                            |
|    - invokevirtual PrintStream.println                             |
| 4. "Hello, JVM! counter=0" is printed                              |
|                                                                    |
| Output so far: "Static initializer running"                        |
|                "Hello, JVM! counter=0"                              |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 7: JIT Compilation (would happen if main ran in a loop)     |
|                                                                    |
| Since main() runs only once, it stays interpreted.                 |
| If main() contained a hot loop:                                    |
|   - Tier 0: Interpreter with counters                              |
|   - Tier 3: C1 compiles with profiling (~after 200 invocations)    |
|   - Tier 4: C2 compiles with full optimization (~after 10,000)     |
|   - Optimizations applied: inlining, escape analysis, loop         |
|     unrolling, dead code elimination, devirtualization              |
+------------------------------------------------------------------+
       |
       v
+------------------------------------------------------------------+
| PHASE 8: Shutdown                                                 |
|                                                                    |
| 1. main() returns                                                  |
| 2. JVM checks for non-daemon threads (none remaining)             |
| 3. Shutdown hooks run (Runtime.addShutdownHook registrations)      |
| 4. Finalizers run (if any objects have finalize())                 |
| 5. JVM releases memory, GC threads stop                           |
| 6. JNI_DestroyJavaVM() called                                     |
| 7. OS process exits with code 0                                    |
+------------------------------------------------------------------+
```

### Complete timeline

```
Time ---|--- Action ------------------------------------------------
  0 ms  |  OS forks process, loads 'java' binary
  ~5 ms |  JVM memory regions allocated
 ~10 ms |  Bootstrap ClassLoader loads ~400 core classes
 ~30 ms |  MyClass.class found on classpath and loaded
 ~31 ms |  Bytecode verification passes
 ~32 ms |  Static fields prepared (counter = 0 default)
 ~33 ms |  <clinit> runs: "Static initializer running" printed
 ~34 ms |  main() starts executing (interpreted)
 ~35 ms |  "Hello, JVM! counter=0" printed
 ~36 ms |  main() returns, shutdown sequence begins
 ~40 ms |  Process exits

(Times are illustrative -- actual values vary significantly by hardware,
 JDK version, classpath size, and CDS configuration.
 Actual startup time is dominated by class loading ~400 core classes.)
```

**Common misconception:** "The JVM compiles all code before running it." The JVM starts by **interpreting** all code. JIT compilation only happens for hot methods after they have been executed many times. For a short-lived program like this example, JIT compilation never occurs -- the program runs entirely in the interpreter. This is why short-lived Java programs feel slower than compiled languages: they pay JVM startup cost without benefiting from JIT optimization.

---
