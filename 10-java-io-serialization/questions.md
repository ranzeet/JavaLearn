# Java I/O & Serialization Interview Questions

---

<!-- id: java-io-serialization/byte-streams-vs-character-streams -->
### Q1 ★★ — What's the difference between InputStream/OutputStream and Reader/Writer? When would you use one over the other?

```java
import java.io.*;

public class Test {
    public static void main(String[] args) throws Exception {
        byte[] data = "Hello".getBytes("UTF-8");

        // Approach 1: Byte stream
        InputStream is = new ByteArrayInputStream(data);
        int b;
        while ((b = is.read()) != -1) {
            System.out.print(b + " ");
        }
        System.out.println();

        // Approach 2: Character stream
        Reader reader = new InputStreamReader(new ByteArrayInputStream(data), "UTF-8");
        int c;
        while ((c = reader.read()) != -1) {
            System.out.print((char) c + " ");
        }
        System.out.println();
    }
}
```

What does each approach print? When is Approach 1 dangerous for text processing?

---

<!-- id: java-io-serialization/why-buffering-matters -->
### Q2 ★★ — Why does buffering matter? What's the output of the following timing comparison?

```java
import java.io.*;

public class Test {
    public static void main(String[] args) throws Exception {
        String file = "test.txt";

        // Write 1 million characters
        try (Writer w = new BufferedWriter(new FileWriter(file))) {
            for (int i = 0; i < 1_000_000; i++) w.write('A');
        }

        // Read without buffering
        long start = System.nanoTime();
        try (Reader r = new FileReader(file)) {
            while (r.read() != -1) {}
        }
        long unbuffered = System.nanoTime() - start;

        // Read with buffering
        start = System.nanoTime();
        try (Reader r = new BufferedReader(new FileReader(file))) {
            while (r.read() != -1) {}
        }
        long buffered = System.nanoTime() - start;

        System.out.println("Unbuffered: " + unbuffered / 1_000_000 + " ms");
        System.out.println("Buffered:   " + buffered / 1_000_000 + " ms");
        System.out.println("Ratio:      " + unbuffered / buffered + "x");
    }
}
```

Why is the difference so large? What does `BufferedReader` actually do internally?

---

<!-- id: java-io-serialization/try-with-resources-close-order-and -->
### Q3 ★★ — What's the output? What if `close()` throws?

```java
public class Test {
    static class ResourceA implements AutoCloseable {
        ResourceA() { System.out.println("Open A"); }
        @Override public void close() {
            System.out.println("Close A");
            throw new RuntimeException("A failed to close");
        }
    }

    static class ResourceB implements AutoCloseable {
        ResourceB() { System.out.println("Open B"); }
        @Override public void close() {
            System.out.println("Close B");
            throw new RuntimeException("B failed to close");
        }
    }

    public static void main(String[] args) {
        try (ResourceA a = new ResourceA();
             ResourceB b = new ResourceB()) {
            System.out.println("Body");
            throw new RuntimeException("from body");
        } catch (RuntimeException e) {
            System.out.println("Caught: " + e.getMessage());
            for (Throwable t : e.getSuppressed()) {
                System.out.println("Suppressed: " + t.getMessage());
            }
        }
    }
}
```

In what order are resources closed? Which exception is "primary" and which are "suppressed"?

---

<!-- id: java-io-serialization/non-serializable-field -->
### Q4 ★★ — What happens when you run this? Why?

```java
import java.io.*;

class Team implements Serializable {
    private static final long serialVersionUID = 1L;
    String name;
    Manager manager;  // Manager does NOT implement Serializable

    Team(String name, Manager manager) {
        this.name = name;
        this.manager = manager;
    }
}

class Manager {
    String title;
    Manager(String title) { this.title = title; }
}

public class Test {
    public static void main(String[] args) throws Exception {
        Team team = new Team("Engineering", new Manager("VP"));

        ObjectOutputStream oos = new ObjectOutputStream(
            new FileOutputStream("team.ser"));
        oos.writeObject(team);
        oos.close();
    }
}
```

How would you fix it without modifying the `Manager` class?

---

<!-- id: java-io-serialization/serialversionuid-and-schema-evolution -->
### Q5 ★★ — What happens when you deserialize old data after adding a field?

```java
import java.io.*;

// Version 1 — used to serialize the object
class Employee implements Serializable {
    private static final long serialVersionUID = 1L;
    String name;
    Employee(String name) { this.name = name; }
}

// Version 2 — field added, same serialVersionUID
class Employee implements Serializable {
    private static final long serialVersionUID = 1L;
    String name;
    String department;  // new field
    Employee(String name, String department) {
        this.name = name;
        this.department = department;
    }
}
```

What value does `department` get when deserializing old data? What if `serialVersionUID` was changed to `2L` in Version 2? What if `serialVersionUID` was never declared at all?

