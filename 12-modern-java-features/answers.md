# Modern Java Features Interview Answers

---

<!-- id: modern-java-features/optional-misuse-spotter -->
### A1 -- Optional Misuse Spotter

**Snippet A -- MISUSE.**
`Optional.get()` without checking `isPresent()` or using a safe alternative. If `fetchName()` returns `Optional.empty()`, this throws `NoSuchElementException` at runtime. Use `orElse()`, `orElseGet()`, `orElseThrow()`, or `ifPresent()` instead. Since Java 10, `get()` is effectively deprecated in favor of `orElseThrow()` to make the risk explicit.

**Snippet B -- MISUSE.**
Using `Optional` as a method parameter is an anti-pattern. `Optional` was designed as a return type to signal "this might not have a value." As a parameter, it forces every caller to wrap their value in `Optional.of()` or `Optional.ofNullable()`. Use method overloading or accept a nullable parameter instead.

**Snippet C -- MISUSE.**
Using `Optional` as a field type is discouraged. `Optional` is not `Serializable`, which breaks frameworks that serialize objects (JPA entities, Jackson without extra config). It also adds memory overhead (an extra object per field). Use a plain `String` field and document nullability, or use `@Nullable`.

**Snippet D -- MISUSE. Throws `NullPointerException`.**
`Optional.of(null)` throws `NullPointerException` immediately. Use `Optional.ofNullable(null)` to safely get `Optional.empty()`. The name `of` signals a contract: the value MUST be non-null.

**Snippet E -- Subtle misuse of `orElse`.**
Yes, `expensiveCall()` executes in **both** cases for Snippet E line 1. `orElse()` is an eager evaluation -- its argument is evaluated regardless of whether the Optional has a value. `orElseGet()` takes a `Supplier` and only invokes it when the Optional is empty. When the fallback is expensive or has side effects, always use `orElseGet()`.

**Common misconception:** Developers assume `orElse` short-circuits like `||`. It does not. The argument expression is always evaluated because Java evaluates method arguments before the method is invoked.

---

<!-- id: modern-java-features/var-type-inference -->
### A2 -- var Type Inference

**1. `var x = 10;` -- COMPILES.**
Inferred type is `int`. Simple literal initializers work fine.

**2. `var list = new ArrayList<>();` -- COMPILES (but beware).**
Inferred type is `ArrayList<Object>`, not `ArrayList<SomeType>`. The diamond `<>` infers from the target type, but `var` provides no target type. This compiles but you lose type safety. Write `var list = new ArrayList<String>()` instead.

**3. `var fn = (String s) -> s.length();` -- DOES NOT COMPILE.**
Lambda expressions do not have a standalone type. The compiler needs a target functional interface type to know what `fn` is. You cannot infer a type from a lambda because it could be `Function<String, Integer>`, `ToIntFunction<String>`, or any compatible SAM type.

**4. `var obj = null;` -- DOES NOT COMPILE.**
`null` has no type, so there is nothing to infer. The compiler reports: "cannot infer type for local variable initialized to null."

**5. `var arr = { 1, 2, 3 };` -- DOES NOT COMPILE.**
Array initializers without `new int[]` have no standalone type. Write `var arr = new int[]{1, 2, 3}` instead.

**6. `var val = switch ("A") { case "A" -> 1; default -> 2; };` -- COMPILES.**
Switch expressions have a well-defined result type (`int`), so `var` infers `int`.

**7. `var comparator = (Comparator<String>) (a, b) -> a.compareTo(b);` -- COMPILES.**
The cast provides an explicit target type `Comparator<String>`, giving the lambda a type. The cast expression has type `Comparator<String>`, so `var` infers that.

**8. `public var getName() { return "Alice"; }` -- DOES NOT COMPILE.**
`var` is only allowed for local variables with initializers. It cannot be used for method return types, method parameters, fields, or catch parameters.

**Key rule:** `var` requires the right-hand side to have a single, unambiguous, non-null type. It is syntactic sugar for local type inference, not dynamic typing.

---

<!-- id: modern-java-features/switch-expressions-and-pattern-matching -->
### A3 -- Switch Expressions and Pattern Matching

**Part A.**

Output:
```
evaluating B
second
```

The arrow `->` with a block uses `yield` to produce a value. The `System.out.println` inside the block executes, then `yield "second"` becomes the switch result. The switch expression assigns `"second"` to `result`.

