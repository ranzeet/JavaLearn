# Core Java Interview Answers

---

<!-- id: core-java/integer-cache-gotcha -->
### A1 — Integer Cache Gotcha

**Output:**
```
true
false
```

**Why:** Java caches `Integer` objects for values in the range **-128 to 127** (the `IntegerCache`). When you assign `Integer a = 127`, autoboxing calls `Integer.valueOf(127)`, which returns a cached instance. Both `a` and `b` point to the same cached object, so `==` is `true`.

For `128`, the value is outside the guaranteed cache range, so `c` and `d` are **not guaranteed to be the same object**. Some JVM implementations may cache beyond -128..127, but the JLS does not require it. Since the references may point to distinct objects, `==` is `false`.

**Common misconception:** Thinking `==` on wrapper types always compares values. It compares **references**, not values. Always use `.equals()` for wrapper comparisons.

---

<!-- id: core-java/string-pool-and-intern -->
### A2 — String Pool and intern()

**Output:**
```
true
false
true
```

**Why:**
- `s1 == s2` is `true` because both string literals `"hello"` resolve to the **same object** in the String pool.
- `s1 == s3` is `false` because `new String("hello")` explicitly creates a new object on the heap, bypassing the pool.
- `s1 == s4` is `true` because `.intern()` returns the canonical pool reference for `"hello"`, which is the same object as `s1`.

**Common misconception:** Believing `new String("hello")` creates only one object. It actually involves two: one in the pool (the literal) and one on the heap (the `new` object).

---

<!-- id: core-java/initialization-order -->
### A3 — Initialization Order

**Output:**
```
Static block
Main
Instance block
Constructor
Instance block
Constructor
```

**Why:** The execution order is:
1. **Static blocks** run once when the class is first loaded (before `main` starts executing its body).
2. `main` executes and prints `"Main"`.
3. `new Test()` triggers: **instance initializer block** first, then **constructor**.
4. Second `new Test()`: instance block again, then constructor again.

**Key rules:**
- Static blocks run **once per class**, in declaration order.
- Instance blocks run **every time** an object is created, before the constructor body, in declaration order.
- Instance blocks are copied by the compiler into every constructor, right after the `super()` call.

---

<!-- id: core-java/constructor-calls-overridden-method -->
### A4 — Constructor Calls Overridden Method

**Output:**
```
Child: x = 0
```

**Why:** When `new Child()` is called, the first thing `Child`'s constructor does (implicitly) is call `super()`, which is `Parent()`. Inside `Parent()`, the call to `print()` is **dynamically dispatched** to `Child.print()` because the actual object is a `Child`. However, at this point, `Child`'s instance variable `x` has **not yet been initialized** to 10 — it still holds the default value `0` for `int`.

The initialization order is: (1) allocate memory and zero-fill fields, (2) parent constructor runs, (3) child field initializers run, (4) child constructor body runs.

**Common misconception:** Expecting `x = 10` because it's declared with an initializer. The initializer runs **after** the superclass constructor completes.

**Takeaway:** Never call overridable methods from a constructor.

---

<!-- id: core-java/finally-runs-even-after-return -->
### A5 — finally Runs Even After return

**Output:**
```
try
finally
```

**Why:** The `finally` block **always** executes, even if the `try` block contains a `return`, `break`, `continue`, or throws an exception. The only exception: `System.exit()` or the JVM crashing.

The `return` in `try` is deferred — `finally` runs before the method actually returns.

---

<!-- id: core-java/finally-modifies-a-primitive-after-return -->
### A6 — finally Modifies a Primitive After return

**Output:**
```
1
```

**Why:** When `return x` is reached, the **value** of `x` (which is `1`) is saved as the return value. The `finally` block then sets `x = 99`, but this modifies the local variable, **not** the saved return value. For primitives, the return value is a copy.

**Common misconception:** Expecting `99` because `finally` runs after the `return`. The return value is "captured" before `finally` modifies `x`.

**Note:** If you returned a mutable object and modified its state in `finally`, the caller **would** see the modification, because the saved return value is a reference to the same object.

---

<!-- id: core-java/pattern-matching-instanceof-java-16 -->
### A7 — Pattern Matching instanceof (Java 16+)

**Output:**
```
HELLO
Not a string
Not a string
```

**Yes, Line A compiles.** This is the key insight of the question.

**Why:** Java 16+ pattern matching introduces **flow scoping** for pattern variables. After the negated check `if (!(obj instanceof String s)) { return; }`, the compiler knows that any code past the `if` block can only be reached when `obj` **is** a `String`. Therefore `s` is in scope at Line A.

