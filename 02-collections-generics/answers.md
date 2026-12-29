# Collections & Generics -- Answers

---

<!-- id: collections-generics/arraylist-vs-linkedlist-when-does -->
### A1 ★★ — ArrayList vs LinkedList: When Does LinkedList Actually Win?

**Direct answer:** In practice, `LinkedList` only wins convincingly for **Operation C** (insert at head) and **Operation D** (`iterator.remove()` mid-traversal). The textbook answer is misleading because it ignores CPU cache locality and constant factors.

**Analysis per operation:**

| Operation | ArrayList | LinkedList | Winner |
|---|---|---|---|
| `get(500_000)` | O(1) random access | O(n) traversal | ArrayList |
| Sequential iteration | Similar big-O, but contiguous memory = cache-friendly | Nodes scattered in heap = cache misses | ArrayList (by 2-5x in practice) |
| `add(0, value)` | O(n) -- must shift all elements | O(1) if you have the head reference | LinkedList |
| `iterator.remove()` mid-traversal | O(n) per removal (shifting) | O(1) pointer update | LinkedList |

**Why the textbook is misleading:**

`LinkedList.add(index, element)` is O(n) too -- you must *traverse* to find the position first. The O(1) insert only applies when you already hold a reference to the node (via `ListIterator`). Additionally, `ArrayList` stores elements in a contiguous array, which plays well with CPU cache prefetching. `LinkedList` nodes are heap-allocated individually, causing frequent cache misses.

**Common misconception:** "Use LinkedList for frequent insertions." Unless you are inserting at the head or removing via an active iterator, `ArrayList` is almost always faster in real benchmarks, even for mid-list insertions, because `System.arraycopy` is a heavily optimized native operation.

**Rule of thumb:** Default to `ArrayList`. Consider `LinkedList` only for queue/deque use cases (`ArrayDeque` is usually still better) or when doing heavy `ListIterator`-based insertion/removal.

---

<!-- id: collections-generics/hashmap-internals -->
### A2 ★★★ — HashMap Internals

**Step-by-step for `put("apple", 1)`:**

1. **Hash computation:** Call `"apple".hashCode()` (returns some int, e.g., 93029210). Then apply the internal *spread* function: `h ^ (h >>> 16)`. This XORs the high 16 bits into the low 16 bits to reduce collisions when the table size is small.

2. **Bucket selection:** Compute index as `(n - 1) & hash` where `n` is the current capacity (16). This is a fast modulo since capacity is always a power of 2.

3. **Insertion:** If the bucket is empty, place a new `Node` directly. If occupied, compare keys:
   - Same hash AND (`==` or `.equals()`) -> overwrite the value, return the old value.
   - Different key -> append to the collision chain (linked list or tree).

4. **Resize check:** After insertion, if `size > capacity * loadFactor` (e.g., 12 for capacity 16 at load factor 0.75), **resize** the entire table to 2x capacity and rehash all entries.

**Visual: HashMap bucket array with linked list and tree buckets**

```mermaid
graph TD
    subgraph "HashMap table (capacity=16)"
        B0["Bucket 0: null"]
        B1["Bucket 1"]
        B2["Bucket 2: null"]
        B3["Bucket 3"]
        B14["..."]
        B15["Bucket 15: null"]
    end

    B1 --> N1["Node(K1,V1)<br/>hash=17"]
    N1 --> N2["Node(K2,V2)<br/>hash=33"]
    N2 --> N3["null"]

    B3 --> T1["TreeNode(K3,V3)"]
    T1 --> T2["TreeNode(K4,V4)"]
    T1 --> T3["TreeNode(K5,V5)"]
    T2 --> T4["TreeNode(K6,V6)"]
    T2 --> T5["TreeNode(K7,V7)"]

    style B1 fill:#4a9eff,color:#fff
    style B3 fill:#ff6b6b,color:#fff
    style T1 fill:#ff6b6b,color:#fff
    style T2 fill:#ff6b6b,color:#fff
    style T3 fill:#ff6b6b,color:#fff
    style T4 fill:#ff6b6b,color:#fff
    style T5 fill:#ff6b6b,color:#fff
```

> Blue = linked list chain (< 8 nodes). Red = treeified (>= 8 nodes AND capacity >= 64).

**Treeification (Java 8+):**

- When a single bucket's linked list reaches **8 nodes** AND the table capacity is at least **64**, the list is converted to a **red-black tree**. This changes worst-case lookup in that bucket from O(n) to O(log n).
- If capacity is < 64, it resizes the table instead of treeifying.
- When a bucket's tree shrinks to **6 nodes** (`UNTREEIFY_THRESHOLD`), it converts back to a linked list, but only **during table resize** -- not on individual removals. The gap between 8 and 6 prevents thrashing at the treeification boundary.

