interface TeamBattleMatchSource {
  readonly uid: string;
  readList(): Promise<unknown>;
  readLegacy(): Promise<unknown>;
  readMatch(key: string): Promise<unknown>;
  writeRoot: ((values: Record<string, unknown>) => Promise<void>) | null;
}

interface TeamBattleMatchLook {
  labelOf(charId: string): TeamBattleCharLabel;
  faceOf(charId: string): string;
}

interface TeamBattleMatchParts {
  msg: HTMLElement;
  filter: HTMLElement;
  list: HTMLElement;
  more: HTMLButtonElement;
}

interface TeamBattleCharCount {
  char: string;
  count: number;
}

class TeamBattleMatchFilter {
  char = "";
  text = "";

  static charCounts(rows: TeamBattleMatchRow[]): TeamBattleCharCount[] {
    const counts: Record<string, number> = {};
    rows.forEach((row) => { counts[row.c] = (counts[row.c] || 0) + 1; });
    return Object.keys(counts).map((char) => ({ char, count: counts[char] })).sort((a, b) => b.count - a.count || (a.char < b.char ? -1 : 1));
  }

  active(): boolean {
    return !!this.char || !!this.text.trim();
  }

  matches(row: TeamBattleMatchRow): boolean {
    if (this.char && row.c !== this.char) return false;
    const word = this.text.trim().toLowerCase();
    if (!word) return true;
    return row.n.split(",").some((name) => name.toLowerCase().indexOf(word) >= 0);
  }
}

class TeamBattleMatchLibrary {
  static readonly PARALLEL = 6;
  static readonly SHOWS_LEGACY = false;

  rows: TeamBattleMatchRow[] = [];
  private readonly legacy: Record<string, RecentMatchEntry> = {};
  private readonly cache: Record<string, RecentMatchEntry | null> = {};

  constructor(private readonly source: TeamBattleMatchSource) {}

  async load(): Promise<TeamBattleMatchRow[]> {
    const [listRaw, legacyRaw] = await Promise.all([this.source.readList(), this.source.readLegacy().catch(() => null)]);
    const rows = TeamBattleArchive.rows(listRaw);
    const listed: Record<string, boolean> = {};
    rows.forEach((row) => { listed[row.key] = true; });
    const unlisted: RecentMatchEntry[] = [];
    TeamBattleRing.entries(legacyRaw).forEach((entry) => {
      this.legacy[entry.id] = entry;
      if (!listed[entry.id]) unlisted.push(entry);
    });
    const shownLegacy = TeamBattleMatchLibrary.SHOWS_LEGACY ? unlisted : [];
    this.rows = rows.concat(shownLegacy.map((entry) => TeamBattleArchive.legacyRow(entry)))
      .sort((a, b) => b.at - a.at || (a.key < b.key ? 1 : -1));
    this.moveLegacy(unlisted);
    return this.rows;
  }

  async entries(rows: TeamBattleMatchRow[]): Promise<RecentMatchEntry[]> {
    const found: Array<RecentMatchEntry | null> = new Array(rows.length).fill(null);
    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < rows.length) {
        const index = next++;
        found[index] = await this.entryOf(rows[index]);
      }
    };
    const workers: Promise<void>[] = [];
    for (let i = 0; i < Math.min(TeamBattleMatchLibrary.PARALLEL, rows.length); i++) workers.push(worker());
    await Promise.all(workers);
    return found.filter((entry): entry is RecentMatchEntry => !!entry);
  }

  private async entryOf(row: TeamBattleMatchRow): Promise<RecentMatchEntry | null> {
    if (row.key in this.cache) return this.cache[row.key];
    let entry: RecentMatchEntry | null = null;
    try {
      const match = TeamBattleArchive.decode(await this.source.readMatch(row.key), row.key);
      entry = match ? TeamBattleArchive.entryOf(match, row, this.source.uid) : null;
    } catch (error) {
      entry = null;
    }
    if (entry && !entry.at) entry.at = row.at;
    if (entry) entry.win = row.r === 1;
    const result = entry || (TeamBattleMatchLibrary.SHOWS_LEGACY ? this.legacy[row.key] : null) || null;
    this.cache[row.key] = result;
    return result;
  }

  private moveLegacy(unlisted: RecentMatchEntry[]): void {
    const write = this.source.writeRoot;
    if (!write || !unlisted.length) return;
    const uid = this.source.uid;
    unlisted.forEach((entry) => {
      write({ [TeamBattleArchive.pathOf(entry.id)]: TeamBattleArchive.fromLegacy(entry, uid) }).catch(() => undefined);
    });
    const rows: Record<string, unknown> = {};
    unlisted.forEach((entry) => {
      rows[TeamBattleArchive.listAddress(uid, entry.id)] = TeamBattleArchive.rowOf(entry.players, entry.myIndex, entry.win, entry.at);
    });
    write(rows).catch(() => undefined);
  }
}

