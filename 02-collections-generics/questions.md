# Collections & Generics -- Interview Questions

---

<!-- id: collections-generics/arraylist-vs-linkedlist-when-does -->
### Q1 ★★ — ArrayList vs LinkedList: When Does LinkedList Actually Win?

Consider this code:

```java
List<Integer> list = new ArrayList<>(); // or LinkedList
for (int i = 0; i < 1_000_000; i++) list.add(i);

// Operation A: get(500_000)
// Operation B: iterator-based sequential traversal
// Operation C: add(0, value)  — insert at head
// Operation D: iterator.remove() while iterating through the middle
```

For which operations is `LinkedList` genuinely faster than `ArrayList` in practice? Why is the textbook answer "LinkedList is better for insertions/deletions" misleading?

---

<!-- id: collections-generics/hashmap-internals -->
### Q2 ★★★ — HashMap Internals: What Happens Step-by-Step When You Call `put(key, value)`?

```java
Map<String, Integer> map = new HashMap<>(16, 0.75f);
map.put("apple", 1);
map.put("banana", 2);
// ... many more entries ...
```

Walk through what happens internally when `put()` is called: hashing, bucket selection, collision handling, and treeification. At what threshold does a linked-list bucket become a red-black tree? When does it convert back? What changed in Java 8?

---

<!-- id: collections-generics/hashmap-vs-hashtable-vs-concurrenthashmap -->
### Q3 ★★ — HashMap vs Hashtable vs ConcurrentHashMap

```java
Map<String, String> m1 = new Hashtable<>();
Map<String, String> m2 = Collections.synchronizedMap(new HashMap<>());
Map<String, String> m3 = new ConcurrentHashMap<>();

m1.put(null, "value"); // ?
m3.put("key", null);   // ?
```

What happens on each of those two lines? Why does `ConcurrentHashMap` forbid `null` keys and values while `HashMap` allows them? What is the concurrency advantage of `ConcurrentHashMap` over `synchronizedMap`?

---

<!-- id: collections-generics/hashsets-dirty-secret -->
### Q4 ★ — HashSet's Dirty Secret

```java
Set<String> set = new HashSet<>();
set.add("hello");
```

What data structure actually stores the elements inside a `HashSet`? What is the "value" used internally? What implication does this have for memory consumption compared to a hypothetical "pure" set implementation?

---

<!-- id: collections-generics/treemap-vs-linkedhashmap -->
### Q5 ★ — TreeMap vs LinkedHashMap: Ordered, But How?

```java
Map<String, Integer> tree = new TreeMap<>();
Map<String, Integer> linked = new LinkedHashMap<>();

tree.put("banana", 2); tree.put("apple", 1); tree.put("cherry", 3);
linked.put("banana", 2); linked.put("apple", 1); linked.put("cherry", 3);

System.out.println(tree.keySet());
System.out.println(linked.keySet());
```

What does each print? If you create a `LinkedHashMap` with `accessOrder = true` and call `get("banana")`, what happens to the iteration order? Why is this useful?

---

<!-- id: collections-generics/fail-fast-vs-fail-safe-iterators -->
### Q6 ★★ — Fail-Fast vs Fail-Safe Iterators

```java
List<String> list = new ArrayList<>(List.of("a", "b", "c", "d"));
for (String s : list) {
    if (s.equals("b")) {
        list.remove(s); // Line X
    }
}
```

Does this always throw `ConcurrentModificationException`? What if the list had only three elements -- `["a", "b", "c"]` -- making `"b"` the second-to-last? Now consider:

```java
List<String> cowList = new CopyOnWriteArrayList<>(List.of("a", "b", "c", "d"));
for (String s : cowList) {
    if (s.equals("b")) cowList.remove(s);
}
System.out.println(cowList);
```

What does this print and why doesn't it throw?

---

<!-- id: collections-generics/comparable-vs-comparator -->
### Q7 ★★ — Comparable vs Comparator: The Subtle Contract

```java
public class Employee implements Comparable<Employee> {
    String name;
    int salary;

    @Override
    public int compareTo(Employee o) {
        return this.salary - o.salary; // Is this safe?
    }
}
```

What bug is hiding in this `compareTo` implementation? When would it produce a wrong result? How should it be written instead? What is the relationship between `compareTo` and `equals`, and what breaks if they are inconsistent?

---

<!-- id: collections-generics/type-erasure -->
### Q8 ★★★ — Type Erasure: What Does the Compiler Actually Do?

```java
public class Box<T> {
    private T item;
    public void set(T item) { this.item = item; }
    public T get() { return item; }
}
```

After type erasure, what does this class look like at the bytecode level? Given that, explain why the following fails:

```java
public <T> void doSomething(T item) {
    if (item instanceof T) { }         // Compile error
    T[] array = new T[10];             // Compile error
    List<String>.class;                // Compile error
}
```

Can you get the generic type at runtime? When?

---

