# Java I/O & Serialization Interview Answers

---

<!-- id: java-io-serialization/byte-streams-vs-character-streams -->
### A1 — Byte Streams vs Character Streams

**Output:**
```
72 101 108 108 111 
H e l l o 
```

**Why:** `InputStream` reads raw **bytes** (0-255). The first loop prints the numeric value of each byte in the UTF-8 encoding of "Hello". `Reader` reads **characters** (decoded from bytes using a charset). The second loop prints actual characters.

**When Approach 1 is dangerous:** When the text contains multi-byte characters. In UTF-8, characters like `e` (U+00E9) are encoded as **two bytes** (0xC3 0xA9). Reading byte-by-byte with `InputStream` treats each byte as a separate unit, corrupting multi-byte characters. `Reader` decodes the byte sequence into the correct character.

**When to use which:**
- **InputStream/OutputStream**: Binary data (images, PDFs, zip files, network protocols). Data is not text and should not be decoded.
- **Reader/Writer**: Text data (config files, CSV, JSON, source code). The stream handles charset encoding/decoding automatically.

**Common misconception:** Thinking `InputStream.read()` returns a `byte`. It returns an `int` (0-255 or -1 for EOF). This avoids ambiguity since `byte` in Java is signed (-128 to 127) and -1 would be confused with the byte value 0xFF.

---

<!-- id: java-io-serialization/why-buffering-matters -->
### A2 — Why Buffering Matters

**Typical output (varies by hardware):**
```
Unbuffered: 180 ms
Buffered:   8 ms
Ratio:      22x
```

The ratio is typically 10x-50x depending on the OS and storage medium.

**Why:** Without buffering, every call to `FileReader.read()` triggers a **system call** to the OS kernel to read a single character from disk. System calls are expensive: they require a context switch between user mode and kernel mode.

`BufferedReader` maintains an internal `char[]` buffer (default size 8192 characters). The first `read()` call fills the entire buffer with one system call. The next 8191 `read()` calls are served from the in-memory buffer with no system call overhead. This reduces the number of system calls from 1,000,000 down to approximately 123.

**What happens internally:**
1. `BufferedReader.read()` checks if the internal buffer has unread data.
2. If yes, return the next character from the buffer (fast, in-memory).
3. If no, call the underlying `FileReader.read(char[], off, len)` to refill the buffer in one batch, then return the first character.

**Common misconception:** Thinking `BufferedReader` only matters for `readLine()`. Even single-character `read()` calls benefit enormously from buffering. The key improvement is reducing system calls, not the method signature.

**Note:** `BufferedWriter` provides the same benefit for writes. Without it, each `write()` call triggers a system call. With it, characters accumulate in a buffer and are flushed to disk in large batches.

---

<!-- id: java-io-serialization/try-with-resources-close-order-and -->
### A3 — Try-with-Resources: Close Order and Suppressed Exceptions

**Output:**
```
Open A
Open B
Body
Close B
Close A
Caught: from body
Suppressed: B failed to close
Suppressed: A failed to close
```

**Why:**

1. Resources are opened in declaration order: A first, then B.
2. The body executes and throws `RuntimeException("from body")` -- this becomes the **primary** exception.
3. Resources are closed in **reverse** declaration order: B first, then A. This is intentional: later resources may depend on earlier ones (e.g., a `BufferedWriter` wrapping a `FileOutputStream`).
4. Both `close()` methods throw, but their exceptions do **not** replace the primary exception. Instead, they are attached as **suppressed exceptions** via `Throwable.addSuppressed()`.
5. The catch block receives the primary exception `"from body"` with two suppressed exceptions.

**Key distinction from manual finally:** In a traditional `try-finally`, if both the body and `finally` throw, the body's exception is **lost** (see Core Java Q14). Try-with-resources solves this by preserving all exceptions through the suppression mechanism.

**Edge case:** If the body does NOT throw but `close()` does, the close exception becomes the primary exception (there is nothing to suppress it onto). If multiple resources fail to close and there is no body exception, the first close failure is primary and the rest are suppressed.

**Common misconception:** Thinking the close exception replaces the body exception like in `finally` blocks. The entire point of try-with-resources is that it does NOT lose exceptions.