class TeamBattleMatchBrowser {
  static readonly PAGE = 20;
  static readonly SEARCH_DELAY_MS = 250;
  static readonly EMPTY = "아직 기록된 대회모드 경기가 없어요.";
  static readonly NO_MATCH = "조건에 맞는 경기가 없어요.";
  static readonly LOADING = "불러오는 중…";
  static readonly FAILED = "최근 매치를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.";
  static readonly HINT = "누르면 그 경기 결과표가 열려요";
  static readonly ALL = "전체";
  static readonly SEARCH_PLACEHOLDER = "같이 뛴 사람 이름 검색";
  private static readonly STYLE_ID = "tbmStyle";
  private static readonly STYLE = [
    ".tbm-filter{display:flex;flex-direction:column;gap:8px;margin:8px 0 10px;}",
    ".tbm-chips{display:flex;flex-wrap:wrap;gap:6px;}",
    ".tbm-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 10px 4px 4px;border-radius:999px;border:1px solid rgba(238,242,238,.25);background:rgba(255,255,255,.06);color:#EEF2EE;font:inherit;font-size:13px;font-weight:700;cursor:pointer;}",
    ".tbm-chip.tbm-all{padding-left:10px;}",
    ".tbm-chip img{width:26px;height:26px;border-radius:50%;object-fit:cover;background:rgba(0,0,0,.3);}",
    ".tbm-chip small{font-size:11px;color:#A3B0A6;}",
    ".tbm-chip.on{background:#D97B4F;border-color:#D97B4F;color:#fff;}",
    ".tbm-chip.on small{color:#FBE3D6;}",
    ".tbm-search{width:100%;box-sizing:border-box;padding:8px 12px;border-radius:8px;border:1px solid rgba(238,242,238,.3);background:rgba(0,0,0,.3);color:#EEF2EE;font:inherit;font-size:14px;}",
    ".tbm-search::placeholder{color:#8E9A91;}",
    ".tbm-more{display:block;width:100%;margin-top:10px;}"
  ].join("\n");

  private library: TeamBattleMatchLibrary | null = null;
  private readonly filter = new TeamBattleMatchFilter();
  private shown: RecentMatchEntry[] = [];
  private picked: TeamBattleMatchRow[] = [];
  private seq = 0;
  private searchTimer = 0;
  private loadedRows = 0;