**What changed in Java 8:** Before Java 8, collisions were always resolved with linked lists (O(n) worst case). Java 8 introduced treeification to defend against hash-collision DOS attacks and pathological key distributions.

---

<!-- id: collections-generics/hashmap-vs-hashtable-vs-concurrenthashmap -->
### A3 ★★ — HashMap vs Hashtable vs ConcurrentHashMap

**Direct answer:**

```java
m1.put(null, "value"); // Throws NullPointerException -- Hashtable forbids null keys AND values
m3.put("key", null);   // Throws NullPointerException -- ConcurrentHashMap forbids null values AND keys
```

**Why ConcurrentHashMap forbids null:**

It is an ambiguity problem. If `map.get(key)` returns `null`, is the key absent or is the value `null`? In a single-threaded `HashMap` you can disambiguate with `containsKey()`. In a concurrent map, the state can change between `containsKey()` and `get()`, making `null` values fundamentally ambiguous. Doug Lea (the author) considers `null` in concurrent maps a design hazard.

**Concurrency comparison:**

| Feature | Hashtable | synchronizedMap | ConcurrentHashMap |
|---|---|---|---|
| Locking | Single lock on entire table | Single lock on wrapper | CAS + synchronized on individual bucket heads (Java 8+) |
| Read concurrency | Blocked by any write | Blocked by any write | Lock-free reads (volatile) |
| Iteration | Fail-fast | Fail-fast | Weakly consistent (no CME) |
| `null` key/value | Neither | Both allowed | Neither |
| Legacy | Yes (since JDK 1.0) | Wrapper (since JDK 1.2) | Since JDK 1.5 |

**Key insight:** `ConcurrentHashMap` in Java 8+ uses `synchronized` on individual bucket heads plus CAS operations, allowing multiple threads to read and write to different buckets simultaneously. `Hashtable` and `synchronizedMap` serialize all access through a single monitor.

---

<!-- id: collections-generics/hashsets-dirty-secret -->
### A4 ★ — HashSet's Dirty Secret

**Direct answer:** `HashSet` is backed by a `HashMap<E, Object>`. The elements are stored as **keys** of the internal map. The value for every entry is a shared singleton dummy object:

```java
// Inside HashSet source code:
private transient HashMap<E,Object> map;
private static final Object PRESENT = new Object();

public boolean add(E e) {
    return map.put(e, PRESENT) == null;
}
```

**Memory implication:** Every `HashSet` element costs the overhead of a full `HashMap.Node` -- the key reference, the `PRESENT` value reference, the hash, and the next-pointer. That is roughly 32-48 bytes per entry (on a 64-bit JVM with compressed oops). A purpose-built set could skip the value pointer, saving ~8 bytes per entry. For small sets or memory-critical applications, this overhead matters.

**Common misconception:** "HashSet is a fundamentally different data structure from HashMap." It is literally a HashMap with throwaway values. This is why `HashSet` has the same O(1) average-case behavior, the same load factor/capacity tuning, and the same requirement for correct `equals()`/`hashCode()`.

---

<!-- id: collections-generics/treemap-vs-linkedhashmap -->
### A5 ★ — TreeMap vs LinkedHashMap

**Output:**

```
[apple, banana, cherry]    // TreeMap: sorted by natural ordering (Comparable)
[banana, apple, cherry]    // LinkedHashMap: insertion order preserved
```

**`LinkedHashMap` with `accessOrder = true`:**

```java
Map<String, Integer> lru = new LinkedHashMap<>(16, 0.75f, true);
lru.put("banana", 2); lru.put("apple", 1); lru.put("cherry", 3);
// Order: banana -> apple -> cherry

lru.get("banana");
// Order now: apple -> cherry -> banana (banana moved to end as most-recently-accessed)
```

**Why this is useful:** This is the foundation of an **LRU (Least Recently Used) cache**. Override `removeEldestEntry()` to cap the size:

```java
@Override
protected boolean removeEldestEntry(Map.Entry<String, Integer> eldest) {
    return size() > MAX_SIZE; // auto-evicts the least-recently-accessed entry
}
```

**Key distinction:** `TreeMap` = sorted by key comparison (O(log n) operations, implements `NavigableMap`). `LinkedHashMap` = insertion-order or access-order (O(1) operations like HashMap, but with a doubly-linked list threading through entries).

---

<!-- id: collections-generics/fail-fast-vs-fail-safe-iterators -->
### A6 ★★ — Fail-Fast vs Fail-Safe Iterators