---

<!-- id: java-io-serialization/non-serializable-field -->
### A4 — Non-Serializable Field

**Output:**
```
Exception in thread "main" java.io.NotSerializableException: Manager
```

The `ObjectOutputStream.writeObject()` call throws `NotSerializableException` because `Team` contains a field of type `Manager`, which does not implement `Serializable`. Java serialization is **deep** -- it traverses the entire object graph. Every reachable object must be serializable, or the write fails.

**How to fix without modifying Manager:**

**Option 1 -- Mark the field `transient`:**
```java
transient Manager manager;
```
The field is skipped during serialization. After deserialization, `manager` will be `null`. You can restore it in a custom `readObject()` method.

**Option 2 -- Custom serialization methods:**
```java
private void writeObject(ObjectOutputStream oos) throws IOException {
    oos.defaultWriteObject();
    oos.writeUTF(manager.title);  // manually serialize fields
}

private void readObject(ObjectInputStream ois)
        throws IOException, ClassNotFoundException {
    ois.defaultReadObject();
    String title = ois.readUTF();
    this.manager = new Manager(title);
}
```
This writes `Manager`'s data manually and reconstructs it on deserialization.

**Common misconception:** Thinking `NotSerializableException` is a compile-time error. It is a **runtime** exception -- the compiler cannot check the entire object graph for serializability.

---

<!-- id: java-io-serialization/serialversionuid-and-schema-evolution -->
### A5 — serialVersionUID and Schema Evolution

**When deserializing old data with Version 2 (same UID = 1L):**

`department` gets the default value `null` (default for `String`). Java serialization tolerates missing fields gracefully when the UID matches -- added fields receive their type defaults (`null`, `0`, `false`, etc.). Removed fields in the class are simply ignored in the stream.

**If `serialVersionUID` is changed to `2L`:**

```
java.io.InvalidClassException: Employee;
    local class incompatible: stream classdesc serialVersionUID = 1,
    local class serialVersionUID = 2
```

The JVM compares the UID in the serialized stream with the UID in the loaded class. If they differ, deserialization fails immediately -- even if the class structure is compatible.

**If `serialVersionUID` was never declared:**

The JVM **auto-generates** one at runtime based on the class structure (fields, methods, interfaces, etc.). Any change to the class -- even adding a harmless method or changing access modifiers -- produces a **different** auto-generated UID, causing `InvalidClassException`. This is why the auto-generated UID is considered fragile and explicitly declaring it is strongly recommended.

**Common misconception:** Thinking `serialVersionUID` somehow encodes field information. It is just a `long` number used for a simple equality check. The compatibility logic (mapping fields by name and type) only runs after the UID check passes.

---

<!-- id: java-io-serialization/transient-vs-static-in-serialization -->
### A6 — transient vs static in Serialization

**Output:**
```
Before: name=prod, password=secret123, environment=PRODUCTION
After:  name=prod, password=null, environment=STAGING
```

**Field-by-field analysis:**

- **`name`** (regular instance field): Serialized and deserialized normally. Value: `"prod"`.
- **`password`** (`transient`): Excluded from serialization. After deserialization, the field gets the type default for `String`, which is `null`. The initializer `= "secret123"` does **not** run because deserialization bypasses constructors and initializers.
- **`environment`** (`static`): Static fields belong to the **class**, not to any instance, so they are **never serialized**. After deserialization, `environment` reflects whatever the class's current static state is -- which we changed to `"STAGING"` before deserializing. It does not revert to `"PRODUCTION"`.

**Key insight:** Many developers expect `environment` to be `"PRODUCTION"` because "that was its value when we serialized." But static fields are not part of the serialized byte stream at all. The deserialized object simply reads the class's current static field.

**Why `transient` doesn't re-run the initializer:** Java deserialization creates the object using `sun.misc.Unsafe.allocateInstance()` (or equivalent), which allocates memory and **skips all constructors and initializers**. Only the data from the byte stream is used to populate instance fields. Transient fields keep their zero/null/false defaults.

**Common misconception:** Thinking `transient` means "re-initialize to the declared value on deserialization." It means "skip entirely" -- the field is left at the JVM default for its type.