  constructor(private readonly parts: TeamBattleMatchParts, private readonly look: TeamBattleMatchLook, private readonly onPick: (entry: RecentMatchEntry) => void, private readonly onReplay: ((entry: RecentMatchEntry) => void) | null = null) {
    TeamBattleMatchBrowser.ensureStyle();
    parts.list.onclick = (event) => {
      const target = event.target as HTMLElement | null;
      const replay = target && target.closest ? target.closest("[data-replay]") : null;
      if (replay && this.onReplay) {
        const picked = this.shown[Number(replay.getAttribute("data-replay"))];
        if (picked) this.onReplay(picked);
        return;
      }
      const button = target && target.closest ? target.closest("[data-recent]") : null;
      if (!button) return;
      const entry = this.shown[Number(button.getAttribute("data-recent"))];
      if (entry) this.onPick(entry);
    };
    parts.more.onclick = () => { this.showMore(); };
    parts.filter.onclick = (event) => {
      const target = event.target as HTMLElement | null;
      const chip = target && target.closest ? target.closest("[data-char]") : null;
      if (!chip) return;
      this.filter.char = chip.getAttribute("data-char") || "";
      this.paintChips();
      this.restart();
    };
  }

  open(source: TeamBattleMatchSource | null, notReady: string): void {
    const seq = ++this.seq;
    this.reset();
    if (!source) { this.setMessage(notReady); return; }
    const library = new TeamBattleMatchLibrary(source);
    this.library = library;
    this.setMessage(TeamBattleMatchBrowser.LOADING);
    library.load().then(() => {
      if (seq !== this.seq) return;
      this.buildFilter();
      this.restart();
    }).catch(() => { if (seq === this.seq) this.setMessage(TeamBattleMatchBrowser.FAILED); });
  }

  showMessage(text: string): void {
    ++this.seq;
    this.reset();
    this.setMessage(text);
  }

  private reset(): void {
    this.library = null;
    this.filter.char = "";
    this.filter.text = "";
    this.shown = [];
    this.loadedRows = 0;
    this.picked = [];
    window.clearTimeout(this.searchTimer);
    this.parts.filter.innerHTML = "";
    this.parts.list.innerHTML = "";
    this.parts.more.hidden = true;
  }

  private setMessage(text: string): void {
    this.parts.msg.textContent = text;
  }

