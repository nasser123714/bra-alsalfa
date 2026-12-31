const assert = require("assert");
const { spawn } = require("child_process");
const { WORD_CATEGORIES } = require("../src/words");
const {
  calculateSpyCount,
  createRoleAssignment
} = require("../src/gameEngine");

assert.strictEqual(Object.keys(WORD_CATEGORIES).length, 10);
Object.entries(WORD_CATEGORIES).forEach(([category, words]) => {
  assert.strictEqual(words.length, 25, `${category} يجب أن يحتوي 25 كلمة`);
  words.forEach((entry) => {
    assert.ok(entry.word && entry.hint, `${category} يحتاج كلمة وتلميحاً`);
  });
});

assert.strictEqual(calculateSpyCount(2), 1);
assert.strictEqual(calculateSpyCount(6), 1);
assert.strictEqual(calculateSpyCount(7), 2);
assert.strictEqual(calculateSpyCount(12), 2);
assert.strictEqual(calculateSpyCount(13), 3);
assert.strictEqual(calculateSpyCount(20), 3);

for (let count = 2; count <= 20; count += 1) {
  const players = Array.from({ length: count }, (_, index) => ({
    userId: `p${index}`,
    name: `لاعب ${index}`
  }));
  const assignments = createRoleAssignment(players, {
    chaosEnabled: false,
    doubleAgent: true,
    misleader: true,
    silent: true
  });
  assert.strictEqual(assignments.length, count);
  assert.strictEqual(
    assignments.filter((entry) => entry.role === "spy").length,
    calculateSpyCount(count)
  );
}

const server = spawn(process.execPath, ["src/index.js"], {
  cwd: require("path").resolve(__dirname, ".."),
  env: { ...process.env, PORT: "3014" },
  stdio: ["ignore", "pipe", "pipe"]
});

let started = false;
server.stdout.on("data", (data) => {
  if (String(data).includes("300")) started = true;
});

const stop = () => {
  server.kill("SIGTERM");
};

setTimeout(async () => {
  try {
    const response = await fetch("http://127.0.0.1:3014/health");
    assert.strictEqual(response.status, 200);
    const health = await response.json();
    assert.strictEqual(health.status, "ok");
    console.log("نجحت اختبارات قاعدة الكلمات والأدوار وصحة السيرفر");
    stop();
  } catch (error) {
    console.error(error);
    stop();
    process.exitCode = 1;
  }
}, started ? 500 : 1000);