---

<!-- id: java-io-serialization/transient-vs-static-in-serialization -->
### Q6 ★★ — What's the output after serialization and deserialization?

```java
import java.io.*;

class Config implements Serializable {
    private static final long serialVersionUID = 1L;

    String name = "prod";
    transient String password = "secret123";
    static String environment = "PRODUCTION";

    @Override
    public String toString() {
        return "name=" + name +
               ", password=" + password +
               ", environment=" + environment;
    }
}

public class Test {
    public static void main(String[] args) throws Exception {
        Config original = new Config();
        System.out.println("Before: " + original);

        // Serialize
        ObjectOutputStream oos = new ObjectOutputStream(
            new FileOutputStream("config.ser"));
        oos.writeObject(original);
        oos.close();

        // Change static field before deserializing
        Config.environment = "STAGING";

        // Deserialize
        ObjectInputStream ois = new ObjectInputStream(
            new FileInputStream("config.ser"));
        Config restored = (Config) ois.readObject();
        ois.close();

        System.out.println("After:  " + restored);
    }
}
```

Predict each field's value after deserialization. Why does `environment` behave differently from what many developers expect?

---

<!-- id: java-io-serialization/externalizable-vs-serializable -->
### Q7 ★★★ — What's the output? Why does the default constructor matter?

```java
import java.io.*;

class ExternPerson implements Externalizable {
    String name;
    int age;

    public ExternPerson() {
        System.out.println("No-arg constructor called");
        this.name = "default";
        this.age = -1;
    }

    public ExternPerson(String name, int age) {
        System.out.println("Parameterized constructor called");
        this.name = name;
        this.age = age;
    }

    @Override
    public void writeExternal(ObjectOutput out) throws IOException {
        out.writeUTF(name);
        // intentionally NOT writing age
    }

    @Override
    public void readExternal(ObjectInput in) throws IOException {
        this.name = in.readUTF();
        // intentionally NOT reading age
    }

    @Override
    public String toString() {
        return "ExternPerson{name='" + name + "', age=" + age + "}";
    }
}

public class Test {
    public static void main(String[] args) throws Exception {
        ExternPerson original = new ExternPerson("Alice", 30);
        System.out.println("Original: " + original);

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ObjectOutputStream oos = new ObjectOutputStream(baos);
        oos.writeObject(original);
        oos.close();

        ObjectInputStream ois = new ObjectInputStream(
            new ByteArrayInputStream(baos.toByteArray()));
        ExternPerson restored = (ExternPerson) ois.readObject();
        ois.close();

        System.out.println("Restored: " + restored);
    }
}
```

What happens if you remove the no-arg constructor? How does this differ from `Serializable`?

---

<!-- id: java-io-serialization/deserialization-security-risks -->
### Q8 ★★★ — Why is deserialization considered a security risk? What does this code demonstrate?

```java
import java.io.*;
import java.util.*;

// Imagine this class exists on the classpath
class CacheEntry implements Serializable {
    private static final long serialVersionUID = 1L;
    private String key;
    private transient Runtime runtime = Runtime.getRuntime();

    private void readObject(ObjectInputStream ois)
            throws IOException, ClassNotFoundException {
        ois.defaultReadObject();
        // Dangerous: re-initializes transient field, but could do anything
        runtime = Runtime.getRuntime();
        // An attacker who controls the byte stream controls 'key'
        System.out.println("Deserialized with key: " + key);
    }
}

public class Test {
    public static void main(String[] args) throws Exception {
        // The attacker crafts a serialized CacheEntry with key = "pwned"
        CacheEntry entry = new CacheEntry();
        // ... serialize and later deserialize from untrusted source

        // Using ObjectInputFilter (Java 9+) to defend:
        ObjectInputStream ois = new ObjectInputStream(
            new FileInputStream("untrusted.ser"));
        ois.setObjectInputFilter(filterInfo -> {
            Class<?> clazz = filterInfo.serialClass();
            if (clazz != null && !clazz.getName().startsWith("com.myapp.")) {
                return ObjectInputFilter.Status.REJECTED;
            }
            return ObjectInputFilter.Status.ALLOWED;
        });
    }
}
```

What are "gadget chains"? How does `ObjectInputFilter` help? Why do frameworks like Jackson prefer JSON over Java serialization?

---

<!-- id: java-io-serialization/nio-bytebuffer-flip-compact-clear -->
### Q9 ★★★ — What's the output? Where is the common mistake?