**First snippet (4-element list): Throws `ConcurrentModificationException`.**

The enhanced for-loop uses an `Iterator` internally. After `remove()` is called on the list directly (not through the iterator), the iterator is left in an inconsistent state. Note that `hasNext()` does **not** check `modCount` -- it only compares the cursor to the size. The actual `modCount` check occurs in `next()`. In `["a", "b", "c", "d"]`, `"b"` is at index 1. After removing it, the list becomes `["a", "c", "d"]` (size 3). The iterator's cursor is at 2, and `hasNext()` checks `cursor != size` -- which is `2 != 3` = `true` -- so it proceeds to call `next()`, which detects the `modCount` mismatch and throws.

**Tricky edge case (3-element list):** If the list were `["a", "b", "c"]`, `"b"` would be the **second-to-last** element (index 1 in a size-3 list). Removing it makes the list size 2. The iterator's cursor is now at index 2, and `hasNext()` checks `cursor != size` -- which is `2 != 2` = `false`. The loop exits *without* checking `modCount`, so **no exception is thrown**. This is a well-known gotcha -- the fail-fast mechanism is best-effort and can silently skip elements.

**Second snippet (CopyOnWriteArrayList):**

```
[a, c, d]
```

`CopyOnWriteArrayList` creates a **new copy of the underlying array** on every write operation (`remove`, `add`, `set`). The iterator holds a reference to the **old** snapshot array. So the iterator continues reading from the original `[a, b, c, d]` array unaffected, while the list's internal array is now `[a, c, d]`. No `ConcurrentModificationException` because the iterator and the write operate on different arrays.

**Trade-off:** `CopyOnWriteArrayList` is excellent for read-heavy, write-rare scenarios (e.g., listener lists). Write operations are O(n) due to the full array copy.

---

<!-- id: collections-generics/comparable-vs-comparator -->
### A7 ★★ — Comparable vs Comparator

**The bug: integer overflow.**

```java
return this.salary - o.salary;
```

If `this.salary` is `Integer.MAX_VALUE` (2,147,483,647) and `o.salary` is `-1`, the subtraction overflows: `2,147,483,647 - (-1)` = `-2,147,483,648` (wraps to `Integer.MIN_VALUE`), which is negative. The method would incorrectly report that a higher salary is *less than* a lower salary.

**Correct implementations:**

```java
// Option 1: static utility (preferred)
return Integer.compare(this.salary, o.salary);

// Option 2: manual comparisons
return (this.salary < o.salary) ? -1 : ((this.salary == o.salary) ? 0 : 1);
```

**`compareTo` vs `equals` consistency:**

The contract *strongly recommends* that `compareTo` returning 0 implies `equals` returning `true`. If they are inconsistent:

- `TreeSet` and `TreeMap` use `compareTo` -- two objects where `compareTo` returns 0 are treated as duplicates, even if `equals` returns `false`.
- `HashSet` and `HashMap` use `equals`/`hashCode` -- they may treat the same two objects as distinct.

This means a `TreeSet` and a `HashSet` containing the same elements can have different sizes. `BigDecimal` is a famous example: `new BigDecimal("1.0").equals(new BigDecimal("1.00"))` is `false`, but `compareTo` returns 0.

---

<!-- id: collections-generics/type-erasure -->
### A8 ★★★ — Type Erasure

**After erasure, `Box<T>` becomes:**

```java
public class Box {
    private Object item;
    public void set(Object item) { this.item = item; }
    public Object get() { return item; }
}
```

The compiler inserts **casts** at call sites: `String s = (String) box.get();`. If `T` had a bound (`<T extends Number>`), the erasure would be `Number` instead of `Object`.

**Why the three lines fail:**

1. `instanceof T` -- At runtime, `T` is erased to `Object`. `instanceof Object` is meaningless and always true, so the compiler rejects it to prevent misleading code.

2. `new T[10]` -- Arrays carry their component type at runtime (for `ArrayStoreException` checks). Since `T` is erased, the JVM cannot create a properly typed array. `new Object[10]` would allow storing any object, defeating type safety.

3. `List<String>.class` -- There is only one `List.class` at runtime. `List<String>` and `List<Integer>` share the same `Class` object. The generic parameter does not exist at the class-literal level.

**Getting generic type at runtime:** Yes, in specific cases:

- **Anonymous subclasses with concrete types:** `new TypeReference<List<String>>(){}` -- the superclass's type argument is preserved in the class file's `Signature` attribute and accessible via `getGenericSuperclass()`. Libraries like Jackson and Guice exploit this.
- **Field/method declarations:** `Field.getGenericType()` and `Method.getGenericReturnType()` return `ParameterizedType` with the declared type arguments.

