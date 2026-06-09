// ============================================================================
// trisco.uk — interactive retro terminal
// ============================================================================
"use strict";

/* ---------- helpers --------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand  = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick  = arr => arr[Math.floor(Math.random() * arr.length)];

/* ---------- fake filesystem ------------------------------------------------- */
const FS = {
  "about.txt":
`tristan coates // trisco.uk
---------------------------
software engineer. tinkerer. occasional sysadmin.
this whole page is a single static site hosted on github pages.
it is not connected to any backend — every command runs in your browser.

type 'help' to see what works.`,

  "projects.md":
`# projects
- trisco.uk  : this terminal (you are here)
- sandbox    : various private experiments
- dotfiles   : neovim + tmux + zsh, kept tidy

run 'cat projects.md' or 'ls' to explore.`,

  "contact.txt":
`email   : hi [at] trisco.uk
github  : https://github.com/TrisC0
location: united kingdom`,

  "secret.txt":
`you found it. there is no secret. enjoy the phosphor glow.`,

  "motd":
`> welcome to trisco.uk
> all systems nominal. coffee at 92%.
> type 'help' for commands.`,
};

/* ---------- commands -------------------------------------------------------- */
const COMMANDS = {};
const HISTORY  = [];

function register(name, fn, help) {
  COMMANDS[name] = { fn, help: help || "" };
}

register("help", async (args, ctx) => {
  const names = Object.keys(COMMANDS).sort();
  const cols = 4;
  const colw = Math.max(...names.map(n => n.length)) + 2;
  let out = "available commands:\n\n";
  for (let i = 0; i < names.length; i += cols) {
    out += "  " + names.slice(i, i + cols).map(n => n.padEnd(colw)).join("") + "\n";
  }
  out += "\nhint: try 'neofetch', 'matrix', 'calc 42*7', 'sha256 hello', 'theme amber'";
  return out;
}, "list all commands");

register("whoami", async () => "guest@trisco.uk", "current user");

register("date", async () => new Date().toString(), "current date and time");
register("time", async () => new Date().toLocaleTimeString(), "current time");

register("echo", async (args) => args.join(" "), "echo input");

register("clear", async (_a, ctx) => { ctx.out.innerHTML = ""; return ""; }, "clear screen");
register("cls",   async (_a, ctx) => { ctx.out.innerHTML = ""; return ""; }, "clear screen");

register("ls", async () => Object.keys(FS).join("  "), "list files");

register("cat", async (args) => {
  if (!args[0]) return { err: "usage: cat <file>" };
  const f = FS[args[0]];
  return f ? f : { err: `cat: ${args[0]}: no such file` };
}, "show file");

register("tree", async () => {
  const files = Object.keys(FS);
  let out = ".\n";
  files.forEach((f, i) => {
    const last = i === files.length - 1;
    out += (last ? "└── " : "├── ") + f + "\n";
  });
  return out;
}, "show file tree");

register("pwd", async () => "/home/guest", "print working directory");

register("history", async () => HISTORY.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join("\n") || "(empty)", "show command history");

/* ---- math ---- */
register("calc", async (args) => {
  const expr = args.join(" ").replace(/[^0-9+\-*/().%\s^]/g, "");
  if (!expr) return { err: "usage: calc <expression>" };
  try {
    const safe = expr.replace(/\^/g, "**");
    // eslint-disable-next-line no-new-func
    const v = Function(`"use strict"; return (${safe});`)();
    return `= ${v}`;
  } catch (e) {
    return { err: `calc: ${e.message}` };
  }
}, "evaluate math, e.g. calc (1+2)*3");

register("random", async (args) => {
  const a = parseInt(args[0] ?? "1", 10);
  const b = parseInt(args[1] ?? "100", 10);
  if (Number.isNaN(a) || Number.isNaN(b)) return { err: "usage: random <min> <max>" };
  return String(rand(Math.min(a, b), Math.max(a, b)));
}, "random number, e.g. random 1 100");

register("roll", async (args) => {
  const spec = args[0] ?? "1d6";
  const m = /^(\d+)d(\d+)$/i.exec(spec);
  if (!m) return { err: "usage: roll NdM (e.g. 2d20)" };
  const n = +m[1], s = +m[2];
  if (n > 100 || s > 1000) return { err: "roll: dice too large" };
  const rolls = Array.from({ length: n }, () => rand(1, s));
  return `${rolls.join(" + ")} = ${rolls.reduce((a, b) => a + b, 0)}`;
}, "dice roller, e.g. roll 2d20");