```java
import java.nio.*;

public class Test {
    public static void main(String[] args) {
        ByteBuffer buf = ByteBuffer.allocate(10);

        // Write phase
        buf.put((byte) 'H');
        buf.put((byte) 'i');
        System.out.println("After writing: pos=" + buf.position()
            + ", lim=" + buf.limit() + ", cap=" + buf.capacity());

        // Common mistake: reading without flip
        // byte b = buf.get();  // Line A — what would this read?

        buf.flip();
        System.out.println("After flip:    pos=" + buf.position()
            + ", lim=" + buf.limit() + ", cap=" + buf.capacity());

        // Read phase
        while (buf.hasRemaining()) {
            System.out.print((char) buf.get());
        }
        System.out.println();

        System.out.println("After reading: pos=" + buf.position()
            + ", lim=" + buf.limit() + ", cap=" + buf.capacity());

        // What happens with compact() vs clear() here?
        buf.compact();
        System.out.println("After compact: pos=" + buf.position()
            + ", lim=" + buf.limit() + ", cap=" + buf.capacity());
    }
}
```

What would Line A read if uncommented (before `flip()`)? Explain `flip()` vs `clear()` vs `compact()`.

---

<!-- id: java-io-serialization/files-api-walk-vs-list-path-vs-file -->
### Q10 ★★ — What's the difference between `Files.walk()` and `Files.list()`? What about `Path` vs `File`?

```java
import java.nio.file.*;
import java.io.*;

public class Test {
    public static void main(String[] args) throws Exception {
        Path dir = Path.of("project");

        // Files.list — immediate children only
        System.out.println("--- list ---");
        try (var stream = Files.list(dir)) {
            stream.forEach(System.out::println);
        }

        // Files.walk — recursive
        System.out.println("--- walk ---");
        try (var stream = Files.walk(dir, 2)) {
            stream.filter(Files::isRegularFile)
                  .forEach(System.out::println);
        }

        // Path vs File
        Path p = Path.of("project", "src", "Main.java");
        File f = p.toFile();
        Path back = f.toPath();

        System.out.println(p.getParent());
        System.out.println(p.getFileName());
        System.out.println(p.resolve("..").normalize());
    }
}
```

Why must you close the streams returned by `Files.list()` and `Files.walk()`? What is `WatchService` and when would you use it?

---

<!-- id: java-io-serialization/character-encoding-mismatch -->
### Q11 ★★ — What's the output? Why does the last line produce garbage?

```java
import java.io.*;
import java.nio.charset.*;

public class Test {
    public static void main(String[] args) throws Exception {
        String original = "café";  // "cafe" with e-acute (U+00E9)

        // Write as UTF-8
        byte[] utf8Bytes = original.getBytes(StandardCharsets.UTF_8);
        System.out.println("UTF-8 byte count: " + utf8Bytes.length);

        // Read back correctly
        String correct = new String(utf8Bytes, StandardCharsets.UTF_8);
        System.out.println("Correct:   " + correct);

        // Read back with WRONG charset
        String wrong = new String(utf8Bytes, StandardCharsets.ISO_8859_1);
        System.out.println("Wrong:     " + wrong);

        // Compare
        System.out.println("Equal? " + correct.equals(wrong));
        System.out.println("correct length: " + correct.length());
        System.out.println("wrong length:   " + wrong.length());
    }
}
```

Why is the byte count different from the string length? Why does the wrong charset produce a longer string?

---

<!-- id: java-io-serialization/serialization-proxy-pattern -->
### Q12 ★★★ — What is the serialization proxy pattern? Why is it more secure than default serialization?

```java
import java.io.*;

public final class Period implements Serializable {
    private static final long serialVersionUID = 1L;
    private final long start;
    private final long end;

    public Period(long start, long end) {
        if (start > end)
            throw new IllegalArgumentException("start > end");
        this.start = start;
        this.end = end;
    }

    // The serialization proxy
    private static class SerializationProxy implements Serializable {
        private static final long serialVersionUID = 1L;
        private final long start;
        private final long end;

        SerializationProxy(Period p) {
            this.start = p.start;
            this.end = p.end;
        }

        private Object readResolve() {
            return new Period(start, end);  // Uses public constructor!
        }
    }

    private Object writeReplace() {
        return new SerializationProxy(this);
    }

    private void readObject(ObjectInputStream ois) throws InvalidObjectException {
        throw new InvalidObjectException("Proxy required");
    }

    @Override
    public String toString() {
        return "Period[" + start + ", " + end + "]";
    }

    public static void main(String[] args) throws Exception {
        Period p = new Period(1, 10);

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ObjectOutputStream oos = new ObjectOutputStream(baos);
        oos.writeObject(p);
        oos.close();

        ObjectInputStream ois = new ObjectInputStream(
            new ByteArrayInputStream(baos.toByteArray()));
        Period restored = (Period) ois.readObject();
        ois.close();

        System.out.println("Original: " + p);
        System.out.println("Restored: " + restored);
    }
}
```

What do `writeReplace()` and `readResolve()` do? Why does `readObject()` throw? What attack does the proxy prevent that standard `readObject()` validation does not?
