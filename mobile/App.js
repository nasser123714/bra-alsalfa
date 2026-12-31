import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  I18nManager,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable as RNPressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from "react-native";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import QRCode from "react-native-qrcode-svg";
import { CameraView, useCameraPermissions } from "expo-camera";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { io } from "socket.io-client";
import {
  useFonts,
  Cairo_400Regular,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold
} from "@expo-google-fonts/cairo";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

const CATEGORIES = [
  "قرعة عشوائية", "أكلات", "حيوانات", "دول ومدن", "مهن", "أماكن عامة",
  "أفلام ومسلسلات", "رياضة", "أشياء في المنزل", "ألعاب فيديو", "أنمي وكرتون"
];
const QUICK_MESSAGES = ["أنا موافق", "مين بيحس؟", "غريب التصرف", "أعطني وقتاً", "أكيد مو أنا", "صوّتوا عليه"];

const THEMES = {
  neon: {
    name: "الكحلي الهادئ",
    icon: "🌙",
    colors: ["#181C24", "#181C24", "#222733", "#181C24"],
    accent: "#E86A33",
    gold: "#E6B45A",
    card: "#222733",
    border: "#3A4050"
  },
  detective: {
    name: "المجلس الدافئ",
    icon: "🪵",
    colors: ["#F7F5F0", "#F7F5F0", "#EEEAE1", "#F7F5F0"],
    accent: "#E86A33",
    gold: "#A66B2C",
    card: "#FFFFFF",
    border: "#D9D4C8"
  },
  ramadan: {
    name: "الزمردي المطفي",
    icon: "🌿",
    colors: ["#202A29", "#202A29", "#283633", "#202A29"],
    accent: "#E86A33",
    gold: "#C6A15B",
    card: "#283633",
    border: "#435350"
  }
};

function appFont(weight = "regular") {
  const fonts = {
    regular: "Cairo_400Regular",
    semibold: "Cairo_600SemiBold",
    bold: "Cairo_700Bold",
    black: "Cairo_800ExtraBold"
  };
  return fonts[weight];
}

