# Networking, OS & Web -- Interview Questions

Cross-cutting topics every Java developer gets asked.
Difficulty: ★ easy | ★★ medium | ★★★ hard

---

## NETWORKING

<!-- id: networking-os-web/tcp-vs-udp-beyond-reliable-vs-unreliable -->
**Q1. TCP vs UDP -- beyond "reliable vs unreliable"** ★★

Explain the fundamental architectural differences between TCP and UDP.
Go deeper than "TCP is reliable, UDP is not" -- discuss connection state,
flow control, congestion control, ordering guarantees, and head-of-line
blocking. When would you choose UDP even for important data?

---

<!-- id: networking-os-web/tcp-three-way-handshake -->
**Q2. TCP three-way handshake -- what happens at each step and why** ★★

Walk through SYN, SYN-ACK, ACK. What information is exchanged? Why
three steps instead of two? What are the initial sequence numbers for
and what goes wrong if you skip the third ACK?

---

<!-- id: networking-os-web/http-1-1-vs-http-2-vs-http-3 -->
**Q3. HTTP/1.1 vs HTTP/2 vs HTTP/3 -- key differences** ★★★

Compare the three versions. Cover multiplexing, binary framing,
header compression (HPACK/QPACK), head-of-line blocking at the
transport layer, and why HTTP/3 moved from TCP to QUIC (UDP). What
problem does each version solve that its predecessor could not?

---

<!-- id: networking-os-web/dns-resolution-process -->
**Q4. DNS resolution process -- recursive vs iterative** ★★

Describe step-by-step how a hostname is resolved to an IP address.
What is the difference between a recursive query and an iterative query?
Where does caching happen? What is the role of TTL?

---

<!-- id: networking-os-web/what-happens-when-you-type-a-url-and -->
**Q5. What happens when you type a URL in the browser and press Enter?** ★★★

This is the classic end-to-end question. Walk through every layer: DNS
resolution, TCP connection (and TLS handshake), HTTP request, server-side
processing, response, rendering. Where does caching apply at each stage?

---

## OPERATING SYSTEMS

<!-- id: networking-os-web/process-vs-thread-at-the-os-level -->
**Q6. Process vs Thread at the OS level** ★

What is the difference between a process and a thread from the operating
system's perspective? Cover memory layout, resource ownership, creation
cost, and communication mechanisms. How does this differ from Java's
abstraction of threads?

---

<!-- id: networking-os-web/context-switching-what-actually-happens -->
**Q7. Context switching -- what actually happens** ★★

Describe what the OS does during a context switch between two threads
(or two processes). What state is saved/restored? Why is context switching
expensive? What is the difference between a thread context switch and a
process context switch?

---

<!-- id: networking-os-web/virtual-memory-paging-and-page-faults -->
**Q8. Virtual memory, paging, and page faults** ★★★

Explain virtual memory and the role of the page table. What is a page
fault and what are the different types (minor vs major)? How does the
OS decide which page to evict (page replacement algorithms)? How does
this relate to Java's heap and garbage collection?

---

<!-- id: networking-os-web/mutex-vs-semaphore-at-the-os-level -->
**Q9. Mutex vs Semaphore at the OS level** ★★

What is the difference between a mutex and a semaphore? Can a semaphore
replace a mutex? What is the concept of ownership in a mutex? Relate
these to Java's `synchronized`, `ReentrantLock`, and `Semaphore`.

---

<!-- id: networking-os-web/deadlock-conditions-the-four-coffman -->
**Q10. Deadlock conditions -- the four Coffman conditions** ★★

Name and explain the four necessary conditions for deadlock. For each
condition, describe a strategy the OS (or your application) can use to
prevent it. Give a concrete Java example of deadlock and show how
breaking one condition resolves it.

---

## WEB

<!-- id: networking-os-web/rest-constraints-all-six -->
**Q11. REST constraints -- can you name all six?** ★★

Most developers say "REST means using HTTP verbs with JSON." Name the
six architectural constraints Roy Fielding defined. Which constraint
do teams violate most often? What makes an API truly RESTful vs merely
"REST-ish"?

---

<!-- id: networking-os-web/http-methods-put-vs-patch-post-vs-put -->
**Q12. HTTP methods: PUT vs PATCH, POST vs PUT** ★★

Explain idempotency in the context of HTTP methods. Why is PUT
idempotent but POST is not? When should you use PATCH instead of PUT?
What does the spec actually say about partial updates?

---

<!-- id: networking-os-web/http-status-codes-401-vs-403-301-vs-302 -->
**Q13. HTTP status codes -- when to use 401 vs 403, 301 vs 302** ★★

Explain the semantic difference between 401 Unauthorized and
403 Forbidden. When should you return one over the other? Same question
for 301 Moved Permanently vs 302 Found -- what are the caching and
method-change implications?

---

<!-- id: networking-os-web/cookies-sessions-and-jwts-how-they-relate -->
**Q14. Cookies, Sessions, and JWTs -- how they relate and differ** ★★★

Cookies, sessions, and JWTs are often lumped together, but they operate
at different layers. Explain: cookies as a storage/transport mechanism,
sessions as server-side state management, and JWTs as self-contained
stateless tokens. How can they be combined (e.g., session ID in a cookie,
JWT in a cookie)? Cover security trade-offs (XSS, CSRF), scalability,
and revocation for each approach.

---