Three behaviors to note:
- `describe("hello")`: `obj instanceof String s` matches, the negated check is false, so we skip the `if` body and reach Line A. `s.toUpperCase()` returns `"HELLO"`.
- `describe(42)`: `obj instanceof String s` fails (Integer is not String), the negated check is true, returns `"Not a string"`.
- `describe(null)`: `null instanceof <any type>` is **always false** per the JLS. So the negated check is true, returns `"Not a string"`.

**Common misconception:** Thinking the pattern variable `s` goes out of scope after the `if` block. With flow scoping, the compiler tracks definite assignment: if the only path that skips the assignment also exits the method (via `return`, `throw`, etc.), the variable remains in scope afterward.

**Bonus:** This would NOT compile with `||`: `if (obj instanceof String s || s.length() > 5)` — with `||`, the right side can execute when the left side is false, meaning `s` might not be bound.

---

<!-- id: core-java/swap-doesnt-work -->
### A8 — Swap Doesn't Work

**Output:**
```
x = 1, y = 2
```

**Why:** Since Java is pass-by-value, the `swap` method receives **copies** of the references to the `Integer` objects. Reassigning `a` and `b` inside the method only changes the local copies, not the caller's variables `x` and `y`. Additionally, `Integer` is immutable, so there's no way to modify the underlying value through the reference either.

---

<!-- id: core-java/implicit-casting-with-compound-assignment -->
### A9 — Implicit Casting with Compound Assignment

**Answer:** Yes, it compiles as written. Output:

```
11, 102
```

**Why:** Lines A and C fail to compile if uncommented because the expression `b + 1` (or `s + 1`) promotes the left operand to `int` (since `1` is an `int` literal). The result is `int`, and assigning `int` back to `byte` or `short` is a narrowing conversion requiring an explicit cast: `b = (byte)(b + 1)`.

However, compound assignment operators (`+=`) and increment/decrement (`++`, `--`) include an **implicit narrowing cast**. Per [JLS 15.26.2](https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.26.2):
- `b += 1` is equivalent to `b = (byte)(b + 1)`
- `s += 1` is equivalent to `s = (short)(s + 1)`
- `s++` is equivalent to `s = (short)(s + 1)`

This is a deliberate design decision to make compound operators and increment/decrement practical for `byte`, `short`, and `char` types. Without the implicit cast, `+=` and `++` on these types would always require explicit casts, defeating their purpose.

---

<!-- id: core-java/equals-and-reference-equality-with-mixed -->
### A10 — equals() and Reference Equality with Mixed Types

**Output:**
```
true
true
false
```

**Why:**
- `obj == str`: Both point to the same string literal `"hello"` in the pool. `obj` is declared as `Object` but still references the pooled `String`. Same reference, so `true`.
- `obj.equals(str)`: `obj`'s runtime type is `String`, so `String.equals()` is called. The contents match, so `true`.
- After `obj = new Object()`, calling `obj.equals("hello")` uses `Object.equals()`, which is just `==` (reference comparison). An `Object` and a `String` are never the same reference, so `false`.

**Common misconception:** Thinking the declared type (`Object`) determines which `equals()` runs. It's the **runtime type** that matters (dynamic dispatch).

---

<!-- id: core-java/static-method-hiding -->
### A11 — Static Method Hiding

**Output:**
```
Hello from Parent
```

**Why:** Static methods are **not** overridden — they are **hidden**. Method dispatch for static methods is resolved at **compile time** based on the declared type, not the runtime type. Since `p` is declared as `Parent`, `Parent.greet()` is called.

If `greet()` were an instance method, the output would be `"Hello from Child"` due to dynamic dispatch.

**Common misconception:** Expecting polymorphism to work with static methods. Static methods belong to the class, not the instance.

---

<!-- id: core-java/hashcode-equals-contract -->
### A12 — hashCode/equals Contract

**Direct answer:** If two objects are equal according to `equals()`, they **must** have the same `hashCode()`. Violating this contract breaks hash-based collections (`HashMap`, `HashSet`, `Hashtable`).

**What breaks:**
```java
// import java.util.*;
class Key {
    int id;
    Key(int id) { this.id = id; }
    // equals() uses id, but hashCode() is not overridden
}

Map<Key, String> map = new HashMap<>();
Key k = new Key(1);
map.put(k, "value");
map.get(new Key(1)); // Returns null!
```

The `get` call creates a new `Key` object. It's `equal` to `k`, but has a different `hashCode()` (inherited from `Object` -- HotSpot's default implementation derives hashCode from an internal value, not necessarily the memory address, despite common belief). The `HashMap` looks in the **wrong bucket** and never finds the entry.

**Rules:**
1. If `a.equals(b)`, then `a.hashCode() == b.hashCode()`.
2. If `a.hashCode() != b.hashCode()`, then `!a.equals(b)`.
3. The reverse is not required: unequal objects **may** have the same hash code (collisions are allowed).