These work because the generic info is in the **metadata** (class file signatures), not in the **runtime type system**.

---

<!-- id: collections-generics/wildcards-and-pecs -->
### A9 ★★★ — Wildcards and PECS

**Line-by-line:**

```java
producer.add(1);            // Line A -- COMPILE ERROR
Number n = producer.get(0); // Line B -- Compiles fine

consumer.add(1);            // Line C -- Compiles fine
Integer i = consumer.get(0); // Line D -- COMPILE ERROR (returns Object)
```

**Why Line A fails:** `List<? extends Number>` could be a `List<Integer>`, `List<Double>`, or `List<Number>`. The compiler does not know which. If it allowed `add(1)`, and the actual list were `List<Double>`, you would corrupt type safety. So **all** adds are forbidden (except `null`). Reading is safe because whatever is in there IS-A `Number`.

**Why Line D fails:** `List<? super Integer>` could be a `List<Integer>`, `List<Number>`, or `List<Object>`. When you `get()`, the compiler only knows the return type is some supertype of `Integer` -- the safest assumption is `Object`. Writing `Integer` is safe because `Integer` IS-A `Number` IS-A `Object`, so it fits into any of the possible actual types.

**PECS in practice:**

```java
// From Collections.copy():
public static <T> void copy(List<? super T> dest, List<? extends T> src) {
    for (int i = 0; i < src.size(); i++) {
        dest.set(i, src.get(i)); // read from src (Producer Extends), write to dest (Consumer Super)
    }
}
```

**Mnemonic:** If a parameter *produces* data you read from it, use `extends`. If it *consumes* data you write into it, use `super`. If it does both, use an exact type (no wildcard).

---

<!-- id: collections-generics/unmodifiable-lists-three-ways-three-traps -->
### A10 ★★ — Unmodifiable Lists: Three Ways, Three Traps

**Output:**

```java
System.out.println(unmod);  // [a, b, c]  -- reflects original's mutation!
System.out.println(listOf); // [a, b]     -- independent, created with its own elements
System.out.println(copied); // [a, b]     -- snapshot taken at creation time

unmod.add("x");  // UnsupportedOperationException
listOf.add("x"); // UnsupportedOperationException
copied.add("x"); // UnsupportedOperationException
```

**Key differences:**

| | `unmodifiableList` | `List.of` | `List.copyOf` |
|---|---|---|---|
| Wraps original? | Yes (view) | No (independent) | No (defensive copy) |
| Reflects mutations? | YES | N/A | No |
| Allows `null`? | Yes (if original does) | No (`NullPointerException`) | No (`NullPointerException`) |
| Identity optimization | Always wraps | May deduplicate internally | Returns input if already unmodifiable `List` |
| Serializable | Yes | Yes | Yes |

**The trap:** `Collections.unmodifiableList()` creates an **unmodifiable view**, not a copy. The original list is still mutable, and changes are visible through the view. This violates the expectation of immutability. `List.copyOf()` is the safe choice when you need a truly immutable snapshot.

**Common misconception:** "`Collections.unmodifiableList` creates an immutable list." It prevents modification *through* the wrapper, but the backing list can still be modified. It is a read-only view, not an immutable copy.

---

<!-- id: collections-generics/the-equals-hashcode-catastrophe -->
### A11 ★★★ — The equals/hashCode Catastrophe

**First scenario output:** Almost certainly `false` -- but not guaranteed.

**Why:** Without overriding `hashCode()`, the default `Object.hashCode()` is used, which is typically based on memory address (or an internal identity value). The two `Person` objects have the same `name` and `age` (so `equals` returns `true`) but almost certainly different `hashCode` values. `HashSet.contains()` looks in the bucket determined by `hashCode`. With different hash codes, it looks in the wrong bucket and never finds the match.

**Caveat:** Even if two different identity hash codes happen to map to the same bucket via `(capacity - 1) & hash`, the lookup still fails. `HashMap` compares the **stored hash** in each `Node` against the lookup hash *before* calling `equals()`. Since the two objects have different identity hash codes, the hash comparison fails and `equals()` is never invoked. The only way `contains()` returns `true` is if the two objects coincidentally receive the **same** identity hash code from the JVM, in which case the hash comparison passes, `equals()` is called, and a match is found. This is rare but possible, making the result technically non-deterministic. This is precisely why violating the `equals`/`hashCode` contract produces unpredictable behavior rather than a clean, guaranteed failure.

**The contract:** If `a.equals(b)`, then `a.hashCode() == b.hashCode()` MUST hold. The reverse is not required (different objects can share a hash code).

**Second scenario output:** `false`