  private buildFilter(): void {
    const library = this.library;
    if (!library || !library.rows.length) { this.parts.filter.innerHTML = ""; return; }
    this.parts.filter.innerHTML = '<div class="tbm-chips"></div><input class="tbm-search" type="search" autocomplete="off" placeholder="' + AccountHtml.esc(TeamBattleMatchBrowser.SEARCH_PLACEHOLDER) + '">';
    const box = this.parts.filter.querySelector("input");
    if (box) box.oninput = () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => { this.filter.text = box.value; this.restart(); }, TeamBattleMatchBrowser.SEARCH_DELAY_MS);
    };
    this.paintChips();
  }

  private paintChips(): void {
    const library = this.library, holder = this.parts.filter.querySelector(".tbm-chips");
    if (!library || !holder) return;
    const all = '<button type="button" class="tbm-chip tbm-all' + (this.filter.char ? "" : " on") + '" data-char="">' + TeamBattleMatchBrowser.ALL + " <small>" + library.rows.length + "</small></button>";
    holder.innerHTML = all + TeamBattleMatchFilter.charCounts(library.rows).map((item) => {
      const face = this.look.faceOf(item.char);
      return '<button type="button" class="tbm-chip' + (this.filter.char === item.char ? " on" : "") + '" data-char="' + AccountHtml.esc(item.char) + '">'
        + (face ? '<img alt="" src="' + AccountHtml.esc(face) + '">' : "")
        + AccountHtml.esc(this.look.labelOf(item.char).name) + " <small>" + item.count + "</small></button>";
    }).join("");
  }

  private restart(): void {
    const library = this.library;
    if (!library) return;
    ++this.seq;
    this.picked = library.rows.filter((row) => this.filter.matches(row));
    this.shown = [];
    this.loadedRows = 0;
    this.parts.list.innerHTML = "";
    this.parts.more.hidden = true;
    if (!library.rows.length) { this.setMessage(TeamBattleMatchBrowser.EMPTY); return; }
    if (!this.picked.length) { this.setMessage(TeamBattleMatchBrowser.NO_MATCH); return; }
    this.setMessage(this.summaryText());
    this.showMore();
  }

  private summaryText(): string {
    const wins = this.picked.filter((row) => row.r === 1).length;
    const head = this.filter.active() ? "조건에 맞는 경기 " + this.picked.length + "개" : "전체 " + this.picked.length + "경기";
    return head + " · " + wins + "승 " + (this.picked.length - wins) + "패 · " + TeamBattleMatchBrowser.HINT;
  }

  private showMore(): void {
    const library = this.library;
    if (!library) return;
    const seq = this.seq;
    const start = this.loadedRows;
    const rows = this.picked.slice(start, start + TeamBattleMatchBrowser.PAGE);
    if (!rows.length) { this.parts.more.hidden = true; return; }
    this.parts.more.disabled = true;
    this.parts.more.textContent = TeamBattleMatchBrowser.LOADING;
    library.entries(rows).then((entries) => {
      if (seq !== this.seq) return;
      this.loadedRows += rows.length;
      this.shown = this.shown.concat(entries);
      this.parts.list.innerHTML = TeamBattleRecentBlock.listHtml(this.shown, (id) => this.look.labelOf(id), !!this.onReplay);
      this.paintMore();
    }).catch(() => { if (seq === this.seq) this.setMessage(TeamBattleMatchBrowser.FAILED); });
  }

  private paintMore(): void {
    const left = this.picked.length - this.loadedRows;
    this.parts.more.disabled = false;
    this.parts.more.hidden = left <= 0;
    this.parts.more.textContent = "더 보기 (" + left + "경기 남음)";
  }

  private static ensureStyle(): void {
    if (typeof document === "undefined" || document.getElementById(TeamBattleMatchBrowser.STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = TeamBattleMatchBrowser.STYLE_ID;
    style.textContent = TeamBattleMatchBrowser.STYLE;
    document.head.appendChild(style);
  }
}

class ReplayStore {
  static readonly HOST = "https://firebasestorage.googleapis.com/v0/b/";
  static readonly FOLDER = "replays/teambattle/";
  static readonly MIME = "application/gzip";

  constructor(private readonly bucket: string, private readonly token: () => Promise<string>) {}

  static current(): ReplayStore | null {
    const user = window.PORTAL_USER;
    return user ? ReplayStore.forToken(() => user.getToken()) : null;
  }

  static forToken(token: () => Promise<string>): ReplayStore | null {
    const config = window.PORTAL_CONFIG;
    return config && config.STORAGE_BUCKET ? new ReplayStore(config.STORAGE_BUCKET, token) : null;
  }

  static fileName(key: string): string {
    return ReplayStore.FOLDER + key + ".gz";
  }

  async upload(key: string, blob: Blob): Promise<void> {
    const url = ReplayStore.HOST + this.bucket + "/o?uploadType=media&name=" + encodeURIComponent(ReplayStore.fileName(key));
    const reply = await fetch(url, { method: "POST", headers: await this.headers({ "Content-Type": ReplayStore.MIME }), body: blob });
    if (!reply.ok) throw new Error("upload " + reply.status);
  }

  async download(key: string): Promise<Blob | null> {
    const reply = await fetch(this.objectUrl(key) + "?alt=media", { headers: await this.headers({}) });
    if (reply.status === 404) return null;
    if (!reply.ok) throw new Error("download " + reply.status);
    return reply.blob();
  }

  async remove(key: string): Promise<void> {
    const reply = await fetch(this.objectUrl(key), { method: "DELETE", headers: await this.headers({}) });
    if (!reply.ok && reply.status !== 404) throw new Error("remove " + reply.status);
  }

  private objectUrl(key: string): string {
    return ReplayStore.HOST + this.bucket + "/o/" + encodeURIComponent(ReplayStore.fileName(key));
  }

  private async headers(extra: Record<string, string>): Promise<Record<string, string>> {
    const token = await this.token();
    return Object.assign({ Authorization: "Firebase " + token }, extra);
  }
}