---

<!-- id: core-java/stringbuilder-doesnt-override-equals -->
### A13 — StringBuilder Doesn't Override equals()

**Output:**
```
true
false
```

**Why:** `String` overrides `equals()` to compare **character content**. `StringBuilder` does **not** override `equals()` — it inherits `Object.equals()`, which compares **references**. `sb1` and `sb2` are different objects, so `false`.

**Common misconception:** Assuming all similar-looking classes behave the same with `equals()`. Always check whether the class overrides it.

---

<!-- id: core-java/exception-swallowed-by-finally -->
### A14 — Exception Swallowed by finally

**Output:**
```
finally
```

**Why:** The inner `try` throws `RuntimeException("inner")`. Before it propagates, the `finally` block runs and throws `RuntimeException("finally")`. This **replaces** the original exception — the `"inner"` exception is lost (swallowed). The outer `catch` catches `"finally"`.

This is a dangerous antipattern. In production code, if `finally` can throw, the original exception is silently discarded.

**Note:** Java 7+ try-with-resources handles this differently by attaching the secondary exception as a **suppressed** exception (see Q28).

---

<!-- id: core-java/abstract-class-vs-interface-java-8 -->
### A15 — Abstract Class vs Interface (Java 8+)

| Feature | Abstract Class | Interface |
|---|---|---|
| Constructors | Yes | No |
| Instance fields | Yes | No (only `public static final`) |
| Access modifiers | Any | `public` and `private` (Java 9+) |
| Multiple inheritance | No (single class extends) | Yes (class can implement many) |
| Default methods | No (use regular methods) | Yes (Java 8+) |
| Static methods | Yes | Yes (Java 8+) |
| State | Can hold mutable state | Cannot hold instance state |

**When to choose abstract class:**
- You need constructors, instance state, or non-public members.
- You want to provide a common base with partial implementation (Template Method pattern).
- You want to enforce an IS-A relationship.

**When to choose interface:**
- You need multiple inheritance of behavior.
- You want to define a capability/contract without dictating hierarchy.
- You want to allow unrelated classes to share behavior.

**Key Java 8+ change:** Interfaces can have `default` and `static` methods, blurring the line. But interfaces still cannot hold instance state — that remains the fundamental difference.

---

<!-- id: core-java/variable-shadowing -->
### A16 — Variable Shadowing

**Output:**
```
30
20
40
10
```

**Why:**
- `System.out.println(y)` in `main`: The local variable `y = 30` **shadows** the static field `Test.y = 20`. The compiler resolves `y` to the nearest enclosing scope, which is the local variable.
- `System.out.println(Test.y)`: The qualified name bypasses shadowing and accesses the static field directly. Prints `20`.
- `System.out.println(x)` in `print(int x)`: The parameter `x = 40` **shadows** the instance field `this.x = 10`. Prints `40`.
- `System.out.println(this.x)`: Using `this` explicitly accesses the instance field, bypassing the parameter shadow. Prints `10`.

**Key rules:**
- Local variables and parameters shadow fields with the same name.
- Use `this.field` to access a shadowed instance field.
- Use `ClassName.field` to access a shadowed static field.
- Shadowing is legal but discouraged — it makes code harder to read and is a common source of bugs.

**Common misconception:** Thinking the local variable `y = 30` in `main` modifies the static field. Local variables and fields are entirely separate storage locations; shadowing only affects **name resolution**, not the field's value.

---

<!-- id: core-java/method-overloading-resolution-order -->
### A17 — Method Overloading Resolution Order

**Output with all methods present:**
```
int: 5
```

The compiler picks the **most specific** match without any conversions first. `5` is an `int` literal, so `print(int)` is an exact match.

**If `print(int)` is removed:**
```
long: 5
```
The compiler **widens** `int` to `long`. Widening has higher priority than autoboxing.

**If `print(long)` is also removed:**
```
Integer: 5
```
The compiler **autoboxes** `int` to `Integer`. Autoboxing has higher priority than var-args (if any existed).

**Resolution order:** Exact match > Widening > Autoboxing > Var-args.

**Common misconception:** Thinking autoboxing happens before widening. The JLS specifies that widening (a Java 1.0 feature) takes precedence over autoboxing (added in Java 5).

---

<!-- id: core-java/final-reference-vs-final-object -->
### A18 — final Reference vs final Object

**Output:**
```
99
```

Uncommenting the last line causes a **compilation error**.

**Why:** `final` on a reference means the **reference cannot be reassigned** — it must always point to the same array. But the **contents** of the array are not protected by `final`. You can freely modify elements.

`final int[] arr` means: `arr` always points to `{1, 2, 3}`, but `arr[0]` can be changed to `99`.

