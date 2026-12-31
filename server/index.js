const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { Server } = require("socket.io");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { WORD_CATEGORIES } = require("./src/words");
const {
  randomCode,
  shuffle,
  sample,
  createRoleAssignment,
  awardTitles,
  SECRET_MISSIONS
} = require("./src/gameEngine");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  connectionStateRecovery: {
    maxDisconnectionDuration: 120000,
    skipMiddlewares: true
  }
});

app.use(express.json());
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false
}));
app.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "طلبات كثيرة جداً، حاول لاحقاً" }
}));

const rooms = new Map();
const publicRooms = new Map();
const BOT_AVATARS = ["🦊","🐯","🦁","🐼","🐸","🤠","👩‍🚀","🧙","🥷","🦸","🎭","🐺","🦉","🐵","🦝","🐲","🧛","👽","🤖","🦄"];

function sanitizeText(value, maxLength = 40) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>`$]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function allocateAvatar(room) {
  const used = new Set(Object.values(room.players).map((player) => player.avatar));
  const available = BOT_AVATARS.filter((avatar) => !used.has(avatar));
  return available.length ? available[Math.floor(Math.random() * available.length)] : BOT_AVATARS[Math.floor(Math.random() * BOT_AVATARS.length)];
}

function createSessionToken(roomCode, userId) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "bara-alsalfa-local-session")
    .update(`${roomCode}:${userId}:${Date.now()}:${crypto.randomBytes(12).toString("hex")}`)
    .digest("hex");
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "برا السالفة", rooms: rooms.size, uptime: process.uptime() });
});

app.get("/words", (_req, res) => {
  res.json({
    categories: Object.keys(WORD_CATEGORIES),
    counts: Object.fromEntries(Object.entries(WORD_CATEGORIES).map(([name, words]) => [name, words.length]))
  });
});

app.get("/room/:code", (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: "الغرفة غير موجودة" });
  res.json({ code: room.code, playerCount: Object.keys(room.players).length, settings: room.settings });
});

function createRoomCode() {
  let code;
  do code = randomCode(4); while (rooms.has(code));
  return code;
}

function sanitizePlayer(player) {
  return {
    userId: player.userId,
    name: player.name,
    avatar: player.avatar,
    isHost: player.isHost,
    connected: player.connected,
    points: player.points,
    ready: player.ready,
    color: player.color
  };
}

function roomSnapshot(room) {
  return {
    code: room.code,
    public: room.public,
    phase: room.phase,
    round: room.round,
    settings: room.settings,
    players: Object.values(room.players).map(sanitizePlayer),
    hostId: room.hostId,
    wordChangeUsedBy: room.wordChangeUsedBy,
    emergencyHintUsedBy: room.emergencyHintUsedBy,
    earlyVoteRequestedBy: room.earlyVoteRequestedBy,
    votes: room.votes,
    eliminated: room.eliminated,
    winner: room.winner,
    drawing: room.drawing,
    leaderboard: Object.values(room.players)
      .sort((a, b) => b.points - a.points)
      .map((player) => ({
        userId: player.userId,
        name: player.name,
        points: player.points,
        title: player.title
      }))
  };
}

function emitRoom(room) {
  io.to(room.code).emit("room:update", roomSnapshot(room));
}

function normalizePlayer(socket, payload = {}) {
  const userId = sanitizeText(payload.userId || socket.handshake.auth?.userId || socket.id, 80);
  return {
    socketId: socket.id,
    userId,
    name: sanitizeText(payload.name || "لاعب", 24),
    avatar: BOT_AVATARS[Math.floor(Math.random() * BOT_AVATARS.length)],
    color: payload.color || ["#8B5CF6", "#06B6D4", "#F59E0B", "#EC4899"][userId.length % 4],
    isHost: false,
    ready: false,
    points: 0,
    connected: true,
    role: null,
    word: null,
    task: null,
    taskConfirmed: false,
    silentUsed: false,
    title: null
  };
}

function makeRoom(hostPlayer, options = {}) {
  const code = createRoomCode();
  const room = {
    code,
    public: Boolean(options.public),
    hostId: hostPlayer.userId,
    phase: "lobby",
    round: 1,
    players: {},
    settings: {
      gameMode: options.gameMode || "questions",
      category: options.category || "قرعة عشوائية",
      customCategory: options.customCategory || null,
      rounds: [3, 5, 7].includes(options.rounds) ? options.rounds : 5,
      chaosEnabled: Boolean(options.chaosEnabled),
      doubleAgent: Boolean(options.doubleAgent),
      misleader: Boolean(options.misleader),
      silent: Boolean(options.silent),
      includeHint: options.includeHint !== false
    },
    word: null,
    wordHint: null,
    wordChangeUsedBy: [],
    emergencyHintUsedBy: [],
    earlyVoteRequestedBy: [],
    votes: {},
    eliminated: [],
    winner: null,
    drawing: [],
    chat: [],
    confrontationIndex: 0
  };
  hostPlayer.isHost = true;
  room.players[hostPlayer.userId] = hostPlayer;
  rooms.set(code, room);
  if (room.public) publicRooms.set(code, room);
  return room;
}

function findPublicRoom() {
  for (const room of publicRooms.values()) {
    if (room.phase === "lobby" && Object.keys(room.players).length < 20) return room;
  }
  return null;
}

function getRoomForSocket(socket) {
  return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null;
}

function ensureHost(socket, room) {
  return room && room.hostId === socket.data.userId;
}

io.on("connection", (socket) => {
  socket.on("room:create", (payload = {}, ack) => {
    const player = normalizePlayer(socket, payload);
    socket.data.userId = player.userId;
    const room = makeRoom(player, payload);
    socket.join(room.code);
    socket.data.roomCode = room.code;
    ack?.({ ok: true, code: room.code, room: roomSnapshot(room), reconnectToken: `${room.code}:${player.userId}` });
    emitRoom(room);
  });

  socket.on("room:join", (payload = {}, ack) => {
    const code = String(payload.code || "").replace(/\D/g, "").slice(0, 4);
    const room = rooms.get(code);
    if (!room) return ack?.({ ok: false, error: "رمز الغرفة غير صحيح" });
    if (room.phase !== "lobby") return ack?.({ ok: false, error: "الجولة بدأت بالفعل" });
    if (Object.keys(room.players).length >= 20) return ack?.({ ok: false, error: "الغرفة ممتلئة" });

    const userId = String(payload.userId || socket.handshake.auth?.userId || socket.id);
    socket.data.userId = userId;
    socket.data.roomCode = code;
    let player = room.players[userId];
    if (player) {
      player.socketId = socket.id;
      player.connected = true;
      if (payload.name) player.name = sanitizeText(payload.name, 24);
    } else {
      player = normalizePlayer(socket, { ...payload, userId });
      player.avatar = allocateAvatar(room);
      room.players[userId] = player;
    }
    socket.join(code);
    ack?.({ ok: true, code, room: roomSnapshot(room), reconnectToken: `${code}:${userId}` });
    emitRoom(room);
  });

  socket.on("matchmaking:join", (payload = {}, ack) => {
    let room = findPublicRoom();
    if (!room) {
      const host = normalizePlayer(socket, payload);
      socket.data.userId = host.userId;
      room = makeRoom(host, { ...payload, public: true });
    } else {
      const userId = String(payload.userId || socket.handshake.auth?.userId || socket.id);
      socket.data.userId = userId;
      const player = room.players[userId];
      if (player) {
        player.socketId = socket.id;
        player.connected = true;
      } else {
        room.players[userId] = normalizePlayer(socket, { ...payload, userId });
      }
    }
    socket.data.roomCode = room.code;
    socket.join(room.code);
    ack?.({ ok: true, code: room.code, room: roomSnapshot(room), reconnectToken: `${room.code}:${socket.data.userId}` });
    emitRoom(room);
  });

  socket.on("reconnect:restore", (payload = {}, ack) => {
    const room = rooms.get(String(payload.code || ""));
    if (!room) return ack?.({ ok: false, error: "انتهت صلاحية الغرفة" });
    const player = room.players[payload.userId];
    if (!player) return ack?.({ ok: false, error: "لم تعد مسجلاً في الغرفة" });
    player.socketId = socket.id;
    player.connected = true;
    socket.data.userId = payload.userId;
    socket.data.roomCode = room.code;
    socket.join(room.code);
    ack?.({ ok: true, code: room.code, room: roomSnapshot(room), player: sanitizePlayer(player) });
    emitRoom(room);
  });

  socket.on("room:updateSettings", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط مدير الغرفة يستطيع تغيير الإعدادات" });
    if ([3, 5, 7].includes(payload.rounds)) room.settings.rounds = payload.rounds;
    if (["questions", "drawing"].includes(payload.gameMode)) room.settings.gameMode = payload.gameMode;
    if (Object.prototype.hasOwnProperty.call(payload, "category")) room.settings.category = payload.category;
    if (Object.prototype.hasOwnProperty.call(payload, "customCategory")) room.settings.customCategory = payload.customCategory;
    ["chaosEnabled", "doubleAgent", "misleader", "silent", "includeHint"].forEach((key) => {
      if (typeof payload[key] === "boolean") room.settings[key] = payload[key];
    });
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("room:kick", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط مدير الغرفة يستطيع الطرد" });
    if (payload.userId === room.hostId) return ack?.({ ok: false, error: "لا يمكن طرد المدير" });
    const player = room.players[payload.userId];
    if (!player) return ack?.({ ok: false, error: "اللاعب غير موجود" });
    io.sockets.sockets.get(player.socketId)?.emit("room:kicked", { reason: "تم طردك بواسطة مدير الغرفة" });
    io.sockets.sockets.get(player.socketId)?.leave(room.code);
    delete room.players[payload.userId];
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("room:ready", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!room) return ack?.({ ok: false, error: "أنت خارج الغرفة" });
    const player = room.players[socket.data.userId];
    if (player) player.ready = !player.ready;
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("room:addBot", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط مدير الغرفة يستطيع إضافة بوت" });
    if (Object.keys(room.players).length >= 20) return ack?.({ ok: false, error: "الغرفة ممتلئة" });
    if (room.phase !== "lobby") return ack?.({ ok: false, error: "الإضافة متاحة قبل بدء الجولة" });
    const botId = `bot-${crypto.randomBytes(6).toString("hex")}`;
    const botNumber = Object.values(room.players).filter((player) => player.isBot).length + 1;
    room.players[botId] = {
      socketId: null,
      userId: botId,
      name: sanitizeText(payload.name || `بوت ذكي ${botNumber}`, 24),
      avatar: allocateAvatar(room),
      color: "#8B5CF6",
      isHost: false,
      isBot: true,
      ready: true,
      points: 0,
      connected: true,
      role: null,
      word: null,
      task: null,
      taskConfirmed: false,
      silentUsed: false,
      title: null
    };
    ack?.({ ok: true, botId });
    emitRoom(room);
  });

  socket.on("game:startSoloAI", (payload = {}, ack) => {
    const existingUserId = sanitizeText(payload.userId || socket.data.userId || socket.id, 80);
    const human = normalizePlayer(socket, { ...payload, userId: existingUserId, name: payload.name });
    socket.data.userId = human.userId;
    const room = makeRoom(human, { ...payload, public: false });
    room.settings.gameMode = payload.gameMode || "questions";
    room.settings.rounds = [3, 5, 7].includes(payload.rounds) ? payload.rounds : 5;
    for (let i = 0; i < Math.min(6, Math.max(2, payload.botCount || 5)); i += 1) {
      const botId = `bot-${crypto.randomBytes(5).toString("hex")}`;
      room.players[botId] = {
        socketId: null,
        userId: botId,
        name: `البوت الذكي ${i + 1}`,
        avatar: allocateAvatar(room),
        color: "#8B5CF6",
        isHost: false,
        isBot: true,
        ready: true,
        points: 0,
        connected: true,
        role: null,
        word: null,
        task: null,
        taskConfirmed: false,
        silentUsed: false,
        title: null
      };
    }
    socket.join(room.code);
    socket.data.roomCode = room.code;
    ack?.({ ok: true, code: room.code, room: roomSnapshot(room) });
    emitRoom(room);
  });

  socket.on("game:start", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط مدير الغرفة يستطيع البدء" });
    if (Object.keys(room.players).length < 3) return ack?.({ ok: false, error: "تحتاج على الأقل 3 لاعبين" });

    let categoryName = room.settings.category === "قرعة عشوائية"
      ? sample(Object.keys(WORD_CATEGORIES))
      : room.settings.category;
    let pool = WORD_CATEGORIES[categoryName];
    if (!pool || room.settings.customCategory) {
      pool = room.settings.customCategory
        ? [{ word: room.settings.customCategory, hint: "تصنيف مخصص" }]
        : WORD_CATEGORIES[sample(Object.keys(WORD_CATEGORIES))];
    }
    const selected = sample(pool);
    room.word = selected.word;
    room.wordHint = selected.hint;
    room.selectedWordEntry = selected;
    room.phase = "role";
    room.round = 1;
    room.votes = {};
    room.eliminated = [];
    room.winner = null;
    room.wordChangeUsedBy = [];
    room.emergencyHintUsedBy = [];
    room.earlyVoteRequestedBy = [];
    room.drawing = [];
    room.chat = [];

    const assignments = createRoleAssignment(Object.values(room.players), room.settings);
    const spyNames = assignments
      .filter((entry) => entry.role === "spy")
      .map((entry) => room.players[entry.userId]?.name)
      .filter(Boolean);
    const missionPool = shuffle(SECRET_MISSIONS);

    assignments.forEach((assignment, index) => {
      const player = room.players[assignment.userId];
      player.role = assignment.role;
      player.word = assignment.role === "misleader" ? `${room.word} قريب` : room.word;
      player.task = missionPool[index % missionPool.length];
      player.taskConfirmed = false;
      player.silentUsed = false;
      player.title = null;
      const payload = {
        role: assignment.role,
        word: assignment.role === "spy" ? null : player.word,
        hint: assignment.role === "spy"
          ? (room.selectedWordEntry?.spyClue || room.wordHint)
          : null,
        suggestions: assignment.role === "spy"
          ? (room.selectedWordEntry?.suggestions || [])
          : [],
        task: player.task,
        spyPartners: assignment.role === "spy" ? spyNames.filter((name) => name !== player.name) : [],
        chaos: assignment.chaos
      };
      io.to(player.socketId).emit("game:role", payload);
    });

    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("game:changeWord", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!room) return ack?.({ ok: false, error: "الغرفة غير موجودة" });
    const userId = socket.data.userId;
    if (room.wordChangeUsedBy.includes(userId)) return ack?.({ ok: false, error: "تم استخدام تغيير الكلمة مسبقاً" });
    const categoryName = room.settings.category === "قرعة عشوائية"
      ? sample(Object.keys(WORD_CATEGORIES))
      : room.settings.category;
    const pool = WORD_CATEGORIES[categoryName] || WORD_CATEGORIES[sample(Object.keys(WORD_CATEGORIES))];
    const alternatives = pool.filter((entry) => entry.word !== room.word);
    const selected = sample(alternatives);
    room.word = selected.word;
    room.wordHint = selected.hint;
    room.selectedWordEntry = selected;
    room.wordChangeUsedBy.push(userId);
    Object.values(room.players).forEach((player) => {
      if (player.role !== "spy") player.word = player.role === "misleader" ? `${room.word} قريب` : room.word;
      io.to(player.socketId).emit("game:roleUpdate", {
        word: player.role === "spy" ? null : player.word,
        hint: player.role === "spy"
          ? (room.selectedWordEntry?.spyClue || room.wordHint)
          : null,
        suggestions: player.role === "spy"
          ? (room.selectedWordEntry?.suggestions || [])
          : []
      });
    });
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("game:beginDiscussion", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط المدير يبدأ النقاش" });
    room.phase = "discussion";
    room.confrontationIndex = 0;
    Object.values(room.players).filter((player) => player.isBot).forEach((bot, index) => {
      setTimeout(() => {
        if (room.phase !== "discussion") return;
        const citizenAnswer = room.settings.category === "قرعة عشوائية"
          ? "هذه الإجابة مرتبطة بالفكرة العامة، وأرى أن الجميع يراقب ردود الأفعال."
          : `لدي شعور أن التلميح أقرب إلى تصنيف ${room.settings.category}، لكنني لن أفصح عن كل شيء.`;
        const spyAnswer = "سؤال ذكي، لكنني أستدل من صمت الآخرين أكثر مما أصفه بالكلام.";
        const message = {
          id: `bot-${Date.now()}-${index}`,
          userId: bot.userId,
          name: bot.name,
          avatar: bot.avatar,
          text: bot.role === "spy" ? spyAnswer : citizenAnswer,
          quick: false
        };
        room.chat.push(message);
        io.to(room.code).emit("chat:message", message);
      }, 2200 + index * 950);
    });
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("game:emergencyHint", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!room || room.phase !== "discussion") return ack?.({ ok: false, error: "التلميح متاح أثناء النقاش" });
    const player = room.players[socket.data.userId];
    if (!player || player.role !== "spy") return ack?.({ ok: false, error: "التلميح الطارئ للجواسيس فقط" });
    if (room.emergencyHintUsedBy.includes(player.userId)) return ack?.({ ok: false, error: "تم استخدام التلميح مسبقاً" });
    room.emergencyHintUsedBy.push(player.userId);
    player.points = Math.max(0, player.points - 0.5);
    io.to(room.code).emit("game:emergencyHint", { playerName: player.name, hint: room.wordHint });
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("game:requestEarlyVote", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!room) return ack?.({ ok: false, error: "الغرفة غير موجودة" });
    const userId = socket.data.userId;
    if (!room.earlyVoteRequestedBy.includes(userId)) room.earlyVoteRequestedBy.push(userId);
    const activeCount = Object.values(room.players).filter((player) => player.connected).length;
    const required = Math.ceil(activeCount / 2);
    const approved = room.earlyVoteRequestedBy.length >= required;
    if (approved) {
      room.phase = "voting";
      room.votes = {};
    }
    io.to(room.code).emit("game:earlyVoteStatus", { requested: room.earlyVoteRequestedBy.length, required, approved });
    ack?.({ ok: true, approved });
    emitRoom(room);
  });

  socket.on("game:beginVoting", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط المدير يبدأ التصويت" });
    room.phase = "voting";
    room.votes = {};
    Object.values(room.players).filter((player) => player.isBot).forEach((bot, index) => {
      setTimeout(() => {
        if (room.phase !== "voting") return;
        const candidates = Object.values(room.players).filter((player) =>
          player.userId !== bot.userId && player.connected);
        if (!candidates.length) return;
        const weighted = bot.role === "spy"
          ? candidates.filter((player) => player.role !== "spy")
          : candidates.filter((player) => player.role === "spy");
        const target = (weighted.length ? weighted : candidates)[(index + 1) % (weighted.length || candidates.length)].userId;
        room.votes[bot.userId] = target;
        io.to(room.code).emit("game:botVoted", { botId: bot.userId, botName: bot.name });
      }, 1800 + index * 700);
    });
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("game:vote", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!room || room.phase !== "voting") return ack?.({ ok: false, error: "التصويت غير متاح الآن" });
    const voterId = socket.data.userId;
    if (!room.players[voterId] || !room.players[payload.targetId]) return ack?.({ ok: false, error: "اللاعب غير صالح" });
    room.votes[voterId] = payload.targetId;

    const activeIds = Object.values(room.players).filter((player) => player.connected).map((player) => player.userId);
    if (Object.keys(room.votes).length === activeIds.length) {
      const tally = {};
      Object.values(room.votes).forEach((targetId) => tally[targetId] = (tally[targetId] || 0) + 1);
      let eliminatedId = null;
      let eliminatedCount = -1;
      Object.entries(tally).forEach(([targetId, count]) => {
        if (count > eliminatedCount) {
          eliminatedId = targetId;
          eliminatedCount = count;
        }
      });
      room.eliminated = [eliminatedId];
      room.phase = "results";
      const eliminated = room.players[eliminatedId];
      const spies = Object.values(room.players).filter((player) => player.role === "spy");
      const spyCaught = eliminated && eliminated.role === "spy";
      if (spyCaught) {
        Object.values(room.players).forEach((player) => {
          if (player.role !== "spy") player.points += 100;
        });
        room.winner = "المحققون";
      } else {
        spies.forEach((player) => player.points += 150);
        room.winner = "الجواسيس";
      }
      const titles = awardTitles(room);
      Object.entries(titles).forEach(([userId, title]) => {
        if (room.players[userId]) room.players[userId].title = title;
      });
      io.to(room.code).emit("game:results", {
        eliminatedId,
        eliminatedName: eliminated?.name,
        eliminatedRole: eliminated?.role,
        winner: room.winner,
        word: room.word,
        spyIds: spies.map((spy) => spy.userId),
        leaderboard: roomSnapshot(room).leaderboard
      });
    }
    ack?.({ ok: true, complete: Object.keys(room.votes).length === activeIds.length });
    emitRoom(room);
  });

  socket.on("game:spyGuess", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!room) return ack?.({ ok: false, error: "الغرفة غير موجودة" });
    const player = room.players[socket.data.userId];
    if (!player || player.role !== "spy") return ack?.({ ok: false, error: "فقط الجاسوس يخمن" });
    const correct = String(payload.guess || "").trim() === room.word;
    if (correct) player.points += 200;
    io.to(room.code).emit("game:spyGuessResult", { userId: player.userId, name: player.name, correct });
    ack?.({ ok: true, correct });
  });

  socket.on("game:confirmTask", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    const player = room && room.players[socket.data.userId];
    if (!player) return ack?.({ ok: false, error: "لا توجد مهمة" });
    if (!player.taskConfirmed) {
      player.taskConfirmed = true;
      player.points += 50;
    }
    ack?.({ ok: true });
    emitRoom(room);
  });

  socket.on("chat:send", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!room) return ack?.({ ok: false, error: "الغرفة غير موجودة" });
    if (!["discussion", "voting", "lobby"].includes(room.phase)) return ack?.({ ok: false, error: "الدردشة غير متاحة الآن" });
    const player = room.players[socket.data.userId];
    if (!player) return ack?.({ ok: false, error: "غير مسجل" });
    if (player.role === "silent" && player.silentUsed) return ack?.({ ok: false, error: "الساكت يرسل كلمة واحدة فقط" });
    const text = sanitizeText(payload.text, 40);
    if (!text) return ack?.({ ok: false, error: "الرسالة فارغة" });
    if (player.role === "silent") player.silentUsed = true;
    const message = {
      id: `${Date.now()}-${socket.id}`,
      userId: player.userId,
      name: player.name,
      avatar: player.avatar,
      text,
      quick: Boolean(payload.quick)
    };
    room.chat.push(message);
    room.chat = room.chat.slice(-100);
    io.to(room.code).emit("chat:message", message);
    ack?.({ ok: true });
  });

  socket.on("drawing:addStroke", (payload = {}, ack) => {
    const room = getRoomForSocket(socket);
    if (!room || room.settings.gameMode !== "drawing") return ack?.({ ok: false, error: "لوحة الرسم غير نشطة" });
    if (!Array.isArray(payload.points) || payload.points.length > 300) return ack?.({ ok: false, error: "الرسمة غير صالحة" });
    const stroke = {
      userId: socket.data.userId,
      points: payload.points,
      color: String(payload.color || "#ffffff").slice(0, 20),
      width: Math.min(18, Math.max(2, Number(payload.width) || 5))
    };
    room.drawing.push(stroke);
    socket.to(room.code).emit("drawing:stroke", stroke);
    ack?.({ ok: true });
  });

  socket.on("drawing:clear", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط المدير يمسح اللوحة" });
    room.drawing = [];
    io.to(room.code).emit("drawing:clear");
    ack?.({ ok: true });
  });

  socket.on("game:nextRound", (_payload, ack) => {
    const room = getRoomForSocket(socket);
    if (!ensureHost(socket, room)) return ack?.({ ok: false, error: "فقط المدير ينتقل للجولة التالية" });
    if (room.round >= room.settings.rounds) {
      room.phase = "finished";
      io.to(room.code).emit("game:finished", { leaderboard: roomSnapshot(room).leaderboard });
      ack?.({ ok: true, finished: true });
      emitRoom(room);
      return;
    }
    room.round += 1;
    room.phase = "role";
    room.votes = {};
    room.eliminated = [];
    room.winner = null;
    room.earlyVoteRequestedBy = [];
    room.drawing = [];
    room.chat = [];
    io.to(room.code).emit("game:round", { round: room.round, total: room.settings.rounds });
    ack?.({ ok: true, finished: false });
    emitRoom(room);
  });

  socket.on("disconnect", () => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    const player = room.players[socket.data.userId];
    if (!player) return;
    player.connected = false;
    emitRoom(room);
  });
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`برا السالفة يعمل على المنفذ ${PORT}`);
});
