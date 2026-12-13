import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { initializeApp } from "firebase-admin/app";
import { getDatabase, type Database } from "firebase-admin/database";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";

interface TypingCoreClasses {
  TypingReplay: typeof TypingReplay;
  TypingLedger: typeof TypingLedger;
  TypingAttemptCodec: typeof TypingAttemptCodec;
  TypingClassId: typeof TypingClassId;
  TypingAssessmentRules: typeof TypingAssessmentRules;
  AccountName: typeof AccountName;
  AttemptKey: typeof AttemptKey;
  TypingClassLabel: typeof TypingClassLabel;
}

interface TypingSubmitData {
  textId?: unknown;
  log?: unknown;
  classHint?: unknown;
}

interface TypingSubmitReply {
  attempt: TypingStoredAttempt;
  counted: boolean;
  newBest: boolean;
  previousBest: number | null;
  classBest: TypingClassBestRow | null;
  worldBest: TypingWorldBestRow | null;
}

interface TypingTextFile {
  id: string;
  lines: string[];
}

class TypingServerSettings {
  static readonly REGION = "asia-northeast3";
  static readonly DB_URL = "https://cornsilktea-default-rtdb.asia-southeast1.firebasedatabase.app";
  static readonly SCHOOL_DOMAIN = "@dongma.sen.ms.kr";
  static readonly TEACHERS: readonly string[] = ["use16pcii5RbEATuPtWhRDArmoj2", "HFcjiyXAl1YWzm3AyrZmzo4uMdG3"];
  static readonly OVERLAP_TOLERANCE_MS = 5000;
}

class TypingServerCore {
  private static loaded: TypingCoreClasses | null = null;

  static get(): TypingCoreClasses {
    if (!TypingServerCore.loaded) {
      const file = path.join(__dirname, "..", "..", "ts", "games", "44.typing", "44.typing-core.js");
      const code = fs.readFileSync(file, "utf8");
      TypingServerCore.loaded = vm.runInThisContext(code + "\n;({ TypingReplay, TypingLedger, TypingAttemptCodec, TypingClassId, TypingAssessmentRules, AccountName, AttemptKey, TypingClassLabel });", { filename: file }) as TypingCoreClasses;
    }
    return TypingServerCore.loaded;
  }
}

class TypingTextLibrary {
  private static texts: Map<string, string[]> | null = null;

  static lines(textId: string): string[] | null {
    if (!TypingTextLibrary.texts) {
      const folder = path.join(__dirname, "..", "..", "..", "shared", "typing-texts");
      const map = new Map<string, string[]>();
      for (const name of ["ko.json", "en.json"]) {
        const list = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")) as TypingTextFile[];
        list.forEach((text) => map.set(text.id, text.lines));
      }
      TypingTextLibrary.texts = map;
    }
    return TypingTextLibrary.texts.get(textId) ?? null;
  }
}

class TypingCaller {
  constructor(readonly uid: string, readonly accountName: string) {}

  static from(request: CallableRequest<unknown>): TypingCaller {
    const auth = request.auth;
    if (!auth) throw new HttpsError("unauthenticated", "로그인이 필요해요");
    const token = auth.token;
    const teacher = TypingServerSettings.TEACHERS.includes(auth.uid);
    const school = token.email_verified === true && typeof token.email === "string" && token.email.endsWith(TypingServerSettings.SCHOOL_DOMAIN);
    if (!teacher && !school) throw new HttpsError("permission-denied", "학교 계정으로 로그인해 주세요");
    const name = typeof token.name === "string" && token.name.trim() ? token.name.trim().slice(0, 40) : "학생";
    return new TypingCaller(auth.uid, name);
  }
}

class TypingRecordService {
  constructor(private readonly db: Database, private readonly core: TypingCoreClasses) {}