**Common misconception:** Thinking `final` makes objects immutable. It only prevents reassignment of the variable. For true immutability, the object itself must be immutable (like `String`).

---

<!-- id: core-java/sealed-classes-and-exhaustive-pattern -->
### A19 — Sealed Classes and Exhaustive Pattern Matching (Java 17+/21+)

> `// Requires Java 21+ (or Java 17+ with --enable-preview)` for switch pattern matching on sealed types.

**Yes, it compiles.** Output:

```
78.54
9.00
```

**Why no `default` branch is needed:** `Shape` is a `sealed` interface that **permits only** `Circle` and `Square` as implementations. The compiler can verify at compile time that the `switch` expression covers every possible subtype. Since both `Circle` and `Square` are handled, the switch is **exhaustive** — no `default` is required.

This is a key advantage of sealed types: they enable the compiler to enforce exhaustiveness in `switch` expressions and `if-else` chains, catching missing cases at compile time rather than runtime.

**Line A:** Cannot be uncommented. `Triangle` is not listed in the `permits` clause of `Shape`, so it cannot implement `Shape`. Compilation error: `Triangle` is not allowed in the sealed hierarchy.

**Three rules for permitted subtypes:**
1. Each permitted class must directly extend/implement the sealed type.
2. Each permitted class must be declared `final`, `sealed`, or `non-sealed`.
3. `record` types are implicitly `final`, so records work naturally as permitted subtypes.

**`non-sealed` escape hatch:** A permitted subtype declared `non-sealed` reopens the hierarchy — any class can extend it. This breaks exhaustiveness guarantees for the `non-sealed` branch, requiring a `default` in switch expressions.

**Common misconception:** Thinking sealed types are just about restricting subclassing. The real power is **compiler-verified exhaustive matching**, which eliminates entire categories of bugs where a new subtype is added but switch/if-else chains are not updated.

---

<!-- id: core-java/nan-weirdness -->
### A20 — NaN Weirdness

**Output:**
```
true
false
true
true
```

**Why:**
- `1.0 == 1.0` is simply `true`.
- `Double.NaN == Double.NaN` is `false` — by IEEE 754 specification, NaN is **not equal to anything**, including itself.
- `Double.NaN != Double.NaN` is `true` — the only value where `x != x`.
- `a.equals(b)` is `true` — `Double.equals()` **deliberately** treats `NaN` as equal to `NaN` to satisfy the `equals()` contract (reflexivity: `x.equals(x)` must be `true`).

**Key insight:** The `==` operator follows IEEE 754 rules, but `Double.equals()` follows Java's `equals()` contract. They intentionally disagree on NaN.