function haptic(kind = "light") {
  if (kind === "heavy") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  else if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function Pressable({ activeOpacity = 0.7, ...props }) {
  return <RNPressable activeOpacity={activeOpacity} {...props} />;
}

function GlassCard({ children, style, onPress, testID }) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue) => {
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 28, bounciness: 7 }).start();
  };
  const content = (
    <Animated.View style={[styles.glassCard, style, { transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      testID={testID}
      activeOpacity={0.7}
      onPress={() => {
        animate(0.965);
        haptic();
        onPress();
      }}
      onPressOut={() => animate(1)}
      delayLongPress={0}
      style={{ width: "100%" }}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 18 },
  page: { flex: 1 },
  keyboardContainer: { flex: 1 },
  header: {
    height: 96,
    paddingTop: 38,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  brand: { alignItems: "center" },
  brandName: { color: "#fff", fontFamily: appFont("black"), fontSize: 22, textAlign: "center" },
  onlinePill: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#67E6A5" },
  onlineText: { color: "#CFF7E2", fontFamily: appFont("semibold"), fontSize: 9 },
  headerActions: { flexDirection: "row", gap: 7 },
  roundIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)"
  },
  roundIconPlaceholder: { width: 42 },
  roundIconText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 17, textAlign: "center" },
  homeContent: { paddingHorizontal: 16, paddingBottom: 38 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 5 },
  avatarRing: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.22)"
  },
  profileAvatar: { fontSize: 43 },
  profileBlock: {
    width: "100%",
    minHeight: 150,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 8,
    marginBottom: 8
  },
  profileAvatarContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#222733",
    borderWidth: 1,
    borderColor: "#3A4050",
    marginBottom: 10
  },
  profileAvatarText: {
    width: 64,
    height: 64,
    lineHeight: 64,
    textAlign: "center",
    fontSize: 34,
    textAlignVertical: "center"
  },
  profileNameInput: {
    width: "85%",
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#3A4050",
    backgroundColor: "#222733",
    color: "#FFFFFF",
    fontFamily: appFont("semibold"),
    fontSize: 15,
    paddingHorizontal: 16,
    textAlign: "right"
  },
  profileFields: { flex: 1 },
  fieldLabel: { color: "rgba(255,255,255,0.62)", fontFamily: appFont("semibold"), fontSize: 11, textAlign: "right" },
  input: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    backgroundColor: "rgba(255,255,255,0.08)",
    color: "#fff",
    fontFamily: appFont("semibold"),
    paddingHorizontal: 14
  },
  avatarList: { gap: 8, paddingVertical: 12 },
  avatarChoice: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center"
  },
  avatarChoiceText: { fontSize: 28 },
  glassCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#3A4050",
    backgroundColor: "#222733",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    overflow: "hidden"
  },
  connectionCard: { padding: 14, marginBottom: 13 },
  connectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  connectionTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 15 },
  connectionStatus: { fontFamily: appFont("semibold"), marginTop: 4, fontSize: 12 },
  ipInput: { width: 132, height: 40, marginTop: 3, textAlign: "center" },
  gameGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  gameCard: {
    width: "48%",
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    padding: 12
  },
  gameCardPrimary: {
    width: "48%",
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    backgroundColor: "rgba(183,143,255,0.14)",
    borderColor: "rgba(183,143,255,0.48)"
  },
  gameCardIcon: { fontSize: 38, marginBottom: 5 },
  gameCardTitle: { color: "#fff", fontFamily: appFont("black"), fontSize: 15, textAlign: "center" },
  gameCardSub: { color: "rgba(255,255,255,0.58)", fontFamily: appFont("regular"), fontSize: 10, textAlign: "center", marginTop: 3 },
  standardContent: { paddingHorizontal: 16, paddingBottom: 40 },
  roomCodeCard: { alignItems: "center", paddingVertical: 18, marginTop: 3 },
  roomCodeLabel: { color: "rgba(255,255,255,0.62)", fontFamily: appFont("semibold"), fontSize: 12 },
  roomCode: { color: "#fff", fontFamily: appFont("black"), fontSize: 45, letterSpacing: 10, marginVertical: 2 },
  qrHint: { color: "rgba(255,255,255,0.55)", fontFamily: appFont("regular"), fontSize: 11, marginTop: 8 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 8 },
  sectionTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 17 },
  playerCount: { color: "rgba(255,255,255,0.64)", fontFamily: appFont("semibold") },
  playerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  playerCard: {
    width: "31%",
    height: 104,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  hostBadge: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "rgba(255,213,106,0.9)", paddingVertical: 2 },
  hostBadgeText: { color: "#241C12", textAlign: "center", fontFamily: appFont("bold"), fontSize: 9 },
  playerAvatar: { fontSize: 34 },
  playerName: { width: 92, height: 18, color: "#fff", fontFamily: appFont("semibold"), fontSize: 11, marginTop: 4, textAlign: "center" },
  playerDot: { width: 7, height: 7, borderRadius: 4, position: "absolute", right: 7, bottom: 7 },
  lobbyActions: { gap: 10, marginTop: 16 },
  wideActionCard: { height: 62, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  actionIcon: { fontSize: 21 },
  actionTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 14 },
  primaryButton: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: "#E86A33",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "#C95626",
  },
  primaryButtonText: { color: "#FFFFFF", fontFamily: appFont("black"), fontSize: 14, textAlign: "center" },
  startButton: { marginTop: 2 },
  joinContent: { flexGrow: 1, justifyContent: "center", padding: 20 },
  joinCard: { alignItems: "center", padding: 20 },
  joinIcon: { fontSize: 48 },
  joinTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 19, marginTop: 8 },
  codeInput: {
    width: "86%",
    height: 70,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(255,255,255,0.08)",
    color: "#fff",
    fontFamily: appFont("black"),
    fontSize: 34,
    letterSpacing: 16,
    marginVertical: 16
  },
  scanButton: { marginTop: 12, padding: 12 },
  scanButtonText: { color: "rgba(255,255,255,0.78)", fontFamily: appFont("semibold") },
  scanner: { flex: 1, backgroundColor: "#000" },
  scannerClose: { position: "absolute", top: 52, right: 18 },
  permissionBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  permissionText: { color: "#fff", fontFamily: appFont("bold"), textAlign: "center", marginBottom: 16 },
  roleContent: { flexGrow: 1, alignItems: "center", paddingHorizontal: 16, paddingBottom: 30 },
  phaseEyebrow: { color: "rgba(255,255,255,0.68)", fontFamily: appFont("bold"), fontSize: 13, marginBottom: 8 },
  roleCardWrap: { width: "100%", height: 430, alignItems: "center", justifyContent: "center" },
  roleSide: {
    position: "absolute",
    width: "88%",
    height: 400,
    borderRadius: 28,
    backfaceVisibility: "hidden"
  },
  roleBack: { backfaceVisibility: "hidden" },
  roleInner: {
    flex: 1,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20
  },
  roleMystery: { color: "#fff", fontFamily: appFont("black"), fontSize: 106, lineHeight: 130 },
  roleInstruction: { color: "rgba(255,255,255,0.72)", fontFamily: appFont("semibold"), fontSize: 13 },
  roleAvatar: { fontSize: 54, marginBottom: 4 },
  roleName: { fontFamily: appFont("black"), fontSize: 29 },
  roleWord: { color: "#fff", fontFamily: appFont("black"), fontSize: 24, marginTop: 8, textAlign: "center" },
  roleHint: { color: "rgba(255,255,255,0.72)", fontFamily: appFont("regular"), fontSize: 12, textAlign: "center", marginTop: 5 },
  partnerText: { color: "#FFD56A", fontFamily: appFont("bold"), fontSize: 12, marginTop: 8, textAlign: "center" },
  taskBox: { marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(0,0,0,0.18)", padding: 12 },
  taskLabel: { color: "rgba(255,255,255,0.58)", fontFamily: appFont("bold"), fontSize: 10, textAlign: "center" },
  taskText: { color: "#fff", fontFamily: appFont("semibold"), fontSize: 12, textAlign: "center", marginTop: 3 },
  discussionButton: { width: "88%", marginTop: 4 },
  discussionTop: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 8 },
  timerWrap: { width: 96, height: 96, alignItems: "center", justifyContent: "center" },
  timerTextWrap: { position: "absolute", alignItems: "center" },
  timerText: { color: "#fff", fontFamily: appFont("black"), fontSize: 20 },
  timerLabel: { color: "rgba(255,255,255,0.56)", fontFamily: appFont("regular"), fontSize: 8 },
  matchupCard: { flex: 1, minHeight: 96, borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center", padding: 8 },
  matchupLabel: { color: "rgba(255,255,255,0.48)", fontFamily: appFont("semibold"), fontSize: 9 },
  matchupText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 13 },
  matchupNames: { flexDirection: "row", alignItems: "center", marginTop: 5, gap: 5 },
  matchupName: { color: "#fff", fontFamily: appFont("bold"), fontSize: 11 },
  matchupVs: { color: "#FFD56A", fontFamily: appFont("bold"), fontSize: 9 },
  drawingBoard: {
    width: "100%",
    height: 250,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.17)",
    backgroundColor: "rgba(4,5,20,0.48)",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-end"
  },
  drawHint: { color: "rgba(255,255,255,0.32)", fontFamily: appFont("regular"), fontSize: 10, marginBottom: 8 },
  suspicionStrip: { height: 118, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.07)", padding: 10 },
  suspicionTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 12, textAlign: "center", marginBottom: 5 },
  suspectMini: { width: 66, alignItems: "center" },
  suspectAvatar: { fontSize: 32 },
  suspectName: { width: 62, height: 14, textAlign: "center", color: "rgba(255,255,255,0.78)", fontFamily: appFont("semibold"), fontSize: 9 },
  actionChips: { flexDirection: "row", justifyContent: "center", gap: 8, marginVertical: 10 },
  actionChip: { height: 42, borderRadius: 21, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.09)", alignItems: "center", justifyContent: "center", paddingHorizontal: 13 },
  actionChipText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 11 },
  chatCard: { padding: 12 },
  chatTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 12, textAlign: "right" },
  quickList: { gap: 7, paddingVertical: 8 },
  quickChip: { borderRadius: 16, backgroundColor: "rgba(255,255,255,0.11)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", paddingHorizontal: 12, height: 34, justifyContent: "center" },
  quickText: { color: "#fff", fontFamily: appFont("semibold"), fontSize: 10 },
  chatInputRow: { flexDirection: "row", gap: 7 },
  chatInput: { flex: 1, height: 44, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", color: "#fff", fontFamily: appFont("regular"), paddingHorizontal: 12 },
  sendButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#E86A33", alignItems: "center", justifyContent: "center" },
  sendText: { color: "#171020", fontFamily: appFont("bold"), fontSize: 18, transform: [{ rotate: "180deg" }] },
  voteButton: { marginTop: 12 },
  votingHeader: { height: 150, alignItems: "center", justifyContent: "center", marginTop: 8 },
  votingIcon: { fontSize: 42 },
  votingTitle: { color: "#fff", fontFamily: appFont("black"), fontSize: 20 },
  votingSub: { color: "rgba(255,255,255,0.55)", fontFamily: appFont("regular"), fontSize: 10 },
  votingGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  voteCard: { width: "31%", height: 112, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" },
  voteAvatar: { fontSize: 38 },
  voteName: { width: 92, height: 18, textAlign: "center", color: "#fff", fontFamily: appFont("bold"), fontSize: 11, marginTop: 5 },
  shareCapture: { alignItems: "center" },
  resultCard: { width: "100%", alignItems: "center", padding: 18, marginTop: 4 },
  resultEyebrow: { color: "rgba(255,255,255,0.55)", fontFamily: appFont("bold"), fontSize: 11 },
  resultWinner: { color: "#FFD56A", fontFamily: appFont("black"), fontSize: 27, marginTop: 2 },
  resultReveal: { width: "100%", borderRadius: 18, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", padding: 10, marginTop: 8 },
  resultLabel: { color: "rgba(255,255,255,0.52)", fontFamily: appFont("semibold"), fontSize: 9 },
  resultWord: { color: "#fff", fontFamily: appFont("black"), fontSize: 22 },
  resultName: { color: "#FF9D9D", fontFamily: appFont("bold"), fontSize: 15 },
  podiumTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 15, marginTop: 14 },
  podium: { width: "100%", height: 196, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8 },
  podiumPlace: { width: "30%", height: 145, borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "rgba(255,255,255,0.09)", alignItems: "center", justifyContent: "flex-end", padding: 8 },
  podiumPlaceEmpty: { width: "30%" },
  podiumFirst: { height: 184, backgroundColor: "rgba(255,213,106,0.15)", borderColor: "rgba(255,213,106,0.42)" },
  podiumAvatar: { fontSize: 30 },
  podiumName: { color: "#fff", fontFamily: appFont("bold"), fontSize: 10, maxWidth: 100 },
  podiumPoints: { color: "rgba(255,255,255,0.62)", fontFamily: appFont("semibold"), fontSize: 9 },
  podiumTitleTag: { color: "#FFD56A", fontFamily: appFont("bold"), fontSize: 8, textAlign: "center" },
  podiumRank: { fontSize: 18, marginTop: 2 },
  spyGuessCard: { width: "100%", padding: 12, marginTop: 10 },
  spyGuessTitle: { color: "#fff", fontFamily: appFont("bold"), textAlign: "center", fontSize: 13 },
  optionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9 },
  optionButton: { width: "31%", height: 42, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.13)", backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" },
  optionText: { color: "#fff", fontFamily: appFont("semibold"), fontSize: 11 },
  taskConfirmCard: { width: "100%", alignItems: "center", padding: 12, marginTop: 10 },
  taskConfirmTitle: { color: "#fff", fontFamily: appFont("bold"), fontSize: 13 },
  confirmButton: { width: "100%", marginTop: 8, minHeight: 46 },
  resultActions: { flexDirection: "row", gap: 8, marginTop: 12 },
  shareButton: { flex: 1, minHeight: 52, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", backgroundColor: "rgba(255,255,255,0.09)", alignItems: "center", justifyContent: "center" },
  shareButtonText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.62)", justifyContent: "flex-end" },
  settingsSheet: { maxHeight: "84%", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: "#222733", borderWidth: 1, borderColor: "#3A4050", padding: 18, paddingBottom: 28 },
  settingsTitle: { color: "#fff", fontFamily: appFont("black"), fontSize: 19, textAlign: "center", marginBottom: 12 },
  settingLabel: { color: "rgba(255,255,255,0.62)", fontFamily: appFont("bold"), fontSize: 11, textAlign: "right", marginTop: 8, marginBottom: 5 },
  segmentRow: { flexDirection: "row", gap: 7 },
  segment: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.07)", alignItems: "center", justifyContent: "center" },
  segmentText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 12 },
  categoryList: { gap: 7, paddingVertical: 4 },
  categoryChip: { height: 38, borderRadius: 19, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.07)", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  categoryText: { color: "#fff", fontFamily: appFont("semibold"), fontSize: 10 },
  toggleRow: { height: 43, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.06)" },
  toggle: { width: 46, height: 26, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center" },
  toggleKnobLeft: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff", marginLeft: 3 },
  toggleKnobRight: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#171020", marginRight: 3, alignSelf: "flex-end" },
  toggleLabel: { color: "#fff", fontFamily: appFont("semibold"), fontSize: 12 },
  modalButton: { marginTop: 14 },
  passInput: { marginBottom: 8, textAlign: "right" },
  addPlayerButton: { height: 44, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.07)", alignItems: "center", justifyContent: "center", marginTop: 4 },
  addPlayerText: { color: "#fff", fontFamily: appFont("bold"), fontSize: 12 },
  secureBadge: { color: "#75F0B5", fontFamily: appFont("semibold"), fontSize: 11, backgroundColor: "rgba(117,240,181,0.08)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 7 },
  rulesSection: { color: "#FFD56A", fontFamily: appFont("bold"), fontSize: 15, textAlign: "right", marginTop: 12, marginBottom: 5 },
  rulesText: { color: "rgba(255,255,255,0.82)", fontFamily: appFont("regular"), fontSize: 12, lineHeight: 22, textAlign: "right" }
});