  async submit(caller: TypingCaller, data: TypingSubmitData): Promise<TypingSubmitReply> {
    const textId = typeof data.textId === "string" ? data.textId : "";
    const lines = TypingTextLibrary.lines(textId);
    if (!lines) throw new HttpsError("invalid-argument", "없는 글이에요");
    const result = this.core.TypingReplay.run(lines, data.log);
    if (typeof result === "string") throw new HttpsError("invalid-argument", result);

    const uid = caller.uid;
    const now = Date.now();
    const classId = this.core.TypingClassId.of(caller.accountName, typeof data.classHint === "string" ? data.classHint : undefined);
    const [mine, review, last] = await Promise.all([
      this.read<TypingStoredRecords>("users/" + uid + "/typing"),
      this.read<Record<string, string>>("typingReview/" + uid),
      this.read<number>("users/" + uid + "/typing/last")
    ]);
    if (typeof last === "number" && now - last + TypingServerSettings.OVERLAP_TOLERANCE_MS < result.elapsedMs) {
      throw new HttpsError("failed-precondition", "앞 기록과 시간이 겹쳐요. 다시 쳐 주세요");
    }
    const board = await this.read<TypingBoardRow>("typingBoard/" + classId + "/" + uid);

    const attempt: TypingAttempt = { key: this.core.AttemptKey.make(now), textId, kpm: result.kpm, accuracy: result.accuracy, at: now, rhythm: result.rhythm, keystrokes: result.keystrokes, blurs: result.blurs };
    const ledger = this.core.TypingLedger.from(mine, review, board);
    const outcome = ledger.absorbWatched(attempt);
    const values = ledger.writes(uid, classId, caller.accountName, attempt, outcome, now);
    values["users/" + uid + "/typing/last"] = now;
    await this.db.ref().update(JSON.parse(JSON.stringify(values)) as Record<string, unknown>);

    const classBest = outcome.counted && classId !== this.core.TypingClassId.NONE ? await this.offerClassBest(classId, attempt, caller) : null;
    const worldBest = outcome.counted ? await this.offerWorldBest(classId, attempt, caller) : await this.read<TypingWorldBestRow>("typingWorldBest/" + textId);
    return { attempt: this.core.TypingAttemptCodec.encode(attempt), counted: outcome.counted, newBest: outcome.newBest, previousBest: outcome.previousBest, classBest, worldBest };
  }

  private async offerWorldBest(classId: string, attempt: TypingAttempt, caller: TypingCaller): Promise<TypingWorldBestRow | null> {
    const row: TypingWorldBestRow = { t: attempt.kpm, n: this.core.AccountName.person(caller.accountName), c: this.core.TypingClassLabel.of(caller.accountName, classId), u: caller.uid };
    const outcome = await this.db.ref("typingWorldBest/" + attempt.textId).transaction((current: TypingWorldBestRow | null) => (current && current.t >= attempt.kpm ? undefined : row));
    return outcome.snapshot.val() as TypingWorldBestRow | null;
  }

  private async read<T>(at: string): Promise<T | null> {
    const snapshot = await this.db.ref(at).get();
    return snapshot.exists() ? snapshot.val() as T : null;
  }

  private async offerClassBest(classId: string, attempt: TypingAttempt, caller: TypingCaller): Promise<TypingClassBestRow | null> {
    const row: TypingClassBestRow = { t: attempt.kpm, n: this.core.AccountName.person(caller.accountName), u: caller.uid };
    const outcome = await this.db.ref("typingClassBest/" + classId + "/" + attempt.textId).transaction((current: TypingClassBestRow | null) => (current && current.t >= attempt.kpm ? undefined : row));
    return outcome.snapshot.val() as TypingClassBestRow | null;
  }
}

class TypingFunction {
  private static service: TypingRecordService | null = null;

  static instance(): TypingRecordService {
    if (!TypingFunction.service) {
      const app = initializeApp({ databaseURL: TypingServerSettings.DB_URL });
      TypingFunction.service = new TypingRecordService(getDatabase(app), TypingServerCore.get());
    }
    return TypingFunction.service;
  }

  static handle(request: CallableRequest<unknown>): Promise<TypingSubmitReply> {
    const caller = TypingCaller.from(request);
    const data = request.data && typeof request.data === "object" ? request.data as TypingSubmitData : {};
    return TypingFunction.instance().submit(caller, data);
  }
}

export const submitTypingRecord = onCall({ region: TypingServerSettings.REGION, memory: "256MiB", maxInstances: 20, concurrency: 40 }, (request) => TypingFunction.handle(request));