register("flip", async () => pick(["heads", "tails"]), "flip a coin");

register("binary", async (args) => {
  const n = parseInt(args[0], 10);
  if (Number.isNaN(n)) return { err: "usage: binary <number>" };
  return n.toString(2);
}, "decimal to binary");

register("hex", async (args) => {
  const n = parseInt(args[0], 10);
  if (Number.isNaN(n)) return { err: "usage: hex <number>" };
  return "0x" + n.toString(16);
}, "decimal to hex");

register("reverse", async (args) => args.join(" ").split("").reverse().join(""), "reverse text");
register("upper",   async (args) => args.join(" ").toUpperCase(), "uppercase");
register("lower",   async (args) => args.join(" ").toLowerCase(), "lowercase");
register("wc",      async (args) => {
  const t = args.join(" ");
  return `lines: 1   words: ${t.trim().split(/\s+/).filter(Boolean).length}   chars: ${t.length}`;
}, "word count");

register("sha256", async (args) => {
  const t = args.join(" ");
  if (!t) return { err: "usage: sha256 <text>" };
  const data = new TextEncoder().encode(t);
  const h = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, "0")).join("");
}, "sha-256 hash of text");

register("base64", async (args) => {
  const t = args.join(" ");
  if (!t) return { err: "usage: base64 <text>" };
  return btoa(unescape(encodeURIComponent(t)));
}, "base64 encode");

register("unbase64", async (args) => {
  try { return decodeURIComponent(escape(atob(args.join("")))); }
  catch { return { err: "unbase64: bad input" }; }
}, "base64 decode");

register("uuid", async () => crypto.randomUUID(), "random uuid v4");

register("color", async (args) => {
  const c = args[0];
  if (!c) return { err: "usage: color <hex|name>" };
  const probe = document.createElement("span");
  probe.style.color = c;
  return probe.style.color ? `${c} → ${probe.style.color}` : { err: "color: unknown" };
}, "inspect a css color");

/* ---- fun ---- */
const FORTUNES = [
  "the early bird may get the worm, but the second mouse gets the cheese.",
  "to err is human, to really foul things up requires a computer.",
  "there are 10 kinds of people: those who understand binary, and those who don't.",
  "a clean house is a sign of a broken computer.",
  "real programmers don't comment their code. if it was hard to write, it should be hard to understand.",
  "in theory, theory and practice are the same. in practice, they are not.",
  "weeks of programming can save hours of planning.",
  "it is not a bug — it is an undocumented feature.",
];
register("fortune", async () => pick(FORTUNES), "random fortune");

const JOKES = [
  "why do programmers prefer dark mode? because light attracts bugs.",
  "there are two hard problems in computer science: cache invalidation, naming things, and off-by-one errors.",
  "i would tell you a udp joke, but you might not get it.",
  "!false — it's funny because it's true.",
  "a sql query walks into a bar, walks up to two tables and asks: can i join you?",
  "i have a great joke about recursion, but to really understand it, you have to understand it.",
];
register("joke", async () => pick(JOKES), "random joke");

register("cowsay", async (args) => {
  const msg = args.join(" ") || "moo.";
  const top = " " + "_".repeat(msg.length + 2);
  const bot = " " + "-".repeat(msg.length + 2);
  return `${top}\n< ${msg} >\n${bot}
        \\   ^__^
         \\  (oo)\\_______
            (__)\\       )\\/\\
                ||----w |
                ||     ||`;
}, "cowsay");