function Header({ theme, muted, setMuted, setTheme, onBack }) {
  const themeNames = Object.keys(THEMES);
  const currentIndex = themeNames.indexOf(theme);
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable onPress={onBack} style={styles.roundIcon}>
          <Text style={styles.roundIconText}>➜</Text>
        </Pressable>
      ) : <View style={styles.roundIconPlaceholder} />}
      <View style={styles.brand}>
        <Text style={styles.brandName}>برا السالفة</Text>
        <View style={styles.onlinePill}>
          <View style={styles.onlineDot} />
          <Text style={styles.onlineText}>متصل</Text>
        </View>
      </View>
      <View style={styles.headerActions}>
        <Pressable
          onPress={() => setMuted((value) => !value)}
          style={styles.roundIcon}
          accessibilityLabel="كتم الصوت"
        >
          <Text style={styles.roundIconText}>{muted ? "🔇" : "🔊"}</Text>
        </Pressable>
        <Pressable
          onPress={() => setTheme(themeNames[(currentIndex + 1) % themeNames.length])}
          style={styles.roundIcon}
          accessibilityLabel="تبديل الثيم"
        >
          <Text style={styles.roundIconText}>{THEMES[theme].icon}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function CircularTimer({ seconds, maxSeconds = 60, accent }) {
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const progress = maxSeconds ? seconds / maxSeconds : 0;
  return (
    <View style={styles.timerWrap}>
      <Svg width={96} height={96}>
        <Circle cx="48" cy="48" r={radius} stroke="rgba(255,255,255,0.11)" strokeWidth="8" fill="none" />
        <Circle
          cx="48"
          cy="48"
          r={radius}
          stroke={accent}
          strokeWidth="8"
          fill="none"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          strokeLinecap="round"
          rotation="-90"
          origin="48,48"
        />
      </Svg>
      <View style={styles.timerTextWrap}>
        <Text style={styles.timerText}>{seconds}</Text>
        <Text style={styles.timerLabel}>ثانية</Text>
      </View>
    </View>
  );
}