<!-- id: collections-generics/wildcards-and-pecs -->
### Q9 ★★★ — Wildcards and PECS: Producer Extends, Consumer Super

```java
List<? extends Number> producer = new ArrayList<Integer>();
List<? super Integer> consumer = new ArrayList<Number>();

producer.add(1);            // Line A
Number n = producer.get(0); // Line B

consumer.add(1);            // Line C
Integer i = consumer.get(0); // Line D
```

Which lines compile and which don't? Explain PECS with a real-world method signature. Why can you read from `extends` but not write, and write to `super` but not read (as a specific type)?

---

<!-- id: collections-generics/unmodifiable-lists-three-ways-three-traps -->
### Q10 ★★ — Unmodifiable Lists: Three Ways, Three Traps

```java
List<String> original = new ArrayList<>(List.of("a", "b"));

List<String> unmod = Collections.unmodifiableList(original);
List<String> listOf = List.of("a", "b");
List<String> copied = List.copyOf(original);

original.add("c");

System.out.println(unmod);  // ?
System.out.println(listOf); // ?
System.out.println(copied); // ?

unmod.add("x");  // ?
listOf.add("x"); // ?
copied.add("x"); // ?
```

What does each `println` output? What exception does each `add` throw? Which of these three "unmodifiable" lists is actually safe from mutation through the original reference?

---

<!-- id: collections-generics/the-equals-hashcode-catastrophe -->
### Q11 ★★★ — The equals/hashCode Catastrophe

```java
class Person {
    String name;
    int age;

    Person(String name, int age) { this.name = name; this.age = age; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Person)) return false;
        Person p = (Person) o;
        return age == p.age && Objects.equals(name, p.name);
    }
    // hashCode() NOT overridden
}

Set<Person> set = new HashSet<>();
Person p = new Person("Alice", 30);
set.add(p);
System.out.println(set.contains(new Person("Alice", 30))); // ?
```

What is the most likely output? Is the result guaranteed, or could a hash collision change the answer? Now consider a more insidious bug:

```java
// Both equals AND hashCode overridden correctly, using 'name' and 'age'
Set<Person> set = new HashSet<>();
Person p = new Person("Alice", 30);
set.add(p);
p.name = "Bob"; // mutate after insertion
System.out.println(set.contains(p)); // ?
```

What prints this time, and why is it arguably worse than the first bug?

---

<!-- id: collections-generics/priorityqueue-behavior -->
### Q12 ★★ — PriorityQueue: Not What You Expect

```java
PriorityQueue<Integer> pq = new PriorityQueue<>();
pq.addAll(List.of(5, 1, 3, 2, 4));

System.out.println(pq);             // Line A
System.out.println(pq.poll());      // Line B
System.out.println(pq.peek());      // Line C

for (int x : pq) System.out.print(x + " "); // Line D
```

Does Line A print `[1, 2, 3, 4, 5]`? Does iterating (Line D) produce elements in sorted order? What is the only way to get elements in priority order? Why?

---

<!-- id: collections-generics/enumset-and-enummap -->
### Q13 ★★ — EnumSet and EnumMap: The Hidden Performance Gems

```java
enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

Set<Day> weekend = EnumSet.of(Day.SAT, Day.SUN);
Map<Day, String> schedule = new EnumMap<>(Day.class);
```

How does `EnumSet` store its elements internally? Why is it faster than a `HashSet<Day>`? When does `EnumSet` switch implementation classes and why? Why must you pass `Day.class` to `EnumMap`'s constructor?

---

<!-- id: collections-generics/stream-api-gotchas -->
### Q14 ★★ — Stream API Gotchas

```java
// Gotcha 1: Stream reuse
Stream<String> stream = List.of("a", "b", "c").stream();
stream.forEach(System.out::println);
stream.forEach(System.out::println); // ?

// Gotcha 2: Lazy evaluation
List<String> result = new ArrayList<>();
Stream<String> lazy = List.of("one", "two", "three")
    .stream()
    .filter(s -> { result.add(s); return s.length() > 3; })
    .map(String::toUpperCase);
System.out.println("Result size: " + result.size()); // ?

// Gotcha 3: Order matters
Stream.of(1,2,3,4,5,6,7,8)
    .filter(n -> { System.out.println("filter: " + n); return n % 2 == 0; })
    .map(n -> { System.out.println("map: " + n); return n * 10; })
    .findFirst();
```

What is the output/behavior in each gotcha? For Gotcha 3, how many times does `filter` execute?

---

<!-- id: collections-generics/concurrentmodificationexception-the-one -->
### Q15 ★★★ — ConcurrentModificationException: The One That Doesn't Throw

