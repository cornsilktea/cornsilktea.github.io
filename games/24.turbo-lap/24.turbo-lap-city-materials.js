"use strict";
class TurboSeoulMaterials {
    constructor(three, tex, common) {
        this.three = three;
        this.tex = tex;
        this.common = common;
        this.made = null;
        this.draw = {
            apartment: (c, w, h) => {
                c.fillStyle = "#EEECE6";
                c.fillRect(0, 0, w, h);
                const fh = h / 5;
                for (let f = 0; f < 5; f++) {
                    c.fillStyle = "#3F4E5E";
                    c.fillRect(6, f * fh + 8, w - 12, fh * 0.42);
                    c.fillStyle = "rgba(255,255,255,0.25)";
                    c.fillRect(6, f * fh + 8, w - 12, 2);
                    c.fillStyle = "#FAFAF7";
                    c.fillRect(6, f * fh + 8 + fh * 0.42, w - 12, 4);
                    c.fillStyle = "#D2CEC6";
                    c.fillRect(w / 2 - 3, f * fh, 6, fh);
                }
            },
            shop: (c, w, h) => {
                const names = ["카페", "편의점", "분식", "약국", "서점", "치킨", "안경", "은행", "김밥", "미용실", "꽃집", "베이커리", "문구", "떡볶이", "정육점", "세탁소", "피자", "부동산",
                    "휴대폰", "한의원", "태권도", "치과", "수학학원", "영어학원", "마트", "국밥", "커피", "사진관", "반찬가게", "네일", "헬스장", "짜장면", "만두", "돈까스", "횟집", "빵집"];
                const cols = ["#C0392B", "#1F6FB2", "#2E8B57", "#E67E22", "#6C3483", "#D35400", "#17A589", "#2C3E50", "#B7950B", "#E84393", "#0E6655", "#8E44AD"];
                const walls = ["#2A3440", "#4A3F35", "#D9D2C4", "#3A3A3A", "#6B5B4B", "#EFEBE3"];
                const font = (n, weight) => (weight || "bold") + " " + n + "px \"Nanum Gothic\", \"Malgun Gothic\", sans-serif";
                const pick = (a) => a[(Math.random() * a.length) | 0];
                for (let k = 0; k < 8; k++) {
                    const x = k * w / 8, sw = w / 8, name = pick(names), col = pick(cols), style = (Math.random() * 4) | 0, band = h * TurboRandom.between(0.22, 0.3);
                    c.fillStyle = pick(walls);
                    c.fillRect(x, 0, sw, h);
                    const g = c.createLinearGradient(0, band, 0, h);
                    g.addColorStop(0, pick(["#9FC3D8", "#B8D0DA", "#F3E3C0", "#C9D6CF"]));
                    g.addColorStop(1, pick(["#E9D8B0", "#D8C8A8", "#F7EEDD"]));
                    c.fillStyle = g;
                    c.fillRect(x + 4, band + 8, sw - 8, h - band - 10);
                    c.fillStyle = "rgba(40,50,60,0.6)";
                    const door = Math.random() < 0.5 ? sw * 0.3 : sw * 0.7;
                    c.fillRect(x + door, band + 8, 3, h - band - 10);
                    c.fillRect(x + 4, h - 26, sw - 8, 2);
                    for (let d = 0; d < 3; d++)
                        if (Math.random() < 0.6) {
                            c.fillStyle = pick(cols);
                            c.fillRect(x + 10 + d * 36 + TurboRandom.between(0, 8), h - 22 - TurboRandom.between(6, 24), TurboRandom.between(10, 22), TurboRandom.between(8, 16));
                        }
                    c.textAlign = "center";
                    c.textBaseline = "middle";
                    const fs = Math.round(Math.min(band * 0.62, (sw - 14) / Math.max(2, name.length) * 1.05));
                    if (style === 0) {
                        c.fillStyle = col;
                        c.fillRect(x + 2, 4, sw - 4, band);
                        c.fillStyle = "#FFFFFF";
                        c.font = font(fs);
                        c.fillText(name, x + sw / 2, 4 + band / 2);
                    }
                    else if (style === 1) {
                        c.fillStyle = "#FAFAF6";
                        c.fillRect(x + 2, 4, sw - 4, band);
                        c.fillStyle = col;
                        c.beginPath();
                        c.arc(x + 16, 4 + band / 2, band * 0.3, 0, Math.PI * 2);
                        c.fill();
                        c.font = font(Math.round(fs * 0.9));
                        c.fillText(name, x + sw / 2 + 8, 4 + band / 2);
                    }
                    else if (style === 2) {
                        const c2 = pick(["#FFFFFF", "#F4D03F", "#1B2631"]);
                        for (let s = 0; s < 8; s++) {
                            c.fillStyle = s % 2 ? col : c2;
                            c.fillRect(x + 2 + s * (sw - 4) / 8, 4 + band * 0.45, (sw - 4) / 8 + 0.5, band * 0.75);
                        }
                        c.fillStyle = "#1B2631";
                        c.fillRect(x + 2, 4, sw - 4, band * 0.45);
                        c.fillStyle = "#FFFFFF";
                        c.font = font(Math.round(band * 0.36));
                        c.fillText(name, x + sw / 2, 4 + band * 0.23);
                    }
                    else {
                        c.fillStyle = "#101216";
                        c.fillRect(x + 2, 4, sw - 4, band);
                        c.fillStyle = pick(["#FFD23F", "#FF5A4E", "#5CFF8A", "#7FD4FF"]);
                        c.font = font(fs);
                        c.fillText(name, x + sw / 2, 4 + band / 2);
                    }
                }
            },
            tiles: (c, w, h) => {
                for (let x = 0; x < w; x++) {
                    const f = (x % 16) / 16, v = Math.round(52 + Math.pow(Math.sin(Math.PI * f), 0.7) * 30);
                    c.fillStyle = "rgb(" + v + "," + (v + 3) + "," + (v + 8) + ")";
                    c.fillRect(x, 0, 1, h);
                }
                c.fillStyle = "rgba(0,0,0,0.35)";
                for (let y = 0; y < h; y += 32)
                    c.fillRect(0, y, w, 2);
            },
            rafters: (c, w, h) => {
                c.fillStyle = "#1E3B34";
                c.fillRect(0, 0, w, h);
                for (let x = 0; x < w; x += 8) {
                    c.fillStyle = "#2F7766";
                    c.fillRect(x + 1, 0, 6, h);
                    c.fillStyle = "#C0392B";
                    c.fillRect(x + 1, h - 6, 6, 6);
                    c.fillStyle = "#F4EEDC";
                    c.fillRect(x + 2, h - 5, 4, 2);
                }
            },
            dancheong: (c, w, h) => {
                c.fillStyle = "#2E7B67";
                c.fillRect(0, 0, w, h);
                c.fillStyle = "#1E4E8C";
                c.fillRect(0, 0, w, h * 0.16);
                c.fillRect(0, h * 0.84, w, h * 0.16);
                for (let i = 0; i < 4; i++) {
                    const x = (i + 0.5) * w / 4, y = h / 2;
                    [[h * 0.36, "#F4F1E8"], [h * 0.3, "#C0392B"], [h * 0.22, "#E9A23B"], [h * 0.14, "#F4F1E8"], [h * 0.08, "#2E7B67"]].forEach(([r, col]) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
                    c.strokeStyle = "#F4F1E8";
                    c.lineWidth = 2;
                    [-1, 1].forEach(sg => { c.beginPath(); c.moveTo(x + sg * h * 0.45, h * 0.2); c.lineTo(x + sg * w / 8, h * 0.5); c.lineTo(x + sg * h * 0.45, h * 0.8); c.stroke(); });
                }
            },
            bracket: (c, w, h) => {
                c.fillStyle = "#264F45";
                c.fillRect(0, 0, w, h);
                for (let x = 0; x < w; x += 32) {
                    c.fillStyle = "#2F7766";
                    c.fillRect(x + 4, h * 0.15, 24, h * 0.7);
                    c.fillStyle = "#C0392B";
                    c.fillRect(x + 10, h * 0.3, 12, h * 0.4);
                    c.fillStyle = "#F4F1E8";
                    c.fillRect(x + 4, h * 0.15, 24, 2);
                    c.fillRect(x + 4, h * 0.85 - 2, 24, 2);
                }
            },
            lattice: (c, w, h) => {
                c.fillStyle = "#8E2B22";
                c.fillRect(0, 0, w, h);
                c.fillStyle = "#EBE3CE";
                c.fillRect(10, 10, w - 20, h - 20);
                c.strokeStyle = "#7A2A1F";
                c.lineWidth = 3;
                for (let x = 10; x <= w - 10; x += (w - 20) / 6) {
                    c.beginPath();
                    c.moveTo(x, 10);
                    c.lineTo(x, h - 10);
                    c.stroke();
                }
                for (let y = 10; y <= h - 10; y += (h - 20) / 8) {
                    c.beginPath();
                    c.moveTo(10, y);
                    c.lineTo(w - 10, y);
                    c.stroke();
                }
            },
            gable: (c, w, h) => {
                c.fillStyle = "#7E2A22";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "#F0E7D2";
                c.lineWidth = 3;
                for (let x = 0; x < w; x += 16) {
                    c.beginPath();
                    c.moveTo(x, 0);
                    c.lineTo(x + 8, h);
                    c.stroke();
                    c.beginPath();
                    c.moveTo(x + 8, 0);
                    c.lineTo(x, h);
                    c.stroke();
                }
            },
            door: (c, w, h) => {
                c.fillStyle = "#7B2A20";
                c.fillRect(0, 0, w, h);
                c.fillStyle = "#5E1F18";
                for (let x = 0; x < w; x += w / 4)
                    c.fillRect(x, 0, 2, h);
                c.fillStyle = "#D9B35A";
                for (let y = 8; y < h; y += 16)
                    for (let x = 8; x < w; x += 16) {
                        c.beginPath();
                        c.arc(x, y, 2.5, 0, Math.PI * 2);
                        c.fill();
                    }
            },
            lotte: (c, w, h) => {
                const g = c.createLinearGradient(0, 0, w, 0);
                g.addColorStop(0, "#A6B9C8");
                g.addColorStop(0.5, "#DCE5EC");
                g.addColorStop(1, "#A6B9C8");
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                c.fillStyle = "rgba(246,249,251,0.85)";
                for (let x = 0; x < w; x += w / 16)
                    c.fillRect(x, 0, 2, h);
                c.fillStyle = "rgba(55,75,92,0.28)";
                for (let y = 0; y < h; y += h / 4)
                    c.fillRect(0, y, w, 2);
                c.fillStyle = "#3D4C58";
                c.fillRect(0, 0, 5, h);
            },
            diagrid: (c, w, h) => {
                c.fillStyle = "#000";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "#FFF";
                c.lineWidth = 7;
                for (let k = -2; k <= 2; k++) {
                    c.beginPath();
                    c.moveTo(k * w / 2, 0);
                    c.lineTo(k * w / 2 + w, h);
                    c.stroke();
                    c.beginPath();
                    c.moveTo(k * w / 2 + w, 0);
                    c.lineTo(k * w / 2, h);
                    c.stroke();
                }
                c.fillStyle = "#FFF";
                c.fillRect(0, 0, w, 6);
                c.fillRect(0, h / 2 - 3, w, 6);
            },
            gold: (c, w, h) => {
                c.fillStyle = "#C9963E";
                c.fillRect(0, 0, w, h);
                for (let i = 0; i < 128; i++) {
                    c.fillStyle = "rgba(255,232,170," + TurboRandom.between(0.05, 0.32).toFixed(2) + ")";
                    c.fillRect((i % 16) * w / 16, Math.floor(i / 16) * h / 8, w / 16, h / 8);
                }
                c.fillStyle = "#6E4E1C";
                for (let i = 0; i < 16; i++)
                    c.fillRect(i * w / 16, 0, 1, h);
                for (let i = 0; i < 8; i++)
                    c.fillRect(0, i * h / 8, w, 2);
            },
            windowBand: (c, w, h) => {
                const g = c.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, "#2C3E50");
                g.addColorStop(1, "#5E7C94");
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                c.fillStyle = "#E8ECEF";
                for (let x = 0; x < w; x += 16)
                    c.fillRect(x, 0, 2, h);
            },
            mast: (c, w, h) => { c.fillStyle = "#D23B2E"; c.fillRect(0, 0, w, h / 2); c.fillStyle = "#F2F2F2"; c.fillRect(0, h / 2, w, h / 2); }
        };
    }
    get() { return this.made || (this.made = this.make()); }
    make() {
        const std = (p) => new this.three.MeshStandardMaterial(p), T = {};
        ["apartment", "tiles", "rafters", "lattice", "gable", "door", "gold", "windowBand", "lotte"].forEach(k => { T[k] = this.tex.cityCanvas(256, 256, this.draw[k]); });
        const shops = [0, 1, 2, 3].map(() => this.tex.cityCanvas(1024, 160, this.draw.shop));
        T.tilesN = this.tex.heightNormal(128, 128, (x, y) => Math.pow(Math.sin(Math.PI * (x % 16) / 16), 0.7) - (y % 32 < 3 ? 0.4 : 0), 1.8);
        T.dancheong = this.tex.cityCanvas(256, 64, this.draw.dancheong);
        T.bracket = this.tex.cityCanvas(256, 64, this.draw.bracket);
        T.diagrid = this.tex.cityCanvas(128, 128, this.draw.diagrid, true);
        T.mast = this.tex.cityCanvas(8, 64, this.draw.mast);
        T.mast.repeat.set(1, 9);
        T.windowBand.repeat.set(12, 1);
        return {
            glass: this.tex.facadeMaterial({ map: this.common.real.get("facade_glass"), metalness: 0.5, roughness: 0.16 }, 24, 0x5E6266),
            office: this.tex.facadeMaterial({ map: this.common.real.get("facade_office"), normalMap: this.common.real.get("facade_officeN"), roughness: 0.8 }, 18, 0x6A6A68),
            concreteFacade: this.tex.facadeMaterial({ map: this.common.real.get("facade_concrete"), normalMap: this.common.real.get("facade_concreteN"), roughness: 0.75 }, 13, 0x707070),
            apartment: this.tex.facadeMaterial({ map: T.apartment, roughness: 0.85 }, 14, 0x7A7C80),
            shops: shops.map(t => this.tex.facadeMaterial({ map: t, roughness: 0.45, metalness: 0.1 }, 32, 0x55585C, 5)),
            brickFacade: this.tex.facadeMaterial({ map: this.common.real.get("facade_brick"), normalMap: this.common.real.get("facade_brickN"), roughness: 0.85 }, 14, 0x6E625A),
            stone: this.tex.facadeMaterial({ map: this.common.real.get("stone_block"), normalMap: this.common.real.get("stone_blockN"), color: 0xE6DED0, roughness: 0.92 }, 3.2, 0xB5AD9F),
            stoneLight: std({ color: 0xD9D3C5, roughness: 0.85 }),
            sidewalk: this.tex.worldUvMaterial({ map: this.common.real.get("paving"), normalMap: this.common.real.get("pavingN"), roughness: 0.9 }, 3, false),
            plaza: this.tex.worldUvMaterial({ map: this.common.real.get("plaza"), normalMap: this.common.real.get("plazaN"), roughness: 0.85 }, 4, false),
            pavement: this.tex.worldUvMaterial({ map: this.common.asphalt.map, normalMap: this.common.asphalt.normalMap, roughness: 0.95, color: new this.three.Color(1.5, 1.5, 1.5) }, 5, false),
            concrete: std({ color: 0xB9B6AE, roughness: 0.85, side: this.three.DoubleSide }),
            barrier: std({ map: this.common.real.get("concrete_light"), normalMap: this.common.real.get("concrete_lightN"), roughness: 0.85, side: this.three.DoubleSide }),
            deck: std({ color: 0x8E8C85, roughness: 0.9, side: this.three.DoubleSide }),
            steel: std({ color: 0x9AA3AC, metalness: 0.6, roughness: 0.4 }),
            arch: std({ color: 0xC4552F, metalness: 0.35, roughness: 0.38 }),
            towerWhite: std({ color: 0xF0EEE9, roughness: 0.45 }),
            towerGlass: std({ map: T.windowBand, metalness: 0.8, roughness: 0.1 }),
            darkGlass: std({ color: 0x22303C, metalness: 0.8, roughness: 0.1 }),
            mast: std({ map: T.mast, roughness: 0.5 }),
            beacon: std({ color: 0xFF3B30, emissive: 0xFF2A20, emissiveIntensity: 2 }),
            hill: this.tex.worldUvMaterial({ map: this.common.grass.map, normalMap: this.common.grass.normalMap, vertexColors: true, roughness: 1, color: new this.three.Color(1.5, 1.5, 1.5) }, 14, true),
            lotte: std({ map: T.lotte, color: 0xE8EFF4, metalness: 0.85, roughness: 0.08 }),
            lotteCrown: std({ color: 0xE3EAEF, metalness: 0.85, roughness: 0.12, alphaMap: T.diagrid, alphaTest: 0.5, side: this.three.DoubleSide }),
            gold: std({ map: T.gold, color: 0xFFE3A6, metalness: 1, roughness: 0.14 }),
            redWood: std({ color: 0x8E2B22, roughness: 0.62 }),
            lattice: std({ map: T.lattice, roughness: 0.8 }),
            dancheong: std({ map: T.dancheong, roughness: 0.7 }),
            bracket: std({ map: T.bracket, roughness: 0.7 }),
            bracketBlock: std({ color: 0x2F7766, roughness: 0.7 }),
            rafters: std({ map: T.rafters, roughness: 0.8, side: this.three.DoubleSide }),
            roof: std({ map: T.tiles, normalMap: T.tilesN, color: 0xB4BAC4, roughness: 0.82, envMapIntensity: 0.55, side: this.three.DoubleSide }),
            ridge: std({ color: 0xDCD6CA, roughness: 0.8 }),
            gable: std({ map: T.gable, roughness: 0.8, side: this.three.DoubleSide }),
            door: std({ map: T.door, roughness: 0.6, side: this.three.DoubleSide }),
            plaqueS: std({ map: this.tex.plaque("崇禮門", "#1C1A18", "#E9D9A6"), roughness: 0.5 }),
            plaqueG: std({ map: this.tex.plaque("光化門", "#101010", "#E8C66A"), roughness: 0.5 }),
            lamp: std({ color: 0x8C939B, metalness: 0.6, roughness: 0.4 }),
            yellow: std({ color: 0xE9B524, roughness: 0.6 }),
            water: std({ color: 0x2C5361, roughness: 0.05, metalness: 0.2, normalMap: this.tex.waterNormal(), normalScale: new this.three.Vector2(0.3, 0.3) })
        };
    }
}
class TurboHongKongMaterials {
    constructor(three, tex, common, seoul) {
        this.three = three;
        this.tex = tex;
        this.common = common;
        this.seoul = seoul;
        this.made = null;
        this.font = (n) => "bold " + n + "px \"Malgun Gothic\", \"Microsoft JhengHei\", \"Nanum Gothic\", sans-serif";
        this.draw = {
            shop: (c, w, h) => {
                const names = ["茶餐廳", "金行", "藥房", "麵家", "士多", "電器", "鐘錶", "餅店"], cols = ["#C0392B", "#C99A12", "#1E8449", "#B03A2E", "#1F618D", "#7D3C98", "#117A65", "#AF601A"];
                for (let k = 0; k < 8; k++) {
                    const x = k * w / 8, sw = w / 8, pick = k;
                    c.fillStyle = "#2B2F33";
                    c.fillRect(x, 0, sw, h);
                    const g = c.createLinearGradient(0, h * 0.34, 0, h);
                    g.addColorStop(0, "#F5E3BD");
                    g.addColorStop(1, "#B98E57");
                    c.fillStyle = g;
                    c.fillRect(x + 4, h * 0.36, sw - 8, h * 0.6);
                    c.fillStyle = "rgba(40,40,40,0.5)";
                    for (let y = h * 0.36; y < h * 0.52; y += 4)
                        c.fillRect(x + 4, y, sw - 8, 1.5);
                    c.fillStyle = cols[pick];
                    c.fillRect(x + 2, 4, sw - 4, h * 0.28);
                    c.fillStyle = "#FFF6D8";
                    c.font = this.font(Math.round(h * 0.2));
                    c.textAlign = "center";
                    c.textBaseline = "middle";
                    c.fillText(names[pick], x + sw / 2, 4 + h * 0.14);
                }
            },
            neon: (c, w, h) => {
                c.fillStyle = "#101014";
                c.fillRect(0, 0, w, h);
                const panel = (x, y, pw, ph, bg, glow) => {
                    c.fillStyle = bg;
                    c.fillRect(x + 5, y + 5, pw - 10, ph - 10);
                    c.shadowColor = glow;
                    c.shadowBlur = 16;
                    c.strokeStyle = glow;
                    c.lineWidth = 7;
                    c.strokeRect(x + 15, y + 15, pw - 30, ph - 30);
                    c.shadowBlur = 0;
                    c.lineWidth = 2;
                    c.strokeStyle = "rgba(255,255,255,0.85)";
                    c.strokeRect(x + 15, y + 15, pw - 30, ph - 30);
                };
                const glowText = (t, x, y, size, glow) => {
                    c.font = this.font(size);
                    c.textAlign = "center";
                    c.textBaseline = "middle";
                    c.shadowColor = glow;
                    c.shadowBlur = 22;
                    c.fillStyle = glow;
                    c.fillText(t, x, y);
                    c.shadowBlur = 0;
                    c.fillStyle = "rgba(255,255,255,0.55)";
                    c.fillText(t, x, y);
                };
                [["金行", "#FFD34D", "#7A1414"], ["大藥房", "#5CFF8A", "#0C3526"], ["茶餐廳", "#FF6B9A", "#2A0C22"], ["找換店", "#7FD4FF", "#0C2032"]].forEach(([t, glow, bg], k) => {
                    const x = k * 128;
                    panel(x, 0, 128, 512, bg, glow);
                    const chars = [...t], step = 440 / chars.length;
                    chars.forEach((ch, i) => glowText(ch, x + 64, 36 + step * (i + 0.5), 84, glow));
                });
                [["海鮮酒家", "#FF5A4E", "#2B0B0B"], ["雲吞麵", "#FFE066", "#3A1020"], ["珠寶鐘錶", "#FF9BE8", "#23102E"], ["電器行", "#6CF0FF", "#0B2230"]].forEach(([t, glow, bg], k) => {
                    const y = k * 128;
                    panel(512, y, 512, 128, bg, glow);
                    glowText(t, 768, y + 66, 76, glow);
                });
            },
            hsbc: (c, w, h) => {
                const g = c.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, "#6F7F8C");
                g.addColorStop(1, "#AAB7C1");
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                c.fillStyle = "rgba(232,236,240,0.75)";
                for (let y = 0; y < h; y += 16)
                    c.fillRect(0, y, w, 4);
                c.fillStyle = "rgba(60,64,68,0.6)";
                for (let x = 0; x < w; x += 32)
                    c.fillRect(x, 0, 3, h);
            },
            truss: (c, w, h) => {
                c.fillStyle = "#4F555B";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "#C9CED3";
                c.lineWidth = 14;
                c.beginPath();
                c.moveTo(0, h);
                c.lineTo(w / 2, 0);
                c.lineTo(w, h);
                c.stroke();
                c.fillStyle = "#C9CED3";
                c.fillRect(0, 0, w, 14);
                c.fillRect(0, h - 14, w, 14);
            },
            jardine: (c, w, h) => {
                c.fillStyle = "#C8CCD0";
                c.fillRect(0, 0, w, h);
                for (let i = 0; i < 400; i++) {
                    c.fillStyle = "rgba(255,255,255," + TurboRandom.between(0, 0.15).toFixed(2) + ")";
                    c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), 3, 3);
                }
                for (let y = 0; y < 4; y++)
                    for (let x = 0; x < 4; x++) {
                        const cx = x * 64 + 32, cy = y * 64 + 32, g = c.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 20);
                        g.addColorStop(0, "#7C93A6");
                        g.addColorStop(1, "#243240");
                        c.fillStyle = g;
                        c.beginPath();
                        c.arc(cx, cy, 20, 0, Math.PI * 2);
                        c.fill();
                        c.strokeStyle = "rgba(255,255,255,0.6)";
                        c.lineWidth = 3;
                        c.stroke();
                    }
                c.fillStyle = "rgba(0,0,0,0.12)";
                for (let k = 0; k < 4; k++) {
                    c.fillRect(k * 64, 0, 2, h);
                    c.fillRect(0, k * 64, w, 2);
                }
            },
            grid: (c, w, h) => {
                c.fillStyle = "#3E4A55";
                c.fillRect(0, 0, w, h);
                for (let y = 0; y < h; y += 16)
                    for (let x = 0; x < w; x += 16) {
                        c.fillStyle = "rgba(190,210,225," + TurboRandom.between(0.05, 0.3).toFixed(2) + ")";
                        c.fillRect(x, y, 16, 16);
                    }
                c.fillStyle = "#B9C2CA";
                for (let x = 0; x < w; x += 16)
                    c.fillRect(x, 0, 2, h);
                for (let y = 0; y < h; y += 16)
                    c.fillRect(0, y, w, 2);
            },
            colonial: (c, w, h) => {
                c.fillStyle = "#EFE5CE";
                c.fillRect(0, 0, w, h);
                const fh = h / 3, bw = w / 3;
                for (let f = 0; f < 3; f++) {
                    c.fillStyle = "#D9CCB0";
                    c.fillRect(0, f * fh + fh - 8, w, 8);
                    for (let b = 0; b < 3; b++) {
                        const x = b * bw + bw * 0.3, y = f * fh + fh * 0.22, ww = bw * 0.4, wh = fh * 0.55;
                        c.fillStyle = "#8A6A4A";
                        c.beginPath();
                        c.moveTo(x - 4, y + wh + 4);
                        c.lineTo(x - 4, y + ww / 2);
                        c.arc(x + ww / 2, y + ww / 2, ww / 2 + 4, Math.PI, 0);
                        c.lineTo(x + ww + 4, y + wh + 4);
                        c.fill();
                        c.fillStyle = "#35424C";
                        c.beginPath();
                        c.moveTo(x, y + wh);
                        c.lineTo(x, y + ww / 2);
                        c.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0);
                        c.lineTo(x + ww, y + wh);
                        c.fill();
                        c.fillStyle = "#EFE5CE";
                        c.fillRect(x + ww / 2 - 1.5, y, 3, wh);
                    }
                }
            },
            clock: (c, w, h) => {
                c.fillStyle = "#E9E1CF";
                c.fillRect(0, 0, w, h);
                c.fillStyle = "#FBFAF5";
                c.beginPath();
                c.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
                c.fill();
                c.strokeStyle = "#2B2B2B";
                c.lineWidth = 7;
                c.stroke();
                for (let k = 0; k < 12; k++) {
                    const a = k / 12 * Math.PI * 2;
                    c.lineWidth = k % 3 ? 4 : 9;
                    c.beginPath();
                    c.moveTo(w / 2 + Math.sin(a) * w * 0.34, h / 2 - Math.cos(a) * w * 0.34);
                    c.lineTo(w / 2 + Math.sin(a) * w * 0.41, h / 2 - Math.cos(a) * w * 0.41);
                    c.stroke();
                }
                c.lineCap = "round";
                c.lineWidth = 11;
                c.beginPath();
                c.moveTo(w / 2, h / 2);
                c.lineTo(w / 2 + Math.sin(-1.1) * w * 0.22, h / 2 - Math.cos(-1.1) * w * 0.22);
                c.stroke();
                c.lineWidth = 7;
                c.beginPath();
                c.moveTo(w / 2, h / 2);
                c.lineTo(w / 2 + Math.sin(1.05) * w * 0.34, h / 2 - Math.cos(1.05) * w * 0.34);
                c.stroke();
            },
            pinkTile: (c, w, h) => {
                c.fillStyle = "#E3B9A8";
                c.fillRect(0, 0, w, h);
                for (let y = 0; y < h; y += 32)
                    for (let x = 0; x < w; x += 32) {
                        c.fillStyle = "rgba(255,240,230," + TurboRandom.between(0, 0.18).toFixed(2) + ")";
                        c.fillRect(x, y, 32, 32);
                    }
                c.fillStyle = "rgba(150,100,88,0.55)";
                for (let k = 0; k < w; k += 32) {
                    c.fillRect(k, 0, 2, h);
                    c.fillRect(0, k, w, 2);
                }
            },
            domeTile: (c, w, h) => {
                c.fillStyle = "#EEE8DA";
                c.fillRect(0, 0, w, h);
                for (let y = 0; y < h; y += 32)
                    for (let x = 0; x < w; x += 32) {
                        c.fillStyle = "rgba(200,190,170," + TurboRandom.between(0, 0.2).toFixed(2) + ")";
                        c.fillRect(x, y, 32, 32);
                    }
                c.fillStyle = "#CFC5B0";
                for (let k = 0; k < w; k += 32) {
                    c.fillRect(k, 0, 2, h);
                    c.fillRect(0, k, w, 2);
                }
            },
            ferryWin: (c, w, h) => {
                c.fillStyle = "#F3F3EE";
                c.fillRect(0, 0, w, h);
                for (let k = 0; k < 4; k++) {
                    c.fillStyle = "#1E6B3C";
                    c.fillRect(k * 64 + 5, 26, 54, 58);
                    c.fillStyle = "#2F3C44";
                    c.fillRect(k * 64 + 8, 29, 48, 52);
                    c.fillStyle = "rgba(255,255,255,0.25)";
                    c.fillRect(k * 64 + 8, 29, 48, 8);
                }
                c.fillStyle = "#1E6B3C";
                c.fillRect(0, h - 12, w, 12);
            },
            sail: (c, w, h) => {
                c.fillStyle = "#A5352A";
                c.fillRect(0, 0, w, h);
                for (let i = 0; i < 300; i++) {
                    c.fillStyle = "rgba(60,10,5," + TurboRandom.between(0, 0.12).toFixed(2) + ")";
                    c.fillRect(TurboRandom.between(0, w), TurboRandom.between(0, h), 4, 4);
                }
                c.fillStyle = "#4B1A12";
                for (let y = 0; y < h; y += 32)
                    c.fillRect(0, y, w, 4);
            }
        };
        this.lit = {
            grid: (c, w, h) => { this.tex.litCells(c, 16, 16, w, h, (x, y, cw, ch) => [x + 2, y + 2, cw - 3, ch - 3], 0.55, TurboHongKongMaterials.COOL.concat(TurboHongKongMaterials.WARM), 0.8); },
            hsbc: (c, w, h) => { this.tex.litCells(c, 8, 16, w, h, (x, y, cw, ch) => [x + 3, y + 5, cw - 5, ch - 7], 0.8, TurboHongKongMaterials.COOL, 0.7); },
            jardine: (c, w, h) => {
                c.fillStyle = "#000";
                c.fillRect(0, 0, w, h);
                for (let y = 0; y < 4; y++)
                    for (let x = 0; x < 4; x++)
                        if (Math.random() < 0.65) {
                            c.fillStyle = this.tex.litColor(TurboHongKongMaterials.WARM);
                            c.beginPath();
                            c.arc(x * 64 + 32, y * 64 + 32, 18, 0, Math.PI * 2);
                            c.fill();
                        }
            },
            colonial: (c, w, h) => {
                c.fillStyle = "#000";
                c.fillRect(0, 0, w, h);
                const fh = h / 3, bw = w / 3;
                for (let f = 0; f < 3; f++)
                    for (let b = 0; b < 3; b++) {
                        if (Math.random() > 0.8)
                            continue;
                        const x = b * bw + bw * 0.3, y = f * fh + fh * 0.22, ww = bw * 0.4, wh = fh * 0.55;
                        c.fillStyle = this.tex.litColor(TurboHongKongMaterials.WARM);
                        c.beginPath();
                        c.moveTo(x, y + wh);
                        c.lineTo(x, y + ww / 2);
                        c.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0);
                        c.lineTo(x + ww, y + wh);
                        c.fill();
                    }
                c.fillStyle = "#6A5A3A";
                for (let f = 0; f < 3; f++)
                    c.fillRect(0, f * fh + fh - 8, w, 8);
            },
            ferryWin: (c, w, h) => { c.fillStyle = "#000"; c.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) {
                c.fillStyle = this.tex.litColor(TurboHongKongMaterials.WARM);
                c.fillRect(k * 64 + 8, 29, 48, 52);
            } },
            clock: (c, w, h) => { c.fillStyle = "#000"; c.fillRect(0, 0, w, h); c.fillStyle = "#FFF6DA"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.43, 0, Math.PI * 2); c.fill(); },
            shop: (c, w, h) => {
                const cols = ["#FF4A3D", "#FFC21A", "#2EE07A", "#FF5A4A", "#3DA0FF", "#C06CFF", "#2EE0C0", "#FF9A3D"], names = ["茶餐廳", "金行", "藥房", "麵家", "士多", "電器", "鐘錶", "餅店"];
                c.fillStyle = "#000";
                c.fillRect(0, 0, w, h);
                for (let k = 0; k < 8; k++) {
                    const x = k * w / 8, sw = w / 8;
                    c.fillStyle = this.tex.litColor(TurboHongKongMaterials.WARM);
                    c.fillRect(x + 4, h * 0.36, sw - 8, h * 0.6);
                    c.fillStyle = cols[k];
                    c.fillRect(x + 2, 4, sw - 4, h * 0.28);
                    c.fillStyle = "#FFFFFF";
                    c.font = this.font(Math.round(h * 0.2));
                    c.textAlign = "center";
                    c.textBaseline = "middle";
                    c.fillText(names[k], x + sw / 2, 4 + h * 0.14);
                }
            },
            pool: (c, w, h) => {
                const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
                g.addColorStop(0, "rgba(255,255,255,1)");
                g.addColorStop(0.45, "rgba(255,255,255,0.45)");
                g.addColorStop(1, "rgba(255,255,255,0)");
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
            },
            streak: (c, w, h) => {
                for (let y = 0; y < h; y++) {
                    const a = Math.pow(1 - y / h, 1.6);
                    const g = c.createLinearGradient(0, 0, w, 0);
                    g.addColorStop(0, "rgba(255,255,255,0)");
                    g.addColorStop(0.5, "rgba(255,255,255," + a.toFixed(3) + ")");
                    g.addColorStop(1, "rgba(255,255,255,0)");
                    c.fillStyle = g;
                    c.fillRect(0, y, w, 1);
                }
                for (let y = 0; y < h; y += 3) {
                    c.fillStyle = "rgba(0,0,0," + TurboRandom.between(0, 0.7).toFixed(2) + ")";
                    c.fillRect(0, y, w, 1 + (Math.random() * 2 | 0));
                }
            }
        };
    }
    get() { return this.made || (this.made = this.make()); }
    make() {
        const std = (p) => new this.three.MeshStandardMaterial(p), T = {}, L = {}, S0 = this.seoul.get();
        ["grid", "hsbc", "jardine", "colonial", "ferryWin", "clock"].forEach(k => { L[k] = this.tex.cityCanvas(256, 256, this.lit[k]); });
        L.shop = this.tex.cityCanvas(1024, 144, this.lit.shop);
        const pool = this.tex.cityCanvas(128, 128, this.lit.pool), streak = this.tex.cityCanvas(64, 256, this.lit.streak);
        const photo = (k, glow, p) => Object.assign({ map: this.common.real.get("landmark_" + k), emissiveMap: this.common.real.get("landmark_" + k), emissive: 0xFFFFFF, emissiveIntensity: glow }, p);
        const nightPhoto = (k) => ({ map: this.common.real.get(k), emissiveMap: this.common.real.get(k + "E"), emissive: 0xFFFFFF, emissiveIntensity: 0.85, roughness: 0.8 });
        const lit = (p, map, k) => Object.assign(p, { emissiveMap: map, emissive: 0xFFFFFF, emissiveIntensity: (k || 1) * 0.55 });
        ["hsbc", "truss", "jardine", "grid", "colonial", "clock", "pinkTile", "domeTile", "ferryWin", "sail"].forEach(k => { T[k] = this.tex.cityCanvas(256, 256, this.draw[k]); });
        T.shop = this.tex.cityCanvas(1024, 144, this.draw.shop);
        T.neon = this.tex.cityCanvas(1024, 512, this.draw.neon);
        T.jardineN = this.tex.heightNormal(128, 128, (x, y) => { const d = Math.hypot((x % 32) - 16, (y % 32) - 16); return d < 10 ? 0 : d < 12 ? 1 : 0.55; }, 2.4);
        T.pinkTile.repeat.set(1 / 6, 1 / 6);
        T.domeTile.repeat.set(14, 5);
        T.sail.repeat.set(0.1, 0.1);
        return Object.assign({}, S0, {
            resi: this.tex.unlitWhenFar(this.tex.facadeMaterial(nightPhoto("night_dense"), 40, 0x3A3A3C)),
            monster: this.tex.unlitWhenFar(this.tex.facadeMaterial(nightPhoto("night_brown"), 55, 0x3A3836)),
            glass: this.tex.unlitWhenFar(this.tex.facadeMaterial(nightPhoto("night_blinds"), 34, 0x2E3238)),
            office: this.tex.unlitWhenFar(this.tex.facadeMaterial(nightPhoto("night_grid"), 48, 0x34343A)),
            hkShop: this.tex.unlitWhenFar(this.tex.facadeMaterial(lit({ map: T.shop, roughness: 0.5, metalness: 0.1 }, L.shop, 0.9), 30, 0x55585C, 5)),
            ifc: this.tex.facadeMaterial(photo("ifc", 0.8, { metalness: 0.4, roughness: 0.3 }), 18, 0xDDE3E8, 46),
            crownLit: std({ color: 0xF4F8FF, emissive: 0xE8F2FF, emissiveIntensity: 0.75, roughness: 0.4 }),
            oieFacade: this.tex.facadeMaterial(Object.assign(nightPhoto("night_grid"), { color: 0x8FB4E8, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 }), 40, 0x1E2632, 48),
            centerFacade: this.tex.facadeMaterial(Object.assign(nightPhoto("night_grid"), { color: 0x5A6070, emissiveIntensity: 0.3 }), 36, 0x1A1C22, 44),
            centerNeon: new this.three.MeshBasicMaterial({ color: 0xFFFFFF }),
            cpFacade: this.tex.facadeMaterial(Object.assign(nightPhoto("night_blinds"), { color: 0xE8C890, emissiveIntensity: 0.55 }), 30, 0x2E2A24, 34),
            cpBands: [0, 1, 2, 3].map(() => new this.three.MeshBasicMaterial({ color: 0xFFFFFF })),
            cpCrown: std({ color: 0x3A3020, emissive: 0xFFC860, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.3 }),
            mastRing: new this.three.MeshBasicMaterial({ color: 0xC060FF }),
            icc: this.tex.facadeMaterial(Object.assign(nightPhoto("night_blinds"), { color: 0x9FB8D0, emissiveIntensity: 0.75, metalness: 0.5, roughness: 0.2 }), 36, 0x202830, 40),
            iccEdge: new this.three.MeshBasicMaterial({ color: 0xBFE2FF }),
            boc: std(photo("boc", 1.0, { metalness: 0.4, roughness: 0.25 })),
            ckcPhoto: this.tex.facadeMaterial(photo("ckc", 0.9, { roughness: 0.4 }), 44, 0x2A2E34, 180),
            vdPhoto: this.tex.facadeMaterial(photo("vd", 0.9, { roughness: 0.4 }), 44, 0x2A2E34, 100),
            ninaPhoto: this.tex.facadeMaterial(Object.assign(nightPhoto("night_grid"), { color: 0xC8D0D8, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 }), 40, 0x2A2E34, 48),
            hsbc: this.tex.facadeMaterial(lit({ map: T.hsbc, metalness: 0.5, roughness: 0.3 }, L.hsbc), 16, 0x6A6E72),
            truss: std({ map: T.truss, metalness: 0.6, roughness: 0.4, emissive: 0x405060, emissiveIntensity: 0.6 }),
            jardine: this.tex.facadeMaterial(lit({ map: T.jardine, normalMap: T.jardineN, metalness: 0.6, roughness: 0.3 }, L.jardine), 12, 0x8C9096),
            grid: this.tex.facadeMaterial(lit({ map: T.grid, metalness: 0.6, roughness: 0.2 }, L.grid), 10, 0x4A5058),
            colonial: this.tex.facadeMaterial(lit({ map: T.colonial, roughness: 0.8 }, L.colonial), 10, 0x4E6B55),
            brick: this.tex.facadeMaterial({ map: this.common.real.get("brick"), normalMap: this.common.real.get("brickN"), roughness: 0.9, emissive: 0x6A3420, emissiveIntensity: 0.55 }, 3, 0xB0B0A8),
            clock: std(lit({ map: T.clock, roughness: 0.5 }, L.clock, 1.3)),
            lampHead: std({ color: 0xFFF1D0, emissive: 0xFFD9A0, emissiveIntensity: 3 }),
            lightPool: new this.three.MeshBasicMaterial({ map: pool, color: 0x5E4630, transparent: true, blending: this.three.AdditiveBlending, depthWrite: false }),
            streak: [0xFFB347, 0xE8F0FF, 0x4FE3FF, 0xFF4FD8, 0x8CFF6A].map(c => new this.three.MeshBasicMaterial({ map: streak, color: c, transparent: true, opacity: 0.8, blending: this.three.AdditiveBlending, depthWrite: false })),
            bridgeLit: std({ color: 0xC9D2DC, roughness: 0.6, emissive: 0x7F9CC0, emissiveIntensity: 0.55 }),
            cable: std({ color: 0xE8EEF4, metalness: 0.5, roughness: 0.4, emissive: 0xFFF4DC, emissiveIntensity: 0.6 }),
            escFloor: std({ color: 0x9A9A96, roughness: 0.85, side: this.three.DoubleSide }),
            escTread: std({ map: this.escalatorTreadTexture(), metalness: 0.7, roughness: 0.4, side: this.three.DoubleSide }),
            handrail: std({ color: 0x141518, roughness: 0.45, side: this.three.DoubleSide }),
            bridgeTruss: std({ map: this.bridgeTrussTexture(), alphaTest: 0.5, metalness: 0.6, roughness: 0.4, side: this.three.DoubleSide, emissive: 0x6F8AA8, emissiveIntensity: 0.35 }),
            steelDeck: std({ color: 0x5A6470, metalness: 0.6, roughness: 0.45, side: this.three.DoubleSide }),
            bridgeLight: new this.three.MeshBasicMaterial({ color: 0xBFE6FF, side: this.three.DoubleSide }),
            goldLine: new this.three.MeshBasicMaterial({ color: 0xFFB866 }),
            escRoof: std({ color: 0x3C4450, metalness: 0.6, roughness: 0.4, side: this.three.DoubleSide }),
            escSteps: std({ color: 0x7A8088, metalness: 0.7, roughness: 0.35, side: this.three.DoubleSide, emissive: 0x20303A, emissiveIntensity: 0.6 }),
            escLanding: [false, true].map(flip => { const t = this.escalatorLandingTexture(); if (flip) {
                t.repeat.set(1, -1);
                t.offset.set(0, 1);
            } return std({ map: t, metalness: 0.7, roughness: 0.35, side: this.three.DoubleSide }); }),
            escLight: new this.three.MeshBasicMaterial({ color: 0xEAF6FF, side: this.three.DoubleSide }),
            escGlass: std({ color: 0xCFE6EE, transparent: true, opacity: 0.16, emissive: 0x3A6E88, emissiveIntensity: 0.25, side: this.three.DoubleSide, depthWrite: false }),
            greenLine: new this.three.MeshBasicMaterial({ color: 0x4CFF7A }),
            redLight: new this.three.MeshBasicMaterial({ color: 0xFF2A20 }),
            peakLit: std({ color: 0xCFCBC2, roughness: 0.55, metalness: 0.2, emissive: 0x4A3F30, emissiveIntensity: 0.35, side: this.three.DoubleSide }),
            peakRim: new this.three.MeshBasicMaterial({ color: 0xE8C890 }),
            beam: [0xFFFFFF, 0x7FE8FF, 0xB07CFF, 0x7CFF9E].map(c => new this.three.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: 0.16, blending: this.three.AdditiveBlending, depthWrite: false, side: this.three.DoubleSide })),
            pinkTile: std({ map: T.pinkTile, roughness: 0.7 }),
            domeTile: std({ map: T.domeTile, roughness: 0.6 }),
            roofMetal: std({ color: 0xD4D8DC, metalness: 0.7, roughness: 0.35, side: this.three.DoubleSide }),
            copper: std({ color: 0x6FA38C, metalness: 0.5, roughness: 0.5 }),
            ferryGreen: std({ color: 0x1E6B3C, roughness: 0.6 }),
            white: std({ color: 0xF2F2EE, roughness: 0.5 }),
            ferryWin: std(lit({ map: T.ferryWin, roughness: 0.5 }, L.ferryWin)),
            wood: std({ color: 0x5A3A22, roughness: 0.8 }),
            sail: std({ map: T.sail, roughness: 0.9, side: this.three.DoubleSide, emissive: 0x6A1A10, emissiveIntensity: 0.8 }),
            neon: std({ map: T.neon, emissiveMap: T.neon, emissive: 0xFFFFFF, emissiveIntensity: 1.5, roughness: 0.45 }),
            wheel: std({ color: 0xF0F2F3, metalness: 0.5, roughness: 0.3, emissive: 0xBFE0FF, emissiveIntensity: 1.2 }),
            capsule: std({ color: 0xBFE3F2, transparent: true, opacity: 0.8, metalness: 0.3, roughness: 0.05, emissive: 0xFF6FD8, emissiveIntensity: 1.4 })
        });
    }
    bridgeTrussTexture() {
        return this.tex.cityCanvas(128, 256, (c, w, h) => {
            c.clearRect(0, 0, w, h);
            c.fillStyle = "#C9D3DD";
            c.strokeStyle = "#C9D3DD";
            c.fillRect(0, 0, 14, h);
            c.fillRect(w - 14, 0, 14, h);
            c.fillRect(0, 0, w, 10);
            c.lineWidth = 12;
            c.beginPath();
            c.moveTo(7, 5);
            c.lineTo(w - 7, h - 5);
            c.stroke();
        });
    }
    escalatorSignTexture() {
        return this.tex.cityCanvas(512, 64, (c, w, h) => {
            c.fillStyle = "#0E2A1E";
            c.fillRect(0, 0, w, h);
            c.fillStyle = "#FFFFFF";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = this.font(30);
            c.fillText("中環至半山自動扶梯", w * 0.36, h / 2);
            c.font = "bold 18px \"Nanum Gothic\", \"Malgun Gothic\", sans-serif";
            c.fillText("MID-LEVELS ESCALATOR", w * 0.82, h / 2);
        });
    }
    escalatorTreadTexture() {
        return this.tex.cityCanvas(128, 128, (c, w, h) => {
            c.fillStyle = "#2E3238";
            c.fillRect(0, 0, w, h);
            for (let x = 3; x < w - 6; x += 5) {
                c.fillStyle = "#737A83";
                c.fillRect(x, 0, 2, h - 14);
            }
            c.fillStyle = "#F2C230";
            c.fillRect(0, 0, 7, h);
            c.fillRect(w - 7, 0, 7, h);
            c.fillRect(0, h - 10, w, 10);
            c.fillStyle = "#121418";
            c.fillRect(0, h - 14, w, 4);
        });
    }
    escalatorLandingTexture() {
        return this.tex.cityCanvas(128, 128, (c, w, h) => {
            c.fillStyle = "#8C939B";
            c.fillRect(0, 0, w, h);
            for (let x = 2; x < w; x += 6) {
                c.fillStyle = "#5E656D";
                c.fillRect(x, 12, 2, h - 12);
            }
            c.fillStyle = "#F2C230";
            c.fillRect(0, 0, w, 9);
            c.fillStyle = "#121418";
            c.fillRect(0, 9, w, 3);
        });
    }
}
TurboHongKongMaterials.WARM = ["#FFD9A0", "#FFE7C0", "#FFC98A", "#FFF3DE"];
TurboHongKongMaterials.COOL = ["#DDEBFF", "#FFFFFF", "#CFE3FF", "#EAF4FF"];
class TurboSingaporeMaterials {
    constructor(three, tex, common, seoul) {
        this.three = three;
        this.tex = tex;
        this.common = common;
        this.seoul = seoul;
        this.made = null;
        this.draw = {
            mbs: (c, w, h) => {
                const g = c.createLinearGradient(0, 0, w, h);
                g.addColorStop(0, "#7F98A9");
                g.addColorStop(1, "#B8C9D4");
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                for (let y = 0; y < h; y += 16)
                    for (let x = 0; x < w; x += 32) {
                        c.fillStyle = "rgba(255,255,255," + TurboRandom.between(0, 0.14).toFixed(2) + ")";
                        c.fillRect(x, y, 32, 16);
                    }
                c.fillStyle = "#DDE3E7";
                for (let x = 0; x < w; x += 32)
                    c.fillRect(x, 0, 2, h);
                c.fillStyle = "#F0F2F3";
                for (let y = 0; y < h; y += 64)
                    c.fillRect(0, y, w, 6);
            },
            hdb: (c, w, h) => {
                c.fillStyle = "#F4F1EA";
                c.fillRect(0, 0, w, h);
                for (let f = 0; f < 4; f++) {
                    const y = f * 64;
                    c.fillStyle = "#E0DBCF";
                    c.fillRect(0, y, w, 9);
                    for (let k = 0; k < 3; k++) {
                        c.fillStyle = "#C9C3B6";
                        c.fillRect(24 + k * 76, y + 18, 58, 34);
                        c.fillStyle = "#46525C";
                        c.fillRect(27 + k * 76, y + 21, 52, 28);
                        c.fillStyle = "#E8E4DA";
                        c.fillRect(27 + k * 76 + 25, y + 21, 2, 28);
                    }
                    c.fillStyle = "rgba(120,110,100,0.25)";
                    c.fillRect(0, y + 56, w, 3);
                }
                c.fillStyle = "#D6CFC1";
                c.fillRect(0, 0, 14, h);
            },
            supertree: (c, w, h) => {
                c.fillStyle = "#3B2B45";
                c.fillRect(0, 0, w, h);
                const cols = ["#5E8F3E", "#7FAF4A", "#9B59B6", "#C77DD1", "#E08BB5", "#4E7F36", "#A6C85A"];
                for (let i = 0; i < 1800; i++) {
                    c.fillStyle = cols[(Math.random() * cols.length) | 0];
                    c.beginPath();
                    c.arc(TurboRandom.between(0, w), TurboRandom.between(0, h), TurboRandom.between(1.5, 4.5), 0, Math.PI * 2);
                    c.fill();
                }
            },
            petal: (c, w, h) => {
                c.fillStyle = "#F5F5F2";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "rgba(170,170,160,0.45)";
                c.lineWidth = 1;
                for (let k = 0; k < w; k += 32) {
                    c.beginPath();
                    c.moveTo(k, 0);
                    c.lineTo(k, h);
                    c.stroke();
                    c.beginPath();
                    c.moveTo(0, k);
                    c.lineTo(w, k);
                    c.stroke();
                }
            },
            flower: (c, w, h) => {
                c.fillStyle = "#4F7F36";
                c.fillRect(0, 0, w, h);
                const cols = ["#E8364F", "#F25CA2", "#FFD23F", "#FF8C2B", "#FFFFFF", "#B45CE6"];
                for (let i = 0; i < 1400; i++) {
                    c.fillStyle = cols[(Math.random() * cols.length) | 0];
                    c.beginPath();
                    c.arc(TurboRandom.between(0, w), TurboRandom.between(0, h), TurboRandom.between(1.5, 3.5), 0, Math.PI * 2);
                    c.fill();
                }
            },
            scale: (c, w, h) => {
                c.fillStyle = "#ECE8E0";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "#C8C2B6";
                c.lineWidth = 2;
                for (let y = 0, r = 0; y < h + 16; y += 12, r++)
                    for (let x = (r % 2) * 8; x < w + 16; x += 16) {
                        c.beginPath();
                        c.arc(x, y, 8, 0, Math.PI);
                        c.stroke();
                    }
            },
            domeGlass: (c, w, h) => {
                c.clearRect(0, 0, w, h);
                c.fillStyle = "rgba(205,232,242,0.26)";
                c.fillRect(0, 0, w, h);
                c.strokeStyle = "rgba(244,247,248,1)";
                c.lineWidth = 4;
                for (let k = -w; k <= w * 2; k += 64) {
                    c.beginPath();
                    c.moveTo(k, 0);
                    c.lineTo(k + h, h);
                    c.stroke();
                    c.beginPath();
                    c.moveTo(k, h);
                    c.lineTo(k + h, 0);
                    c.stroke();
                }
            },
            canopy: (c, w, h) => {
                c.clearRect(0, 0, w, h);
                c.strokeStyle = "#FFFFFF";
                c.lineWidth = 6;
                for (let k = 0; k <= w; k += 32) {
                    c.beginPath();
                    c.moveTo(k, 0);
                    c.lineTo(k, h);
                    c.stroke();
                    c.beginPath();
                    c.moveTo(0, k);
                    c.lineTo(w, k);
                    c.stroke();
                }
            },
            flag: (c, w, h) => {
                c.fillStyle = "#EF3340";
                c.fillRect(0, 0, w, h / 2);
                c.fillStyle = "#FFFFFF";
                c.fillRect(0, h / 2, w, h / 2);
                c.beginPath();
                c.arc(52, 32, 22, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = "#EF3340";
                c.beginPath();
                c.arc(61, 32, 21, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = "#FFFFFF";
                for (let k = 0; k < 5; k++) {
                    const a = -Math.PI / 2 + k / 5 * Math.PI * 2, sx = 82 + Math.cos(a) * 11, sy = 32 + Math.sin(a) * 11;
                    c.beginPath();
                    for (let j = 0; j < 10; j++) {
                        const b = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? 1.7 : 4.2;
                        c.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r);
                    }
                    c.fill();
                }
            }
        };
    }
    get() { return this.made || (this.made = this.make()); }
    make() {
        const std = (p) => new this.three.MeshStandardMaterial(p), T = {};
        ["mbs", "hdb", "supertree", "petal", "flower", "domeGlass", "canopy"].forEach(k => { T[k] = this.tex.cityCanvas(256, 256, this.draw[k]); });
        T.scale = this.tex.cityCanvas(128, 128, this.draw.scale);
        T.scale.repeat.set(6, 3);
        T.flag = this.tex.cityCanvas(256, 128, this.draw.flag);
        T.domeGlass.repeat.set(10, 4);
        T.canopy.repeat.set(4, 4);
        T.supertree.repeat.set(3, 2);
        T.petal.repeat.set(1, 0.5);
        const bayN = this.tex.waterNormal(), seaN = this.tex.waterNormal();
        bayN.repeat.set(26, 26);
        seaN.repeat.set(500, 260);
        const water = (n) => std({ color: 0x2E6070, roughness: 0.05, metalness: 0.25, normalMap: n, normalScale: new this.three.Vector2(0.35, 0.35) });
        return Object.assign({}, this.seoul.get(), {
            mbs: std({ map: T.mbs, metalness: 0.55, roughness: 0.18 }),
            sgGlass: this.tex.facadeMaterial({ map: this.common.real.get("facade_mirror"), color: 0xCFE8EC, metalness: 0.6, roughness: 0.12 }, 16, 0x6A7075),
            hdb: this.tex.facadeMaterial({ map: T.hdb, roughness: 0.85 }, 14, 0x8C8C88, 12),
            skypark: std({ color: 0xE9ECEE, metalness: 0.4, roughness: 0.4 }),
            mbsGlass: std({ map: this.common.real.get("landmark_mbs_glass"), color: 0xB4C0C8, metalness: 0.45, roughness: 0.18 }),
            mbsRear: std({ map: this.common.real.get("landmark_mbs_rear"), roughness: 0.7 }),
            mbsSide: std({ color: 0xE3E6E4, roughness: 0.6 }),
            pool: std({ color: 0x3FB6E0, roughness: 0.05, metalness: 0.1, emissive: 0x0E4A66, emissiveIntensity: 0.4 }),
            supertree: std({ map: T.supertree, roughness: 0.9, side: this.three.DoubleSide }),
            treeSteel: std({ color: 0x6B4E7A, metalness: 0.5, roughness: 0.45 }),
            canopy: std({ map: T.canopy, color: 0x8A6A9A, alphaTest: 0.5, side: this.three.DoubleSide, metalness: 0.4, roughness: 0.5 }),
            petal: std({ map: T.petal, roughness: 0.45 }),
            domeGlass: std({ map: T.domeGlass, transparent: true, side: this.three.DoubleSide, depthWrite: false, metalness: 0.2, roughness: 0.08 }),
            domeRib: std({ color: 0xE8ECEF, metalness: 0.5, roughness: 0.35 }),
            esplanade: std({ color: 0x5A5048, metalness: 0.5, roughness: 0.5 }),
            spike: std({ color: 0xCDBF96, metalness: 0.75, roughness: 0.32 }),
            wheel: std({ color: 0xF2F4F5, metalness: 0.5, roughness: 0.3 }),
            capsule: std({ color: 0xC9E6F2, transparent: true, opacity: 0.6, metalness: 0.3, roughness: 0.05 }),
            merlion: std({ color: 0xEDEAE3, roughness: 0.55 }),
            merlionScale: std({ map: T.scale, roughness: 0.55 }),
            rock: std({ color: 0x8C8A85, roughness: 0.95 }),
            jet: std({ color: 0xEAF7FF, transparent: true, opacity: 0.72, roughness: 0.1, emissive: 0x6A8A9A, emissiveIntensity: 0.25 }),
            dark: std({ color: 0x1A1A1A, roughness: 0.6 }),
            bay: water(bayN), sea: water(seaN),
            flower: std({ map: T.flower, roughness: 0.85 }),
            bedEdge: std({ color: 0xB8B2A6, roughness: 0.8 }),
            flag: std({ map: T.flag, roughness: 0.8, side: this.three.DoubleSide }),
            helix: std({ color: 0xDADFE3, metalness: 0.8, roughness: 0.22 }),
            hull: std({ color: 0x7E2A25, roughness: 0.7 }),
            container: std({ color: 0xFFFFFF, roughness: 0.7 }),
            green: std({ color: 0x4E8A3A, roughness: 0.9 }),
            fall: std({ color: 0xF4FAFF, transparent: true, opacity: 0.8, emissive: 0x8FA8B8, emissiveIntensity: 0.3 })
        });
    }
}