**Bonus trap:** `Double.equals()` also distinguishes `+0.0` and `-0.0` (they're unequal), while `==` treats them as equal. The opposite of the NaN behavior.

---

<!-- id: core-java/enum-constructor -->
### A21 — Enum Constructor

**Output:**
```
Constructor called for RED
Constructor called for GREEN
Constructor called for BLUE
```

**Why:** All three enum constants are created when the enum class is loaded, **even though the code only references `Color.RED`**. Accessing any member of the enum triggers class loading, which initializes **all** constants in declaration order.

Enum constructors are implicitly `private` (you cannot instantiate enums with `new`). Each constant is essentially a `public static final` singleton instance.

**Common misconception:** Thinking only the referenced constant is initialized. All enum constants are created during class initialization.

---

<!-- id: core-java/advanced-enum-features -->
### A22 — Advanced Enum Features

**Yes**, an enum can implement interfaces. **Yes**, it can have abstract methods — each constant then provides its own implementation.

```java
interface Describable {
    String describe();
}

enum Operation implements Describable {
    ADD {
        @Override
        public double apply(double a, double b) { return a + b; }
        @Override
        public String describe() { return "Addition"; }
    },
    MULTIPLY {
        @Override
        public double apply(double a, double b) { return a * b; }
        @Override
        public String describe() { return "Multiplication"; }
    };

    public abstract double apply(double a, double b);
}
```

Each constant is an **anonymous subclass** of the enum that overrides the abstract method. This is the **Strategy pattern** baked into the language. Enums can also have fields, constructors, and regular methods — they are full-fledged classes with the constraint of a fixed set of instances.

**What enums cannot do:** Extend another class (they implicitly extend `java.lang.Enum`), or be instantiated with `new`.

---

<!-- id: core-java/covariant-return-types -->
### A23 — Covariant Return Types

**Output:**
```
99
```

**Why:** This compiles because Java supports **covariant return types** (since Java 5). An overriding method can declare a return type that is a **subtype** of the parent method's return type. `Integer` is a subclass of `Number`, so `Derived.getValue()` returning `Integer` is a valid override of `Base.getValue()` returning `Number`.

At runtime, `b.getValue()` dynamically dispatches to `Derived.getValue()`, which returns `99`.

**Restriction:** Only return types are covariant. Parameter types must be **exactly** the same (not covariant or contravariant) for it to be an override — otherwise it's an overload.

---

<!-- id: core-java/diamond-problem-class-wins-rule -->
### A24 — Diamond Problem: "Class Wins" Rule

**Yes, it compiles.** Output:

```
Hello from Base
```

**Why:** Even though `Greeting` and `Farewell` both declare a `default void hello()` method, the class `Base` provides a concrete `hello()` method. Java's resolution rules apply in this order:

1. **Class wins:** A method in the class (or superclass) takes priority over any default method from an interface.
2. **Most specific interface wins:** If `B extends A` and both have a default, `B`'s wins.
3. **Otherwise, compile error:** The implementing class must explicitly override and choose.

Since `Test extends Base`, rule 1 applies — `Base.hello()` wins over both interface defaults, and there is no ambiguity.

**Without `Base`:** If `Test` does not extend `Base` (i.e., `class Test implements Greeting, Farewell`), the code **does not compile**. Neither interface is more specific than the other, so rule 3 kicks in and forces `Test` to override `hello()` explicitly:

```java
public class Test implements Greeting, Farewell {
    @Override
    public void hello() {
        Greeting.super.hello();  // Choose one, or provide new logic
    }
}
```

You can call a specific interface's default using `InterfaceName.super.method()`.

**Common misconception:** Thinking Java picks one default arbitrarily or uses "first declared wins." Java makes this a compile-time error unless one of the resolution rules applies.

---

<!-- id: core-java/lambdas-and-effectively-final-variables -->
### A25 — Lambdas and Effectively Final Variables

**Output:**
```
false
true
11
run
```

**Why:**
- `greaterThanX.test(5)`: `5 > 10` is `false`.
- `greaterThanX.test(15)`: `15 > 10` is `true`.
- `doubler.andThen(n -> n + 1).apply(5)`: `doubler` applies first (`5 * 2 = 10`), then the `andThen` function applies (`10 + 1 = 11`). `andThen` creates a **composed function** that applies functions in sequence.
- `r.run()`: The lambda `() -> System.out.println("run")` targets the `Runnable` functional interface (single abstract method `void run()`). Prints `"run"`.

**If Line A is uncommented:** The code **does not compile**. The lambda `n -> n > x` captures the local variable `x`. Lambdas can only capture local variables that are **effectively final** — meaning the variable is never modified after initialization. Uncommenting `x++` makes `x` non-effectively-final, so the lambda capture is illegal.

**Why this restriction exists:** Lambdas capture the **value** of a local variable, not a reference to it. If the variable could change after capture, the lambda would hold a stale snapshot, leading to confusing bugs. The effectively-final rule prevents this by design.

**Key distinction:** Instance and static fields **can** be freely read and modified inside lambdas — the restriction applies only to local variables and parameters. Fields are accessed through the captured `this` reference (or class reference), which does not change.

**Common misconception:** Thinking `final` and "effectively final" are different concepts at runtime. They're the same — "effectively final" just means the compiler infers finality without requiring the `final` keyword.

---

<!-- id: core-java/stream-api-reuse-and-lazy-evaluation -->
### A26 — Stream API: Reuse and Lazy Evaluation

**Output:**
```
3
Filtering: Alice
Filtering: Bob
Filtering: Charlie
Charlie
```

**Why (stream count):** `names.stream().filter(s -> s.length() > 3)` matches "Alice" (5), "Charlie" (7), and "Dave" (4), so `count()` returns `3`. "Bob" (3) does not satisfy `length() > 3`.

**If Line A is uncommented:** `IllegalStateException: stream has already been operated upon or closed`. A stream can only be consumed by **one terminal operation** (`count()`, `findFirst()`, `collect()`, `forEach()`, etc.). After `count()` runs, the stream is closed. Attempting `findFirst()` on the same stream instance throws at runtime.

**Why lazy evaluation matters:** The second pipeline demonstrates that streams process elements **lazily** — operations are not executed until a terminal operation triggers them, and **short-circuiting** operations like `limit(1)` stop processing as soon as enough elements have been found:

1. `"Alice"` is pulled from the source, `filter` prints `"Filtering: Alice"`, `startsWith("C")` returns `false` — element is dropped.
2. `"Bob"` is pulled, `filter` prints `"Filtering: Bob"`, `startsWith("C")` returns `false` — dropped.
3. `"Charlie"` is pulled, `filter` prints `"Filtering: Charlie"`, `startsWith("C")` returns `true` — passed to `limit(1)`. Limit is satisfied, pipeline **stops**.
4. `"Dave"` is **never processed** — `limit(1)` short-circuits the pipeline.

**Common misconceptions:**
- Thinking all elements are filtered before `limit` applies. Streams process element-by-element, not stage-by-stage.
- Thinking intermediate operations (like `filter`) execute immediately. They are lazy — nothing happens until a terminal operation is called.
- Thinking you can reuse a stream by calling another terminal operation. Create a new stream from the source instead.

---

<!-- id: core-java/records-java-16 -->
### A27 — Records (Java 16+)

**Output:**
```
1
true
true
Point[x=1, y=2]
```

**Line A does not compile.** Records cannot declare additional instance fields. A record's state is **completely described** by its components (the parameters in the record header). This is fundamental to their design — records are "transparent carriers for immutable data."

**Line B does not compile.** Record components are implicitly `final`. You cannot reassign them after construction. Records are **immutable by design**.

**What records auto-generate:**
- A `private final` field for each component.
- A canonical constructor (all components as parameters).
- Accessor methods named after each component (`x()`, `y()` — not `getX()`).
- `equals()` based on **all** components (why `p1.equals(p2)` is `true`).
- `hashCode()` based on **all** components (why the hash codes match).
- `toString()` in the form `ClassName[field1=value1, field2=value2]`.

**The compact constructor** (shown as `Point { ... }` without parameters) runs **before** the fields are assigned. It is used for validation and normalization. The implicit field assignments happen automatically at the end of the compact constructor.

**What you CAN do with records:**
- Implement interfaces.
- Add instance methods.
- Override the auto-generated `equals()`, `hashCode()`, `toString()`, or accessors.

**What you CANNOT do:**
- Add instance fields (Line A).
- Extend another class (records implicitly extend `java.lang.Record`).
- Be extended (records are implicitly `final`).

---

<!-- id: core-java/try-with-resources-and-suppressed -->
### A28 — Try-with-Resources and Suppressed Exceptions

**Output:**
```
Try body
Close B
Close A
Caught: from try
Suppressed count: 0
```

**Why:**
- The try body runs and prints `"Try body"`, then throws `RuntimeException("from try")`.
- Before the catch block runs, the resources are closed in **reverse declaration order**: `b` first, then `a`.
- The close methods just print and do not throw, so there are **no suppressed exceptions**.
- The catch block catches the original `"from try"` exception.

**If a close method also threw:** That exception would be **suppressed** (attached via `addSuppressed()`) rather than replacing the original — unlike the raw `finally` behavior in Q14. This is a key advantage of try-with-resources.

**Reverse order:** Resources are closed in reverse order because later resources may depend on earlier ones (e.g., a `BufferedWriter` wrapping a `FileOutputStream`).

---

<!-- id: core-java/array-covariance -->
### A29 — Array Covariance

**Answer:** It compiles. It throws `ArrayStoreException` at runtime on line `arr[1] = 42`.

**Why:** Java arrays are **covariant**: `String[]` is a subtype of `Object[]`, so the assignment `Object[] arr = new String[3]` is legal at compile time. `arr[0] = "hello"` works because `"hello"` is a `String`.

But `arr[1] = 42` autoboxes to `Integer`, and the actual array is a `String[]`. At runtime, the JVM checks the actual component type and throws `ArrayStoreException` because `Integer` is not a `String`.

**Key insight:** This is a known type-safety hole in Java's type system. It exists for historical reasons (generics didn't exist in Java 1.0, and methods like `Arrays.sort(Object[])` needed to work on all arrays). Generics (e.g., `List<T>`) are **invariant** (not covariant) specifically to avoid this problem — `List<String>` is **not** a subtype of `List<Object>`.

