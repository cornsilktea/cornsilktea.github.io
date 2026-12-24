"use strict";
class TurboAutumnWoodPictures {
    constructor(tex) {
        this.tex = tex;
        this.crowns = [];
        const { SIZE, CROWNS } = TurboAutumnWoodPictures, turn = Math.PI * 2 / SIZE, last = CROWNS.length - 1;
        for (let k = 0; k < 2100; k++) {
            const x = Math.random() * SIZE, y = Math.random() * SIZE, stand = Math.sin(x * turn * 2 + 1) * Math.cos(y * turn + 2) + 0.6 * Math.sin((x + y) * turn * 3), at = 0.6 + stand * 0.24 + TurboRandom.between(-0.28, 0.28);
            this.crowns.push({ x, y, r: TurboRandom.between(12, 29), color: CROWNS[Math.round(Math.max(0, Math.min(1, at)) * last)], tall: Math.random() });
        }
        this.crowns.sort((a, b) => a.tall - b.tall);
    }
    eachCrown(draw) {
        const size = TurboAutumnWoodPictures.SIZE;
        this.crowns.forEach(crown => [-size, 0, size].forEach(dx => [-size, 0, size].forEach(dy => { const x = crown.x + dx, y = crown.y + dy; if (x > -crown.r && x < size + crown.r && y > -crown.r && y < size + crown.r)
            draw(x, y, crown.r, crown); })));
    }
    disc(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    canopy() {
        const size = TurboAutumnWoodPictures.SIZE;
        return this.tex.cityCanvas(size, size, c => {
            c.fillStyle = "#2A2A1A";
            c.fillRect(0, 0, size, size);
            this.eachCrown((x, y, r, { color, tall }) => {
                c.fillStyle = "rgba(14,14,8,0.5)";
                this.disc(c, x + r * 0.16, y + r * 0.2, r);
                c.fillStyle = color;
                this.disc(c, x, y, r * 0.95);
                for (let k = 0; k < 9; k++) {
                    const angle = k * 2.4 + tall * 9, out = r * 0.62 * Math.sqrt((k + 1) / 9), light = Math.cos(angle + 2.3);
                    c.fillStyle = light > 0 ? "rgba(255,232,190," + 0.1 * light + ")" : "rgba(10,10,6," + -0.24 * light + ")";
                    this.disc(c, x + Math.cos(angle) * out, y + Math.sin(angle) * out, r * 0.34);
                }
            });
        });
    }
    relief() {
        const small = 512, size = TurboAutumnWoodPictures.SIZE, canvas = document.createElement("canvas");
        canvas.width = canvas.height = small;
        const c = canvas.getContext("2d");
        c.fillStyle = "#000";
        c.fillRect(0, 0, small, small);
        c.scale(small / size, small / size);
        this.eachCrown((x, y, r, { tall }) => { [0.95, 0.75, 0.5, 0.25].forEach((share, k) => { const tone = Math.round(60 + 26 * k + 90 * tall); c.fillStyle = "rgb(" + tone + "," + tone + "," + tone + ")"; this.disc(c, x, y, r * share); }); });
        const pixels = c.getImageData(0, 0, small, small).data;
        return this.tex.heightNormal(small, small, (x, y) => pixels[(y * small + x) * 4] / 255, 1.8);
    }
    soil() {
        return this.tex.cityCanvas(512, 512, (c, w, h) => {
            c.fillStyle = "#D8D8D4";
            c.fillRect(0, 0, w, h);
            for (let k = 0; k < 5200; k++) {
                c.fillStyle = ["rgba(0,0,0,0.16)", "rgba(255,255,255,0.3)", "rgba(80,60,30,0.2)"][k % 3];
                const r = TurboRandom.between(1, 5);
                c.fillRect(Math.random() * w, Math.random() * h, r, r * TurboRandom.between(0.5, 1.4));
            }
        });
    }
}
TurboAutumnWoodPictures.TILE_M = 74;
TurboAutumnWoodPictures.SIZE = 1024;
TurboAutumnWoodPictures.CROWNS = ["#5C2C20", "#6B3823", "#744A2A", "#7A5C34", "#6E6038", "#575636", "#474D31", "#3A432D", "#323B2A", "#2C3527"];
class TurboWoodLand {
    constructor(land, wooded) {
        this.land = land;
        this.wooded = wooded;
        this.frame = land.frame;
        this.cell = land.cell;
        this.columns = land.columns;
        this.rows = land.rows;
    }
    valueAt(column, row) { return this.land.valueAt(column, row); }
    paintAt(x, z, height) { return this.wooded ? this.land.woodToneAt(x, z, height) : this.land.paintAt(x, z, height); }
    openAt(x, z) { return this.land.openAt(x, z) || this.land.isWood(x, z) !== this.wooded || this.land.isStreet(x, z); }
}
class TurboFarWall {
    constructor(three, land, line, model) {
        this.three = three;
        this.land = land;
        this.line = line;
        this.model = model;
    }
    build(x0, x1, z0, z1) {
        const spots = this.crest(x0, x1, z0, z1), { SPAN, TOWER_EVERY, PROFILE, TINT } = TurboFarWall, parts = [];
        for (let first = 0; first < spots.length - 1; first += SPAN) {
            const run = spots.slice(first, first + SPAN + 1);
            this.model.run(run, 1, PROFILE, PROFILE.map(() => TINT));
            run.slice(0, -1).forEach((spot, k) => { this.teeth(spot, run[k + 1]); if ((first + k) % TOWER_EVERY === 4)
                this.tower(spot, run[k + 1]); });
            parts.push(this.model.take());
        }
        return parts;
    }
    crest(x0, x1, z0, z1) {
        const { STEP_M, REACH, BEND_COST, ROAD_CLEAR_M } = TurboFarWall, columns = Math.floor((x1 - x0) / STEP_M), rows = Math.floor((z1 - z0) / STEP_M), worth = [], came = [];
        for (let column = 0; column <= columns; column++) {
            worth.push([]);
            came.push([]);
            for (let row = 0; row <= rows; row++) {
                const x = x0 + column * STEP_M, z = z0 + row * STEP_M, own = this.line.near(x, z, ROAD_CLEAR_M) ? -4000 : this.land.heightAt(x, z);
                let best = column ? -Infinity : 0, from = row;
                if (column)
                    for (let bend = -REACH; bend <= REACH; bend++) {
                        const before = worth[column - 1][row + bend];
                        if (before !== undefined && before - bend * bend * BEND_COST > best) {
                            best = before - bend * bend * BEND_COST;
                            from = row + bend;
                        }
                    }
                worth[column].push(best + own);
                came[column].push(from);
            }
        }
        let row = worth[columns].indexOf(Math.max(...worth[columns]));
        const spots = [];
        for (let column = columns; column >= 0; column--) {
            const x = x0 + column * STEP_M, z = z0 + row * STEP_M;
            spots.push(new this.three.Vector3(x, this.land.heightAt(x, z) + 2, z));
            row = came[column][row];
        }
        return new this.three.CatmullRomCurve3(spots.reverse()).getPoints(columns * 2);
    }
    teeth(a, b) {
        const yaw = Math.atan2(b.x - a.x, b.z - a.z), c = Math.cos(yaw), s = Math.sin(yaw);
        [0.25, 0.75].forEach(t => [1, -1].forEach(side => { this.model.box(0.7, 1.5, 1.9, 0, 0, 0, TurboFarWall.TINT).rotateY(yaw).translate(a.x + (b.x - a.x) * t + c * side * 2.85, a.y + (b.y - a.y) * t + 5.2, a.z + (b.z - a.z) * t - s * side * 2.85); }));
    }
    tower(a, b) {
        const yaw = Math.atan2(b.x - a.x, b.z - a.z), { TINT } = TurboFarWall, stand = (geometry) => geometry.rotateY(yaw).translate(a.x, a.y, a.z);
        stand(this.model.box(10.5, 21, 10.5, 0, -8, 0, TINT));
        stand(this.model.box(11.4, 0.7, 11.4, 0, 12.4, 0, 0xF4ECDC));
        [1, -1].forEach(side => [-1, 0, 1].forEach(k => {
            stand(this.model.box(1.7, 1.5, 0.8, k * 4.2, 13, side * 5.1, TINT));
            stand(this.model.box(0.8, 1.5, 1.7, side * 5.1, 13, k * 4.2, TINT));
            stand(this.model.box(1.3, 2.4, 0.1, k * 3.1, 7.6, side * 5.27, 0x14110E));
            stand(this.model.box(0.1, 2.4, 1.3, side * 5.27, 7.6, k * 3.1, 0x14110E));
        }));
    }
}
TurboFarWall.STEP_M = 14;
TurboFarWall.REACH = 3;
TurboFarWall.BEND_COST = 5;
TurboFarWall.SPAN = 16;
TurboFarWall.TOWER_EVERY = 11;
TurboFarWall.ROAD_CLEAR_M = 120;
TurboFarWall.PROFILE = [[-3.4, -6], [-3.1, 5.4], [-2.6, 5.4], [-2.6, 4.3], [2.6, 4.3], [2.6, 5.4], [3.1, 5.4], [3.4, -6]];
TurboFarWall.TINT = 0xE4DBC8;