```java
// Scenario A
Map<String, Integer> map = new HashMap<>();
map.put("a", 1); map.put("b", 2); map.put("c", 3);
for (String key : map.keySet()) {
    if (key.equals("b")) map.remove(key);
}

// Scenario B
Map<String, Integer> map2 = new HashMap<>();
map2.put("a", 1); map2.put("b", 2); map2.put("c", 3);
map2.keySet().removeIf(k -> k.equals("b"));

// Scenario C
Map<String, Integer> map3 = new HashMap<>();
map3.put("a", 1); map3.put("b", 2); map3.put("c", 3);
Iterator<Map.Entry<String, Integer>> it = map3.entrySet().iterator();
while (it.hasNext()) {
    if (it.next().getKey().equals("b")) it.remove();
}
```

What is the most likely outcome of each scenario? (Remember: fail-fast iterators are best-effort -- the JDK does not guarantee `ConcurrentModificationException` will be thrown.) What is the safe, modern way to remove entries while iterating? Why does the iterator's own `remove()` method not trigger the exception?

---

<!-- id: collections-generics/weakhashmap-the-self-cleaning-map -->
### Q16 ★★ — WeakHashMap: The Self-Cleaning Map

```java
Map<Object, String> cache = new WeakHashMap<>();
Object key1 = new Object();
Object key2 = new Object();
cache.put(key1, "value1");
cache.put(key2, "value2");

System.out.println(cache.size()); // ?

key1 = null;
System.gc(); // request garbage collection
Thread.sleep(100);

System.out.println(cache.size()); // ?
```

When and why do entries disappear from a `WeakHashMap`? What type of reference does it use for keys, and how does the JVM's garbage collector interact with it? Why would you choose this over a regular `HashMap` for caching?

---

<!-- id: collections-generics/arraydeque-vs-linkedlist-as-queue-stack -->
### Q17 ★★ — ArrayDeque vs LinkedList as Queue/Stack

```java
Deque<Integer> stack1 = new ArrayDeque<>();
Deque<Integer> stack2 = new LinkedList<>();

Queue<Integer> queue1 = new ArrayDeque<>();
Queue<Integer> queue2 = new LinkedList<>();
```

Both `ArrayDeque` and `LinkedList` implement `Deque`. Why does the JDK documentation explicitly recommend `ArrayDeque` over `LinkedList` for both stack and queue use cases? What are the concrete performance differences? Is there any scenario where `LinkedList` is the better choice as a `Deque`?

---

<!-- id: collections-generics/stream-collectors-groupingby -->
### Q18 ★★★ — Stream Collectors: groupingBy, partitioningBy, and toUnmodifiableList Gotchas

```java
List<String> words = List.of("hello", "world", "hi", "help", "wonder");

// Gotcha 1
Map<Character, List<String>> grouped = words.stream()
    .collect(Collectors.groupingBy(w -> w.charAt(0)));

// Gotcha 2
Map<Boolean, List<String>> partitioned = words.stream()
    .collect(Collectors.partitioningBy(w -> w.length() > 3));

// Gotcha 3
List<String> items = Stream.of("a", "b", null, "c")
    .collect(Collectors.toUnmodifiableList()); // ?
```

What is the difference between `groupingBy` and `partitioningBy`? What does the partitioned map contain for a key that matches zero elements? What happens in Gotcha 3? What downstream collectors can you chain with `groupingBy`?

---

<!-- id: collections-generics/blockingqueue-producer-consumer-with-put -->
### Q19 ★★★ — BlockingQueue: Producer-Consumer with put/take

```java
BlockingQueue<String> queue = new ArrayBlockingQueue<>(2);

// Producer thread
new Thread(() -> {
    try {
        queue.put("A");
        queue.put("B");
        System.out.println("Producer: added A and B");
        queue.put("C"); // queue capacity is 2
        System.out.println("Producer: added C");
    } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
}).start();

// Consumer thread (starts after a delay)
new Thread(() -> {
    try {
        Thread.sleep(2000);
        System.out.println("Consumer: " + queue.take());
    } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
}).start();
```

What happens when the producer tries to `put("C")` into a full queue? How does `put`/`take` differ from `offer`/`poll` and `add`/`remove`? Why is `BlockingQueue` fundamental to the producer-consumer pattern, and what advantage does it have over manual `wait`/`notify`?

---

<!-- id: collections-generics/navigablemap-and-navigableset-floor -->
### Q20 ★★ — NavigableMap and NavigableSet: Floor, Ceiling, and Subset Views

```java
TreeMap<Integer, String> scores = new TreeMap<>();
scores.put(60, "D"); scores.put(70, "C");
scores.put(80, "B"); scores.put(90, "A");

System.out.println(scores.floorKey(75));    // ?
System.out.println(scores.ceilingKey(75));  // ?
System.out.println(scores.lowerKey(80));    // ?
System.out.println(scores.higherKey(80));   // ?

NavigableMap<Integer, String> sub = scores.subMap(70, true, 90, false);
System.out.println(sub); // ?
sub.put(85, "B+");
System.out.println(scores); // ?
```

What does each method return? What is the relationship between the `subMap` view and the original `TreeMap` -- is the sub-map a copy or a live view? What happens if you try `sub.put(95, "A+")`?