---

<!-- id: java-io-serialization/externalizable-vs-serializable -->
### A7 — Externalizable vs Serializable

**Output:**
```
Parameterized constructor called
Original: ExternPerson{name='Alice', age=30}
No-arg constructor called
Restored: ExternPerson{name='Alice', age=-1}
```

**Why:**

1. The parameterized constructor creates the original object with `name="Alice"` and `age=30`.
2. `writeExternal()` writes only `name` (intentionally omits `age`).
3. During deserialization, the **no-arg constructor is called first** -- this sets `name="default"` and `age=-1`.
4. `readExternal()` then overwrites `name` with `"Alice"` from the stream, but `age` is never read, so it keeps the value `-1` from the no-arg constructor.

**If you remove the no-arg constructor:**

```
java.io.InvalidClassException: ExternPerson; no valid constructor
```

`Externalizable` **requires** a public no-arg constructor. This is the fundamental difference from `Serializable`:

| Aspect | Serializable | Externalizable |
|---|---|---|
| Constructor during deserialization | **Bypassed entirely** (uses `Unsafe`) | **Public no-arg constructor is called** |
| What gets serialized | All non-transient, non-static fields (automatic) | Only what you explicitly write in `writeExternal()` |
| Control | Partial (via `transient`, custom `readObject`) | Full -- you control every byte |
| Default serialization | Provided automatically | None -- you must implement both methods |
| Performance | Can be slower (reflection over all fields) | Can be faster (you control exactly what's written) |

**When to use `Externalizable`:** When you need complete control over the serialization format, want to minimize serialized size, or need the constructor to run during deserialization for initialization logic.

**Common misconception:** Thinking `Externalizable` is just `Serializable` with custom `readObject`/`writeObject`. The constructor behavior is fundamentally different and affects how the object is initialized during deserialization.

---

<!-- id: java-io-serialization/deserialization-security-risks -->
### A8 — Deserialization Security Risks

**Direct answer:** Java deserialization is dangerous because `ObjectInputStream.readObject()` can instantiate **any class** on the classpath and invoke its `readObject()`, `readResolve()`, or `finalize()` methods -- all controlled by the byte stream. An attacker who controls the input bytes controls which classes are instantiated and what data they receive.

**Gadget chains explained:** A "gadget chain" is a sequence of existing, legitimate classes on the classpath whose deserialization side effects (in `readObject`, `hashCode`, `equals`, `compareTo`, `finalize`, etc.) can be chained together to achieve arbitrary code execution. The attacker never injects new code -- they exploit code already present in libraries like Apache Commons Collections, Spring, or the JDK itself.

For example, a crafted serialized `HashMap` might trigger `hashCode()` on a key object, which triggers `equals()` on another, which triggers `invoke()` on a `Method` object, which calls `Runtime.exec()`. Each step is a legitimate method call; the malicious part is the **combination**.

**Why `ObjectInputFilter` helps (Java 9+):**

```java
ois.setObjectInputFilter(filterInfo -> {
    Class<?> clazz = filterInfo.serialClass();
    if (clazz != null && !allowedClasses.contains(clazz.getName())) {
        return ObjectInputFilter.Status.REJECTED;
    }
    return ObjectInputFilter.Status.ALLOWED;
});
```

The filter inspects each class **before** it is instantiated. By allowlisting only expected classes, you prevent gadget chains from loading unexpected classes. Java 17+ added `ObjectInputFilter.Config.setSerialFilterFactory()` for process-wide defaults.

**Why frameworks prefer JSON/Protocol Buffers:**
- JSON deserialization (Jackson, Gson) does not execute arbitrary constructors or methods -- the deserializer explicitly maps fields using reflection or generated code.
- There is no mechanism to trigger arbitrary method chains through JSON data alone.
- JSON is human-readable, debuggable, and language-agnostic.

**Common misconception:** Thinking input validation in `readObject()` is sufficient. The problem is that `readObject()` itself is already executing attacker-controlled logic. Even if YOUR `readObject()` is safe, the attacker can target other classes on the classpath. The defense must happen BEFORE instantiation (via filters or by not using Java serialization at all).

---

<!-- id: java-io-serialization/nio-bytebuffer-flip-compact-clear -->
### A9 — NIO ByteBuffer: flip, compact, clear

**Output:**
```
After writing: pos=2, lim=10, cap=10
After flip:    pos=0, lim=2, cap=10
Hi
After reading: pos=2, lim=2, cap=10
After compact: pos=0, lim=10, cap=10
```

**What Line A would read (before flip):** It would read the byte at `position=2`, which is `0` (the buffer was zeroed on allocation). It would NOT read `'H'` because position has moved past the written data. This is the most common ByteBuffer mistake.

**The three operations explained:**

**`flip()`** -- Switch from writing mode to reading mode:
- Sets `limit = position` (marks where the data ends)
- Sets `position = 0` (start reading from the beginning)
- After flip: you can read from 0 to limit

**`clear()`** -- Reset for a completely new write cycle:
- Sets `position = 0`
- Sets `limit = capacity`
- Does NOT erase data -- just resets the pointers so subsequent writes overwrite from the start

**`compact()`** -- Preserve unread data, prepare for more writing:
- Copies unread bytes (from `position` to `limit`) to the beginning of the buffer
- Sets `position` to the number of unread bytes (ready to write after them)
- Sets `limit = capacity`
- In this example, there are zero unread bytes (pos == lim == 2), so compact copies nothing and sets position to 0

**When to use each:**
- `flip()`: After writing, before reading. Always required.
- `clear()`: When you are done reading and want to start writing fresh.
- `compact()`: When you have read some but not all data and want to write more without losing the unread portion. Common in network I/O loops.

**Common misconception:** Thinking `flip()` copies or moves data. It only adjusts position and limit -- the data stays in place. The confusion arises because "flip" suggests a physical operation, but it is purely a pointer adjustment.

---

<!-- id: java-io-serialization/files-api-walk-vs-list-path-vs-file -->
### A10 — Files API: walk vs list, Path vs File, WatchService

**`Files.list()` vs `Files.walk()`:**

| Method | Depth | Laziness | Use case |
|---|---|---|---|
| `Files.list(dir)` | Immediate children only | Lazy `Stream<Path>` | Listing a single directory |
| `Files.walk(dir)` | Recursive (all descendants) | Lazy `Stream<Path>` | Traversing a directory tree |
| `Files.walk(dir, maxDepth)` | Recursive to `maxDepth` levels | Lazy `Stream<Path>` | Bounded recursive traversal |

Both return **lazy streams backed by open directory handles**. This is why they MUST be closed -- failing to close them leaks file descriptors. After enough leaks, the OS refuses to open more files (`Too many open files` error). The `try-with-resources` pattern is essential.

**`Path` vs `File`:**

`Path` (java.nio.file, Java 7+) replaces `File` (java.io, Java 1.0):
- `Path` is an interface that supports multiple filesystem implementations (local, zip, in-memory, cloud).
- `File` is a concrete class hardcoded to the local filesystem.
- `Path` methods throw informative exceptions; `File` methods return `false` on failure with no explanation.
- `Path.resolve()`, `.relativize()`, `.normalize()` provide powerful path manipulation.
- They are interconvertible: `path.toFile()` and `file.toPath()`.

**Rule of thumb:** Use `Path` and `Files` for all new code. Only use `File` when interfacing with legacy APIs that require it.

**WatchService:**

```java
WatchService watcher = FileSystems.getDefault().newWatchService();
Path dir = Path.of("/logs");
dir.register(watcher, StandardWatchEventKinds.ENTRY_MODIFY);

while (true) {
    WatchKey key = watcher.take();  // blocks until an event
    for (WatchEvent<?> event : key.pollEvents()) {
        System.out.println(event.kind() + ": " + event.context());
    }
    key.reset();
}
```

`WatchService` monitors a directory for file changes (create, modify, delete) using OS-native mechanisms (inotify on Linux, kqueue on macOS, ReadDirectoryChangesW on Windows). Use it for log file monitoring, config hot-reloading, or build-on-save tooling. It is far more efficient than polling with `File.lastModified()`.

---

<!-- id: java-io-serialization/character-encoding-mismatch -->
### A11 — Character Encoding Mismatch

**Output:**
```
UTF-8 byte count: 5
Correct:   cafe
Wrong:     cafÃ©
Equal? false
correct length: 4
wrong length:   5
```

(Note: the "correct" line actually prints `cafe` with an accented e, `cafe`; the "wrong" line prints `cafÃ©` -- the two-byte sequence 0xC3 0xA9 interpreted as two separate ISO-8859-1 characters.)

**Why the byte count differs from string length:**

The string `"cafe"` (with accented e) has 4 characters but 5 UTF-8 bytes. In UTF-8, ASCII characters (a-z) use 1 byte each, but `e` (U+00E9) requires 2 bytes: `0xC3 0xA9`. Total: 3 (c, a, f) + 2 (e) = 5 bytes.

**Why the wrong charset produces a longer string:**

ISO-8859-1 is a single-byte encoding where every byte maps to exactly one character. When the two bytes `0xC3 0xA9` (which represent the single character `e` in UTF-8) are decoded as ISO-8859-1, each byte becomes a separate character: `0xC3` becomes `A` (with tilde) and `0xA9` becomes `(c)` (copyright symbol). So the 5-byte stream produces 5 characters instead of 4.

**Why this matters in practice:**
- Reading a UTF-8 file with the platform default charset (which may be Windows-1252 or ISO-8859-1) silently produces garbled text -- no exception is thrown.
- HTTP responses, database connections, and file I/O all require consistent charset specification.
- Always specify the charset explicitly: `new InputStreamReader(is, StandardCharsets.UTF_8)` -- never rely on the platform default.

**Common misconception:** Thinking a "wrong charset" always produces an error. Most charset decoders silently produce incorrect characters. Only some invalid byte sequences in strict decoders (e.g., `CharsetDecoder` with `CodingErrorAction.REPORT`) throw exceptions.

---

<!-- id: java-io-serialization/serialization-proxy-pattern -->
### A12 — Serialization Proxy Pattern

**Output:**
```
Original: Period[1, 10]
Restored: Period[1, 10]
```

**How the proxy pattern works:**

1. **`writeReplace()`** is called by `ObjectOutputStream` before serializing `Period`. Instead of serializing the `Period` itself, it returns a `SerializationProxy` -- a small inner class that captures just the logical state (`start`, `end`). The proxy is what actually gets written to the byte stream.

2. **`readResolve()`** in `SerializationProxy` is called after the proxy is deserialized. It constructs a new `Period` using the **public constructor**, which enforces the invariant `start <= end`. The proxy is then discarded, and the caller receives the validated `Period`.

3. **`readObject()` in `Period` throws `InvalidObjectException`.** This is the critical defense. Without it, an attacker could craft a byte stream that claims to be a `Period` directly (bypassing `writeReplace`). By making `readObject()` unconditionally throw, the class guarantees that the only way to deserialize a `Period` is through the proxy.

**What attack does this prevent?**

Standard `readObject()` validation has a subtle vulnerability: an attacker can craft a byte stream with valid data that passes validation, obtain a reference to the internal (mutable) fields via the stream, and then **modify them after validation**. This is called a "time-of-check to time-of-use" (TOCTOU) attack.

The proxy pattern eliminates this because:
- The `Period` object is never directly deserialized -- there is no byte stream that maps to its internal fields.
- The proxy's `readResolve()` creates the object through the public constructor, which performs validation and defensive copying.
- If the constructor uses defensive copies of mutable parameters (e.g., `Date`), the attacker has no way to retain references to the internals.

**When to use:**
- Classes with invariants that must be enforced (e.g., `start <= end`).
- Classes with mutable internal fields that could be tampered with.
- Any class where security of serialization matters.

**Cost:** A small performance overhead from creating the proxy object. This is negligible in practice.

**Common misconception:** Thinking that adding validation in `readObject()` is sufficient. The problem is that `readObject()` works with the raw deserialized fields before the object is fully constructed. An attacker can hold references to mutable fields (obtained via back-references in the byte stream) and modify them after `readObject()` returns. The proxy pattern eliminates this entire attack surface by never exposing the real object to the deserialization machinery.
