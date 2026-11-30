import { createPublicKey, createVerify, KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LanClock } from "./clock";

export interface LanIdentity {
  uid: string;
  name: string;
  teacher: boolean;
}

export class LanSchoolPolicy {
  readonly domain: string;
  readonly adminUids: string[];
  readonly projectId: string;

  constructor(root: string) {
    const login = readFileSync(join(root, "ts", "common", "account-login.ts"), "utf8");
    const config = readFileSync(join(root, "common", "firebase-config.js"), "utf8");
    this.domain = LanSchoolPolicy.found(login, /static readonly DOMAIN = "([^"]+)"/);
    this.adminUids = Array.from(LanSchoolPolicy.found(login, /ADMIN_UIDS = \[([^\]]+)\]/).matchAll(/"([^"]+)"/g), (match) => match[1]);
    this.projectId = LanSchoolPolicy.found(config, /AUTH_DOMAIN:\s*"([^".]+)\./);
  }

  private static found(source: string, pattern: RegExp): string {
    const match = pattern.exec(source);
    if (!match) throw new Error("로그인 설정을 읽지 못했습니다: " + pattern);
    return match[1];
  }
}

export class LanTokenVerifier {
  private static readonly CERT_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
  private static readonly SKEW_SECONDS = 300;
  private static readonly KEEP_KEYS_MS = 3600000;

  private keys = new Map<string, KeyObject>();
  private loadedAt = 0;

  constructor(private readonly policy: LanSchoolPolicy, private readonly clock: LanClock) {}

  async verify(token: string): Promise<LanIdentity> {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("로그인 정보 형식 오류");
    const header = LanTokenVerifier.decode(parts[0]);
    const claims = LanTokenVerifier.decode(parts[1]);
    if (header.alg !== "RS256") throw new Error("서명 방식 오류");
    const key = await this.key(String(header.kid));
    const signed = createVerify("RSA-SHA256").update(parts[0] + "." + parts[1]);
    if (!signed.verify(key, Buffer.from(parts[2], "base64url"))) throw new Error("서명이 맞지 않음");
    return this.check(claims);
  }

  private check(claims: Record<string, unknown>): LanIdentity {
    const now = this.clock.now() / 1000;
    const project = this.policy.projectId;
    const uid = String(claims.sub || "");
    if (claims.aud !== project || claims.iss !== "https://securetoken.google.com/" + project || !uid) throw new Error("다른 프로젝트의 로그인");
    if (!(Number(claims.exp) > now) || !(Number(claims.iat) <= now + LanTokenVerifier.SKEW_SECONDS)) throw new Error("로그인 시간이 만료됨");
    const teacher = this.policy.adminUids.indexOf(uid) >= 0;
    const email = String(claims.email || "").toLowerCase();
    if (!teacher && !(claims.email_verified === true && email.endsWith("@" + this.policy.domain))) throw new Error("학교 계정이 아님");
    const name = String(claims.name || email.split("@")[0] || "학생").replace(/[\u0000-\u001f<>]/g, "").slice(0, 40);
    return { uid, name, teacher };
  }

  private async key(id: string): Promise<KeyObject> {
    if (!this.keys.has(id) || Date.now() - this.loadedAt > LanTokenVerifier.KEEP_KEYS_MS) await this.load();
    const found = this.keys.get(id);
    if (!found) throw new Error("알 수 없는 서명 열쇠");
    return found;
  }

  private async load(): Promise<void> {
    const response = await fetch(process.env.LAN_CERT_URL || LanTokenVerifier.CERT_URL);
    if (!response.ok) throw new Error("구글 인증서를 받지 못함");
    const certificates = (await response.json()) as Record<string, string>;
    this.keys = new Map(Object.entries(certificates).map(([id, pem]) => [id, createPublicKey(pem)]));
    this.loadedAt = Date.now();
  }

  private static decode(part: string): Record<string, unknown> {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  }
}