<!-- id: networking-os-web/cors-what-problem-does-it-solve-and-how -->
**Q15. CORS -- what problem does it solve and how** ★★

What is the Same-Origin Policy and why does it exist? What problem does
CORS solve? Walk through a preflight request (OPTIONS). What headers
are involved? Why is CORS a browser-only concern and not a security
boundary on the server?

---

<!-- id: networking-os-web/tls-ssl-handshake-step-by-step -->
**Q16. TLS/SSL handshake -- step by step** ★★★

Walk through a TLS handshake in detail. What happens at each step in
TLS 1.2 (two round-trips) vs TLS 1.3 (one round-trip)? What is 0-RTT
resumption and what security trade-off does it introduce? How do
certificates, certificate chains, and SNI fit in? What does a Java
backend developer need to configure (keystores, truststores, cipher
suites)?

---

<!-- id: networking-os-web/websocket-vs-sse-vs-long-polling -->
**Q17. WebSocket vs SSE vs long polling -- real-time communication** ★★★

Explain the WebSocket upgrade handshake (HTTP 101 Switching Protocols).
How does a WebSocket connection differ from a plain HTTP connection?
Compare WebSocket, Server-Sent Events (SSE), and long polling for
server-to-client push. When would you choose each? How would you
implement each in a Spring Boot application?

---

<!-- id: networking-os-web/rest-vs-grpc-vs-graphql-trade-offs -->
**Q18. REST vs gRPC vs GraphQL -- trade-offs** ★★★

Compare REST, gRPC, and GraphQL as API paradigms. Cover wire format,
contract definition, streaming, performance, tooling, and browser
support. When is each the right choice? How does each handle versioning,
error reporting, and pagination?

---

<!-- id: networking-os-web/connection-pooling-http-and-database-why -->
**Q19. Connection pooling (HTTP and database) -- why it matters** ★★

Explain why creating a new TCP connection (or database connection) for
every request is expensive. How does HTTP keep-alive work and what
changed from HTTP/1.0 to HTTP/1.1? How does a database connection pool
(e.g., HikariCP) work -- sizing, idle timeout, connection validation?
What goes wrong when the pool is too small or too large?

---

<!-- id: networking-os-web/non-blocking-i-o-epoll-kqueue-and-java -->
**Q20. Non-blocking I/O -- epoll, kqueue, and Java NIO** ★★★

Explain the difference between blocking I/O, non-blocking I/O, and
I/O multiplexing (select/poll/epoll/kqueue). How does Java NIO
(Channels, Selectors, Buffers) map to OS-level facilities? How does
Netty build on top of Java NIO? Why does this matter for high-concurrency
servers, and how does it compare to the virtual-threads approach in
JDK 21+?

---

## SECURITY

<!-- id: networking-os-web/owasp-top-10-spot-the-vulnerabilities -->
**Q21. OWASP Top 10 -- spot the vulnerabilities** ★★★

Given this Spring controller, identify ALL security vulnerabilities and
explain how to fix each one:

```java
@Controller
public class UserController {

    @PostMapping("/profile")
    public String updateProfile(@ModelAttribute User user) {
        userService.save(user);
        return "redirect:/profile";
    }

    @GetMapping("/search")
    public String search(@RequestParam String query, Model model) {
        List<User> results = userService.search(query);
        model.addAttribute("query", query);       // rendered as ${query} in Thymeleaf
        model.addAttribute("results", results);
        return "search";
    }

    @PostMapping("/transfer")
    public String transfer(@RequestParam Long toAccount,
                           @RequestParam BigDecimal amount) {
        accountService.transfer(getCurrentUser(), toAccount, amount);
        return "redirect:/dashboard";
    }
}
```

Vulnerabilities to find: (1) XSS via unescaped output of `query`,
(2) CSRF -- is it missing or present by default in Spring Security?,
(3) mass assignment via `@ModelAttribute` binding all fields (e.g.,
`role`, `enabled`), (4) no rate limiting on `/transfer`. For each,
explain the OWASP category, the attack vector, and the fix.

---

<!-- id: networking-os-web/oauth2-openid-connect-authorization-code -->
**Q22. OAuth2 / OpenID Connect -- Authorization Code flow** ★★★

Draw the Authorization Code flow (all parties: browser, client app,
authorization server, resource server). Then answer:

1. What is the difference between an access token and an ID token?
2. Why is the implicit flow deprecated?
3. What is PKCE (Proof Key for Code Exchange) and why does it matter
   for SPAs and mobile apps?
4. What is the purpose of the `state` parameter?
5. Where should tokens be stored in a browser-based SPA?

---

<!-- id: networking-os-web/password-storage-whats-wrong-with-this -->
**Q23. Password storage -- what's wrong with this code?** ★★

```java
public class AuthService {
    public void register(String username, String password) {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hash = md.digest(password.getBytes(StandardCharsets.UTF_8));
        String hexHash = HexFormat.of().formatHex(hash);
        userRepository.save(new User(username, hexHash));
    }

    public boolean login(String username, String password) {
        User user = userRepository.findByUsername(username);
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hash = md.digest(password.getBytes(StandardCharsets.UTF_8));
        return user.getPasswordHash().equals(HexFormat.of().formatHex(hash));
    }
}
```

What is wrong with storing `SHA-256(password)`? Why is bcrypt or argon2
better? Define: salt, pepper, and work factor. How would you rewrite the
`register` and `login` methods properly?

---

*23 questions. Answers in [answers.md](answers.md).*