---

<!-- id: core-java/object-class-methods -->
### A30 — Object Class Methods

`java.lang.Object` defines **11 methods**:

| Method | Final? | Description |
|---|---|---|
| `getClass()` | **Yes** | Returns the runtime class |
| `hashCode()` | No | Returns hash code (identity-based by default) |
| `equals(Object)` | No | Reference equality by default |
| `clone()` | No | Creates a shallow copy |
| `toString()` | No | Returns `ClassName@hexHashCode` by default |
| `notify()` | **Yes** | Wakes one thread waiting on this monitor |
| `notifyAll()` | **Yes** | Wakes all threads waiting on this monitor |
| `wait()` | **Yes** | Current thread waits on this monitor |
| `wait(long)` | **Yes** | Waits with timeout |
| `wait(long, int)` | **Yes** | Waits with timeout (nanos precision) |
| `finalize()` | No | Called before GC (deprecated since Java 9) |

**Final methods:** `getClass()`, `notify()`, `notifyAll()`, and all three `wait()` variants. These are final because they interact directly with the JVM's internal mechanisms (class metadata, thread scheduling, monitor management) — allowing them to be overridden would break the JVM's concurrency guarantees.

**Why is `clone()` protected?**
- It signals that cloning is **opt-in**: a class must explicitly override `clone()` as `public` and implement `Cloneable` to support it.
- If `clone()` were public by default, any code could clone any object — even objects not designed for it.
- The `protected` access means only the class itself, its subclasses, and classes in the same package can call it, until the class decides to expose it publicly.