**Why this is worse:** Both `equals` and `hashCode` are correctly overridden using `name` and `age`. When `p` is inserted, it is placed in the bucket for `hash("Alice", 30)`. After mutating `p.name = "Bob"`, the hash code changes to `hash("Bob", 30)`. Now:

- `set.contains(p)` computes the NEW hash -> looks in the wrong bucket -> returns `false`.
- The original entry is still in the OLD bucket (for "Alice"), but you cannot find it because no live reference with the old hash exists.
- The entry becomes an **orphan** -- unreachable but still present, causing a memory leak.

**Lesson:** Never mutate fields used in `equals`/`hashCode` after inserting an object into a hash-based collection. Prefer immutable keys. This is why `String` (immutable) is an ideal `HashMap` key.

---

<!-- id: collections-generics/priorityqueue-behavior -->
### A12 ★★ — PriorityQueue Behavior

**Line A:** No, `toString()` does NOT print `[1, 2, 3, 4, 5]`.

It prints the internal **heap** array representation, e.g., `[1, 2, 3, 5, 4]`. A min-heap only guarantees the root is the minimum. Sibling and cousin nodes have no ordering relationship. The exact array order depends on insertion sequence.

**Line B:** `1` -- `poll()` removes and returns the head (minimum element). This is correct and guaranteed.

**Line C:** `2` -- `peek()` returns the new minimum after 1 was removed. The heap rebalances.

**Line D:** Iterating with the for-each loop does **NOT** produce elements in sorted order. The iterator traverses the internal array in storage order, which is heap order, not sorted order.

**The only way to get elements in priority order:**

```java
while (!pq.isEmpty()) {
    System.out.print(pq.poll() + " "); // 1 2 3 4 5
}
```

Each `poll()` is O(log n), making a full drain O(n log n) -- equivalent to heap sort.

**Why:** `PriorityQueue` is a **binary heap**, not a sorted list. It only maintains the heap invariant (parent <= children for a min-heap), which is weaker than full sorting. The iterator exposes the raw heap structure.

---

<!-- id: collections-generics/enumset-and-enummap -->
### A13 ★★ — EnumSet and EnumMap

**EnumSet internals:**

`EnumSet` stores elements as **bits in a long (or long array)**. Each enum constant's `ordinal()` maps to a bit position. `EnumSet.of(SAT, SUN)` with `SAT.ordinal()=5, SUN.ordinal()=6` stores the value `0b1100000` (bits 5 and 6 set).

Operations like `add`, `remove`, `contains`, and set operations (`union`, `intersection`) become **single bitwise operations** (OR, AND, XOR) -- O(1) with tiny constant factors. No hashing, no boxing, no pointer chasing.

**Two implementation classes:**

- `RegularEnumSet`: Used when the enum has **<= 64 constants**. Stores everything in a single `long`.
- `JumboEnumSet`: Used when the enum has **> 64 constants**. Uses a `long[]` array.

The factory methods (`EnumSet.of()`, `EnumSet.noneOf()`) transparently pick the right class based on the enum's constant count.

**Why `Day.class` is needed for `EnumMap`:**

Due to type erasure, the generic parameter `Day` is not available at runtime. The constructor needs the `Class<Day>` to:
1. Determine the number of enum constants (to allocate the internal array).
2. Get the enum's `values()` for key-to-index mapping.

**EnumMap** stores values in a plain array indexed by `ordinal()` -- no hashing needed, O(1) access, minimal memory, and iteration follows the enum's declaration order.

**Rule of thumb:** Always use `EnumSet` and `EnumMap` when the key/element type is an enum. They are faster and more memory-efficient than their hash-based counterparts, with zero trade-offs.

---

<!-- id: collections-generics/stream-api-gotchas -->
### A14 ★★ — Stream API Gotchas

**Gotcha 1: Stream reuse**

```
// First forEach: prints a, b, c
// Second forEach: throws IllegalStateException: stream has already been operated upon or closed
```

Streams are **single-use**. Once a terminal operation (`forEach`, `collect`, `reduce`, etc.) is invoked, the stream is consumed and cannot be reused. If you need to process the same data twice, create a new stream from the source or use a `Supplier<Stream<T>>`.

**Gotcha 2: Lazy evaluation**

```
Result size: 0
```

No elements have been processed yet. `filter()` and `map()` are **intermediate operations** -- they are lazy and only execute when a **terminal operation** (like `collect()`, `forEach()`, `count()`) is invoked. The pipeline has been declared but not executed.

**Gotcha 3: Short-circuiting and operation fusion**

Output:
```
filter: 1
filter: 2
map: 2
```