register("ascii", async (args) => {
  // 5-row banner font for [A-Z0-9 ]
  const FONT = {
    A: ["  ▄▀█  ","  █▀█  "," █▀▀▀█ "," █   █ "," ▀   ▀ "],
    B: [" █▀▀▀▄ "," █▄▄▄▀ "," █▀▀▀▄ "," █   █ "," ▀▀▀▀  "],
    C: ["  ▄▀▀▄ "," █     "," █     "," █   ▄ ","  ▀▀▀  "],
    D: [" █▀▀▀▄ "," █   █ "," █   █ "," █   █ "," ▀▀▀▀  "],
    E: [" █▀▀▀▀ "," █▄▄▄  "," █▀▀▀  "," █     "," ▀▀▀▀▀ "],
    F: [" █▀▀▀▀ "," █▄▄▄  "," █▀▀▀  "," █     "," ▀     "],
    G: ["  ▄▀▀▄ "," █     "," █  ▀█ "," █   █ ","  ▀▀▀  "],
    H: [" █   █ "," █   █ "," █▀▀▀█ "," █   █ "," ▀   ▀ "],
    I: [" ▀█▀ "," ▐█▌ "," ▐█▌ "," ▐█▌ "," ▀▀▀ "],
    J: ["    █ ","    █ ","    █ "," █  █ ","  ▀▀  "],
    K: [" █  █ "," █▄▀  "," █▀▄  "," █  █ "," ▀  ▀ "],
    L: [" █    "," █    "," █    "," █▄▄▄ "," ▀▀▀▀ "],
    M: [" █▄ ▄█ "," █ ▀ █ "," █   █ "," █   █ "," ▀   ▀ "],
    N: [" █▄  █ "," █▀▄ █ "," █ ▀▄█ "," █   █ "," ▀   ▀ "],
    O: ["  ▄▀▄ "," █   █"," █   █"," █   █","  ▀▀▀ "],
    P: [" █▀▀▀▄ "," █   █ "," █▀▀▀  "," █     "," ▀     "],
    Q: ["  ▄▀▄ "," █   █"," █   █"," █  █▀","  ▀▀ ▀"],
    R: [" █▀▀▀▄ "," █   █ "," █▀▀▀▄ "," █   █ "," ▀   ▀ "],
    S: ["  ▄▀▀▀ "," █     ","  ▀▄▄  ","     █ "," ▀▀▀▀  "],
    T: [" ▀▀█▀▀ ","   █   ","   █   ","   █   ","   ▀   "],
    U: [" █   █ "," █   █ "," █   █ "," █   █ ","  ▀▀▀  "],
    V: [" █   █ "," █   █ "," █   █ ","  █ █  ","   ▀   "],
    W: [" █   █ "," █   █ "," █ █ █ "," █ █ █ ","  ▀ ▀  "],
    X: [" █   █ ","  █ █  ","   █   ","  █ █  "," ▀   ▀ "],
    Y: [" █   █ ","  █ █  ","   █   ","   █   ","   ▀   "],
    Z: [" ▀▀▀▀█ ","    █  ","   █   ","  █    "," █▄▄▄▄ "],
    "0":["  ▄▀▄ "," █  ▄█"," █ █ █"," █▀  █","  ▀▀▀ "],
    "1":["  ▄█ ","  ▀█ ","   █ ","   █ ","   ▀ "],
    "2":["  ▀▀▄ ","    █ ","   ▄▀ ","  █   "," ▀▀▀▀ "],
    "3":[" ▀▀▀▄ ","    █ ","  ▀▀▄ ","    █ "," ▀▀▀  "],
    "4":[" █  █ "," █  █ "," ▀▀▀█ ","    █ ","    ▀ "],
    "5":[" ▀▀▀▀ "," █    "," ▀▀▀▄ ","    █ "," ▀▀▀  "],
    "6":["  ▄▀▀ "," █    "," █▀▀▄ "," █  █ ","  ▀▀  "],
    "7":[" ▀▀▀█ ","    █ ","   █  ","  █   "," ▀    "],
    "8":["  ▄▀▄ "," █  █ ","  ▀▄▀ "," █  █ ","  ▀▀  "],
    "9":["  ▄▀▄ "," █  █ ","  ▀▀█ ","    █ ","  ▀▀  "],
    " ":["   ","   ","   ","   ","   "],
  };
  const text = (args.join(" ") || "trisco").toUpperCase();
  const rows = ["", "", "", "", ""];
  for (const ch of text) {
    const g = FONT[ch] || FONT[" "];
    for (let i = 0; i < 5; i++) rows[i] += g[i];
  }
  return `<span class="ascii">${rows.map(esc).join("\n")}</span>`;
}, "ascii art banner, e.g. ascii hello");

register("matrix", async (_a, ctx) => {
  ctx.flash("matrix rain — see the bottom window. press any key in that pane to stop.");
  startMatrix();
  return "";
}, "toggle matrix rain");