**Part B. -- COMPILES (Java 21).**

The switch is exhaustive because `Shape` is `sealed` and permits only `Circle` and `Rectangle`. The compiler knows every possible subtype is covered, so no `default` branch is needed. This is one of the key benefits of combining sealed types with pattern matching.

**Part C. -- DOES NOT COMPILE.**

You cannot mix arrow syntax (`->`) and colon syntax (`:`) in the same switch expression/statement. The `case TUESDAY: yield 2;` uses colon syntax while the other cases use arrow syntax. Pick one style for the entire switch. With arrow syntax, use `yield` only inside blocks (`{ yield val; }`). With colon syntax, use `yield` directly after statements.

---

<!-- id: modern-java-features/text-blocks -->
### A4 -- Text Blocks

**Part A.**

```
Hello,
World!

```

The common leading whitespace is determined by the leftmost content or the closing `"""`. Here the closing `"""` is at the same indent level as the content (8 spaces), so all 8 leading spaces are stripped. A trailing newline is included because the closing `"""` is on its own line.

**Part B.**

```
        Hello,
        World!

```

The closing `"""` is at column 0, which makes the common prefix 0 spaces. All 8 leading spaces in the content are preserved. This is the gotcha: the position of the closing `"""` controls indentation stripping.

**Rule:** The compiler finds the shortest leading whitespace across all content lines AND the line of the closing `"""`. That common prefix is stripped from every line.

**Part C.**

```
line1        line2 
line3

```