`filter` executes **only twice**, not eight times. The stream processes elements one-by-one through the pipeline (vertical execution). Element 1 fails the filter. Element 2 passes the filter, gets mapped to 20, and `findFirst()` short-circuits -- the remaining elements (3-8) are never touched.

**Common misconception:** "filter runs on all elements first, then map runs on the results." No -- streams use **loop fusion**. Each element passes through the entire pipeline before the next element starts, and short-circuiting operations stop the pipeline early.

---

<!-- id: collections-generics/concurrentmodificationexception-the-one -->
### A15 ★★★ — ConcurrentModificationException: The One That Doesn't Throw

**Scenario A: Most likely throws `ConcurrentModificationException`** -- but this is not guaranteed.

The enhanced for-loop uses an iterator. Calling `map.remove(key)` directly modifies the map's structure, incrementing the internal `modCount`. On the next `Iterator.next()` call, the iterator detects the mismatch and throws. However, as the JDK Javadoc states, fail-fast behavior is provided on a **best-effort basis** -- it cannot be guaranteed. Like the edge case in Q6, certain element positions or internal table states could allow the loop to exit before the check fires. Never write code that depends on `ConcurrentModificationException` being thrown (or not thrown).

**Scenario B: Safe -- does NOT throw.**

`removeIf()` is a default method on `Collection` that uses the iterator's own `remove()` internally. It was added in Java 8 specifically to provide a clean, safe way to conditionally remove elements. For `HashMap`'s key set, it properly tracks modifications.

**Scenario C: Safe -- does NOT throw.**

Calling `iterator.remove()` is the classic safe removal pattern. The iterator updates both the underlying collection AND its own internal `modCount`/`expectedModCount` state, so the modification check stays in sync.

**Why `iterator.remove()` does not trigger the exception:**

The fail-fast mechanism works by comparing two counters:
- `HashMap.modCount` -- incremented on every structural modification.
- `Iterator.expectedModCount` -- set to `modCount` when the iterator is created.

When you call `map.remove()` directly, `modCount` is incremented but `expectedModCount` is not -- mismatch triggers the exception. When you call `iterator.remove()`, it increments `modCount` AND updates `expectedModCount` to match, so they stay in sync.

**Modern best practices:**

```java
// Java 8+: removeIf (cleanest)
map.entrySet().removeIf(e -> e.getKey().equals("b"));

// Or: iterator.remove() in a while loop (pre-Java 8 standard)

// Or: collect keys first, then remove (wasteful but simple)
List<String> toRemove = map.keySet().stream()
    .filter(k -> k.equals("b"))
    .collect(Collectors.toList());
toRemove.forEach(map::remove);
```

---

<!-- id: collections-generics/weakhashmap-the-self-cleaning-map -->
### A16 ★★ — WeakHashMap: The Self-Cleaning Map

**First `size()` call:** `2` -- both entries are present because `key1` and `key2` are strongly reachable local variables.

**Second `size()` call:** Most likely `1` -- but timing depends on the garbage collector.

**How it works:**

`WeakHashMap` stores its keys as `WeakReference` objects. The JVM's garbage collector treats weak references specially: if the **only** remaining reference to an object is a weak reference (no strong or soft references exist), the GC is free to collect it. When the key is collected, its `WeakReference` is enqueued on a `ReferenceQueue` that the `WeakHashMap` polls on every access (`get`, `put`, `size`, etc.). Stale entries are then removed from the map.

After `key1 = null`, the `Object` formerly referenced by `key1` has no strong references left -- only the weak reference inside the `WeakHashMap`. After GC runs, that entry becomes eligible for cleanup.

**Why `System.gc()` does not guarantee the result:**

`System.gc()` is a *suggestion* to the JVM, not a command. The GC may or may not run, and even if it does, the reference queue processing happens during the next map operation. In practice, with common JVMs (HotSpot), calling `System.gc()` followed by a brief pause usually triggers collection, but the behavior is not specified.

**When to use `WeakHashMap`:**

- **Metadata caches** where you associate extra data with objects you do not own. When the object is garbage-collected, the metadata is automatically cleaned up.
- **Canonicalizing maps** similar to `String.intern()` but for arbitrary objects.
- **Not suitable** for general-purpose caching where you want entries to survive GC -- use `SoftReference`-based caches or a library like Caffeine for that.

**Important:** `WeakHashMap` holds keys weakly but values strongly. If a value holds a strong reference back to its key, the entry will never be collected. This is a common leak:

```java
// BAD: value holds a strong reference to the key
map.put(key, someObjectThatReferencesKey);

// OK: wrap the value in a WeakReference too, or avoid circular references
```

---