register("neofetch", async () => {
  const info = [
    ["host", "trisco.uk"],
    ["os", navigator.platform || "web"],
    ["browser", (navigator.userAgentData?.brands?.map(b => b.brand).join(" / ")) || navigator.userAgent.split(") ").pop()],
    ["lang", navigator.language],
    ["cores", navigator.hardwareConcurrency || "?"],
    ["screen", `${screen.width}x${screen.height}`],
    ["viewport", `${innerWidth}x${innerHeight}`],
    ["online", navigator.onLine ? "yes" : "no"],
    ["uptime", Math.round(performance.now() / 1000) + "s in tab"],
    ["theme", document.body.className.replace("theme-", "") || "green"],
  ];
  const logo = [
    "      ▄▄▄▄▄▄▄▄▄▄▄      ",
    "    ▄█▀         ▀█▄    ",
    "   █▀  ▄▄▄▄▄▄▄▄▄  ▀█   ",
    "  █   █▀       ▀█   █  ",
    "  █   █  ▀▀▀▀▀  █   █  ",
    "  █   █▄       ▄█   █  ",
    "   █▄  ▀▀▀▀▀▀▀▀▀  ▄█   ",
    "    ▀█▄         ▄█▀    ",
    "      ▀▀▀▀▀▀▀▀▀▀▀      ",
    "                       ",
  ];
  let out = "";
  for (let i = 0; i < Math.max(logo.length, info.length); i++) {
    const l = (logo[i] || " ".repeat(23));
    const k = info[i]?.[0] ?? "";
    const v = info[i]?.[1] ?? "";
    out += l + (k ? ` <span class="hi">${esc(k)}</span>: ${esc(v)}` : "") + "\n";
  }
  return out;
}, "system info");

register("theme", async (args) => {
  const t = (args[0] || "").toLowerCase();
  const ok = ["green", "amber", "blue", "red", "white"];
  if (!ok.includes(t)) return { err: `usage: theme <${ok.join("|")}>` };
  document.body.className = t === "green" ? "" : "theme-" + t;
  return `theme → ${t}`;
}, "change color, e.g. theme amber");

register("sudo", async (args) => {
  return { err: `sudo: ${args[0] || "command"}: permission denied (nice try)` };
}, "you don't have sudo");

register("rm", async (args) => {
  if (args.includes("-rf") && args.includes("/")) {
    return { err: "rm: nope. not today." };
  }
  return { err: "rm: read-only filesystem" };
}, "no");

register("hack", async (_a, ctx) => {
  const steps = [
    "[*] scanning ports 1-65535 ...",
    "[*] open: 22, 80, 443, 1337",
    "[*] fingerprint: ssh-rsa OpenSSH_9.6",
    "[+] mainframe located",
    "[*] bypassing firewall ...........",
    "[+] firewall down",
    "[*] cracking root password ......",
    "[+] root: hunter2",
    "[*] downloading the entire internet ...",
    "[+] just kidding. nothing was hacked.",
  ];
  for (const s of steps) {
    await ctx.println(s, "dim");
    await sleep(220 + rand(0, 250));
  }
  return "";
}, "definitely not real");

register("coffee", async () => `
    (  )   (   )  )
     ) (   )  (  (
     ( )  (    ) )
     _____________
    <_____________> ___
    |             |/ _ \\
    |               | | |
    |               |_| |
 ___|             |\\___/
/    \\___________/    \\
\\_____________________/

[418] i'm a teapot.`, "brew coffee");

register("about",    async () => FS["about.txt"], "about");
register("projects", async () => FS["projects.md"], "list projects");
register("contact",  async () => FS["contact.txt"], "contact info");
register("social",   async () => `github : https://github.com/TrisC0`, "social links");

register("open", async (args) => {
  const url = args[0];
  if (!url) return { err: "usage: open <url>" };
  const safe = /^https?:\/\//.test(url) ? url : "https://" + url;
  window.open(safe, "_blank", "noopener");
  return `opened ${safe} ↗`;
}, "open url in new tab");

register("exit", async () => "you can't exit a website. (try 'clear')", "exit (jk)");

/* ---------- terminal engine ------------------------------------------------- */
class Term {
  constructor(el) {
    this.el = el;
    this.screen = $(".screen", el);
    this.out = $(".out", this.screen);
    this.input = $(".cmd", this.screen);
    this.line = $(".line", this.screen);
    this.histIdx = -1;

    el.addEventListener("mousedown", () => this.focus());
    this.screen.addEventListener("click", () => this.input?.focus());
    this.input?.addEventListener("keydown", e => this.onKey(e));
  }