- `\` at end of line (Java 14): line continuation, suppresses the newline. So `line1` and `line2` join on the same line, separated by the leading whitespace of `line2` (8 spaces, after stripping the common prefix of 8, that's 0... but the content after `line1\` is literally `        line2`). After common whitespace stripping (8 spaces), it becomes: `line1line2 ` on one line, then `line3` on the next.
- `\s`: translates to a single space. This space is preserved and prevents trailing whitespace stripping (text blocks strip trailing spaces per line, but `\s` protects them).

Exact output:
```
line1line2 
line3
```

The `\` joins line1 and line2 (no newline between them). The `\s` after `line2` becomes a single space that is not stripped. Line3 is on its own line. A final newline is added by the closing `"""` being on its own line.

---

<!-- id: modern-java-features/module-system-jpms -->
### A5 -- Module System (JPMS)

**Part A.**

```java
module com.lib {
    exports com.lib.api;
    opens com.lib.internal;
    provides com.lib.spi.Plugin with com.lib.internal.DefaultPlugin;
}
```

- `exports` makes the package accessible at compile time AND runtime to other modules.
- `opens` makes the package accessible only via reflection at runtime (for frameworks like Jackson, Hibernate, Spring). Code in other modules cannot `import` classes from an opened-but-not-exported package.
- `provides...with` registers a service provider. Consumer modules use `uses com.lib.spi.Plugin;` and discover it via `ServiceLoader`.

**Part B. -- Split packages are FORBIDDEN on the modulepath.**

If two named modules both contain `com.util.helpers`, the module system throws an error at startup: `"Package com.util.helpers exists in multiple modules."` This is a hard failure, not a silent override.

On the **classpath**, whichever JAR appears first wins (first-on-classpath-wins). The second JAR's classes in the same package are silently shadowed. This leads to subtle, hard-to-diagnose bugs -- the exact problem JPMS was designed to eliminate.

**Part C. -- No, to both.**

The public class in `com.a.internal` is **not accessible** at compile time because module A does not `exports com.a.internal`. The module system enforces strong encapsulation: `public` is no longer universally visible -- it means "public within the module" unless explicitly exported.

Via reflection: also **no**, by default. Reflective access to non-exported, non-opened packages throws `IllegalAccessException`. To allow it, module A would need to add `opens com.a.internal` (or `opens com.a.internal to B`). Alternatively, the JVM can be launched with `--add-opens A/com.a.internal=B`, but that is a deployment workaround, not a code-level solution.

---

<!-- id: modern-java-features/stream-api-advanced -->
### A6 -- Stream API Advanced

**Part A.**

Line X: **does not throw**. `Collectors.toList()` returns a mutable `ArrayList` (per current implementation; the spec says "no guarantees on type, mutability, serializability, or thread-safety," but in practice it is an `ArrayList`).

Line Y: **throws `UnsupportedOperationException`**. `Stream.toList()` (Java 16) returns an **unmodifiable** list. This is specified in the Javadoc: the returned list is unmodifiable.

**Key difference:** `Stream.toList()` is shorter but returns an immutable list. If you need to mutate the result, use `Collectors.toList()` or `Collectors.toCollection(ArrayList::new)` for guaranteed mutability.

**Part B. Rewritten with `mapMulti`:**

```java
Stream.of(Optional.of("a"), Optional.empty(), Optional.of("b"))
      .<String>mapMulti((opt, consumer) -> opt.ifPresent(consumer))
      .toList();
```

Result: `["a", "b"]`

`mapMulti` avoids creating intermediate streams. Each Optional either pushes its value to the consumer or does nothing. The type witness `<String>` is needed because the compiler cannot infer the downstream type from the lambda alone.

**Part C.**

Output:
```
min=1 max=8
```

The `teeing` collector (Java 12) feeds every element to two downstream collectors simultaneously, then merges their results with the finisher `BiFunction`. Here it finds the min (1) and max (8) in a single pass.

**Part D.**

```java
optionalStream.flatMap(Optional::stream).toList();
```

`Optional.stream()` (Java 9) returns a zero-or-one element stream, making it perfect for `flatMap`. Present values become single-element streams; empty Optionals become empty streams. This is the idiomatic way to filter and unwrap a `Stream<Optional<T>>`.

---

<!-- id: modern-java-features/records-and-compact-constructors -->
### A7 -- Records and Compact Constructors

**Part A. -- COMPILES. `new Range(5, 3)` produces `Range[lo=3, hi=5]`.**

In a compact constructor, the parameters `lo` and `hi` are **implicit parameters** that shadow the record components. Reassigning `lo` and `hi` inside the compact constructor modifies these parameters. After the compact constructor body finishes, the compiler auto-generates `this.lo = lo; this.hi = hi;` using the (now-modified) parameter values. So the swap works as intended.

**Part B. -- DOES NOT COMPILE.**

In a compact constructor, you cannot assign to `this.x` or `this.y` explicitly. The whole point of the compact constructor is that the assignments `this.x = x; this.y = y;` are auto-generated at the end. If you try to assign to `this.x` inside a compact constructor, the compiler reports: "cannot assign a value to final variable x" (because the auto-assignment happens later and the field is final).

To do this, reassign the parameters instead:

```java
public record Point(double x, double y) {
    public Point {
        x = Math.abs(x);
        y = Math.abs(y);
    }
}
```

**Part C. -- COMPILES.**

This is the correct pattern. `Objects.requireNonNull` validates, then `first = first.strip()` and `last = last.strip()` reassign the parameters (not the fields). After the compact constructor body, the compiler generates `this.first = first; this.last = last;` with the stripped values.

**Common misconception:** Developers think reassigning `lo`, `hi`, `first`, `last` inside a compact constructor is pointless because "the fields are already set." They are not. Field assignment happens automatically AFTER the compact constructor body.

---

<!-- id: modern-java-features/sealed-interfaces-pattern-matching -->
### A8 -- Sealed Interfaces + Pattern Matching

**Part A. -- Throws `IncompatibleClassChangeError` at runtime.**

If you add `Triangle` to the permitted list and recompile only `Shape.java` (and `Triangle.java`) but NOT the file containing the switch, the compiled switch bytecode does not handle `Triangle`. When a `Triangle` instance hits the switch at runtime, the JVM throws `IncompatibleClassChangeError` (or `MatchException` in some Java 21 builds).

This is by design. The compiler guarantees exhaustiveness at compile time, but if you break binary compatibility by partial recompilation, the runtime safety net kicks in. This is why exhaustive switches without `default` generate a synthetic default branch that throws at the bytecode level.

**Lesson:** Always do a full recompile when modifying sealed hierarchies.

**Part B. -- COMPILES, but the `default` branch is unreachable.**

The compiler accepts it because `default` is always legal in a switch. However, the compiler (and IDEs) may issue a warning that the default branch is dead code, since the sealed type's permits are fully covered. This is valid but unnecessary -- omitting `default` is preferred because it makes the compiler enforce exhaustiveness when you add new subtypes.

**Part C.**

A sealed interface can permit classes in a **different package**, but only within the **same module**. If no explicit module is declared (unnamed module), all packages in the same compilation unit qualify. A sealed interface **cannot** permit classes in a **different module**. The permits clause is enforced at compile time and verified at link time, and the JLS requires all permitted subtypes to be in the same module as the sealed type.

---

<!-- id: modern-java-features/string-enhancements -->
### A9 -- String Enhancements

**Snippet A:**
```
true
true
false
true
true
```

- `"".isEmpty()` -- true: length is 0.
- `"".isBlank()` -- true: empty string has no non-whitespace characters.
- `"   ".isEmpty()` -- false: length is 3.
- `"   ".isBlank()` -- true: contains only whitespace.
- `" ".isBlank()` -- true: `isBlank()` uses `Character.isWhitespace()`, which recognizes Unicode whitespace including EM SPACE (U+2003).

**Common misconception:** `trim()` does NOT recognize Unicode whitespace, but `isBlank()` and `strip()` do. They use different definitions of "whitespace."

**Snippet B:**
```
[hello]
[hello]
```

For plain ASCII spaces, `trim()` and `strip()` produce the same result. The difference appears with Unicode whitespace: `trim()` only removes characters `<= U+0020` (ASCII control characters and space). `strip()` removes all `Character.isWhitespace()` characters, including Unicode spaces like ` ` (EM SPACE), ` ` (non-breaking space), etc.

**Snippet C:**
```
Hi Alice, age 30
```

`formatted()` (Java 15) is an instance method equivalent to `String.format(this, args)`. It reads more naturally in method chains.

**Snippet D:**
```
   abc
 abc
```

`indent(n)` (Java 12): when `n > 0`, prepends `n` spaces to each line. When `n < 0`, removes up to `|n|` leading spaces per line. It also ensures the string ends with a newline. So `"abc".indent(3)` produces `"   abc\n"` and `"   abc".indent(-2)` produces `" abc\n"`.

**Snippet E:**
```
Hello!
```

`transform()` (Java 12) applies a `Function<String, R>` to the string and returns the result. It enables functional-style pipelines on strings. First transform capitalizes: `"hello"` becomes `"Hello"`. Second transform appends `!`: `"Hello"` becomes `"Hello!"`.

---

<!-- id: modern-java-features/instanceof-pattern-matching-and-flow -->
### A10 -- instanceof Pattern Matching and Flow Scoping

**Snippet A -- DOES NOT COMPILE.**

The pattern variable `s` is only in scope inside the `if` block where `obj instanceof String s` is true. After the closing `}`, `s` is out of scope. The line `s.length()` cannot resolve `s`.

**Rule:** A pattern variable's scope is the region where the compiler can guarantee the match succeeded.

**Snippet B -- COMPILES.**

This is the "negated instanceof with early return" pattern. If `obj` is NOT a `String`, the method returns. After the `if` block, the compiler knows execution only continues if `obj instanceof String s` is true, so `s` is in scope for the rest of the method. This is called **flow scoping**: the variable is in scope wherever the compiler can prove the pattern matched.

**Snippet C -- COMPILES.**

With `&&` (short-circuit AND), the right-hand side only evaluates if the left-hand side is true. So `s` is guaranteed to be bound when `s.length() > 3` is evaluated. The pattern variable `s` is in scope on the right side of `&&`.

**Snippet D -- DOES NOT COMPILE.**

With `||` (short-circuit OR), the right-hand side evaluates when the left-hand side is **false** -- meaning `obj instanceof String s` failed, so `s` is NOT bound. Using `s.length()` on the right side of `||` is illegal because the compiler cannot guarantee `s` was assigned.

**Rule:** Pattern variables flow into `&&` right-hand sides and into `if` bodies, but NOT into `||` right-hand sides.

**Snippet E -- COMPILES (Java 21).**

Guarded patterns use `when` (not `&&`) to add conditions to pattern cases. The order matters: the guarded case `case String s when s.length() > 3` must come before the unguarded `case String s`, otherwise the unguarded case would match first and the guarded one would be unreachable (compiler error). The `default` branch handles all non-String types.

Output:
```
long: hello
```

`"hello"` has length 5, which is > 3, so the first case matches.

**Common misconception:** Using `if` or `&&` instead of `when` in switch pattern cases. The keyword is `when`, not `if`. Earlier preview versions used `&&`, but the final spec uses `when`.