<!-- id: collections-generics/arraydeque-vs-linkedlist-as-queue-stack -->
### A17 ★★ — ArrayDeque vs LinkedList as Queue/Stack

**Direct answer:** `ArrayDeque` is faster than `LinkedList` for both stack (LIFO) and queue (FIFO) operations in virtually all scenarios. The JDK Javadoc states: *"This class is likely to be faster than Stack when used as a stack, and faster than LinkedList when used as a queue."*

**Why ArrayDeque wins:**

| Factor | ArrayDeque | LinkedList |
|---|---|---|
| Memory layout | Contiguous circular array -- cache-friendly | Individual node objects scattered on heap -- cache misses |
| Per-element overhead | ~1 reference (the element in the array) | ~3 references per node (element + prev + next pointers) + object header |
| `push`/`pop` (stack) | Amortized O(1) -- index adjustment, occasional resize | O(1) but with allocation and pointer updates |
| `offer`/`poll` (queue) | Amortized O(1) -- head/tail index adjustment | O(1) but with allocation and pointer updates |
| GC pressure | Low -- resizing is rare | High -- every add/remove allocates/frees a node |

**Concrete performance difference:** In benchmarks, `ArrayDeque` is typically 2-5x faster than `LinkedList` for queue/stack operations due to cache locality and lower allocation overhead.

**The only scenario where `LinkedList` might be preferred as a `Deque`:**

When you need `null` elements. `ArrayDeque` does **not** permit `null` values (it uses `null` internally as a sentinel to detect empty slots), while `LinkedList` allows them. In practice, needing `null` in a queue is rare and often a design smell.

**Other `LinkedList` advantages (not related to `Deque`):**

`LinkedList` also implements `List`, so it supports indexed access (`get(i)`, `add(i, e)`). `ArrayDeque` does not implement `List`. If you need both `Deque` and `List` behavior, `LinkedList` is the only standard option -- but consider whether you truly need both.

```java
// Stack usage -- prefer ArrayDeque
Deque<String> stack = new ArrayDeque<>();
stack.push("first");
stack.push("second");
stack.pop(); // "second"

// Queue usage -- prefer ArrayDeque
Queue<String> queue = new ArrayDeque<>();
queue.offer("first");
queue.offer("second");
queue.poll(); // "first"
```

---

<!-- id: collections-generics/stream-collectors-groupingby -->
### A18 ★★★ — Stream Collectors: groupingBy, partitioningBy, and toUnmodifiableList Gotchas

**Gotcha 1 -- `groupingBy`:**

```java
// grouped = {h=[hello, hi, help], w=[world, wonder]}
```

`groupingBy` classifies elements by a key function and collects them into a `Map<K, List<T>>` by default. The result map type is not specified (currently `HashMap`), so iteration order is not guaranteed.

**Gotcha 2 -- `partitioningBy`:**

```java
// partitioned = {false=[hi], true=[hello, world, help, wonder]}
```

`partitioningBy` always returns a `Map<Boolean, List<T>>` with **exactly two entries** -- one for `true` and one for `false`. Even if no elements match the predicate, the `false` key maps to an empty list (and vice versa). This is different from `groupingBy`, where missing keys simply do not appear in the map.

```java
Map<Boolean, List<String>> empty = Stream.<String>of()
    .collect(Collectors.partitioningBy(s -> s.length() > 3));
// {false=[], true=[]}  -- both keys always present
```

**Gotcha 3 -- `toUnmodifiableList` with `null`:**

```java
// Throws NullPointerException!
```

`Collectors.toUnmodifiableList()` (Java 10+) does not permit `null` elements, just like `List.of()` and `List.copyOf()`. This is a common trap when migrating from `Collectors.toList()` (which allows nulls) to `toUnmodifiableList()`.

**Downstream collectors with `groupingBy`:**

```java
// Count per group
Map<Character, Long> counts = words.stream()
    .collect(Collectors.groupingBy(w -> w.charAt(0), Collectors.counting()));
// {h=3, w=2}

// Join strings per group
Map<Character, String> joined = words.stream()
    .collect(Collectors.groupingBy(w -> w.charAt(0),
        Collectors.joining(", ")));
// {h=hello, hi, help, w=world, wonder}

// Nested grouping
Map<Character, Map<Integer, List<String>>> nested = words.stream()
    .collect(Collectors.groupingBy(w -> w.charAt(0),
        Collectors.groupingBy(String::length)));
```

**Key distinction:** Use `partitioningBy` when you need a boolean split (always two groups). Use `groupingBy` when you need N groups based on an arbitrary classifier. `partitioningBy` is semantically clearer for true/false splits and guarantees both keys exist.

---