**Common misconception:** Thinking `Cloneable` declares a `clone()` method. It doesn't — it's a **marker interface** with no methods. `clone()` is defined in `Object`, and `Cloneable` just tells the JVM that `Object.clone()` should not throw `CloneNotSupportedException`.

---

<!-- id: core-java/reflection-risks-encapsulation-bypass-and -->
### A31 — Reflection: risks, encapsulation bypass, and performance

**1. Risks of using reflection:**

- **Breaks encapsulation:** Private methods and fields are private for a reason -- they represent internal invariants. Accessing them bypasses the class's public contract. If the internal implementation changes, reflective code silently breaks.
- **No compile-time safety:** Method names are strings. Typos, renamed methods, and wrong parameter types become runtime errors, not compile errors.
- **Security vulnerabilities:** Reflection can bypass access controls, modify final fields, and instantiate objects without constructors. If untrusted input controls the reflected method/class name, it becomes a remote code execution vector.
- **Breaks refactoring tools:** IDEs cannot track reflective access, so "Find Usages" and "Rename" miss these call sites.

**2. What `setAccessible(true)` actually does:**

```java
m.setAccessible(true);  // suppresses access checks for this Method object
```

It does NOT change the visibility of the method itself. It tells the JVM to skip the access check when this specific `Method` (or `Field`, `Constructor`) object is used. Other code using a different `Method` object for the same method would still be blocked.

Under the hood, the JVM maintains an `override` flag on `AccessibleObject`. When `override = true`, the JVM skips the `checkAccess()` call that normally verifies the caller has permission.

**3. JPMS (Java 9+) changes everything:**

In modular Java, `setAccessible(true)` throws `InaccessibleObjectException` if the target class is in a module that does not `opens` the package:

```
java.lang.reflect.InaccessibleObjectException:
  Unable to make private java.lang.String Secret.getSecret() accessible:
  module com.example does not "opens com.example" to unnamed module
```

**Module system controls:**

```java
// module-info.java
module com.example {
    exports com.example.api;          // public API -- compile + reflect
    opens com.example.internal;       // allows reflection into this package
    opens com.example.model to
        com.fasterxml.jackson.databind; // opens only to specific modules
}
```

**`--add-opens` JVM flag:**
```bash
java --add-opens com.example/com.example.internal=ALL-UNNAMED -jar app.jar
```

Used when you need reflection into a module you do not control (e.g., frameworks reflecting into `java.base`). This is a workaround, not a best practice.

| Access level | Pre-JPMS | With JPMS (not opened) | With JPMS (opened) |
|---|---|---|---|
| `public` method | Allowed | Allowed (if exported) | Allowed |
| `private` + `setAccessible` | Allowed | `InaccessibleObjectException` | Allowed |
| Deep reflection on JDK internals | Allowed (warning in Java 9-15) | Blocked (Java 16+) | Requires `--add-opens` |

**4. Performance cost:**

Reflective invocation is **50-100x slower** than direct invocation for a single call, due to:

- Access check overhead (even when `setAccessible(true)` skips some checks).
- Method lookup via string name.
- Boxing/unboxing of arguments and return values.
- No JIT inlining -- the JVM cannot inline a reflective call.

**Mitigation strategies:**

```java
// 1. Cache the Method object (avoid repeated lookups)
private static final Method SECRET_METHOD;
static {
    try {
        SECRET_METHOD = Secret.class.getDeclaredMethod("getSecret");
        SECRET_METHOD.setAccessible(true);
    } catch (NoSuchMethodException e) {
        throw new ExceptionInInitializerError(e);
    }
}

// 2. Use MethodHandle (Java 7+) -- JIT can inline these
MethodHandles.Lookup lookup = MethodHandles.privateLookupIn(
    Secret.class, MethodHandles.lookup());
MethodHandle mh = lookup.findVirtual(Secret.class, "getSecret",
    MethodType.methodType(String.class));
String value = (String) mh.invoke(obj);  // near direct-call performance

// 3. Use LambdaMetafactory (Java 8+) -- generates a direct call site
// Used internally by lambda expressions; can be used for maximum performance
```

| Approach | Relative speed | JIT inlinable | Compile-time safety |
|---|---|---|---|
| Direct call | 1x (baseline) | Yes | Yes |
| `MethodHandle` (cached) | ~1-2x | Yes (after warmup) | No |
| `Method.invoke` (cached) | ~5-10x | No | No |
| `Method.invoke` (uncached) | ~50-100x | No | No |