  focus() {
    $$(".term").forEach(t => t.classList.remove("focused"));
    this.el.classList.add("focused");
    this.input?.focus();
  }

  println(html, cls = "") {
    const div = document.createElement("div");
    if (cls) div.className = cls;
    div.innerHTML = html;
    this.out.appendChild(div);
    this.screen.scrollTop = this.screen.scrollHeight;
    return Promise.resolve();
  }

  flash(msg) {
    return this.println(`<span class="dim">[i] ${esc(msg)}</span>`);
  }

  async typeln(text, cls = "", speed = 8) {
    const div = document.createElement("div");
    if (cls) div.className = cls;
    this.out.appendChild(div);
    for (const ch of text) {
      div.append(ch);
      this.screen.scrollTop = this.screen.scrollHeight;
      if (speed) await sleep(speed);
    }
  }

  async onKey(e) {
    if (e.key === "Enter") {
      const cmd = this.input.value;
      this.input.value = "";
      await this.run(cmd);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (HISTORY.length === 0) return;
      this.histIdx = Math.max(0, (this.histIdx < 0 ? HISTORY.length : this.histIdx) - 1);
      this.input.value = HISTORY[this.histIdx] || "";
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (this.histIdx < 0) return;
      this.histIdx++;
      if (this.histIdx >= HISTORY.length) { this.histIdx = -1; this.input.value = ""; }
      else this.input.value = HISTORY[this.histIdx];
    } else if (e.key === "Tab") {
      e.preventDefault();
      const v = this.input.value;
      const parts = v.split(/\s+/);
      if (parts.length === 1) {
        const matches = Object.keys(COMMANDS).filter(c => c.startsWith(parts[0]));
        if (matches.length === 1) this.input.value = matches[0] + " ";
        else if (matches.length > 1) await this.println(`<span class="dim">${esc(matches.join("  "))}</span>`);
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      this.out.innerHTML = "";
    }
  }

  async run(raw) {
    const cmd = raw.trim();
    await this.println(`<span class="prompt">trisco@uk:~$</span> ${esc(cmd)}`);
    if (!cmd) return;
    HISTORY.push(cmd);
    this.histIdx = -1;

    const [name, ...args] = cmd.split(/\s+/);
    const def = COMMANDS[name];
    if (!def) {
      await this.println(`<span class="err">command not found: ${esc(name)}</span> — try 'help'`);
      return;
    }
    try {
      const result = await def.fn(args, this);
      if (result == null || result === "") return;
      if (typeof result === "object" && "err" in result) {
        await this.println(`<span class="err">${esc(result.err)}</span>`);
      } else {
        // commands can return raw html (ascii / neofetch). everything else is escaped.
        const html = /<[a-z][\s\S]*>/i.test(result) ? result : esc(result);
        await this.println(html);
      }
    } catch (e) {
      await this.println(`<span class="err">error: ${esc(e.message)}</span>`);
    }
  }

  async boot() {
    const lines = [
      ["BIOS v3.14 — POST OK", 8],
      ["loading bootloader ......... done", 8],
      ["mounting / (read-only) ..... done", 8],
      ["initialising phosphor ...... ok", 8],
      ["starting net.monitor ....... ok", 8],
      ["", 0],
      [FS.motd, 4],
      ["", 0],
    ];
    for (const [t, s] of lines) {
      await this.typeln(t, "dim", s);
    }
    this.input.focus();
  }
}

/* ---------- draggable windows ---------------------------------------------- */
function makeDraggable(el) {
  const bar = $(".bar", el);
  let dx = 0, dy = 0, dragging = false;
  bar.addEventListener("mousedown", e => {
    dragging = true;
    const r = el.getBoundingClientRect();
    dx = e.clientX - r.left;
    dy = e.clientY - r.top;
    el.style.zIndex = 50;
    document.body.style.userSelect = "none";
  });
  window.addEventListener("mousemove", e => {
    if (!dragging) return;
    el.style.left = (e.clientX - dx) + "px";
    el.style.top  = (e.clientY - dy) + "px";
  });
  window.addEventListener("mouseup", () => {
    dragging = false;
    document.body.style.userSelect = "";
  });
}

/* ---------- streaming panes ------------------------------------------------- */
function startSyslog(screen) {
  const events = [
    "kernel: cpu1: temperature 42C nominal",
    "systemd: started phosphor.service",
    "sshd[1337]: accepted publickey for guest",
    "cron: (root) CMD (/usr/bin/coffee --black)",
    "kernel: usb 1-2: new high-speed device",
    "dhcpcd: leased 10.0.0.42 for 86400s",
    "audit: type=1400 apparmor=ALLOWED",
    "named[412]: zone trisco.uk loaded serial 2026060901",
    "fail2ban: WARNING [sshd] ban 198.51.100.23",
    "snapshot: zfs send tank@2026-06-09 ok",
    "kernel: TCP: out of memory -- consider tuning tcp_mem",
    "systemd-logind: new session c1 of user guest",
  ];
  setInterval(() => {
    const ts = new Date().toISOString().slice(11, 19);
    const div = document.createElement("div");
    div.innerHTML = `<span class="dim">${ts}</span> ${esc(pick(events))}`;
    screen.appendChild(div);
    while (screen.children.length > 80) screen.firstChild.remove();
    screen.scrollTop = screen.scrollHeight;
  }, 900);
}

function startNet(screen) {
  function bar(pct) {
    const w = 18;
    const f = Math.round(pct / 100 * w);
    return "[" + "█".repeat(f) + "·".repeat(w - f) + "] " + String(pct).padStart(3) + "%";
  }
  setInterval(() => {
    const cpu = rand(4, 38);
    const mem = rand(34, 72);
    const net = rand(0, 100);
    const dl  = (Math.random() * 12).toFixed(1);
    const ul  = (Math.random() * 4).toFixed(1);
    screen.innerHTML =
`<div>cpu  ${bar(cpu)}</div>
<div>mem  ${bar(mem)}</div>
<div>net  ${bar(net)}</div>
<div class="dim">─────────────────────────────</div>
<div>down  ${dl} MB/s</div>
<div>up    ${ul} MB/s</div>
<div>ping  ${rand(8, 42)} ms</div>
<div class="dim">tcp ${rand(20, 200)} open · udp ${rand(2, 30)}</div>`;
  }, 800);
}

/* ---------- matrix rain ----------------------------------------------------- */
let matrixRunning = false;
function startMatrix() {
  const canvas = document.getElementById("matrix");
  if (!canvas || matrixRunning) return;
  matrixRunning = true;
  const ctx = canvas.getContext("2d");
  const resize = () => {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
  };
  resize();
  new ResizeObserver(resize).observe(canvas);
  const chars = "アァイィウヴエカキクケコサシスセソタチツテトナニヌネノ0123456789".split("");
  let cols = Math.floor(canvas.width / 14);
  const drops = Array.from({ length: cols }, () => Math.random() * -50);
  function tick() {
    if (canvas.clientWidth / 14 !== cols) {
      cols = Math.floor(canvas.width / 14);
      drops.length = cols;
      for (let i = 0; i < cols; i++) if (drops[i] == null) drops[i] = 0;
    }
    ctx.fillStyle = "rgba(2,8,4,0.12)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const phosphor = getComputedStyle(document.body).getPropertyValue("--phosphor").trim() || "#33ff66";
    ctx.fillStyle = phosphor;
    ctx.font = "14px monospace";
    for (let i = 0; i < cols; i++) {
      const ch = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(ch, i * 14, drops[i] * 14);
      if (drops[i] * 14 > canvas.height && Math.random() > 0.975) drops[i] = 0;
      drops[i]++;
    }
    requestAnimationFrame(tick);
  }
  tick();
}

/* ---------- init ------------------------------------------------------------ */
window.addEventListener("DOMContentLoaded", async () => {
  const terms = $$(".term");
  terms.forEach(makeDraggable);

  // main interactive terminal
  const main = terms.find(t => t.dataset.title?.startsWith("trisco"));
  const term = new Term(main);
  term.focus();
  await term.boot();

  // streaming panes
  const sys = $('.term[data-title="sys.log"] .screen');
  if (sys) startSyslog(sys);
  const net = $('.term[data-title="net.monitor"] .screen');
  if (net) startNet(net);

  // matrix is on by default in the bottom pane
  startMatrix();

  // global hotkey: focus main terminal
  document.addEventListener("keydown", e => {
    if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
      e.preventDefault();
      term.focus();
    }
  });
});