<!-- id: collections-generics/blockingqueue-producer-consumer-with-put -->
### A19 ★★★ — BlockingQueue: Producer-Consumer with put/take

**What happens at `queue.put("C")`:**

The queue has capacity 2 and already holds `["A", "B"]`. `put("C")` **blocks** the producer thread until space becomes available. The producer thread is suspended (not busy-waiting) using the internal `Condition`/lock mechanism. The "Producer: added A and B" message prints, but "Producer: added C" does not -- yet.

After the consumer thread wakes up (after the 2-second sleep), calls `queue.take()`, and removes `"A"`, space opens up. The producer is unblocked, inserts `"C"`, and prints "Producer: added C".

**Expected output (approximate ordering):**

```
Producer: added A and B
Consumer: A
Producer: added C
```

**Three API tiers:**

| Behavior on full/empty | Insert | Remove | Examine |
|---|---|---|---|
| Throws exception | `add(e)` | `remove()` | `element()` |
| Returns special value | `offer(e)` -> `false` | `poll()` -> `null` | `peek()` -> `null` |
| Blocks indefinitely | `put(e)` | `take()` | N/A |
| Blocks with timeout | `offer(e, timeout, unit)` | `poll(timeout, unit)` | N/A |

**Why `BlockingQueue` beats manual `wait`/`notify`:**

1. **Encapsulates synchronization:** The lock, condition variables, and buffer management are all internal. No risk of forgetting to `notify`, using the wrong monitor, or signaling before waiting.
2. **Multiple implementations:** `ArrayBlockingQueue` (bounded, array-backed), `LinkedBlockingQueue` (optionally bounded, linked nodes), `PriorityBlockingQueue` (unbounded, priority-ordered), `SynchronousQueue` (zero-capacity handoff).
3. **Fairness options:** `ArrayBlockingQueue` accepts a `fair` parameter that grants access in FIFO order, preventing starvation.

**Common producer-consumer pattern:**

```java
BlockingQueue<Task> queue = new ArrayBlockingQueue<>(100);

// Producer
void produce(Task task) throws InterruptedException {
    queue.put(task); // blocks if queue is full -- natural backpressure
}

// Consumer
void consume() throws InterruptedException {
    while (true) {
        Task task = queue.take(); // blocks if queue is empty -- no busy-waiting
        process(task);
    }
}
```

**Poison pill pattern for shutdown:** Send a special sentinel value through the queue to signal consumers to stop, rather than using `Thread.interrupt()` or volatile flags.

---

<!-- id: collections-generics/navigablemap-and-navigableset-floor -->
### A20 ★★ — NavigableMap and NavigableSet: Floor, Ceiling, and Subset Views

**Method outputs:**

```java
scores.floorKey(75)   // 70  -- greatest key <= 75
scores.ceilingKey(75) // 80  -- smallest key >= 75
scores.lowerKey(80)   // 70  -- greatest key strictly < 80
scores.higherKey(80)  // 90  -- smallest key strictly > 80
```

**`floorKey` vs `lowerKey`:** `floor` is "less than or equal to" (inclusive). `lower` is "strictly less than" (exclusive). Same distinction for `ceiling` vs `higher`.

**`subMap` output:**

```java
sub // {70=C, 80=B}  -- from 70 (inclusive) to 90 (exclusive)
```

**Live view, not a copy:**

The `subMap` returned by `TreeMap.subMap()` is a **view** backed by the original map. Changes to the sub-map are reflected in the original map and vice versa:

```java
sub.put(85, "B+");
// sub is now {70=C, 80=B, 85=B+}
// scores is now {60=D, 70=C, 80=B, 85=B+, 90=A}  -- original map updated!
```

**Out-of-range insertion:**

```java
sub.put(95, "A+"); // Throws IllegalArgumentException!
```

The sub-map enforces its key range. Since `95` is outside the range `[70, 90)`, the insertion is rejected. This range enforcement applies to all mutating operations on the view.

**Corresponding `NavigableSet` methods:**

`TreeSet` (which implements `NavigableSet`) has analogous methods: `floor()`, `ceiling()`, `lower()`, `higher()`, and `subSet()`. They work the same way on elements instead of keys.

**Practical use cases:**

- **Grade lookup:** Given a score, find the grade threshold it falls under with `floorEntry(score)`.
- **Time-range queries:** Find all events in a time window with `subMap(startTime, endTime)`.
- **Nearest-neighbor search:** Find the closest value to a target with `floorKey`/`ceilingKey` and pick the nearer one.

```java
// Find the grade for a score of 85
Map.Entry<Integer, String> grade = scores.floorEntry(85);
// grade = 80=B  (the highest threshold <= 85)
```
