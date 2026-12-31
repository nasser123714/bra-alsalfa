const crypto = require("crypto");

const SECRET_MISSIONS = [
  "اجعل لاعبين يضحكان دون أن يلاحظوك",
  "قل كلمة لها علاقة بالماء في إجابتك القادمة",
  "اسأل شخصاً لا تعرفه سؤالاً غريباً",
  "استخدم حركة يدين تعبيرية قبل تصويتك",
  "اجعل شخصاً يقول كلمة تحتوي حرف السين",
  "لا تنظر إلى الشخص الذي تسأله",
  "قل عبارة تبدأ بحرف الألف",
  "اجعل شخصين يتفقان معك على التخمين",
  "قل كلمة سرية دون شرحها",
  "ابتسم أثناء طرح أسوأ سؤال",
  "اطلب رأي الشخص الأكثر هدوءاً",
  "كرر أول حرف من اسم الشخص التالي",
  "اطلب التصويت على شخص غريب بلا تعليل",
  "ضع يدك على صدرك أثناء طرح سؤال",
  "استخدم كلمة فيها حرف القاف",
  "اجعل شخصاً يسمي لوناً",
  "قل نكتة قصيرة أثناء النقاش",
  "اسأل سؤالاً إجابتان منه ممكنتان",
  "اجعل شخصاً يذكر حيواناً",
  "اختر الشخص الأقرب إلى باب الغرفة",
  "قل كلمة من تصنيف الطعام",
  "اجعل أحدهم يكرر اسمك",
  "أشر إلى شخص بدون إحداث ضجيج",
  "قل عبارة «أظن أن» قبل رأيك",
  "اجعل شخصاً يسأل شخصاً آخر",
  "استخدم صوتاً منخفضاً لسؤالك",
  "حدد شخصاً يضحك كثيراً",
  "قل أنك تعرف كلمة في اللائحة",
  "اسأل شخصاً عن أكله المفضل",
  "اطلب رأي الشخص الذي لم يتحدث منذ الجولة",
  "ضع سؤالاً إجابتك عليه «نعم أو لا»",
  "اطلق تصفيقاً خفيفاً قبل تصويتك",
  "قل اسم الحيوان الذي تحبه",
  "اجعل شخصاً يقول «أعتقد»",
  "اختر شخصاً له لون مفضل واضح",
  "استخدم كلمة مزدوجة المعنى",
  "انظر إلى السقف قبل الإجابة",
  "قم بتمثيل حيوان باختصار",
  "اجعل شخصاً ينطق حرف الظاء",
  "قل تلميحاً غير مرتبط بالكلمة",
  "اسأل عن مكان السفر المفضل",
  "اجعل شخصين يتصافقان",
  "قل «أنا متأكد» ثم غيّر رأيك",
  "اختر الشخص الذي اسمه أطول",
  "قل عبارة تنتهي بحرف الراء",
  "اطلب من شخص ذكر مكاناً",
  "اجعل النقاش يدور حول البحر",
  "قل كلمة عكسية المعنى"
];

function randomCode(length = 4) {
  let code = "";
  while (code.length < length) code += crypto.randomInt(0, 10).toString();
  return code;
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sample(items) {
  return items[crypto.randomInt(0, items.length)];
}

function calculateSpyCount(playerCount) {
  if (playerCount === 2) return 1;
  if (playerCount <= 6) return 1;
  if (playerCount <= 12) return 2;
  return 3;
}

function createRoleAssignment(players, settings) {
  const chaos = settings.chaosEnabled && crypto.randomInt(1, 11) === 1;
  const available = shuffle(players);
  if (chaos) {
    const allSpies = crypto.randomInt(0, 2) === 0;
    return available.map((player) => ({
      userId: player.userId,
      role: allSpies ? "spy" : "civilian",
      chaos: allSpies ? "allSpies" : "noSpies"
    }));
  }

  const assignments = new Map();
  const spyCount = calculateSpyCount(players.length);
  available.slice(0, spyCount).forEach((player) => assignments.set(player.userId, "spy"));
  const civilians = available.filter((player) => !assignments.has(player.userId));

  if (settings.doubleAgent && civilians.length) {
    assignments.set(sample(civilians).userId, "doubleAgent");
  }
  if (settings.misleader) {
    const candidates = civilians.filter((player) => assignments.get(player.userId) !== "doubleAgent");
    if (candidates.length) assignments.set(sample(candidates).userId, "misleader");
  }
  if (settings.silent) {
    const candidates = civilians.filter((player) =>
      !["doubleAgent", "misleader"].includes(assignments.get(player.userId)));
    if (candidates.length) assignments.set(sample(candidates).userId, "silent");
  }

  return available.map((player) => ({
    userId: player.userId,
    role: assignments.get(player.userId) || "civilian",
    chaos: null
  }));
}

function awardTitles(room) {
  const sorted = Object.values(room.players)
    .filter((player) => player.connected !== false)
    .sort((a, b) => b.points - a.points);
  if (!sorted.length) return {};
  const titles = {};
  titles[sorted[0].userId] = "المحقق كونان";
  if (sorted[1]) titles[sorted[1].userId] = "الثعلف المكار";
  if (sorted.length > 2) titles[sorted[sorted.length - 1].userId] = "المشتبه به الدائم";
  return titles;
}

module.exports = {
  randomCode,
  shuffle,
  sample,
  calculateSpyCount,
  createRoleAssignment,
  awardTitles,
  SECRET_MISSIONS
};