**Common misconception:** Thinking reflection is always slow. A cached `MethodHandle` can be as fast as a direct call after JIT warmup. The real costs are (1) uncached lookups and (2) the loss of compile-time safety, not raw speed.

---

<!-- id: core-java/custom-annotations-retry -->
### A32 — Custom Annotations: @Retry

**1. The annotation definition:**

```java
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Retention(RetentionPolicy.RUNTIME)   // available via reflection at runtime
@Target(ElementType.METHOD)           // can only annotate methods
public @interface Retry {
    int maxAttempts() default 3;
    long delay() default 1000;         // milliseconds
    Class<? extends Throwable>[] retryOn() default { Exception.class };
}
```

**2. Retention policies explained:**

| Policy | Kept in .class file? | Available at runtime? | Use case |
|---|---|---|---|
| `SOURCE` | No | No | Compile-time tools only (e.g., `@Override`, `@SuppressWarnings`) |
| `CLASS` | Yes | No | Bytecode processing tools (default if not specified) |
| `RUNTIME` | Yes | Yes | Frameworks that read annotations via reflection |

For `@Retry`, we need `RUNTIME` because Spring AOP reads annotations at runtime via reflection.

`@Target(ElementType.METHOD)` restricts where the annotation can be placed. Without it, the annotation can go anywhere (class, field, parameter, etc.), which would be meaningless for retry logic.

**3. Spring AOP implementation:**

```java
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class RetryAspect {

    @Around("@annotation(Retry)")
    public Object retry(ProceedingJoinPoint joinPoint) throws Throwable {
        MethodSignature signature = (MethodSignature) joinPoint.getSignature();
        Retry retry = signature.getMethod().getAnnotation(Retry.class);

        int maxAttempts = retry.maxAttempts();
        long delay = retry.delay();
        Class<? extends Throwable>[] retryOn = retry.retryOn();

        Throwable lastException = null;

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return joinPoint.proceed();
            } catch (Throwable t) {
                if (!isRetryable(t, retryOn)) {
                    throw t;  // not a retryable exception -- fail immediately
                }
                lastException = t;
                if (attempt < maxAttempts) {
                    Thread.sleep(delay);
                }
            }
        }
        throw lastException;  // all attempts exhausted
    }

    private boolean isRetryable(Throwable t,
                                 Class<? extends Throwable>[] retryOn) {
        for (Class<? extends Throwable> clazz : retryOn) {
            if (clazz.isAssignableFrom(t.getClass())) {
                return true;
            }
        }
        return false;
    }
}
```

**Usage:**

```java
@Service
public class PaymentService {

    @Retry(maxAttempts = 3, delay = 2000, retryOn = { IOException.class })
    public PaymentResult processPayment(PaymentRequest request) {
        return paymentGateway.charge(request);  // may throw IOException
    }
}
```

**Plain Java alternative (without Spring AOP) using `InvocationHandler`:**

```java
public class RetryProxy {

    @SuppressWarnings("unchecked")
    public static <T> T create(T target, Class<T> iface) {
        return (T) Proxy.newProxyInstance(
            iface.getClassLoader(),
            new Class<?>[]{ iface },
            (proxy, method, args) -> {
                Retry retry = method.getAnnotation(Retry.class);
                if (retry == null) {
                    return method.invoke(target, args);
                }

                Throwable lastException = null;
                for (int i = 1; i <= retry.maxAttempts(); i++) {
                    try {
                        return method.invoke(target, args);
                    } catch (InvocationTargetException e) {
                        lastException = e.getCause();
                        if (i < retry.maxAttempts()) {
                            Thread.sleep(retry.delay());
                        }
                    }
                }
                throw lastException;
            }
        );
    }
}
```

**4. Can annotation values be determined at runtime?**

No. Annotation element values must be **compile-time constants**: primitives, `String`, `Class`, enums, other annotations, or arrays of these. You cannot write:

```java
@Retry(maxAttempts = Integer.parseInt(System.getenv("MAX_RETRIES")))  // DOES NOT COMPILE
```

**Workaround:** Use a placeholder string and resolve it in the aspect:

```java
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface Retry {
    String maxAttemptsExpression() default "3";   // e.g., "${retry.maxAttempts}"
}

// In the aspect:
int maxAttempts = environment.resolveRequiredPlaceholders(
    retry.maxAttemptsExpression());
```

This is exactly how Spring's `@Value("${...}")` and `@Scheduled(cron = "${...}")` work.

**Common misconception:** Thinking annotations can hold any type. Annotation elements are limited to: primitives, `String`, `Class<?>`, enums, other annotation types, and 1-D arrays of these. No `List`, `Map`, `Object`, or arbitrary types allowed.
