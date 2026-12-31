const assert = require("assert");
const fs = require("fs");
const path = require("path");

const appPath = path.join(__dirname, "..", "App.js");
const appJsonPath = path.join(__dirname, "..", "app.json");

assert.ok(fs.existsSync(appPath), "يجب وجود App.js");
const app = fs.readFileSync(appPath, "utf8");

for (const required of [
  "إنشاء غرفة",
  "انضمام بكود",
  "العب مع غرباء",
  "جهاز واحد",
  "RoleCard",
  "DrawingBoard",
  "حصيلة الليلة",
  "منصة التتويج",
  "Cairo_800ExtraBold"
]) {
  assert.ok(app.includes(required), `الواجهة يجب أن تحتوي ${required}`);
}

const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
assert.strictEqual(appJson.expo.name, "برا السالفة");

assert.ok(!app.includes("onPressIn"), "يجب عدم استخدام onPressIn للأزرار");
assert.ok(app.includes('keyboardShouldPersistTaps="handled"'), "يجب تفعيل حفظ النقرات داخل التمرير");
assert.ok(app.includes("ellipsizeMode=\"tail\""), "يجب تقليص الأسماء الطويلة");

console.log("نجحت اختبارات بنية واجهة برا السالفة");