function RoleCard({ roleData, theme }) {
  const [revealed, setRevealed] = useState(false);
  const flip = useRef(new Animated.Value(0)).current;
  const show = () => {
    if (revealed) return;
    setRevealed(true);
    haptic("heavy");
    Animated.timing(flip, { toValue: 180, duration: 520, useNativeDriver: true }).start();
  };
  const hide = () => {
    setRevealed(false);
    Animated.timing(flip, { toValue: 0, duration: 380, useNativeDriver: true }).start();
  };
  const frontRotate = flip.interpolate({ inputRange: [0, 180], outputRange: ["0deg", "180deg"] });
  const backRotate = flip.interpolate({ inputRange: [0, 180], outputRange: ["180deg", "360deg"] });

  const roleName = {
    spy: "جاسوس",
    civilian: "مدني",
    doubleAgent: "عميل مزدوج",
    misleader: "المضيّع",
    silent: "الساكت"
  }[roleData?.role] || "مدني";

  return (
    <Pressable
      onPressOut={hide}
      onLongPress={show}
      delayLongPress={130}
      activeOpacity={0.92}
      style={styles.roleCardWrap}
    >
      <Animated.View style={[styles.roleSide, { transform: [{ rotateY: frontRotate }] }]}>
        <View style={[styles.roleInner, { backgroundColor: theme.card }]}>
          <Text style={styles.roleMystery}>؟</Text>
          <Text style={styles.roleInstruction}>اضغط مطولاً للكشف</Text>
        </View>
      </Animated.View>
      <Animated.View style={[styles.roleSide, styles.roleBack, { transform: [{ rotateY: backRotate }] }]}>
        <View style={[styles.roleInner, { backgroundColor: roleData?.role === "spy" ? "#D9534F" : theme.card }]}>
          <Text style={styles.roleAvatar}>{roleData?.role === "spy" ? "🕶️" : "🕵️"}</Text>
          <Text style={[styles.roleName, { color: theme.gold }]}>{roleName}</Text>
          {roleData?.word ? <Text style={styles.roleWord}>{roleData.word}</Text> : null}
          {roleData?.hint ? <Text style={styles.roleHint}>التلميح: {roleData.hint}</Text> : null}
          {roleData?.role === "spy" && roleData?.suggestions?.length ? (
            <View style={styles.taskBox}>
              <Text style={styles.taskLabel}>اقتراحات تمويه ذكية</Text>
              {roleData.suggestions.map((suggestion) => (
                <Text key={suggestion} style={styles.taskText}>• {suggestion}</Text>
              ))}
            </View>
          ) : null}
          {roleData?.spyPartners?.length ? (
            <Text style={styles.partnerText}>شريكك: {roleData.spyPartners.join("، ")}</Text>
          ) : null}
          {roleData?.task ? (
            <View style={styles.taskBox}>
              <Text style={styles.taskLabel}>المهمة السرية</Text>
              <Text style={styles.taskText}>{roleData.task}</Text>
            </View>
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

function DrawingBoard({ drawing, setDrawing, canDraw = true, accent, onStroke }) {
  const { width } = useWindowDimensions();
  const boardWidth = width - 32;
  const boardHeight = 250;
  const strokeRef = useRef([]);
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => canDraw,
    onMoveShouldSetPanResponder: () => canDraw,
    onPanResponderGrant: (event) => {
      const { locationX, locationY } = event.nativeEvent;
      strokeRef.current = [{ x: locationX, y: locationY }];
    },
    onPanResponderMove: (event) => {
      const { locationX, locationY } = event.nativeEvent;
      strokeRef.current = [...strokeRef.current, { x: locationX, y: locationY }];
    },
    onPanResponderRelease: () => {
      if (strokeRef.current.length < 2) return;
      const stroke = { id: `${Date.now()}`, points: strokeRef.current, color: accent, width: 5 };
      setDrawing((value) => [...value, stroke]);
      onStroke?.(stroke);
      strokeRef.current = [];
    }
  }), [canDraw, accent, setDrawing, onStroke]);

  return (
    <View style={styles.drawingBoard} {...panResponder.panHandlers}>
      {drawing.map((stroke) => (
        <Svg key={stroke.id} width={boardWidth} height={boardHeight} style={StyleSheet.absoluteFill}>
          <Polyline
            points={stroke.points.map((point) => `${point.x},${point.y}`).join(" ")}
            fill="none"
            stroke={stroke.color || accent}
            strokeWidth={stroke.width || 5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ))}
      <Text style={styles.drawHint}>ارسم تلميحاً للجاسوس للاشتباه بالكلمة</Text>
    </View>
  );
}

function ScannerModal({ visible, onClose, onScanned }) {
  const [permission, requestPermission] = useCameraPermissions();
  useEffect(() => {
    if (visible && permission && !permission.granted) requestPermission();
  }, [visible, permission]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.scanner}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={(result) => {
              onScanned(result.data);
              onClose();
            }}
          />
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>يلزم السماح بالكاميرا لمسح رمز الغرفة</Text>
            <Pressable onPress={requestPermission} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>السماح بالكاميرا</Text>
            </Pressable>
          </View>
        )}
        <Pressable onPress={onClose} style={[styles.roundIcon, styles.scannerClose]}>
          <Text style={styles.roundIconText}>✕</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold });
  const [themeKey, setThemeKey] = useState("neon");
  const [muted, setMuted] = useState(false);
  const [screen, setScreen] = useState("home");
  const [avatar, setAvatar] = useState(() => ["🦊","🐯","🦁","🐼","🐸","🤠","🧙","🥷","🦸","🎭","🐺","🦉","🦝","🐲","🧛","👽","🤖","🦄"][Math.floor(Math.random() * 18)]);
  const [name, setName] = useState("");
  const serverUrl = "https://bra-alsalfa-1.onrender.com";
  const [showScanner, setShowScanner] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [socket, setSocket] = useState(null);
  const [room, setRoom] = useState(null);
  const [roleData, setRoleData] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [roundCount, setRoundCount] = useState(5);
  const [gameMode, setGameMode] = useState("questions");
  const [category, setCategory] = useState("قرعة عشوائية");
  const [specialRoles, setSpecialRoles] = useState({ chaosEnabled: false, doubleAgent: false, misleader: false, silent: false });
  const [timer, setTimer] = useState(60);
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState("");
  const [drawing, setDrawing] = useState([]);
  const [results, setResults] = useState(null);
  const [passPlayers, setPassPlayers] = useState([]);
  const [passSetupOpen, setPassSetupOpen] = useState(false);
  const [passNames, setPassNames] = useState(["لاعب 1", "لاعب 2", "لاعب 3"]);
  const [passIndex, setPassIndex] = useState(0);
  const [passRoleData, setPassRoleData] = useState(null);
  const shareRef = useRef(null);
  const sensitiveActionLock = useRef(0);
  const theme = THEMES[themeKey];

  useEffect(() => {
    AsyncStorage.getItem("bara-profile").then((value) => {
      if (!value) return;
      const profile = JSON.parse(value);
      setName(profile.name || "");
      setAvatar(profile.avatar || ["🦊","🐯","🦁","🐼","🐸","🤠","🧙","🥷","🦸","🎭"][Math.floor(Math.random() * 10)]);
      setThemeKey(profile.theme || "neon");
    }).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.setItem("bara-profile", JSON.stringify({ name, avatar, theme: themeKey })).catch(() => {});
  }, [name, avatar, themeKey]);

  useEffect(() => {
    const nextSocket = io(serverUrl, {
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 900,
      transports: ["websocket"],
      auth: { userId: name ? `${name}-${avatar}` : undefined }
    });
    nextSocket.on("connect", () => setSocketConnected(true));
    nextSocket.on("disconnect", () => setSocketConnected(false));
    nextSocket.on("room:update", setRoom);
    nextSocket.on("game:role", setRoleData);
    nextSocket.on("chat:message", (message) => setChat((value) => [...value.slice(-99), message]));
    nextSocket.on("drawing:stroke", (stroke) => setDrawing((value) => [...value, { ...stroke, id: `${Date.now()}-${value.length}` }]));
    nextSocket.on("drawing:clear", () => setDrawing([]));
    nextSocket.on("game:results", setResults);
    nextSocket.on("room:kicked", (payload) => {
      Alert.alert("تم الطرد", payload.reason);
      setScreen("home");
      setRoom(null);
    });
    setSocket(nextSocket);
    return () => nextSocket.close();
  }, []);

  useEffect(() => {
    if (screen !== "discussion") return;
    setTimer(60);
    const interval = setInterval(() => setTimer((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(interval);
  }, [screen]);

  useEffect(() => {
    if (roleData) setScreen("role");
  }, [roleData]);

  useEffect(() => {
    if (!room?.phase) return;
    if (room.phase === "discussion") setScreen("discussion");
    if (room.phase === "voting") setScreen("voting");
    if (room.phase === "results") setScreen("results");
  }, [room?.phase]);

  useEffect(() => {
    if (results) setScreen("results");
  }, [results]);

  if (!fontsLoaded) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.colors[0] }]}>
        <Text style={styles.loadingText}>جاري تجهيز برا السالفة...</Text>
      </View>
    );
  }

  const emit = (event, payload = {}, callback) => socket?.emit(event, payload, callback);

  function runSensitiveAction(action) {
    const now = Date.now();
    if (now - sensitiveActionLock.current < 650) return;
    sensitiveActionLock.current = now;
    action();
  }

  function joinRoom(code) {
    runSensitiveAction(() => {
      if (!socket || !socketConnected) {
        Alert.alert("غير متصل", "يتم إعادة الاتصال بالسيرفر العام");
        return;
      }
      emit("room:join", { code, name: name || "لاعب", avatar, userId: `${name}-${avatar}-${Date.now()}` }, (response) => {
        if (!response?.ok) return Alert.alert("تعذر الانضمام", response?.error || "تحقق من الرمز");
        setRoom(response.room);
        setScreen("lobby");
      });
    });
  }

  function createRoom() {
    runSensitiveAction(() => {
      if (!socket || !socketConnected) {
        Alert.alert("غير متصل", "يتم إعادة الاتصال بالسيرفر العام");
        return;
      }
      emit("room:create", {
        name: name || "مدير الغرفة",
        avatar,
        rounds: roundCount,
        gameMode,
        category,
        ...specialRoles
      }, (response) => {
        if (!response?.ok) return Alert.alert("تعذر إنشاء الغرفة", response?.error || "حاول مجدداً");
        setRoom(response.room);
        setScreen("lobby");
      });
    });
  }

  function matchmaking() {
    if (!socket || !socketConnected) return Alert.alert("غير متصل", "يتم إعادة الاتصال بالسيرفر العام");
    emit("matchmaking:join", { name: name || "لاعب", avatar, rounds: roundCount, gameMode, category, ...specialRoles }, (response) => {
      if (!response?.ok) return Alert.alert("تعذر البحث", response?.error || "حاول مجدداً");
      setRoom(response.room);
      setScreen("lobby");
    });
  }

  function playAgainstAI() {
    if (!socket || !socketConnected) return Alert.alert("غير متصل", "السيرفر العام غير متاح حالياً");
    emit("game:startSoloAI", {
      name: name || "المحقق",
      avatar,
      botCount: 5,
      rounds: roundCount,
      gameMode,
      category,
      ...specialRoles
    }, (response) => {
      if (!response?.ok) return Alert.alert("تعذر البدء", response?.error || "حاول مجدداً");
      setRoom(response.room);
      setScreen("lobby");
    });
  }

  function applySettings() {
    emit("room:updateSettings", {
      rounds: roundCount,
      gameMode,
      category,
      ...specialRoles
    });
    setSettingsOpen(false);
  }

  function sendQuick(text) {
    emit("chat:send", { text, quick: true });
  }

  async function shareNightCard() {
    try {
      if (!shareRef.current) return;
      const uri = await captureRef(shareRef, { format: "png", quality: 0.95, result: "tmpfile" });
      await Sharing.shareAsync(uri);
    } catch (error) {
      Alert.alert("تعذر المشاركة", "حاول مجدداً");
    }
  }

  function startPassPlay() {
    const names = passNames.filter((item) => item.trim()).slice(0, 20);
    if (names.length < 2) return Alert.alert("لاعبون قليلون", "أدخل اسم لاعب واحد على الأقل بالإضافة إلى مدربك");
    const spyIndex = names.length === 2 ? 0 : Math.floor(Math.random() * names.length);
    const players = names.map((playerName, index) => ({
      name: playerName.trim(),
      role: index === spyIndex ? "spy" : "civilian",
      score: 0
    }));
    setPassPlayers(players);
    setPassIndex(0);
    setPassRoleData({ role: players[0].role, word: players[0].role === "spy" ? null : "كنافة", hint: "حلوى بالمجبن أو القشطة", task: "اجعل شخصاً يذكر حيواناً" });
    setScreen("passRole");
  }

  function passNext() {
    if (passIndex >= passPlayers.length - 1) {
      setScreen("discussion");
      return;
    }
    const nextIndex = passIndex + 1;
    setPassIndex(nextIndex);
    setPassRoleData({
      role: passPlayers[nextIndex].role,
      word: passPlayers[nextIndex].role === "spy" ? null : "كنافة",
      hint: "حلوى بالمجبن أو القشطة",
      task: "استخدم كلمة فيها حرف القاف"
    });
  }

  const pageStyle = [styles.page, { backgroundColor: "transparent" }];

  const home = (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.homeContent} showsVerticalScrollIndicator={false}>
        <View style={styles.profileBlock}>
          <View style={styles.profileAvatarContainer}>
            <Text style={styles.profileAvatarText}>{avatar}</Text>
          </View>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="اكتب اسمك"
            placeholderTextColor="#8B8F99"
            style={styles.profileNameInput}
            textAlign="right"
            maxLength={15}
            autoCorrect={false}
          />
        </View>

      <GlassCard style={styles.connectionCard}>
        <View style={styles.connectionRow}>
          <View>
            <Text style={styles.connectionTitle}>اتصال السيرفر</Text>
            <Text style={[styles.connectionStatus, { color: socketConnected ? "#75F0B5" : "#FF8A8A" }]}>
              {socketConnected ? "● متصل الآن" : "● غير متصل"}
            </Text>
          </View>
          <Text style={styles.secureBadge}>🔒 اتصال مشفر</Text>
        </View>
      </GlassCard>

      <View style={styles.gameGrid}>
        <GlassCard onPress={createRoom} style={styles.gameCardPrimary}>
          <Text style={styles.gameCardIcon}>🏠</Text>
          <Text style={styles.gameCardTitle}>إنشاء غرفة</Text>
          <Text style={styles.gameCardSub}>مدير القواعد والبطولات</Text>
        </GlassCard>
        <GlassCard onPress={() => setJoinCode("") || setScreen("join")} style={styles.gameCard}>
          <Text style={styles.gameCardIcon}>🔢</Text>
          <Text style={styles.gameCardTitle}>انضمام بكود</Text>
          <Text style={styles.gameCardSub}>أو مسح رمز QR</Text>
        </GlassCard>
        <GlassCard onPress={matchmaking} style={styles.gameCard}>
          <Text style={styles.gameCardIcon}>🌐</Text>
          <Text style={styles.gameCardTitle}>العب مع غرباء</Text>
          <Text style={styles.gameCardSub}>بحث تلقائي عادل</Text>
        </GlassCard>
        <GlassCard onPress={() => setPassSetupOpen(true)} style={styles.gameCard}>
          <Text style={styles.gameCardIcon}>📱</Text>
          <Text style={styles.gameCardTitle}>جهاز واحد</Text>
          <Text style={styles.gameCardSub}>Pass & Play بدون إنترنت</Text>
        </GlassCard>
        <GlassCard onPress={playAgainstAI} style={styles.gameCardPrimary}>
          <Text style={styles.gameCardIcon}>🤖</Text>
          <Text style={styles.gameCardTitle}>العب ضد الذكاء الاصطناعي</Text>
          <Text style={styles.gameCardSub}>بوتات ذكية بتصرفات بشرية</Text>
        </GlassCard>
        <GlassCard onPress={() => setRulesOpen(true)} style={styles.gameCard}>
          <Text style={styles.gameCardIcon}>📖</Text>
          <Text style={styles.gameCardTitle}>قوانين اللعبة وطريقة اللعب</Text>
          <Text style={styles.gameCardSub}>تعلم من البداية للنهاية</Text>
        </GlassCard>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const lobby = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.standardContent} showsVerticalScrollIndicator={false}>
      <GlassCard style={styles.roomCodeCard}>
        <Text style={styles.roomCodeLabel}>رمز الغرفة الخاص بك</Text>
        <Text style={styles.roomCode}>{room?.code || "----"}</Text>
        {room?.code ? <QRCode value={room.code} size={155} backgroundColor="#fff" color="#171050" /> : null}
        <Text style={styles.qrHint}>مسح الرمز من كاميرا اللاعب</Text>
      </GlassCard>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>اللاعبون</Text>
        <Text style={styles.playerCount}>{room?.players?.length || 1}/20</Text>
      </View>
      <View style={styles.playerGrid}>
        {(room?.players?.length ? room.players : [{ userId: "me", name: name || "أنت", avatar, isHost: true }]).map((player) => (
          <View key={player.userId} style={styles.playerCard}>
            {player.isHost ? <View style={styles.hostBadge}><Text style={styles.hostBadgeText}>مدير</Text></View> : null}
            <Text style={styles.playerAvatar}>{player.avatar}</Text>
            <Text style={styles.playerName} numberOfLines={1} ellipsizeMode="tail">{player.name}</Text>
            <View style={[styles.playerDot, { backgroundColor: player.connected === false ? "#FF6B6B" : "#67E6A5" }]} />
          </View>
        ))}
      </View>

      <View style={styles.lobbyActions}>
        <GlassCard onPress={() => setSettingsOpen(true)} style={styles.wideActionCard}>
          <Text style={styles.actionIcon}>⚙️</Text>
          <Text style={styles.actionTitle}>إعدادات المعركة</Text>
        </GlassCard>
        <GlassCard onPress={() => emit("room:addBot")} style={styles.wideActionCard}>
          <Text style={styles.actionIcon}>🤖</Text>
          <Text style={styles.actionTitle}>إضافة بوت ذكي (AI)</Text>
        </GlassCard>
        <GlassCard onPress={() => setRulesOpen(true)} style={styles.wideActionCard}>
          <Text style={styles.actionIcon}>📖</Text>
          <Text style={styles.actionTitle}>قوانين اللعبة وطريقة اللعب</Text>
        </GlassCard>
        <Pressable
          activeOpacity={0.7}
          onPress={() => runSensitiveAction(() => emit("game:start"))}
          disabled={(room?.players?.length || 1) < 3}
          style={[styles.primaryButton, styles.startButton, (room?.players?.length || 1) < 3 && { opacity: 0.48 }]}
        >
          <Text style={styles.primaryButtonText}>ابدأ الجولة</Text>
        </Pressable>
      </View>
    </ScrollView>
  );

  const join = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.joinContent}>
      <GlassCard style={styles.joinCard}>
        <Text style={styles.joinIcon}>🔐</Text>
        <Text style={styles.joinTitle}>ادخل رمز الغرفة</Text>
        <TextInput
          value={joinCode}
          onChangeText={(value) => setJoinCode(value.replace(/\D/g, "").slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="0000"
          placeholderTextColor="rgba(255,255,255,0.25)"
          style={styles.codeInput}
          textAlign="center"
        />
        <Pressable onPress={() => joinRoom(joinCode)} style={[styles.primaryButton, !joinCode.length && { opacity: 0.55 }]}>
          <Text style={styles.primaryButtonText}>دخول الغرفة</Text>
        </Pressable>
        <Pressable onPress={() => setShowScanner(true)} style={styles.scanButton}>
          <Text style={styles.scanButtonText}>📷 مسح رمز QR</Text>
        </Pressable>
      </GlassCard>
    </ScrollView>
  );

  const role = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.roleContent}>
      <Text style={styles.phaseEyebrow}>بطاقة الدور السرية</Text>
      <RoleCard roleData={roleData} theme={theme} />
      <Pressable
        onPress={() => emit("game:beginDiscussion")}
        style={[styles.primaryButton, styles.discussionButton]}
      >
        <Text style={styles.primaryButtonText}>دخول مرحلة النقاش</Text>
      </Pressable>
    </ScrollView>
  );

  const passRole = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.roleContent}>
      <Text style={styles.phaseEyebrow}>دور {passPlayers[passIndex]?.name}</Text>
      <RoleCard roleData={passRoleData} theme={theme} />
      <Pressable onPress={passNext} style={[styles.primaryButton, styles.discussionButton]}>
        <Text style={styles.primaryButtonText}>{passIndex === passPlayers.length - 1 ? "إتمام توزيع الأدوار" : "اعطني للجولة التالية"}</Text>
      </Pressable>
    </ScrollView>
  );

  const discussion = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.standardContent} showsVerticalScrollIndicator={false}>
      <View style={styles.discussionTop}>
        <CircularTimer seconds={timer} accent={theme.accent} />
        <View style={styles.matchupCard}>
          <Text style={styles.matchupLabel}>بطاقة المواجهة</Text>
          <Text style={styles.matchupText}>من يسأل؟</Text>
          <View style={styles.matchupNames}>
            <Text style={styles.matchupName}>{room?.players?.[0]?.name || passPlayers[0]?.name || "لاعب 1"}</Text>
            <Text style={styles.matchupVs}>◀ مقابل ▶</Text>
            <Text style={styles.matchupName}>{room?.players?.[1]?.name || passPlayers[1]?.name || "لاعب 2"}</Text>
          </View>
        </View>
      </View>

      {room?.settings?.gameMode === "drawing" || gameMode === "drawing" ? (
        <DrawingBoard
          drawing={drawing}
          setDrawing={setDrawing}
          accent={theme.accent}
          onStroke={(stroke) => emit("drawing:addStroke", { points: stroke.points, color: stroke.color, width: stroke.width })}
        />
      ) : (
        <View style={styles.suspicionStrip}>
          <Text style={styles.suspicionTitle}>من عنده أكبر اشتباه؟</Text>
          <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false}>
            {(room?.players || passPlayers).map((player) => (
              <View key={player.userId || player.name} style={styles.suspectMini}>
                <Text style={styles.suspectAvatar}>{player.avatar || "🕵️"}</Text>
                <Text style={styles.suspectName} numberOfLines={1} ellipsizeMode="tail">{player.name}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.actionChips}>
        {roleData?.role === "spy" ? (
          <Pressable onPress={() => emit("game:emergencyHint")} style={styles.actionChip}>
            <Text style={styles.actionChipText}>💡 تلميح طارئ</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => emit("game:requestEarlyVote")} style={styles.actionChip}>
          <Text style={styles.actionChipText}>✋ تصويت مبكر</Text>
        </Pressable>
      </View>

      <GlassCard style={styles.chatCard}>
        <Text style={styles.chatTitle}>الدردشة السريعة</Text>
        <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickList}>
          {QUICK_MESSAGES.map((message) => (
            <Pressable key={message} onPress={() => sendQuick(message)} style={styles.quickChip}>
              <Text style={styles.quickText}>{message}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.chatInputRow}>
          <TextInput
            value={chatText}
            onChangeText={setChatText}
            placeholder="اكتب رسالة..."
            placeholderTextColor="rgba(255,255,255,0.35)"
            style={styles.chatInput}
            textAlign="right"
          />
          <Pressable
            onPress={() => {
              if (chatText.trim()) sendQuick(chatText.trim());
              setChatText("");
            }}
            style={styles.sendButton}
          >
            <Text style={styles.sendText}>➤</Text>
          </Pressable>
        </View>
      </GlassCard>

      <Pressable onPress={() => emit("game:beginVoting")} style={[styles.primaryButton, styles.voteButton]}>
        <Text style={styles.primaryButtonText}>بدء التصويت السري</Text>
      </Pressable>
    </ScrollView>
  );

  const voting = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.standardContent}>
      <GlassCard style={styles.votingHeader}>
        <Text style={styles.votingIcon}>🗳️</Text>
        <Text style={styles.votingTitle}>اختر الجاسوس</Text>
        <Text style={styles.votingSub}>تصويتك سري ولا يظهر للاعبين</Text>
      </GlassCard>
      <View style={styles.votingGrid}>
        {(room?.players || passPlayers).map((player) => (
          <Pressable
            key={player.userId || player.name}
            activeOpacity={0.7}
            onPress={() => runSensitiveAction(() => emit("game:vote", { targetId: player.userId }))}
            style={styles.voteCard}
          >
            <Text style={styles.voteAvatar}>{player.avatar || "🕵️"}</Text>
            <Text style={styles.voteName} numberOfLines={1} ellipsizeMode="tail">{player.name}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );

  const resultsScreen = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.standardContent}>
      <View ref={shareRef} collapsable={false} style={styles.shareCapture}>
        <GlassCard style={styles.resultCard}>
          <Text style={styles.resultEyebrow}>حصيلة الليلة</Text>
          <Text style={styles.resultWinner}>{results?.winner || "انتهت الجولة"}</Text>
          <View style={styles.resultReveal}>
            <Text style={styles.resultLabel}>الكلمة</Text>
            <Text style={styles.resultWord}>{results?.word || "كنافة"}</Text>
            {results?.eliminatedName ? (
              <>
                <Text style={styles.resultLabel}>المشتبه به المطرود</Text>
                <Text style={styles.resultName}>{results.eliminatedName}</Text>
              </>
            ) : null}
          </View>
        </GlassCard>

        <Text style={styles.podiumTitle}>منصة التتويج</Text>
        <View style={styles.podium}>
          {[1, 0, 2].map((rank) => {
            const player = room?.leaderboard?.[rank];
            if (!player) return <View key={rank} style={styles.podiumPlaceEmpty} />;
            return (
              <View key={player.userId} style={[styles.podiumPlace, rank === 0 && styles.podiumFirst]}>
                <Text style={styles.podiumAvatar}>{room?.players?.find((item) => item.userId === player.userId)?.avatar || "🏆"}</Text>
                <Text style={styles.podiumName} numberOfLines={1}>{player.name}</Text>
                <Text style={styles.podiumPoints}>{player.points} نقطة</Text>
                {player.title ? <Text style={styles.podiumTitleTag}>{player.title}</Text> : null}
                <Text style={styles.podiumRank}>{rank === 0 ? "🥇" : rank === 1 ? "🥈" : "🥉"}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {roleData?.role === "spy" ? (
        <GlassCard style={styles.spyGuessCard}>
          <Text style={styles.spyGuessTitle}>تخمين كلمة الجاسوس</Text>
          <View style={styles.optionsGrid}>
            {["كنافة", "كبسة", "شاورما", "بيتزا", "فلافل", "تمر"].map((option) => (
              <Pressable key={option} onPress={() => emit("game:spyGuess", { guess: option })} style={styles.optionButton}>
                <Text style={styles.optionText}>{option}</Text>
              </Pressable>
            ))}
          </View>
        </GlassCard>
      ) : null}

      <GlassCard style={styles.taskConfirmCard}>
        <Text style={styles.taskConfirmTitle}>هل نجحت مهمتك السرية؟</Text>
        <Pressable onPress={() => emit("game:confirmTask")} style={[styles.primaryButton, styles.confirmButton]}>
          <Text style={styles.primaryButtonText}>تأكيد المهمة +50 نقطة</Text>
        </Pressable>
      </GlassCard>

      <View style={styles.resultActions}>
        <Pressable onPress={shareNightCard} style={styles.shareButton}>
          <Text style={styles.shareButtonText}>شارك حصيلة الليلة</Text>
        </Pressable>
        <Pressable onPress={() => emit("game:nextRound")} style={[styles.primaryButton, { flex: 1 }]}>
          <Text style={styles.primaryButtonText}>جولة جديدة</Text>
        </Pressable>
      </View>
    </ScrollView>
  );

  const settingsModal = (
    <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.settingsSheet}>
          <Text style={styles.settingsTitle}>إعدادات الجولة</Text>
          <Text style={styles.settingLabel}>نمط اللعب</Text>
          <View style={styles.segmentRow}>
            {[["questions", "الكلامي"], ["drawing", "الرسم"]].map(([value, label]) => (
              <Pressable
                key={value}
                onPress={() => setGameMode(value)}
                style={[styles.segment, gameMode === value && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.segmentText, gameMode === value && { color: "#14101F" }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.settingLabel}>عدد الجولات</Text>
          <View style={styles.segmentRow}>
            {[3, 5, 7].map((value) => (
              <Pressable
                key={value}
                onPress={() => setRoundCount(value)}
                style={[styles.segment, roundCount === value && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.segmentText, roundCount === value && { color: "#14101F" }]}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.settingLabel}>التصنيف</Text>
          <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
            {CATEGORIES.map((item) => (
              <Pressable
                key={item}
                onPress={() => setCategory(item)}
                style={[styles.categoryChip, category === item && { borderColor: theme.accent, backgroundColor: "rgba(255,255,255,0.12)" }]}
              >
                <Text style={styles.categoryText} numberOfLines={1} ellipsizeMode="tail">{item}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.settingLabel}>الأدوار الخاصة</Text>
          {[
            ["doubleAgent", "العميل المزدوج"],
            ["misleader", "المضيّع"],
            ["silent", "الساكت"],
            ["chaosEnabled", "وضع الفوضى"]
          ].map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setSpecialRoles((value) => ({ ...value, [key]: !value[key] }))}
              style={styles.toggleRow}
            >
              <View style={[styles.toggle, specialRoles[key] && { backgroundColor: theme.accent }]}>
                {specialRoles[key] ? <View style={styles.toggleKnobRight} /> : <View style={styles.toggleKnobLeft} />}
              </View>
              <Text style={styles.toggleLabel}>{label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={applySettings} style={[styles.primaryButton, styles.modalButton]}>
            <Text style={styles.primaryButtonText}>حفظ الإعدادات</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  const rulesModal = (
    <Modal visible={rulesOpen} transparent animationType="slide" onRequestClose={() => setRulesOpen(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.settingsSheet}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.settingsTitle}>قوانين اللعبة وطريقة اللعب</Text>
            <Text style={styles.rulesSection}>فكرة اللعبة</Text>
            <Text style={styles.rulesText}>الجميع يعرف كلمة سرية مشتركة، باستثناء الجاسوس الذي يحاول كشفها عبر النقاش والتلميحات دون كشف نفسه.</Text>
            <Text style={styles.rulesSection}>خطوات الجولة</Text>
            <Text style={styles.rulesText}>1. ينشئ المدير الغرفة ويضم من 3 إلى 20 لاعباً، أو يضيف بوتات ذكية.{"\n"}2. يضغط المدير «ابدأ الجولة» متى وصل العدد إلى 3 لاعبين.{"\n"}3. يكشف كل لاعب دوره بالكشف بالضغط المطول.{"\n"}4. يسأل اللاعبون ويتناقشون بالتوقيت أو الدردشة أو لوحة الرسم.{"\n"}5. يصوت الجميع سراً على الأكثر اشتباهاً.{"\n"}6. تكشف النتيجة والألقاب والنقاط.</Text>
            <Text style={styles.rulesSection}>الأدوار الخاصة</Text>
            <Text style={styles.rulesText}>الجاسوس لا يعرف الكلمة ويكتشفها من كلام الآخرين. العميل المزدوج يعرف الكلمة ويتصرف كعميل يعرف الجاسوس ولا يكشفه. المُضيّع يحصل على كلمة قريبة ومتشابهة ولا يعرف أنه مضلل. الساكت يسمح له بإرسال كلمة واحدة فقط. وضع الفوضى احتمال 10% أن يكون الجميع جواسيس أو لا وجود لجاسوس.</Text>
            <Text style={styles.rulesSection}>وضع الرسم</Text>
            <Text style={styles.rulesText}>يرسم اللاعبون تلميحات مشتركة دون كتابة الكلمة، ويكشف الجاسوس هوية المهام عن طريق تحليل اللوحة.</Text>
            <Text style={styles.rulesSection}>النقاط والألقاب</Text>
<Text style={styles.rulesText}>يكسب المحققون نقاطاً عند كشف الجاسوس، ويكسب الجواسيس نقاطاً عند تضليل التصويت. المهمة السرية تضيف 50 نقطة، تخمين الجاسوس الصحيح يضيف 200 نقطة، والتلميح الطارئ يخفض نصف نقطة من الجاسوس. الألقاب: المحقق كونان، الثعلب المكار، والمشتبه به الدائم.</Text>
            <Pressable onPress={() => setRulesOpen(false)} style={[styles.primaryButton, styles.modalButton]}>
              <Text style={styles.primaryButtonText}>فهمت، لنبدأ</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  const passModal = (
    <Modal visible={passSetupOpen} transparent animationType="slide" onRequestClose={() => setPassSetupOpen(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.settingsSheet}>
          <Text style={styles.settingsTitle}>وضع جهاز واحد</Text>
          <Text style={styles.settingLabel}>أسماء اللاعبين</Text>
          {passNames.map((playerName, index) => (
            <TextInput
              key={index}
              value={playerName}
              onChangeText={(value) => setPassNames((names) => names.map((nameValue, nameIndex) => nameIndex === index ? value : nameValue))}
              style={[styles.input, styles.passInput]}
              textAlign="right"
            />
          ))}
          <Pressable
            onPress={() => setPassNames((names) => names.length < 20 ? [...names, `لاعب ${names.length + 1}`] : names)}
            style={styles.addPlayerButton}
          >
            <Text style={styles.addPlayerText}>إضافة لاعب +</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setPassSetupOpen(false);
              startPassPlay();
            }}
            style={[styles.primaryButton, styles.modalButton]}
          >
            <Text style={styles.primaryButtonText}>توزيع الأدوار</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  let activeScreen = home;
  if (screen === "join") activeScreen = join;
  if (screen === "lobby") activeScreen = lobby;
  if (screen === "role") activeScreen = role;
  if (screen === "passRole") activeScreen = passRole;
  if (screen === "discussion") activeScreen = discussion;
  if (screen === "voting") activeScreen = voting;
  if (screen === "results") activeScreen = resultsScreen;

  return (
    <View style={[styles.app, { backgroundColor: theme.colors[0] }]}>
      <StatusBar barStyle="light-content" />
      <Header
        theme={themeKey}
        muted={muted}
        setMuted={setMuted}
        setTheme={setThemeKey}
        onBack={screen === "home" ? undefined : () => setScreen("home")}
      />
      {activeScreen}
      {settingsModal}
      {rulesModal}
      {passModal}
      <ScannerModal
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScanned={(data) => joinRoom(String(data).replace(/\D/g, "").slice(0, 4))}
      />
    </View>
  );
}
